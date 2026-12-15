#!/usr/bin/env node
/* Browser-based 2D performance sampling. Emulation is NOT physical iPhone certification. */
'use strict';
const {chromium,webkit}=require('../prime/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const {nativeEvidence}=require('./native-renderer-evidence.cjs');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 const file=path.resolve(root,'.'+pathname);
 if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 fs.readFile(file,(err,data)=>{res.writeHead(err?404:200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(err?'not found':data)});
});
const percentile=(values,p)=>values[Math.min(values.length-1,Math.floor((values.length-1)*p))];
async function sample(engine,viewport){
 const browser=await engine.launch();let phase='new-page',crashed=false;const diagnostics=[],nativeSamples=[];
 const capture=(event,failure=false)=>nativeSamples.push({event,phase,at:Date.now(),...nativeEvidence({failure})});
 capture('launch');
 try{
  const page=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2,serviceWorkers:'block'});
  page.on('crash',()=>{crashed=true;capture('crash',true);console.error('Renderer crashed: '+engine.name()+' '+viewport.width+' during '+phase);});
  page.on('console',m=>{if(['error','warning'].includes(m.type())&&diagnostics.length<20)diagnostics.push(m.text().slice(0,300));});
  page.on('close',()=>console.log('Browser page closed: '+engine.name()+' '+viewport.width));
  await page.route('**/*',route=>new URL(route.request().url()).origin==='http://127.0.0.1:'+server.address().port?route.continue():route.abort());
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.__frames=[];localStorage.setItem('jw2d-family-role-v4','Daddy');localStorage.setItem('jw-player-role','daddy');});
  phase='startup';const start=Date.now();
  await page.goto('http://127.0.0.1:'+server.address().port+'/block-world.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.BlockWorld2D?.renderMetrics,null,{timeout:20000});
  await page.bringToFront();
  const startupMs=Date.now()-start;
  phase='settling';await page.waitForTimeout(2500); // allow the automatic quality profile to settle
  await page.evaluate(()=>window.BlockWorld2D.resetRenderMetrics());
  phase='sampling';capture('sample-start');await page.waitForTimeout(4500);
  phase='measurement';capture('measurement-start');const data=await page.evaluate(()=>{
   const metrics=window.BlockWorld2D.renderMetrics();const t=metrics.frames;
   const deltas=t.slice(1).map((v,i)=>v-t[i]).filter(v=>v>0).sort((a,b)=>a-b);
   return {deltas,quality:metrics.quality,dpr:metrics.dpr,scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,
    heapBytes:performance.memory?.usedJSHeapSize??null,
    canvasCount:document.querySelectorAll('canvas').length,art:window.BlockWorldArt?.renderStats?.(),visibility:document.visibilityState,health:document.getElementById('health')?.textContent};
  });
  // Keep zero-frame runs inconclusive so the existing bounded retries can run.
  // Final release gate still rejects every unmeasured viewport.
  assert.ok(data.canvasCount>0,'game canvas missing');
  assert.deepEqual(errors,[],'browser script exceptions');
  const enoughFrames=data.deltas.length>=30;
  const p50=enoughFrames?percentile(data.deltas,.5):null,p95=enoughFrames?percentile(data.deltas,.95):null;
  const result={engine:engine.name(),viewport,loadMs:startupMs,quality:data.quality,renderDpr:data.dpr,
   frameSamples:data.deltas.length,medianFrameMs:p50===null?null:+p50.toFixed(2),
   p95FrameMs:p95===null?null:+p95.toFixed(2),estimatedMedianFps:p50===null?null:+(1000/p50).toFixed(1),
   estimatedP95Fps:p95===null?null:+(1000/p95).toFixed(1),heapBytes:data.heapBytes,canvasCount:data.canvasCount,art:data.art,meets30FpsTarget:enoughFrames&&p95<=1000/30,
   horizontalOverflowPx:Math.max(0,data.scrollWidth-data.viewport),visibility:data.visibility,health:data.health,status:enoughFrames?'measured':'insufficient-samples',errors,diagnostics,nativeSamples};
  assert.ok(result.horizontalOverflowPx<=1,'mobile viewport overflow');
  if(!enoughFrames)console.warn(engine.name()+' benchmark inconclusive: '+data.deltas.length+' frame intervals');
  console.log(JSON.stringify(result));
  await page.close();
  if(crashed)throw Error('Page crashed after measurement');
  return result;
 }catch(error){capture('failure',true);error.nativeSamples=nativeSamples;console.error(JSON.stringify({engine:engine.name(),viewport,phase,diagnostics,nativeSamples}));throw error;}finally{await browser.close()}
}
(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 try{
  const results=[],attempts=[];
  for(const engine of [chromium,webkit])for(const viewport of [{width:390,height:844},{width:320,height:568}]){
   let result;
   for(let attempt=1;attempt<=3;attempt++){
    try{result=await sample(engine,viewport);}
    catch(error){
     if(!/Target page, context or browser has been closed|Page crashed/i.test(String(error)))throw error;
     result={engine:engine.name(),viewport,status:'browser-crash',error:String(error),meets30FpsTarget:false,nativeSamples:error.nativeSamples??[]};
     console.error(JSON.stringify(result));
    }
    result.attempt=attempt;
    attempts.push({...result});
    if(result.status==='measured')break;
    console.warn(engine.name()+' '+viewport.width+'px attempt '+attempt+' inconclusive; retrying');
   }
   results.push(result);
  }
  fs.mkdirSync(path.join(root,'artifacts'),{recursive:true});
  fs.writeFileSync(path.join(root,'artifacts/block-world-browser-performance.json'),JSON.stringify({kind:'desktop-browser-mobile-emulation',physicalDevice:false,results,attempts},null,2));
  assert.ok(results.every(r=>r.status==='measured'),'Release gate failed: Safari/Chromium benchmarks require conclusive samples');
  assert.ok(attempts.every(r=>r.status!=='browser-crash'),'Release gate failed: browser crash observed, inspect recorded attempts');
  assert.ok(results.every(r=>r.p95FrameMs<=100),'p95 frame time exceeds 100ms release budget; see all viewport results in artifact');
  // Do not round the threshold or accept a fast median with slow tail frames.
  assert.ok(results.every(r=>r.meets30FpsTarget===true),'Release certification failed: p95 frame time must be <= 1000/30 ms in every viewport; see artifact');
 }finally{await new Promise(ok=>server.close(ok))}
})().catch(e=>{console.error(e);process.exitCode=1});
