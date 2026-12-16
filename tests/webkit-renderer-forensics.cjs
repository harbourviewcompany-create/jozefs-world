'use strict';
// Diagnostic experiment ONLY. Never substitutes for normal production performance gates.
// All variants run in the same installed, pinned WPE engine with independent processes.
const {webkit}=require('../prime/node_modules/playwright');
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),cp=require('node:child_process'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts','webkit-forensics');
fs.mkdirSync(out,{recursive:true});
const sha=cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
if(sha!==process.env.EXPECTED_SHA)throw Error('Wrong forensic candidate');
const baseline=process.env.JW_FORENSIC_BASELINE;
if(!/^[0-9a-f]{40}$/.test(baseline||''))throw Error('Baseline required');
const gitFile=p=>cp.execFileSync('git',['show',baseline+':'+p],{cwd:root,encoding:'utf8',maxBuffer:4*1024*1024});
const baselineEngine=['src/block-world-settlement.js','src/block-world-craft-ops.js','src/block-world-engine-source.js'].map(gitFile).join('\n');
const currentEngine=fs.readFileSync(path.join(root,'block-world-engine.js'),'utf8');
const baselineCss=gitFile('block-world-premium-forest.css');
const control='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#123;color:#fff}canvas{width:100vw;height:100vh}</style><canvas id="game"></canvas><script>const c=document.querySelector("canvas"),g=c.getContext("2d",{alpha:false});c.width=innerWidth;c.height=innerHeight;let frames=[];function draw(){g.fillStyle="#123456";g.fillRect(0,0,c.width,c.height);g.fillStyle="#6baf64";g.fillRect(20,20,80,80);frames.push(performance.now());if(frames.length>420)frames.shift();requestAnimationFrame(draw)}window.BlockWorld2D={renderMetrics:()=>({frames:frames.slice(),dpr:1,quality:"control"}),resetRenderMetrics:()=>frames=[]};requestAnimationFrame(draw);</script>';
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.json':'application/json','.mjs':'text/javascript','.txt':'text/plain'};
let selected='baseline';
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/control'){res.writeHead(200,{'Content-Type':'text/html'});res.end(control);return;}
 if(pathname==='/block-world-engine.js'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(selected==='baseline'?baselineEngine:currentEngine);return;}
 if(pathname==='/block-world-premium-forest.css'&&!selected.startsWith('candidate')){res.writeHead(200,{'Content-Type':'text/css'});res.end(baselineCss);return;}
 const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 fs.readFile(file,(err,data)=>{res.writeHead(err?404:200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(err?'not found':data);});
});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function osEvidence(){
 const read=p=>{try{return fs.readFileSync(p,'utf8').slice(0,4000)}catch{return null}};
 let processes=[];try{processes=cp.execFileSync('ps',['-eo','pid,ppid,rss,comm'],{encoding:'utf8'}).split('\n').filter(l=>/WPEWebProcess|MiniBrowser|WebKit|GPUProcess|NetworkProcess/.test(l));}catch{}
 return {meminfo:read('/proc/meminfo')?.split('\n').slice(0,5),memoryEvents:read('/sys/fs/cgroup/memory.events'),memoryCurrent:read('/sys/fs/cgroup/memory.current'),processes};
}
const variants=['control','baseline','hud-stable','no-backdrop','cpu-canvas','candidate'];
const lifecycleVariants=['candidate-reload','candidate-audio-reload','candidate-menu-reload','candidate-offline-only'];
const results=[];
function write(){fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({sha,baseline,playwright:require('../prime/node_modules/playwright/package.json').version,physicalDevice:false,diagnosticOnly:true,variants,lifecycleVariants,results},null,2)+'\n');}
async function sample(variant,viewport,cycle){
 selected=variant;let browser,page,phase='launch',closing=false,crashes=0,unexpectedCloses=0,unexpectedDisconnects=0;
 const events=[],snapshots=[],errors=[],nativeBefore=osEvidence();let result={variant,viewport,cycle};
 try{
  // CPU canvas is an intervention, not a release workaround. Avoid undocumented flags:
  // Canvas 2D's standard willReadFrequently hint applies only in this diagnostic page.
  browser=await webkit.launch();browser.on('disconnected',()=>{if(!closing)unexpectedDisconnects++;});
  phase='page';page=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2,serviceWorkers:'block'});
  page.on('crash',()=>{crashes++;events.push({event:'crash',phase,at:Date.now()});console.error('FORENSIC renderer crash',variant,viewport.width,cycle,phase);});
  page.on('close',()=>{if(!closing)unexpectedCloses++;});
  page.on('domcontentloaded',()=>events.push({event:'domcontentloaded',phase,at:Date.now()}));
  await page.exposeBinding('__jwAudioEvent',(_source,detail)=>{if(events.length<300)events.push({event:'audio-native-api',phase,at:Date.now(),...detail});});page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(['error','warning'].includes(m.type())&&events.length<30)events.push({event:m.type(),text:m.text().slice(0,200)});});
  const origin='http://127.0.0.1:'+server.address().port;
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  await page.addInitScript(mode=>{
   localStorage.setItem('jw2d-family-role-v4','Daddy');localStorage.setItem('jw-player-role','daddy');
   // Record actual Web Audio calls, without replacing audio output or altering graph behavior.
   if(mode==='candidate-audio-reload'||mode==='candidate-menu-reload'||mode==='candidate-reload'){
    const emit=(operation,detail={})=>{try{window.__jwAudioEvent({operation,...detail}).catch(()=>{});}catch{}};
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(Audio){
     const proto=Audio.prototype;
     for(const method of ['createOscillator','createGain','close','resume','suspend']){
      const original=proto[method];if(typeof original!=='function')continue;
      proto[method]=function(...args){emit(method,{state:this.state});const result=Reflect.apply(original,this,args);if(result&&typeof result.then==='function')result.then(()=>emit(method+'-resolved',{state:this.state}),()=>emit(method+'-rejected',{state:this.state}));return result;};
     }
    }else emit('audio-api-unavailable');
   }
   if(mode==='cpu-canvas'){const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,opts,...rest){return original.call(this,type,type==='2d'?{...opts,willReadFrequently:true}:opts,...rest);};}
  },variant);
  phase='startup';await page.goto(origin+(variant==='control'?'/control':'/block-world.html'),{waitUntil:'domcontentloaded',timeout:20000});
  await page.waitForFunction(()=>!!window.BlockWorld2D?.renderMetrics,null,{timeout:20000});
  if(variant==='no-backdrop')await page.addStyleTag({content:'*{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'});
  await page.bringToFront();phase='settling';await wait(2500);
  // These isolated, full-rendering experiments are not secure-world certification.
  // Compare reload with/without real game sound activation, and offline without reload.
  if(lifecycleVariants.includes(variant)){
   for(let transition=0;transition<2;transition++){
    phase='transition-'+transition; snapshots.push({transition,edge:'before',os:osEvidence()});
    if(variant==='candidate-menu-reload'){
     const toolbar=page.locator('#toolbar-extra');
     if(await toolbar.evaluate(el=>el.hidden))await page.locator('#menu-toggle').click({timeout:5000});
     await page.locator('#bw-actions button').filter({hasText:/^SOUND OFF$/}).waitFor({state:'visible',timeout:5000});
     await page.locator('#menu-toggle').click({timeout:5000});
     assert.equal(await toolbar.evaluate(el=>el.hidden),true,'control menu did not close');
     events.push({event:'matched-menu-control',transition});
    }
    if(variant==='candidate-audio-reload'){
     // The current HUD moves adventure controls into toolbar-extra and hides
     // the legacy world-menu toggle. Use the real consolidated menu.
     const toolbar=page.locator('#toolbar-extra');
     if(await toolbar.evaluate(el=>el.hidden))await page.locator('#menu-toggle').click({timeout:5000});
     const sound=page.locator('#bw-actions button').filter({hasText:/^SOUND (OFF|ON)$/});
     await sound.waitFor({state:'visible',timeout:5000});
     if((await sound.textContent()).trim()==='SOUND OFF')await sound.click({timeout:5000});
     // The menu closes after a click; verify DOM state, not accessibility visibility.
     assert.equal((await sound.textContent()).trim(),'SOUND ON','game sound not enabled');
     events.push({event:'game-sound-enabled',transition});
    }
    if(variant==='candidate-offline-only'){
     phase='offline';await page.context().setOffline(true);
     try{assert.equal(await page.evaluate(async()=>{try{await fetch('/control?probe='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(5000)});return false;}catch{return true;}}),true);}
     finally{await page.context().setOffline(false);}
     phase='online';assert.equal(await page.evaluate(async()=>{const r=await fetch('/control?probe='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(10000)});return r.ok;}),true);
    }else{
     phase='reload';await page.reload({waitUntil:'domcontentloaded',timeout:30000});
     phase='engine-ready';await page.waitForFunction(()=>!!window.BlockWorld2D?.renderMetrics,null,{timeout:20000});
    }
    await wait(1000);snapshots.push({transition,edge:'after',os:osEvidence(),art:await page.evaluate(()=>window.BlockWorldArt?.renderStats?.()??null)});
   }
  }
  await page.evaluate(()=>BlockWorld2D.resetRenderMetrics());phase='sampling';
  for(let sampleIndex=0;sampleIndex<3;sampleIndex++){
   await wait(1500);
   snapshots.push({sampleIndex,os:osEvidence(),page:await page.evaluate(()=>{const m=BlockWorld2D.renderMetrics();const c=[...document.querySelectorAll('canvas')];return {frames:m.frames.length,last:m.frames.at(-1),dpr:m.dpr,quality:m.quality,visible:document.visibilityState,canvasCount:c.length,canvasPixels:c.reduce((n,x)=>n+x.width*x.height,0),art:window.BlockWorldArt?.renderStats?.()};})});
  }
  phase='measurement';const m=await page.evaluate(()=>{const t=BlockWorld2D.renderMetrics().frames;return {frames:t.slice(1).map((x,i)=>x-t[i]).sort((a,b)=>a-b),visible:document.visibilityState};});
  result={...result,measured:m.frames.length>=30,p95FrameMs:m.frames.length?m.frames[Math.ceil(m.frames.length*.95)-1]:null,frameSamples:m.frames.length,visibility:m.visible};
 }catch(error){result={...result,measured:false,error:String(error).slice(0,500)};}
 finally{
  const nativeAfter=osEvidence();closing=true;if(browser)await browser.close().catch(e=>events.push({event:'close-error',text:String(e).slice(0,200)}));
  result={...result,phase,crashes,unexpectedCloses,unexpectedDisconnects,errors,events,snapshots,nativeBefore,nativeAfter};
  results.push(result);write();console.log('FORENSIC '+JSON.stringify({variant,viewport,cycle,phase,measured:result.measured,p95FrameMs:result.p95FrameMs,crashes,unexpectedCloses,unexpectedDisconnects,error:result.error}));
 }
}
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  // Interleave treatments rather than benchmark all baseline runs first. Same geometry,
  // engine, browser settings and workload; only one experimental factor per variant.
  for(let cycle=1;cycle<=3;cycle++)for(const viewport of [{width:320,height:568},{width:390,height:844}]){
   const offset=(cycle-1)%variants.length;
   for(const variant of [...variants.slice(offset),...variants.slice(0,offset)])await sample(variant,viewport,cycle);
  }
  // Target the geometry implicated by the recurring Versus guest crash.
  for(let cycle=1;cycle<=3;cycle++){
   const offset=(cycle-1)%lifecycleVariants.length;
   for(const variant of [...lifecycleVariants.slice(offset),...lifecycleVariants.slice(0,offset)])await sample(variant,{width:390,height:844},cycle);
  }
  assert.equal(results.length,36+3*lifecycleVariants.length);write();
  // A completed investigation with crashes is valid diagnostic evidence, not certification.
  console.log('FORENSIC experiment completed; normal release gates remain authoritative');
 }finally{await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
