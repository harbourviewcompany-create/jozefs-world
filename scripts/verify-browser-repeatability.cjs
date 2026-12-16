'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const {assessCycles}=require('./repeatability-policy.cjs');
const suite=process.argv[2],engine=process.argv[3]||'all';
if(!['block','versus'].includes(suite)||suite==='versus'&&!['webkit','chromium'].includes(engine))throw Error('Invalid repeatability suite');
const required=suite==='block'?3:engine==='webkit'?2:1;
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts','repeatability',suite+'-'+engine);
fs.mkdirSync(out,{recursive:true});
const sha=cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
if(process.env.EXPECTED_SHA&&sha!==process.env.EXPECTED_SHA)throw Error('Wrong candidate');
const results=[];
for(let cycle=1;cycle<=required;cycle++){
 const folder=path.join(out,String(cycle));fs.mkdirSync(folder,{recursive:true});
 const report=path.join(root,'artifacts','block-world-browser-performance.json');
 if(suite==='block')fs.rmSync(report,{force:true});
 const script=suite==='block'?'tests/block-world-browser-performance.cjs':'tests/versus-mobile-smoke.cjs';
 const env={...process.env,DEBUG:'pw:browser',...(suite==='versus'?{VERSUS_BROWSERS:engine,VERSUS_SCREENSHOTS:folder,VERSUS_VIEWPORTS:''}:{})};
 delete env.VERSUS_LIVE; // Only the existing deterministic browser transport is part of this gate.
 const started=new Date().toISOString();
 const r=cp.spawnSync(process.execPath,[script],{cwd:root,env,encoding:'utf8',maxBuffer:32*1024*1024});
 const logs=(r.stdout||'')+'\n'+(r.stderr||'');
 process.stdout.write(logs);fs.writeFileSync(path.join(folder,'browser.log'),logs);
 let evidence=false;
 if(suite==='block'&&fs.existsSync(report)){
  fs.copyFileSync(report,path.join(folder,'performance.json'));
  const data=JSON.parse(fs.readFileSync(report,'utf8'));
  // Preserve the original gate and additionally require first-attempt measured results in all four cases.
  const expected=['chromium:390x844','chromium:320x568','webkit:390x844','webkit:320x568'];
  const key=x=>x.engine+':'+x.viewport.width+'x'+x.viewport.height;
  evidence=data.physicalDevice===false&&data.results?.length===4&&data.attempts?.length===4&&expected.every(k=>data.results.filter(x=>key(x)===k&&x.status==='measured'&&x.attempt===1&&x.meets30FpsTarget===true&&Number.isFinite(x.p95FrameMs)&&x.p95FrameMs<=1000/30).length===1)&&data.attempts.every(x=>x.status==='measured'&&x.attempt===1&&x.meets30FpsTarget===true);
 }else if(suite==='versus'){
  evidence=['320x568','390x844','844x390'].every(size=>logs.includes(engine+' '+size+' versus PASS'))&&!/Renderer crashed:|Unexpected browser disconnect:|Unexpected page close:|Unexpected context close:/.test(logs);
 }
 results.push({cycle,started,exitCode:r.status,signal:r.signal,error:r.error?.message??null,evidence});
 fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({sha,suite,engine,required,results,verdict:assessCycles(results,required)},null,2));
}
const verdict=assessCycles(results,required);
if(!verdict.pass){console.error('Repeatability gate failed: '+verdict.failures.join('; '));process.exitCode=1;}else console.log('Repeatability PASS: '+suite+' '+engine+' '+required+' independent cycles on '+sha);
