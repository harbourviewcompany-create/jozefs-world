'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {REQUIRED,digest,createManifest,validateManifest,assertWorkflowMode,verifyPublished,probePublished}=require('../scripts/verify-published-release.cjs');
const sha='a'.repeat(40),base='https://example.test/jozefs-world/';
function fixture(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'jw-release-')),contents={};
 const launcher='<script src="hq21-entry.js"></script><a data-route="shared" href="jozefworld-shared.html">Our World</a>';
 const primeAssets=['prime/assets/main-Ab123.js','prime/assets/main-Ab123.css','prime/assets/neon-Cd456.js','prime/assets/neon-Cd456.css'];
 for(const p of [...REQUIRED,...primeAssets]){
  const content=['index.html','world.html','hq21.html'].includes(p)?launcher:p==='release-sha.txt'?sha+'\n':p==='jozefworld-shared.html'?'<script>window.JWSecureOnly=true;</script>':p==='prime/index.html'?'<script src="./assets/main-Ab123.js"></script><link href="./assets/main-Ab123.css">':p==='prime/neon.html'?'<script src="./assets/neon-Cd456.js"></script><link href="./assets/neon-Cd456.css">':'fixture '+p;
  contents[p]=content;fs.mkdirSync(path.dirname(path.join(root,p)),{recursive:true});fs.writeFileSync(path.join(root,p),content);
 }
 const manifest=createManifest(root,sha);
 return {root,contents,manifest,remove(){fs.rmSync(root,{recursive:true,force:true});}};
}
test('trusted manifest requires all critical files, exact commit and secure launcher',()=>{
 const f=fixture();try{
  assert.equal(Object.keys(f.manifest.assets).length,REQUIRED.length+4);
  assert.ok(f.manifest.assets['family-backup.js']);
  assert.ok(f.manifest.assets['prime/assets/neon-Cd456.js']);
  assert.throws(()=>createManifest(f.root,'b'.repeat(40)),/commit marker/);
  fs.unlinkSync(path.join(f.root,'block-world-engine.js'));assert.throws(()=>createManifest(f.root,sha),/ENOENT/);
 }finally{f.remove();}
});
test('branch publishing is rejected; workflow mode required',()=>{
 for(const mode of ['legacy',null,undefined])assert.throws(()=>assertWorkflowMode({build_type:mode}),/GitHub Actions/);
 assert.doesNotThrow(()=>assertWorkflowMode({build_type:'workflow'}));
});
test('manifest trust cannot be substituted by partial or wrong-commit evidence',()=>{
 const f=fixture();try{
  assert.throws(()=>validateManifest(f.manifest,'b'.repeat(40)),/mismatched/);
  const missing=structuredClone(f.manifest);delete missing.assets['vendor/jw-supabase-2.118.0.js'];
  assert.throws(()=>validateManifest(missing,sha),/Incomplete/);
 }finally{f.remove();}
});
test('live audit checks normal root and every critical asset against trusted manifest',async()=>{
 const f=fixture();try{
  const request=async url=>{const u=new URL(url),name=u.pathname.slice('/jozefs-world/'.length)||'index.html';assert.equal(u.search,'');return new Response(f.contents[name]??'missing',{status:Object.hasOwn(f.contents,name)?200:404});};
  const pass=await verifyPublished({base,manifest:f.manifest,sha,request});assert.equal(pass.pass,true);assert.equal(pass.checked,Object.keys(f.manifest.assets).length+1);
  const broken=async url=>{const u=new URL(url);if(u.pathname==='/jozefs-world/')return new Response('old HQ');if(u.pathname.endsWith('/jozefworld-shared.html'))return new Response('missing',{status:404});return request(url);};
  const fail=await verifyPublished({base,manifest:f.manifest,sha,request:broken});assert.equal(fail.pass,false);assert.deepEqual(fail.failures,[{path:'/',reason:'SHA256 mismatch'},{path:'jozefworld-shared.html',reason:'HTTP 404'}]);
 }finally{f.remove();}
});

test('missing generated Prime bundle prevents publication certification',()=>{
 const f=fixture();try{
  fs.unlinkSync(path.join(f.root,'prime/assets/neon-Cd456.js'));
  assert.throws(()=>createManifest(f.root,sha),/ENOENT/);
 }finally{f.remove();}
});
test('read-only live probe detects old root and missing generated page without claiming certification',async()=>{
 const f=fixture();try{
  const request=async url=>{const u=new URL(url),name=u.pathname.slice('/jozefs-world/'.length)||'index.html';return new Response(f.contents[name]??'missing',{status:Object.hasOwn(f.contents,name)?200:404});};
  const healthy=await probePublished({base,request});
  assert.equal(healthy.pass,true);assert.equal(healthy.certified,false);
  const broken=async url=>{const u=new URL(url);if(u.pathname==='/jozefs-world/')return new Response('old HQ');if(u.pathname.endsWith('/jozefworld-shared.html'))return new Response('missing',{status:404});return request(url);};
  const result=await probePublished({base,request:broken});
  assert.equal(result.pass,false);assert.equal(result.parity,false);assert.equal(result.secure,false);
 }finally{f.remove();}
});
