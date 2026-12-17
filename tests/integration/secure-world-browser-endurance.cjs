'use strict';
// Rendered gameplay soak: short comparison and mandatory thirty-minute dynamic runs.
// Actual two contexts, official SDK and local backend.
// Synthetic initial resources only, all subsequent terrain changes use game actions.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {performance}=require('node:perf_hooks');
const {nativeEvidence}=require('../native-renderer-evidence.cjs');
const MODES=['normal','before-save','after-save','latency','guest-offline','guest-reload'];
const CYCLES=30,MIN_MS=300000,FRAME_BUDGET=1000/30;
function enduranceProfile(minutes){
 if(![5,30].includes(minutes))throw Error('Endurance must be exactly 5 or 30 minutes');
 return {cycles:CYCLES*minutes/5,minMs:MIN_MS*minutes/5};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
function planFor(seed,minutes=5){
 const {cycles}=enduranceProfile(minutes);
 let state=seed>>>0;const next=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return state>>>0;};const plan=[];
 for(let b=0;b<cycles/MODES.length;b++){const a=MODES.slice();for(let i=a.length-1;i>0;i--){const j=next()%(i+1);[a[i],a[j]]=[a[j],a[i]];}for(const mode of a)plan.push({cycle:plan.length+1,mode,delayMs:200+next()%301});}
 return plan;
}
function assessFrame(metrics){
 const frames=metrics.frames||[],intervals=frames.slice(1).map((v,i)=>v-frames[i]).sort((a,b)=>a-b);
 const p95=intervals.length?intervals[Math.ceil(intervals.length*.95)-1]:null;
 const span=frames.length?frames.at(-1)-frames[0]:0;
 const pass=intervals.length>=90&&span>=3500&&intervals.every(v=>Number.isFinite(v)&&v>0)&&Number.isFinite(p95)&&p95<=FRAME_BUDGET&&metrics.visibility==='visible'&&metrics.overflow<=1&&metrics.canvasCount>0;
 return {samples:intervals.length,spanMs:span,p95FrameMs:p95,quality:metrics.quality,dpr:metrics.dpr,visibility:metrics.visibility,overflow:metrics.overflow,canvasCount:metrics.canvasCount,canvasPixels:metrics.canvasPixels,heapBytes:metrics.heapBytes,art:metrics.art??null,pass};
}
async function runBrowserEndurance({engineName,importMode='dynamic',daddy,jozef,bootstrap,errors,forbidden,crashes}){
 assert.ok(['dynamic','static'].includes(importMode),'unknown import treatment');
 const minutes=Number(process.env.JW_BROWSER_ENDURANCE_MINUTES??'5');
 const {cycles,minMs}=enduranceProfile(minutes);
 const seed=20261214,plan=planFor(seed,minutes),results=[],out=path.join('artifacts','browser-endurance',importMode==='static'?engineName+'-static-import':engineName);
 fs.mkdirSync(out,{recursive:true});
 let initialRevision=null,start=performance.now(),finalRevision=null,phase='setup',currentCycle=null;
 const navigation=[],nativeSamples=[];let navigationActive=false;
 const captureNative=event=>nativeSamples.push({event,cycle:currentCycle,phase,at:Math.round(performance.now()-start),...nativeEvidence({failure:event==='failure'||event.startsWith('renderer-crash')})});
 const record=(event,detail={})=>{if(navigation.length>=400)navigation.shift();navigation.push({event,cycle:currentCycle,phase,at:Math.round(performance.now()-start),...detail});};
 const safePath=url=>{try{return new URL(url).pathname;}catch{return '[invalid]';}};
 for(const event of ['request','requestfinished','requestfailed'])jozef.page.on(event,request=>{if(navigationActive)record(event,{path:safePath(request.url()),resource:request.resourceType(),...(event==='requestfailed'?{failure:request.failure()?.errorText?.slice(0,160)}:{})});});
 for(const event of ['domcontentloaded','load','close'])jozef.page.on(event,()=>record(event));
 for(const [role,page] of [['Daddy',daddy.page],['Jozef',jozef.page]])page.on('crash',()=>{record('crash',{role});captureNative('renderer-crash-'+role);});
 // Fixed diagnostic markers only; never record auth keys, request bodies or headers.
 const bootstrapMarkers=new Set(['JW_BOOTSTRAP:import-start','JW_BOOTSTRAP:import-complete','JW_BOOTSTRAP:instance-created','JW_BOOTSTRAP:session-start-complete','JW_BOOTSTRAP:static-module-ready']);
 jozef.page.on('console',message=>{const marker=message.text();if(navigationActive&&bootstrapMarkers.has(marker)){record('bootstrap-marker',{marker});captureNative(marker);}});
 jozef.page.on('response',response=>{if(navigationActive)record('response',{path:safePath(response.url()),status:response.status(),resource:response.request().resourceType()});});
 const report=(status,error=null)=>fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({engine:engineName,importMode,minutes,requiredCycles:cycles,minimumDurationMs:minMs,seed,plan,results,status,error,initialRevision,finalRevision,elapsedMs:Math.round(performance.now()-start),phase,currentCycle,navigation,nativeSamples,physicalDevice:false,renderedGameplay:true,frameBudgetMs:FRAME_BUDGET,errors:[...errors],forbidden:[...forbidden],crashes:[...crashes]},null,2)+'\n');
 const pages=[daddy.page,jozef.page],cells=[{x:62,y:38},{x:68,y:38}];
 const ready=async()=>{
  try{return await Promise.all(pages.map(p=>p.waitForFunction(()=>BlockWorld2D.connected(),null,{timeout:20000})));}
  catch(error){
   const peers=await Promise.allSettled(pages.map(p=>p.evaluate(()=>({gameConnected:!!window.BlockWorld2D?.connected(),handshake:window.BlockWorldCoop?.handshakeDiagnostics?.()??null,session:window.__secureTest?.session?.status?.()??null}))));
   record('readiness-failure',{peers:peers.map((r,i)=>({role:i?'Jozef':'Daddy',...(r.status==='fulfilled'?{state:r.value}:{unavailable:true})}))});
   throw error;
  }
 };
 const read=p=>p.evaluate(()=>__secureTest.client.read());
 const tick=p=>p.evaluate(()=>__secureTest.session.tick());
 const snapshot=(p)=>p.evaluate(cells=>{const w=BlockWorld2D.getWorld();return {tiles:cells.map(c=>w.world[c.y][c.x]),held:w.players.map(x=>x.inventory[7]||0),creative:w.creative};},cells);
 const expect=(placed)=>({tiles:[placed?7:0,placed?7:0],held:[placed?19:20,placed?19:20],creative:false});
 const waitWorld=async expected=>{for(const p of pages){await p.waitForFunction(({cells,expected})=>{const w=BlockWorld2D.getWorld();return w.creative===false&&cells.every((c,i)=>w.world[c.y][c.x]===expected.tiles[i])&&w.players.every((v,i)=>(v.inventory[7]||0)===expected.held[i]);},{cells,expected},{timeout:20000});assert.deepEqual(await snapshot(p),expected);}};
 const sample=async()=>{
  await Promise.all(pages.map(p=>p.evaluate(()=>BlockWorld2D.resetRenderMetrics())));
  await wait(4500);
  return Promise.all(pages.map(async p=>assessFrame(await p.evaluate(()=>{const m=BlockWorld2D.renderMetrics(),canvases=[...document.querySelectorAll('canvas')];return {frames:m.frames,quality:m.quality,dpr:m.dpr,visibility:document.visibilityState,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),canvasCount:canvases.length,canvasPixels:canvases.reduce((n,c)=>n+c.width*c.height,0),heapBytes:performance.memory?.usedJSHeapSize??null,art:window.BlockWorldArt?.renderStats?.()??null};}))));
 };
 try{
  // One controlled construction arena, never reset terrain or inventories during soak.
  await daddy.page.evaluate(()=>{
   const g=BlockWorld2D,w=g.getWorld();
   for(let x=50;x<=80;x++){w.surface[x]=40;for(let y=30;y<40;y++)w.world[y][x]=0;w.world[40][x]=2;}
   w.creative=false;w.settlement=null;w.constructionProject=null;w.friends=[];w.guardian=null;w.craftOperations=[];
   for(let i=0;i<2;i++){const p=w.players[i];p.x=(60+i*6)*40;p.y=40*40-46;p.vx=p.vy=0;p.health=100;p.hunger=100;p.inventory={7:20};}
   if(!g.useWorld(w))throw Error('Endurance arena rejected');BlockWorldCoop.relayOnline();
  });
  await ready();await waitWorld(expect(false));
  assert.equal(await tick(daddy.page),'host');initialRevision=(await read(daddy.page)).revision;
  start=performance.now();report('running');
  for(const step of plan){
   const cycleStart=performance.now(),placed=step.cycle%2===1,kind=placed?'place':'mine',expected=expect(placed);
   currentCycle=step.cycle;phase='gameplay';captureNative('cycle-start');
   await ready();
   assert.equal(await daddy.page.evaluate(({kind,cell})=>BlockWorld2D.action(0,kind,cell,7),{kind,cell:cells[0]}),true,'Daddy action rejected');
   await jozef.page.waitForFunction(({c,v})=>BlockWorld2D.getWorld().world[c.y][c.x]===v,{c:cells[0],v:expected.tiles[0]},{timeout:15000});
   await jozef.page.evaluate(({kind,cell})=>BlockWorld2D.requestAction(kind,cell,7),{kind,cell:cells[1]});
   await waitWorld(expected);
   const previous=(await read(daddy.page)).revision;
   // An interrupted save must actually traverse (or be blocked before) the API.
   let faultObserved=false,upstreamOk=null;const saveRoute='**/rest/v1/rpc/jw_v2_save';
   if(['before-save','after-save','latency'].includes(step.mode)){
    const handler=async route=>{
     faultObserved=true;
     if(step.mode==='before-save'){await route.abort('failed');return;}
     const response=await route.fetch();upstreamOk=response.ok();
     if(step.mode==='after-save'){await route.abort('failed');return;}
     await wait(step.delayMs);await route.fulfill({response});
    };
    await daddy.page.route(saveRoute,handler,{times:1});
   }
   let mode=await tick(daddy.page);
   if(step.mode==='before-save'||step.mode==='after-save'){
    assert.equal(faultObserved,true,'save fault not exercised');if(step.mode==='after-save')assert.equal(upstreamOk,true);
    assert.equal(mode,'held','interrupted save did not freeze');
    assert.equal(await daddy.page.evaluate(()=>__secureTest.client.hasRecovery()),true);
    const remote=await read(jozef.page);
    assert.equal(remote.revision,previous+(step.mode==='after-save'?1:0));
    mode=await tick(daddy.page);assert.equal(mode,'host','recovery failed');await ready();
   }else{
    assert.equal(mode,'host');if(step.mode==='latency'){assert.equal(faultObserved,true);assert.equal(upstreamOk,true);}
   }
   // Offline/reload scenarios use the actual enrolled SDK session, not a fake socket.
   if(step.mode==='guest-offline'||step.mode==='guest-reload'){
    navigationActive=true;phase='guest-network-transition';record('transition-start',{mode:step.mode});report('running');
    if(step.mode==='guest-offline'){
     // Assert that an actual uncached local HTTP request is denied while offline.
     // Restore network in finally even when the offline assertion fails.
     await jozef.context.setOffline(true);
     try{
      const blocked=await jozef.page.evaluate(async()=>{try{await fetch('/secure-test.html?probe='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(5000)});return false;}catch{return true;}});
      assert.equal(blocked,true,'offline transport probe unexpectedly succeeded');record('offline-probe-rejected');captureNative('offline-probe-rejected');await wait(step.delayMs);
     }finally{await jozef.context.setOffline(false);}
     // Observe a real successful transport request before reloading. No retry or
     // timeout relaxation: a stuck network transition fails separately.
     const online=await jozef.page.evaluate(async()=>{const response=await fetch('/secure-test.html?probe='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(10000)});return response.ok;});
     assert.equal(online,true,'online transport did not recover');record('online-probe-confirmed');captureNative('online-probe-confirmed');
    }
    phase='guest-reload';record('reload-start');captureNative('reload-start');report('running');
    await jozef.page.reload({waitUntil:'domcontentloaded',timeout:30000});record('reload-domcontentloaded');captureNative('reload-domcontentloaded');
    await jozef.page.waitForFunction(()=>!!window.BlockWorld2D&&!!window.BlockWorldCoop,null,{timeout:20000});
    phase='guest-reauthorize';const resumed=await bootstrap(jozef.page,null);assert.equal(resumed.identity.player,'Jozef');assert.equal(resumed.mode,'guest');
    await ready();record('both-ready');captureNative('both-ready');navigationActive=false;faultObserved=true;
   }
   await waitWorld(expected);
   const remote=await Promise.all(pages.map(read));
   assert.equal(remote[0].revision,remote[1].revision);assert.ok(remote[0].revision>previous);assert.deepEqual(remote[0].world,remote[1].world);
   assert.deepEqual(cells.map(c=>remote[0].world.world[c.y][c.x]),expected.tiles);
   assert.deepEqual(remote[0].world.players.map(p=>p.inventory[7]||0),expected.held);
   finalRevision=remote[0].revision;
   assert.equal(await daddy.page.evaluate(()=>__secureTest.client.pending()),null);
   phase='render-sampling';const frames=await sample();
   const row={...step,revision:finalRevision,conserved:true,faultObserved,frames,pass:frames.every(m=>m.pass)};
   results.push(row);console.log('BROWSER ENDURANCE '+engineName+' cycle '+step.cycle+'/'+cycles+' '+step.mode+' revision='+finalRevision+' p95='+frames.map(x=>x.p95FrameMs).join('/')+' '+(row.pass?'PASS':'FRAME FAIL'));report('running');
   assert.ok(row.pass,'rendering window missed 30fps p95 target');
   // Keep a real wall-clock minimum even when the runner is fast.
   await wait(Math.max(0,Math.ceil(minMs/cycles-(performance.now()-cycleStart))));
   assert.deepEqual(crashes,[]);assert.deepEqual(errors,[]);assert.deepEqual(forbidden,[]);
  }
  assert.ok(performance.now()-start>=minMs,'insufficient duration');
  assert.equal(results.length,cycles);
  for(const mode of MODES)assert.equal(results.filter(r=>r.mode===mode).length,cycles/MODES.length);
  assert.ok(results.filter(r=>r.mode!=='normal').every(r=>r.faultObserved),'fault coverage missing');
  // The initial fixture remains accessible after the entire run.
  const first=await daddy.page.evaluate(rev=>__secureTest.client.previewVersion(rev),initialRevision);
  assert.deepEqual(cells.map(c=>first.world[c.y][c.x]),[0,0]);assert.deepEqual(first.players.map(p=>p.inventory[7]||0),[20,20]);
  assert.deepEqual(errors,[]);assert.deepEqual(forbidden,[]);assert.deepEqual(crashes,[]);
  assert.ok(results.every(r=>r.pass),'one or more rendering windows missed 30fps p95 target');
  report('pass');console.log('BROWSER ENDURANCE PASS '+engineName+' '+cycles+' cycles '+Math.round(performance.now()-start)+'ms');
 }catch(e){captureNative('failure');report('failed',String(e.message).slice(0,400));throw e;}
}
module.exports={runBrowserEndurance,planFor,assessFrame,enduranceProfile};
