/* Real browser engine + secure candidate + real local services. No production URLs. */
'use strict';
const {chromium,webkit}=require('../../prime/node_modules/playwright');
const {runBrowserEndurance}=require('./secure-world-browser-endurance.cjs');
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),api=new URL(process.env.API_URL||'http://127.0.0.1:54321'),key=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY;
if(api.protocol!=='http:'||!['127.0.0.1','localhost'].includes(api.hostname)||!key)throw Error('Local test endpoint required');
const sdk=process.env.JW_SDK_TEST==='1',entry=process.env.JW_ENTRY_TEST==='1',endurance=process.env.JW_BROWSER_ENDURANCE==='1';
const staticImport=process.env.JW_STATIC_IMPORT==='1';
if(staticImport&&(!endurance||!sdk||entry))throw Error('Static import comparison requires SDK endurance harness');
const engineName=process.env.JW_BROWSER_ENGINE||'chromium';if(!['chromium','webkit'].includes(engineName)||endurance&&(!sdk||entry))throw Error('Invalid endurance engine/SDK mode');
const engine=engineName==='webkit'?webkit:chromium;
const {renderSharedPage}=require('../../scripts/build-secure-world.cjs');
const sdkFile=process.env.JW_SDK_FILE;
if(sdk&&(!sdkFile||!fs.existsSync(sdkFile)))throw Error('Pinned SDK bundle required');
const original=fs.readFileSync(path.join(root,'block-world.html'),'utf8');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const hq=entry?require('../../scripts/stage-hq21.cjs').stage({launcher:read('hq21.html'),script:read('hq21.js'),classic:read('index.html'),world:read('world.html'),worker:read('sw.js')}):{};
// Remove all production initialization, legacy network scripts, role picker and service worker scripts.
// Keep the real game markup/styles and load only the candidate game engines.
const harness=original.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('</body>',[
 '<script>window.JWSecureOnly=true;</script>',
 ...(sdk?['<section id="secure-recovery-root" style="position:fixed;bottom:8px;right:8px;z-index:999;background:#10243b;color:white;max-width:340px;padding:8px"></section>']:[]),
 ...(sdk?['<script src="/secure-sdk.js"></script>']:[]),
 '<script src="/block-world-art-engine.js"></script>',
 '<script src="/block-world-construction.js"></script>',
 '<script src="/block-world-engine.js"></script>',
 '<script src="/block-world-coop.js"></script>',
 '<script src="/block-world-ui.js"></script>',
 ...(staticImport?['<script type="module">import {createSecureBrowserGame} from "/src/secure-browser-game.mjs";window.__jwStaticFactory=createSecureBrowserGame;console.debug("JW_BOOTSTRAP:static-module-ready");</script>']:[]),
 '</body>'].join('\n'));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 const publicFile=pathname==='/'?'index.html':pathname.slice(1);
 if(entry&&Object.hasOwn(hq,publicFile)){res.writeHead(200,{'Content-Type':types[path.extname(publicFile)]||'application/octet-stream'});return res.end(hq[publicFile]);}
 if(pathname==='/secure-world-config.js'&&entry){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end('window.JW_FAMILY_CLOUD='+JSON.stringify({url:api.origin,publishableKey:key}));}
 if(pathname==='/jozefworld-shared.html'&&entry){res.writeHead(200,{'Content-Type':'text/html'});return res.end(renderSharedPage(original));}
 if(pathname==='/vendor/jw-supabase-2.118.0.js'&&entry){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(fs.readFileSync(sdkFile));}
 if(pathname==='/secure-sdk.js'&&sdk){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end(fs.readFileSync(sdkFile));}
 if(pathname==='/secure-test.html'){res.writeHead(200,{'Content-Type':'text/html'});return res.end(harness);}
 const file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
 fs.readFile(file,(err,data)=>{res.writeHead(err?404:200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(err?'not found':data);});
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await engine.launch();const errors=[],forbidden=[],crashes=[];
 let closingBrowser=false;
 browser.on('disconnected',()=>{if(!closingBrowser){crashes.push('unexpected browser disconnect');console.error('Unexpected browser disconnect: '+engineName);}});
 try{
  async function bootstrap(page,token){
   if(entry){try{await page.waitForFunction(()=>window.JWSharedGame&&['host','guest'].includes(JWSharedGame.session.status().mode),null,{timeout:45000});}catch(error){console.error('Entry diagnostics:',JSON.stringify(await page.evaluate(()=>({gate:document.querySelector('#jw-shared-gate-status')?.textContent,cloud:document.querySelector('#bw-cloud-status')?.textContent,sdk:!!window.supabase?.createClient,config:!!window.JW_FAMILY_CLOUD,engine:!!window.BlockWorld2D,coop:!!window.BlockWorldCoop,session:window.JWSharedGame?.session.status(),invite:document.querySelector('#jw-shared-gate')?.dataset.invitation,stage:document.querySelector('#jw-shared-gate')?.dataset.failureStage,code:document.querySelector('#jw-shared-gate')?.dataset.failureCode}))),errors);throw error;}return page.evaluate(async()=>{await JWSharedGame.stopLifecycle();window.__secureTest=JWSharedGame;return {mode:JWSharedGame.session.status().mode,identity:{player:JWSharedGame.session.status().player}};});}
   return page.evaluate(async({url,key,token,sdk,staticImport})=>{
    if(sdk){console.debug('JW_BOOTSTRAP:import-start');const createSecureBrowserGame=staticImport?window.__jwStaticFactory:(await import('/src/secure-browser-game.mjs')).createSecureBrowserGame;if(typeof createSecureBrowserGame!=='function')throw Error('Secure browser factory unavailable');console.debug('JW_BOOTSTRAP:import-complete');const instance=createSecureBrowserGame({createClient:window.supabase?.createClient,url,publishableKey:key,game:window.BlockWorld2D,coop:window.BlockWorldCoop,storage:localStorage,namespace:'jw-sdk-test',recoveryRoot:document.getElementById('secure-recovery-root'),intervalMs:1500,setPlayer:player=>localStorage.setItem('jw2d-family-role-v4',player),installRelay:relay=>{window.BlockWorldRelay=relay;},onStatus:state=>{document.getElementById('bw-cloud-status').textContent=state.mode+': '+state.detail;}});window.__secureTest=instance;console.debug('JW_BOOTSTRAP:instance-created');const state=await instance.session.start({invitation:token});console.debug('JW_BOOTSTRAP:session-start-complete');return state;}
    const [{createLocalProtocolClient},{createSecureWorldClient},{createSecureGameSession}]=await Promise.all([
     import('/tests/integration/local-protocol-client.mjs'),import('/src/secure-world-client.mjs'),import('/src/secure-game-session.mjs')]);
    const db=createLocalProtocolClient({url,key}),client=createSecureWorldClient({db,storage:localStorage,namespace:'jw-browser-test'});
    const session=createSecureGameSession({client,game:window.BlockWorld2D,coop:window.BlockWorldCoop,
     setPlayer:player=>localStorage.setItem('jw2d-family-role-v4',player),installRelay:relay=>{window.BlockWorldRelay=relay;},
     onStatus:state=>{document.getElementById('bw-cloud-status').textContent=state.mode+': '+state.detail;}});
    window.__secureTest={client,session};return session.start({invitation:token});
   },{url:api.origin,key,token,sdk,staticImport});
  }
  async function device(token,role){
   const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1,serviceWorkers:'block'});
   const page=await context.newPage();
   // Do not intercept the initial local document navigation: keep the real URL fragment intact.
   await page.route(u=>u.origin!==origin&&u.origin!==api.origin||/peerjs|block-world-cloud\.js|family-cloud-config|block_world_open/.test(u.pathname),route=>{const u=new URL(route.request().url());if(/peerjs|block-world-cloud\.js|family-cloud-config|block_world_open/.test(u.pathname))forbidden.push(u.pathname);return route.abort();});
   page.on('pageerror',e=>errors.push(e.message));
   page.on('crash',()=>{crashes.push(role);console.error('Renderer crashed: '+engineName+' '+role);});
   if(entry){page.on('console',m=>{if(m.type()==='warn'||m.type()==='error')console.log('Entry console:',m.text().replace(/[a-f0-9]{64}/gi,'[redacted]').slice(0,220));});page.on('response',res=>{if(res.status()>=400){const u=new URL(res.url());console.log('Entry HTTP failure:',res.status(),u.pathname);}});}
   if(entry)await page.addInitScript(()=>{if(!localStorage.getItem('jozefs-world-block-v4'))localStorage.setItem('jozefs-world-block-v4','legacy sentinel');});
   await page.goto(origin+(entry?'/jozefworld-shared.html#join='+token:'/secure-test.html'),{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>!!window.BlockWorld2D&&!!window.BlockWorldCoop);
   const state=await bootstrap(page,token);
   if(entry){assert.equal(await page.locator('#jw-shared-gate').getAttribute('data-invitation'),'present');assert.equal(new URL(page.url()).hash,'');assert.equal(await page.evaluate(()=>localStorage.getItem('jozefs-world-block-v4')),'legacy sentinel');}
   assert.equal(state.identity.player,role);return {page,context,state};
  }
  if(entry){
   const outsider=await browser.newContext({serviceWorkers:'block'}),page=await outsider.newPage();let signups=0;
   await page.route('**/*',route=>{const u=new URL(route.request().url());if(u.pathname==='/auth/v1/signup')signups++;return u.origin===origin||u.origin===api.origin?route.continue():route.abort();});
   await page.goto(origin+'/',{waitUntil:'domcontentloaded'});await page.locator('[data-category="world"]').click();await page.waitForSelector('#world:visible');await page.locator('[data-route="shared"]').click();await page.waitForURL('**/jozefworld-shared.html');await page.waitForFunction(()=>document.querySelector('#jw-shared-gate-status')?.textContent.includes('private invitation link'),null,{timeout:20000});
   assert.equal(signups,0);assert.equal(await page.locator('#jw-shared-gate').isVisible(),true);
   await outsider.close();console.log('Unenrolled production entrypoint stays locked without creating anonymous users PASS');
  }
  const daddy=await device(staticImport?'91'.repeat(32):(endurance?(engineName==='webkit'?'6':'4'):entry?'7':sdk?'e':'c').repeat(64),'Daddy');assert.equal(daddy.state.mode,'host');
  const jozef=await device(staticImport?'92'.repeat(32):(endurance?(engineName==='webkit'?'0':'5'):entry?'8':sdk?'f':'d').repeat(64),'Jozef');assert.equal(jozef.state.mode,'guest');
  await Promise.all([daddy.page.waitForFunction(()=>BlockWorld2D.connected(),null,{timeout:45000}),jozef.page.waitForFunction(()=>BlockWorld2D.connected(),null,{timeout:45000})]);
  if(endurance){await runBrowserEndurance({engineName,importMode:staticImport?'static':'dynamic',daddy,jozef,bootstrap,errors,forbidden,crashes});await daddy.page.evaluate(()=>__secureTest.session.stop());await daddy.context.close();await jozef.context.close();return;}
  // The legacy host control must not override an enrolled guest role or start a public peer.
  await jozef.page.evaluate(()=>BlockWorldCoop.host());
  assert.equal(await jozef.page.evaluate(()=>BlockWorldCoop.role()),'guest');
  const pick=async(page,player)=>page.evaluate(index=>{
   const w=BlockWorld2D.getWorld(),p=w.players[index],cx=Math.floor(p.x/40),cy=Math.floor(p.y/40);
   for(const dy of [-1,-2,0,1])for(const dx of [2,-2,3,-3,1,-1]){
    const x=cx+dx,y=cy+dy;if(w.world[y]?.[x]!==0)continue;
    if(w.players.some(q=>x*40<q.x+30&&x*40+40>q.x&&y*40<q.y+45&&y*40+40>q.y))continue;
    return {x,y};
   }
   throw Error('No reachable empty test cell');
  },player);
  const a=await pick(daddy.page,0);
  await daddy.page.evaluate(a=>BlockWorld2D.action(0,'place',a,7),a);
  await daddy.page.waitForFunction(a=>BlockWorld2D.getWorld().world[a.y][a.x]===7,a,{timeout:15000});
  await jozef.page.waitForFunction(a=>BlockWorld2D.getWorld().world[a.y][a.x]===7,a,{timeout:15000});
  const b=await pick(jozef.page,1);
  await jozef.page.evaluate(b=>BlockWorld2D.requestAction('place',b,4),b);
  await daddy.page.waitForFunction(b=>BlockWorld2D.getWorld().world[b.y][b.x]===4,b,{timeout:15000});
  await jozef.page.waitForFunction(b=>BlockWorld2D.getWorld().world[b.y][b.x]===4,b,{timeout:15000});
  assert.equal(await daddy.page.evaluate(()=>__secureTest.session.tick()),'host');
  // Force a server-committed save with a lost response and a later local edit.
  // The browser must recover both from storage after a reload.
  let later=a;
  if(!sdk){
  let committed,allowAbort;
  const commitObserved=new Promise(resolve=>{committed=resolve;});
  const abortGate=new Promise(resolve=>{allowAbort=resolve;});
  const saveRoute='**/rest/v1/rpc/jw_v2_save';
  const intercept=async route=>{
   const response=await route.fetch();committed(response.ok());await abortGate;await route.abort('failed');
  };
  await daddy.page.route(saveRoute,intercept,{times:1});
  const saving=daddy.page.evaluate(()=>__secureTest.session.tick());
  const ok=await Promise.race([commitObserved,new Promise((_,reject)=>setTimeout(()=>reject(Error('Save interception timeout')),15000))]);
  assert.equal(ok,true,'first save reached server');
  later=await pick(daddy.page,0);
  await daddy.page.evaluate(p=>BlockWorld2D.action(0,'place',p,8),later);
  await daddy.page.waitForFunction(p=>__secureTest.client.draft()?.world.world[p.y][p.x]===8,later,{timeout:15000});
  allowAbort();assert.equal(await saving,'held');
  assert.equal(await daddy.page.evaluate(()=>__secureTest.client.hasRecovery()),true);
  await daddy.page.reload({waitUntil:'domcontentloaded'});
  await daddy.page.waitForFunction(()=>!!window.BlockWorld2D&&!!window.BlockWorldCoop);
  const resumed=await bootstrap(daddy.page,null);assert.equal(resumed.mode,'host');
  await daddy.page.waitForFunction(p=>BlockWorld2D.getWorld().world[p.y][p.x]===8,later,{timeout:15000});
  await jozef.page.waitForFunction(p=>BlockWorld2D.getWorld().world[p.y][p.x]===8,later,{timeout:45000});
  assert.equal(await daddy.page.evaluate(()=>__secureTest.client.hasRecovery()),false);
  console.log('Actual browser lost-response, subsequent edit and reload recovery PASS');
  }else{
   // Official SDK persists the enrolled session across hard reload without the invitation.
   await daddy.page.reload({waitUntil:'domcontentloaded'});
   await daddy.page.waitForFunction(()=>!!window.BlockWorld2D&&!!window.BlockWorldCoop);
   const resumed=await bootstrap(daddy.page,null);assert.equal(resumed.identity.player,'Daddy');assert.equal(resumed.mode,'host');
   await daddy.page.waitForFunction(a=>BlockWorld2D.getWorld().world[a.y][a.x]===7,a,{timeout:15000});
   await daddy.page.waitForFunction(b=>BlockWorld2D.getWorld().world[b.y][b.x]===4,b,{timeout:15000});
   console.log((entry?'Production entrypoint':'Official SDK')+' persisted authentication and shared-world reload PASS');
  }
  if(entry){
   // Synthetic fixture establishes a known camp site. Transfers and production
   // then use the actual guest request / host simulation path.
   await daddy.page.evaluate(()=>{
    const g=BlockWorld2D,w=g.getWorld(),site={id:'cabin',x:151,y:39,seed:w.adventureSeed,realm:w.realmIndex};
    for(let x=145;x<166;x++){w.surface[x]=40;for(let y=30;y<40;y++)w.world[y][x]=0;w.world[40][x]=2;}
    for(const cell of JWConstruction.plan(site,w.w,w.h))w.world[cell.y][cell.x]=cell.id;
    w.world[38][154]=51;w.constructionProject=site;w.settlement=null;w.creative=false;
    w.players[0].x=152*40;w.players[0].y=39*40-46;w.players[0].inventory={7:4,59:3};
    w.players[1].x=156*40;w.players[1].y=39*40-46;w.players[1].inventory={4:4};
    if(!g.useWorld(w))throw Error('Synthetic camp fixture failed');
    BlockWorldCoop.relayOnline();
   });
   try{await jozef.page.waitForFunction(()=>BlockWorld2D.connected()&&BlockWorld2D.getConstruction()?.complete,null,{timeout:20000});}catch(error){
    const peers=await Promise.allSettled([daddy.page,jozef.page].map(page=>page.evaluate(()=>({handshake:BlockWorldCoop.handshakeDiagnostics(),constructionComplete:BlockWorld2D.getConstruction()?.complete??false,session:window.__secureTest?.session?.status?.()??null}))));
    console.error('Synthetic camp refresh failure:',JSON.stringify(peers.map(p=>p.status==='fulfilled'?p.value:{unavailable:true})));throw error;
   }
   await jozef.page.evaluate(()=>BlockWorld2D.requestConstruction('found'));
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.workshop,null,{timeout:20000});
   await daddy.page.evaluate(()=>{for(const [id,n] of [[7,4],[59,3]])if(!BlockWorld2D.depotTransfer(0,id,'deposit',n))throw Error('Camp funding failed');});
   await jozef.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.stock[7]===4,null,{timeout:20000});
   await jozef.page.waitForTimeout(250);
   // Exercise a real bulk guest request through the existing host-authoritative protocol.
   await jozef.page.evaluate(()=>BlockWorld2D.requestDepot(4,'deposit',4));
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.stock[4]===4);
   assert.equal(await daddy.page.evaluate(()=>BlockWorld2D.getWorld().players[1].inventory[4]),0);
   await jozef.page.waitForTimeout(250);
   await jozef.page.evaluate(()=>BlockWorld2D.requestCampWork('recruit'));
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.worker===true);
   await jozef.page.waitForTimeout(250);
   await jozef.page.evaluate(()=>BlockWorld2D.requestCampWork('saw',2));
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.order?.kind==='saw');
   assert.equal(await daddy.page.evaluate(()=>__secureTest.session.tick()),'host');
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.completed===2,null,{timeout:60000});
   await jozef.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.stock[7]===16,null,{timeout:20000});
   await jozef.page.evaluate(()=>BlockWorld2D.requestDepot(7,'withdraw',5));
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.stock[7]===11);
   assert.equal(await daddy.page.evaluate(()=>BlockWorld2D.getWorld().players[1].inventory[7]),5);
   assert.equal(await daddy.page.evaluate(()=>__secureTest.session.tick()),'host');
   const reward=await daddy.page.evaluate(()=>__secureTest.client.progress());assert.ok(reward.completed['block:build:cabin']);assert.equal(reward.completed['block:build:cabin'].stars,5);await jozef.page.evaluate(()=>__secureTest.session.tick());assert.equal(await jozef.page.locator('#jw-family-progress [role=status]').textContent(),reward.stars+' stars · '+reward.xp+' shared XP');assert.ok((await daddy.page.locator('#jw-family-progress').textContent()).includes('Forest Cabin'));console.log('Canonical family achievement ledger matches on both devices PASS');
   console.log('Actual shared entrypoint guest depot, workshop recruitment, timed order and withdrawal PASS');
   // Advance the synthetic fixture to village tier for the independent guest
   // garden test. Actual upgrade accounting is separately covered by engine tests.
   await daddy.page.evaluate(()=>{
    const g=BlockWorld2D,w=g.getWorld(),s=w.settlement,p=s.site;
    s.economy={...s.economy,completed:3,tier:2};s.stock={...s.stock,7:17,19:2,59:4,4:2};
    w.world[p.y-1][p.x]=5;w.world[p.y-1][p.x-1]=50;
    if(!g.useWorld(w))throw Error('Village garden fixture failed');BlockWorldCoop.relayOnline();
   });
   await jozef.page.waitForFunction(()=>BlockWorld2D.connected()&&BlockWorld2D.getSettlement()?.economy.tier===2&&BlockWorld2D.getSettlement()?.garden,null,{timeout:20000});
   assert.equal(await daddy.page.evaluate(()=>BlockWorld2D.connected()),true,'guest readiness must imply host readiness after fixture');
   await jozef.page.evaluate(()=>BlockWorld2D.requestCampWork('recruit-gardener'));
   try{await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.gardener?.enabled===true,null,{timeout:20000});}catch(error){
    const snapshot=page=>page.evaluate(()=>{const g=BlockWorld2D,s=g.getSettlement(),p=g.getState().players[1];return {connected:g.connected(),role:BlockWorldCoop.role(),tier:s?.economy?.tier,garden:s?.garden,available:s?.available,stock:s?.stock,gardener:s?.economy?.gardener,guestPosition:{x:p.x,y:p.y},site:s?.site};});
    console.error('Synthetic gardener failure state:',JSON.stringify({host:await snapshot(daddy.page),guest:await snapshot(jozef.page)}));throw error;
   }
   await jozef.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.gardener?.enabled===true,null,{timeout:20000});
   await jozef.page.waitForTimeout(250);
   await jozef.page.evaluate(()=>BlockWorld2D.requestCampWork('saw'));
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.order?.kind==='saw');
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.gardener?.harvested>=1,null,{timeout:30000});
   await jozef.page.evaluate(()=>BlockWorld2D.requestCampWork('garden-off'));
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.gardener?.enabled===false);
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.completed===4,null,{timeout:30000});
   await jozef.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.gardener?.enabled===false&&BlockWorld2D.getSettlement()?.stock[7]===19,null,{timeout:20000});
   assert.equal(await daddy.page.evaluate(()=>BlockWorld2D.getSettlement().stock[59]),1);
   assert.equal(await daddy.page.evaluate(()=>__secureTest.session.tick()),'host');
   console.log('Actual guest recruitment, concurrent gardener and carpenter production, and pause PASS');
   // Keep the original economic outcome after paying the new recruitment costs.
   const timber=await daddy.page.evaluate(()=>{const g=BlockWorld2D,w=g.getWorld(),s=w.settlement,p=s.site;
    s.stock={...s.stock,7:s.stock[7]+8,19:(s.stock[19]??0)+4,59:s.stock[59]+4};
    for(let x=p.x-5;x<=p.x+1;x++){w.world[p.y][x]=7;w.world[p.y-1][x]=0;}
    w.world[p.y-1][p.x+2]=50;w.world[p.y-1][p.x-4]=4;
    w.players[1].x=(p.x-3)*40;w.players[1].y=(p.y-1)*40;
    if(!g.useWorld(w))throw Error('Timber route fixture failed');BlockWorldCoop.relayOnline();return {x:p.x-4,y:p.y-1};});
   await jozef.page.waitForFunction(t=>BlockWorld2D.connected()&&BlockWorld2D.getWorld().world[t.y][t.x]===4,timber);
   assert.equal(await daddy.page.evaluate(()=>BlockWorld2D.connected()),true,'guest readiness must imply host readiness after timber fixture');
   await jozef.page.evaluate(()=>BlockWorld2D.requestCampWork('recruit-logger'));
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.logger?.enabled===true);
   await jozef.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.logger?.enabled===true);
   await jozef.page.waitForTimeout(250);
   await jozef.page.evaluate(t=>BlockWorld2D.requestLoggerMark(t),timber);
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.logger?.target!==null&&!!BlockWorld2D.getSettlement()?.economy.logger?.target);
   await daddy.page.waitForFunction(t=>BlockWorld2D.getWorld().world[t.y][t.x]===0&&BlockWorld2D.getSettlement()?.economy.logger?.cargo===1,timber,{timeout:30000});
   await jozef.page.waitForFunction(t=>BlockWorld2D.getWorld().world[t.y][t.x]===0,timber);
   await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.logger?.delivered===1,null,{timeout:30000});
   await jozef.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.logger?.delivered===1);
   assert.equal(await daddy.page.evaluate(()=>__secureTest.session.tick()),'host');
   console.log('Guest designated timber, actual shared terrain removal, carry and depot delivery PASS');
   // A prepared flat terrain fixture makes the stadium placement reproducible.
   // The actual guest plan request, physical completion checks, UI match commands,
   // durable session save, private relay and canonical awards are exercised.
   await daddy.page.evaluate(()=>{
    const g=BlockWorld2D,w=g.getWorld();
    for(let x=195;x<249;x++){w.surface[x]=40;for(let y=30;y<40;y++)w.world[y][x]=0;w.world[40][x]=2;}
    w.players[0].x=207*40;w.players[0].y=39*40-46;w.players[1].x=209*40;w.players[1].y=39*40-46;
    if(!g.useWorld(w))throw Error('Stadium site fixture failed');BlockWorldCoop.relayOnline();
   });
   await jozef.page.waitForFunction(()=>BlockWorld2D.connected()&&BlockWorld2D.getState().players[1].x>200*40,null,{timeout:20000});
   await jozef.page.evaluate(()=>BlockWorld2D.requestConstruction('stadium'));
   await daddy.page.waitForFunction(()=>BlockWorld2D.getStadium()?.project.id==='stadium',null,{timeout:20000});
   assert.equal(await daddy.page.evaluate(()=>BlockWorld2D.getFootball().ready),false);
   assert.equal(await daddy.page.evaluate(()=>BlockWorld2D.footballAction(0,'start',0,0)),false);
   // Fill the marked 32-block structure as a fixture; player construction and
   // material accounting are separately tested by the actual engine suites.
   await daddy.page.evaluate(()=>{
    const g=BlockWorld2D,w=g.getWorld(),p=w.settlement.stadium;
    for(const cell of JWConstruction.plan(p,w.w,w.h))w.world[cell.y][cell.x]=cell.id;
    w.players[0].x=(p.x+6)*40;w.players[0].y=p.y*40-46;
    w.players[1].x=(p.x+11)*40;w.players[1].y=p.y*40-46;
    if(!g.useWorld(w))throw Error('Built stadium fixture failed');BlockWorldCoop.relayOnline();
   });
   await daddy.page.waitForFunction(()=>BlockWorld2D.getFootball().ready,null,{timeout:20000});
   await jozef.page.waitForFunction(()=>BlockWorld2D.getFootball().ready,null,{timeout:20000});
   const originalWorldUrl=daddy.page.url();
   await daddy.page.evaluate(()=>document.getElementById('jw-shared-football').click());
   await daddy.page.waitForSelector('#bw-football-panel:visible');
   assert.equal(daddy.page.url(),originalWorldUrl,'Village Cup shortcut stays in authoritative world');
   await daddy.page.locator('#bw-football-close').click();
   await daddy.page.locator('#jw-enter-sports').click();
   await jozef.page.locator('#jw-enter-sports').click();
   await jozef.page.locator('#bw-football-start').click();
   for(let round=0;round<10;round++){
    for(const d of [daddy,jozef])await d.page.waitForFunction(r=>{const m=BlockWorld2D.getFootball();return m.sequence===1&&m.round===r&&m.ready;},round,{timeout:20000});
    await daddy.page.locator('#bw-football-lane-0').click();
    await daddy.page.waitForFunction(()=>BlockWorld2D.getFootball().chosen[0]);
    await jozef.page.locator('#bw-football-lane-'+(round%2===0?1:0)).click();
    try{await daddy.page.waitForFunction(r=>BlockWorld2D.getFootball().round===r+1,round,{timeout:20000});}catch(error){console.error('Football round diagnostics',JSON.stringify({round,host:await daddy.page.evaluate(()=>BlockWorld2D.getFootball()),guest:await jozef.page.evaluate(()=>BlockWorld2D.getFootball())}));throw error;}
   }
   await jozef.page.waitForFunction(()=>BlockWorld2D.getFootball().round===10,null,{timeout:20000});
   assert.deepEqual(await daddy.page.evaluate(()=>BlockWorld2D.getFootball().score),[5,0]);
   assert.deepEqual(await jozef.page.evaluate(()=>BlockWorld2D.getFootball().score),[5,0]);
   await daddy.page.locator('#bw-football-close').click();await jozef.page.locator('#bw-football-close').click();
   assert.equal(await daddy.page.evaluate(()=>__secureTest.session.tick()),'host');
   const cup=await daddy.page.evaluate(()=>__secureTest.client.progress());
   assert.equal(cup.completed['block:build:stadium'].stars,5);assert.equal(cup.completed['football:village-cup:first'].stars,5);
   await jozef.page.evaluate(()=>__secureTest.session.tick());
   assert.ok((await jozef.page.locator('#jw-family-progress').textContent()).includes('Village Cup'));
   console.log('Actual two-player football UI, physical pitch guard and saved canonical trophies PASS');
  }
  if(sdk){await jozef.page.evaluate(()=>__secureTest.startLifecycle());if(entry){await daddy.page.evaluate(()=>document.querySelector('#toolbar a[href="./"]').click());await daddy.page.waitForURL(u=>u.pathname==='/',{timeout:20000});await daddy.page.waitForSelector('#hq-primary-adventure:visible');}else await daddy.page.evaluate(()=>__secureTest.session.stop());await jozef.page.waitForFunction(()=>__secureTest.session.status().mode==='host',null,{timeout:20000});await jozef.page.evaluate(()=>__secureTest.stopLifecycle());console.log('Official SDK automatic lease polling and takeover PASS');}
  else {await daddy.page.evaluate(()=>__secureTest.session.stop());assert.equal(await jozef.page.evaluate(()=>__secureTest.session.tick()),'host');}
  if(entry){await daddy.page.locator('#hq-primary-adventure').click();await daddy.page.waitForURL('**/jozefworld-shared.html');const returned=await bootstrap(daddy.page,null);assert.equal(returned.mode,'guest');assert.equal(returned.identity.player,'Daddy');await daddy.page.waitForFunction(()=>BlockWorld2D.getSettlement()?.economy.completed===4&&BlockWorld2D.getSettlement()?.economy.gardener?.enabled===false,null,{timeout:20000});console.log('Save-before-travel, automatic lease handoff and real staged HQ direct private-world re-entry PASS');}
  const saved=await jozef.page.evaluate(async()=>await __secureTest.client.read());
  assert.equal(saved.world.world[a.y][a.x],7);assert.equal(saved.world.world[b.y][b.x],4);if(!sdk)assert.equal(saved.world.world[later.y][later.x],8);
  assert.equal(await jozef.page.evaluate(()=>__secureTest.session.status().mode),'host');
  if(entry){assert.equal(saved.world.settlement.economy.completed,4);assert.equal(saved.world.settlement.stock[7],19);assert.equal(saved.world.settlement.stock[59],1);assert.equal(saved.world.settlement.economy.gardener.harvested,1);assert.equal(saved.world.settlement.economy.gardener.enabled,false);assert.equal(saved.world.settlement.economy.logger.delivered,1);assert.equal(saved.world.settlement.economy.logger.cargo,0);assert.equal(saved.world.settlement.stock[4],1);assert.equal(saved.world.players[1].inventory[7],5);const dadProgress=await daddy.page.evaluate(()=>__secureTest.client.progress()),joProgress=await jozef.page.evaluate(()=>__secureTest.client.progress());assert.deepEqual(dadProgress,joProgress);assert.equal(dadProgress.completed['block:build:cabin'].stars,5);assert.equal(dadProgress.completed['football:village-cup:first'].stars,5);assert.equal(saved.world.settlement.football.first.length,10);assert.deepEqual(await daddy.page.evaluate(()=>BlockWorld2D.getFootball().score),[5,0]);console.log('Workshop, football transcript and canonical achievements survive ownership transfer PASS');}
  if(sdk){
   if(entry){await jozef.page.locator('#menu-toggle').click();await jozef.page.locator('#bw-cloud-panel > summary').click();}
   const recovery=jozef.page.locator('#jw-secure-recovery');await recovery.locator('summary').click();await recovery.getByRole('button',{name:'Refresh saved revisions'}).click();
   const revisions=recovery.getByRole('combobox'),older=recovery.getByRole('button',{name:'Older revisions'});
   // Retain the original revision-1 restore assertion, traversing actual cursor pages.
   for(let page=0;;page++){
    await revisions.waitFor({state:'visible'});await jozef.page.waitForFunction(()=>!document.querySelector('#jw-secure-recovery select').disabled);
    if(await revisions.locator('option[value="1"]').count())break;
    assert.ok(page<Math.ceil((saved.revision+2)/20),'history pagination exceeded available revision range');assert.equal(await older.isEnabled(),true,'revision 1 must remain accessible through history');
    const first=await revisions.locator('option').first().getAttribute('value');await older.click();
    await jozef.page.waitForFunction(previous=>{const s=document.querySelector('#jw-secure-recovery select');return !s.disabled&&s.options.length&&s.options[0].value!==previous;},first);
   }
   await revisions.selectOption('1');
   await recovery.getByRole('button',{name:'Restore selected revision'}).waitFor({state:'visible'});
   const confirm=jozef.page.waitForEvent('dialog');const click=recovery.getByRole('button',{name:'Restore selected revision'}).click();const dialog=await confirm;await dialog.accept();await click;
   await jozef.page.waitForFunction(()=>document.querySelector('#jw-secure-recovery [role=status]')?.textContent.includes('Restored as new revision'),null,{timeout:20000});
   const restored=await jozef.page.evaluate(async()=>({current:await __secureTest.client.read(),later:await __secureTest.client.previewVersion(2)}));
   assert.ok(restored.current.revision>saved.revision);assert.equal(restored.later.world[a.y][a.x],7);assert.equal(restored.later.world[b.y][b.x],4);
   console.log('Official SDK player-facing historical restore preserves later revision PASS');
  }
  await jozef.page.evaluate(()=>__secureTest.session.stop());
  if(entry){assert.equal(await jozef.page.evaluate(()=>localStorage.getItem('jozefs-world-block-v4')),'legacy sentinel');console.log('Actual production entrypoint: fresh world, no legacy save mutation and fragment cleared PASS');}
  assert.deepEqual(forbidden,[],'legacy network must not be requested');assert.deepEqual(errors,[],'browser exceptions');
  console.log((sdk?'Official SDK':'Local protocol')+' secure real-engine two-browser test: enrollment, chunked world, both players build, durable save, graceful host handoff PASS');
  await daddy.context.close();await jozef.context.close();
 }finally{closingBrowser=true;await browser.close();await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1});
