#!/usr/bin/env node
/* Real engine and independent animation-clock diagnostics, isolated from family services. */
'use strict';
const {chromium,webkit}=require('../prime/node_modules/playwright');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');require('./helpers/compiled-block-world.cjs');
const out=path.join(root,'artifacts','block-world-browser-performance.json');fs.mkdirSync(path.dirname(out),{recursive:true});
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.json':'application/json'};
const server=http.createServer((req,res)=>{
 const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(pathname==='/__raf_control'){res.writeHead(200,{'Content-Type':'text/html'});return res.end('<!doctype html><meta name="viewport" content="width=device-width"><canvas width="32" height="32"></canvas><script>window.controlFrames=0;function tick(){document.querySelector("canvas").getContext("2d").fillRect(0,0,16,16);window.controlFrames++;requestAnimationFrame(tick)}requestAnimationFrame(tick)</script>');}
 const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 fs.readFile(file,(err,data)=>{res.writeHead(err?404:200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(err?'not found':data)});
});
const percentile=(values,p)=>values.length?values[Math.min(values.length-1,Math.floor((values.length-1)*p))]:null;
const summarize=values=>{const deltas=values.slice(1).map((v,i)=>v-values[i]).filter(v=>Number.isFinite(v)&&v>0).sort((a,b)=>a-b);return {count:deltas.length,p50:percentile(deltas,.5),p95:percentile(deltas,.95),max:deltas.at(-1)??null};};
async function sample(engine,viewport,attempt){
 const result={engine:engine.name(),viewport,attempt,status:'failed',errors:[],physicalDevice:false};
 const base='http://127.0.0.1:'+server.address().port;
 let browser,page,phase='control';try{
  browser=await engine.launch();page=await browser.newPage({viewport,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  page.on('pageerror',e=>result.errors.push(e.stack||e.message));
  page.on('crash',()=>result.errors.push('renderer crash'));
  // Synthetic local fixture: never connect automated QA to the family's live cloud or broker.
  await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  await page.goto(base+'/__raf_control',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(1000);result.control=await page.evaluate(()=>({frames:window.controlFrames,hidden:document.hidden,visibility:document.visibilityState,focused:document.hasFocus()}));
  phase='startup';
  await page.addInitScript(()=>{
   localStorage.setItem('jw2d-family-role-v4','Daddy');localStorage.setItem('jw-player-role','daddy');
   const native=window.requestAnimationFrame.bind(window),wrappers=new WeakMap();
   window.__rafTrace={enabled:false,engine:[],probe:[],requests:0,callbacks:0,names:{}};
   window.requestAnimationFrame=fn=>{
    let wrap=wrappers.get(fn);if(!wrap){const name=fn.name||'(anonymous)';wrap=t=>{const trace=window.__rafTrace;trace.callbacks++;trace.names[name]=(trace.names[name]||0)+1;if(trace.enabled&&name==='frame')trace.engine.push(t);return fn(t);};wrappers.set(fn,wrap);}
    window.__rafTrace.requests++;return native(wrap);
   };
   window.__startProbe=()=>{const trace=window.__rafTrace;trace.engine=[];trace.probe=[];trace.enabled=true;function probe(t){if(!trace.enabled)return;trace.probe.push(t);native(probe);}native(probe);};
  });
  const start=Date.now();
  await page.goto(base+'/block-world.html',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>!!window.BlockWorld2D&&!!window.BlockWorldArt,null,{timeout:20000});
  result.loadMs=Date.now()-start;
  phase='sampling';await page.evaluate(()=>window.__startProbe());await page.waitForTimeout(4500);
  const data=await page.evaluate(()=>{
   const trace=window.__rafTrace;trace.enabled=false;
   const canvas=document.getElementById('game'),colors=new Set();
   if(canvas?.width>100&&canvas?.height>100){const c=canvas.getContext('2d');for(let y=1;y<=5;y++)for(let x=1;x<=5;x++){const d=c.getImageData(Math.floor(canvas.width*x/6),Math.floor(canvas.height*y/6),1,1).data;if(d[3])colors.add(d.slice(0,3).join(','));}}
   return {engine:trace.engine,probe:trace.probe,requests:trace.requests,callbacks:trace.callbacks,names:trace.names,paintedColors:colors.size,canvas:[canvas?.width,canvas?.height],hidden:document.hidden,visibility:document.visibilityState,focused:document.hasFocus(),health:document.getElementById('health')?.textContent,chooser:getComputedStyle(document.getElementById('bw-role-chooser')).display,scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,heapBytes:performance.memory?.usedJSHeapSize??null};
  });
  const {engine:engineFrames,probe,...diagnostics}=data;result.diagnostics=diagnostics;result.engineFrames=summarize(engineFrames);result.browserFrames=summarize(probe);
  result.frameSamples=result.browserFrames.count;result.p95FrameMs=result.browserFrames.p95;result.heapBytes=data.heapBytes;
  result.horizontalOverflowPx=Math.max(0,data.scrollWidth-data.viewport);
  if(result.errors.length||data.paintedColors<2||result.horizontalOverflowPx>1||!result.control.frames||!result.browserFrames.count||!result.engineFrames.count)result.status='failed';
  else if(result.browserFrames.count<30||result.engineFrames.count<30)result.status='insufficient-samples';
  else result.status='measured';
 }catch(e){result.errors.push(phase+': '+e.message);}
 finally{if(browser)await browser.close().catch(e=>result.errors.push('close: '+e.message));}
 if(result.errors.length)result.status='failed';console.log(JSON.stringify(result));return result;
}
(async()=>{await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const results=[],attempts=[];
 try{for(const engine of [chromium,webkit])for(const viewport of [{width:390,height:844},{width:320,height:568}]){
  let result;for(let attempt=1;attempt<=3;attempt++){result=await sample(engine,viewport,attempt);attempts.push(result);fs.writeFileSync(out,JSON.stringify({kind:'desktop-browser-mobile-emulation',physicalDevice:false,results,attempts},null,2));if(result.status!=='insufficient-samples')break;}results.push(result);
 }
 fs.writeFileSync(out,JSON.stringify({kind:'desktop-browser-mobile-emulation',physicalDevice:false,results,attempts},null,2));
 assert.equal(results.length,4);assert.ok(results.every(r=>r.status==='measured'),'Release gate failed: both browser and actual game frames require conclusive samples; inspect saved diagnostics');
 assert.ok(results.every(r=>r.browserFrames.p95<=100&&r.engineFrames.p95<=100),'p95 frame interval exceeds unchanged 100ms release budget');
 }finally{await new Promise(ok=>server.close(ok));}
})().catch(e=>{console.error(e);process.exitCode=1;});
