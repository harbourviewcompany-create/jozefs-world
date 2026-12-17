'use strict';
// Diagnostic only: run the same full 390x844 multiplayer scenario, alternating
// order to reduce runner warm-up bias. Does not replace normal release gates.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts','versus-audio-differential');
fs.mkdirSync(out,{recursive:true});
const sha=cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
if(process.env.EXPECTED_SHA!==sha)throw Error('Wrong diagnostic candidate');
const cases=['normal','off','off','normal'],results=[];
for(let i=0;i<cases.length;i++){
 const treatment=cases[i],folder=path.join(out,String(i+1)+'-'+treatment);
 fs.mkdirSync(folder,{recursive:true});
 const env={...process.env,DEBUG:'pw:browser',VERSUS_AUDIO_TREATMENT:treatment,VERSUS_BROWSERS:'webkit',VERSUS_VIEWPORTS:'390x844',VERSUS_SCREENSHOTS:folder};
 delete env.VERSUS_LIVE;
 const run=cp.spawnSync(process.execPath,['tests/versus-mobile-smoke.cjs'],{cwd:root,env,encoding:'utf8',maxBuffer:32*1024*1024});
 const log=(run.stdout||'')+'\n'+(run.stderr||'');fs.writeFileSync(path.join(folder,'browser.log'),log);
 const crashes=(log.match(/Renderer crashed:/g)||[]).length;
 const result={treatment,exitCode:run.status,signal:run.signal,error:run.error?.message??null,crashes,pass:run.status===0&&log.includes('webkit 390x844 versus PASS')&&!/Renderer crashed:|Unexpected browser disconnect:|Unexpected page close:|Unexpected context close:/.test(log)};
 results.push(result);console.log(JSON.stringify(result));
 fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({sha,diagnosticOnly:true,results},null,2));
}
if(results.length!==4||results.some(r=>r.error||r.exitCode===null))process.exitCode=1;
