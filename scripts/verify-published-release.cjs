'use strict';
// An independently retained manifest is the trust anchor, not the site's own claims.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const REQUIRED=Object.freeze(['index.html','world.html','hq21.html','classic.html','hq21.js','hq21.css','hq21-entry.js','hq21-pitch.svg','manifest.webmanifest','sw.js','release-sha.txt','jozefworld-shared.html','block-world-engine.js','block-world-art-engine.js','block-world-construction.js','block-world-coop.js','block-world-ui.js','block-world-adventure.js','secure-world-config.js','vendor/jw-supabase-2.118.0.js','src/secure-world-entry.mjs','src/secure-browser-game.mjs','src/secure-game-session.mjs','src/secure-world-client.mjs','src/secure-world-relay.mjs','src/secure-recovery-panel.mjs','src/legacy-world-migration.mjs','src/world-reconciliation.mjs','prime/index.html','prime/neon.html']);
const SHA=/^[a-f0-9]{40}$/,HASH=/^[a-f0-9]{64}$/;
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function createManifest(root,sha){
 if(!SHA.test(sha||''))throw Error('Exact source SHA required');
 const read=name=>{const bytes=fs.readFileSync(path.join(root,name));if(!bytes.length)throw Error('Empty staged asset: '+name);return bytes;};
 const marker=read('release-sha.txt').toString('utf8').trim();
 if(marker!==sha)throw Error('Staged commit marker mismatch');
 const assets=Object.fromEntries(REQUIRED.map(name=>[name,digest(read(name))]));
 if(assets['index.html']!==assets['world.html']||assets['index.html']!==assets['hq21.html'])throw Error('Launcher entrypoint mismatch');
 const html=read('index.html').toString('utf8'),shared=read('jozefworld-shared.html').toString('utf8');
 if(!html.includes('data-route="shared" href="jozefworld-shared.html"')||!html.includes('hq21-entry.js')||!shared.includes('window.JWSecureOnly=true')||/<script[^>]+src="[^"]*(?:peerjs|block-world-cloud|family-cloud-config)/i.test(shared))throw Error('Incorrect staged launcher or secure runtime');
 return {version:1,sha,assets};
}
function validateManifest(manifest,sha){
 if(!manifest||manifest.version!==1||!SHA.test(sha||'')||manifest.sha!==sha||!manifest.assets||Object.keys(manifest.assets).length!==REQUIRED.length||!REQUIRED.every(p=>Object.hasOwn(manifest.assets,p)&&HASH.test(manifest.assets[p])))throw Error('Incomplete or mismatched trusted artifact manifest');
 if(manifest.assets['index.html']!==manifest.assets['world.html']||manifest.assets['index.html']!==manifest.assets['hq21.html'])throw Error('Invalid launcher parity');
 return manifest;
}
function assertWorkflowMode(settings){
 if(settings?.build_type!=='workflow')throw Error('Pages source must be GitHub Actions, not branch/Jekyll publishing');
}
async function verifyPublished({base,manifest,sha,request=fetch}){
 validateManifest(manifest,sha);
 const origin=new URL(base);
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.search||origin.hash||!origin.pathname.endsWith('/'))throw Error('Expected HTTPS site base URL with trailing slash');
 const expected=[['',manifest.assets['index.html']],...Object.entries(manifest.assets)];
 const failures=[];
 // Bound concurrent requests and never print source/configuration bodies or credentials.
 for(let i=0;i<expected.length;i+=4)await Promise.all(expected.slice(i,i+4).map(async([name,hash])=>{
  try{
   const target=new URL(name,origin);target.searchParams.set('jw_release',sha);
   const response=await request(target.href,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!response.ok)throw Error('HTTP '+response.status);
   if(digest(Buffer.from(await response.arrayBuffer()))!==hash)throw Error('SHA256 mismatch');
  }catch(error){failures.push({path:name||'/',reason:error.message});}
 }));
 failures.sort((a,b)=>a.path.localeCompare(b.path));
 return {sha,checked:expected.length,pass:failures.length===0,failures};
}
async function main(){
 const [mode,arg,sha,base]=process.argv.slice(2);
 if(mode==='manifest'){
  const manifest=createManifest(arg,sha);
  fs.writeFileSync(path.join(arg,'release-manifest.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log('Staged manifest verified: '+Object.keys(manifest.assets).length+' critical assets at '+sha);return;
 }
 if(mode==='pages-mode'){
  const repo=process.env.GITHUB_REPOSITORY,token=process.env.GITHUB_TOKEN;
  if(!repo||!token)throw Error('Repository and Pages read permission required');
  const r=await fetch('https://api.github.com/repos/'+repo+'/pages',{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Unable to verify Pages publishing source: HTTP '+r.status);
  assertWorkflowMode(await r.json());console.log('Pages source verified: GitHub Actions');return;
 }
 if(mode==='verify'){
  const manifest=JSON.parse(fs.readFileSync(arg,'utf8'));
  const result=await verifyPublished({base,manifest,sha});console.log(JSON.stringify(result,null,2));if(!result.pass)process.exitCode=1;return;
 }
 throw Error('Use manifest <stage> <sha>, pages-mode, or verify <trusted manifest> <sha> <https base>');
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={REQUIRED,digest,createManifest,validateManifest,assertWorkflowMode,verifyPublished};
