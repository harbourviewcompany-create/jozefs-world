#!/usr/bin/env node
/* Dependency-free smoke tests for the actual static Block World HTML. */
'use strict';
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'..','block-world.html'),'utf8');
const js=fs.readFileSync(require('node:path').join(__dirname,'..','block-world-engine.js'),'utf8');
const art=fs.readFileSync(require('node:path').join(__dirname,'..','block-world-art-engine.js'),'utf8');
const mobileUi=fs.readFileSync(require('node:path').join(__dirname,'..','block-world-ui.js'),'utf8');
assert.match(html,/src="\.\/block-world-engine\.js(?:\?v=[A-Za-z0-9._-]+)?"/,'HTML loads the extracted gameplay module');
assert.match(html,/src="\.\/block-world-coop\.js(?:\?v=[A-Za-z0-9._-]+)?"/,'HTML loads the real co-op runtime');
assert.ok(js,'Block World script must exist');
new vm.Script(js,{filename:'block-world.html'});
new vm.Script(art,{filename:'block-world-art.js'});
new vm.Script(mobileUi,{filename:'block-world-ui.js'});
async function verifySecureRelayReadiness(source,check){
 const messages=[];let clock=1000,applied=0,restores=0;
 function peer(name,secure=true){
  const el={classList:{toggle(){},add(){},remove(){}},style:{},addEventListener(){}};
  const game={role(){},getWorld(){return {w:180,h:72,world:Array.from({length:72},()=>Array(180).fill(0)),surface:Array(180).fill(40),players:[0,1].map(()=>({x:40,y:40,health:10,facing:1,inventory:{}})),realmIndex:0}},useWorld(){restores++;return true},campWork(){applied++;return true},depotTransfer(){return true},setStatus(){}};
  const window={JWSecureOnly:secure,BlockWorld2D:game,BlockWorldRelay:{connected:()=>true,send:m=>{messages.push({from:name,m});return Promise.resolve(true);}},addEventListener(){}};
  const storage={getItem:()=>name,setItem(){},removeItem(){}},document={getElementById:()=>el,addEventListener(){}};
  let tick;new Function('window','document','localStorage','sessionStorage','location','performance','setInterval','clearInterval','setTimeout','clearTimeout',source)(window,document,storage,storage,{hash:''},{now:()=>clock},fn=>{tick=fn;return 1;},()=>{},()=>1,()=>{});
  return {game,coop:window.BlockWorldCoop,tick:()=>tick()};
 }
 function take(from,type){const index=messages.findIndex(x=>x.from===from&&x.m.t===type);check(index>=0,'expected '+from+' '+type);return messages.splice(index,1)[0].m;}
 const host=peer('Daddy'),guest=peer('Jozef');
 host.coop.automaticHost();guest.coop.automaticJoin();
 const world=take('Daddy','world');guest.coop.relayMessage(world);
 check(!guest.game.connected(),'guest cannot report ready before host acknowledgment');
 check(!host.game.connected(),'host still awaits guest readiness');
 guest.game.requestCampWork('recruit-gardener');
 check(!messages.some(x=>x.m.t==='camp-work'),'no command emitted during pending handshake');
 const ready=take('Jozef','ready');host.coop.relayMessage(ready);
 const ack=take('Daddy','ready-ack');
 check(host.game.connected()&&!guest.game.connected(),'host ready but guest awaiting confirmation');
 guest.coop.relayMessage({...ack,stamp:ack.stamp-1});
 check(!guest.game.connected(),'stale acknowledgement ignored');
 // Drop the real acknowledgement. The guest retries, and the host re-acknowledges.
 clock+=600;guest.tick();host.coop.relayMessage(take('Jozef','ready'));guest.coop.relayMessage(take('Daddy','ready-ack'));
 check(guest.game.connected()&&host.game.connected(),'lost acknowledgement recovered');
 guest.game.requestDepot(7,'withdraw',1);host.coop.relayMessage(take('Jozef','depot'));
 guest.game.requestCampWork('recruit-gardener');const recruitment=take('Jozef','camp-work');host.coop.relayMessage(recruitment);
 check(applied===1,'recruitment accepted immediately after unrelated depot action');
 host.coop.relayMessage(recruitment);check(applied===1,'duplicate recruitment rejected');
 guest.game.requestCampWork('saw');host.coop.relayMessage(take('Jozef','camp-work'));check(applied===2,'distinct workshop command accepted without shared cooldown');
 guest.game.requestCampWork('saw');host.coop.relayMessage(take('Jozef','camp-work'));check(applied===2,'same kind throttled');
 // The real secure transport returns a Promise; allow the acknowledged first
 // transfer's completion handler to settle before initiating a new snapshot.
 await new Promise(resolve=>setImmediate(resolve));
 check(!host.coop.handshakeDiagnostics().transferInFlight,'first transfer completed');
 host.coop.relayOnline();const next=take('Daddy','world');guest.coop.relayMessage(next);
 check(!guest.game.connected()&&!host.game.connected(),'resnapshot requires confirmation');
 guest.coop.relayMessage(ack);host.coop.relayMessage(ready);
 check(!guest.game.connected()&&!host.game.connected(),'old ready and ack cannot complete new handshake');
 guest.coop.relayMessage(world);check(restores===2,'old snapshot did not replace latest');
 host.coop.relayMessage(take('Jozef','ready'));guest.coop.relayMessage(take('Daddy','ready-ack'));
 check(guest.game.connected()&&host.game.connected(),'second snapshot handshake works');
 host.coop.relayMessage(recruitment);check(applied===2,'stale snapshot command rejected');
 guest.game.requestCampWork('recruit-gardener');host.coop.relayMessage(take('Jozef','camp-work'));check(applied===3,'post-resync command accepted without arbitrary wait');
 // Legacy path must keep its existing ready wire format.
 messages.length=0;const legacyHost=peer('Daddy',false),legacyGuest=peer('Jozef',false);
 legacyHost.coop.automaticHost();legacyGuest.coop.automaticJoin();legacyGuest.coop.relayMessage(take('Daddy','world'));
 check(legacyGuest.game.connected(),'legacy guest retains existing readiness');const legacyReady=take('Jozef','ready');check(legacyReady.stamp===undefined,'legacy ready unchanged');legacyHost.coop.relayMessage(legacyReady);check(legacyHost.game.connected(),'legacy host ready');
}
async function main(){
await verifySecureRelayReadiness(fs.readFileSync(require('node:path').join(__dirname,'..','block-world-coop.js'),'utf8'),assert.ok);
console.log('Secure relay confirmed readiness, retry and resnapshot regression PASS');
function verifyFootballRelay(source,settlementSource,check){
 const messages=[];let clock=1000;const settlementWindow={};new Function('window',settlementSource)(settlementWindow);
 const S=settlementWindow.JWSettlement;let settlement={stadium:{}},accepted=0;
 function peer(name){
  const el={classList:{toggle(){},add(){},remove(){}},style:{},addEventListener(){}};
  const game={role(){},getWorld(){return {w:180,h:72,world:Array.from({length:72},()=>Array(180).fill(0)),surface:Array(180).fill(40),players:[0,1].map(()=>({x:40,y:40,health:10,facing:1,inventory:{}})),realmIndex:0}},useWorld(){return true},setStatus(){},campWork(){return true},footballAction(player,kind,seq,round,choice){const result=kind==='start'?S.startFootball(settlement,seq):S.footballChoice(settlement,player,seq,round,choice);if(!result)return false;settlement=result;accepted++;return true;}};
  const window={JWSecureOnly:true,BlockWorld2D:game,BlockWorldRelay:{connected:()=>true,send:m=>{messages.push({from:name,m});return Promise.resolve(true);}},addEventListener(){}};
  const storage={getItem:()=>name,setItem(){},removeItem(){}},document={getElementById:()=>el,addEventListener(){}};
  new Function('window','document','localStorage','sessionStorage','location','performance','setInterval','clearInterval','setTimeout','clearTimeout',source)(window,document,storage,storage,{hash:''},{now:()=>clock},()=>1,()=>{},()=>1,()=>{});
  return {game,coop:window.BlockWorldCoop};
 }
 function take(from,type){const i=messages.findIndex(x=>x.from===from&&x.m.t===type);check(i>=0,'expected '+from+' '+type);return messages.splice(i,1)[0].m;}
 const host=peer('Daddy'),guest=peer('Jozef');host.coop.automaticHost();guest.coop.automaticJoin();guest.coop.relayMessage(take('Daddy','world'));host.coop.relayMessage(take('Jozef','ready'));guest.coop.relayMessage(take('Daddy','ready-ack'));
 // Inventory/workshop traffic immediately precedes kickoff.
 guest.game.requestCampWork('recruit-gardener');host.coop.relayMessage(take('Jozef','camp-work'));
 guest.game.requestFootball('start',0,0);host.coop.relayMessage(take('Jozef','football'));check(settlement.football?.sequence===1,'kickoff must not be dropped by unrelated cooldown');
 for(let round=0;round<10;round++){
  check(host.game.footballAction(0,'choice',1,round,0),'host choice '+round);
  clock+=50;guest.game.requestFootball('choice',1,round,round%2===0?1:0);
  const packet=take('Jozef','football');host.coop.relayMessage(packet);
  check(settlement.football.rounds.length===round+1,'rapid valid round '+round);
  const prev=accepted;host.coop.relayMessage(packet);check(accepted===prev,'duplicate round rejected');
 }
 check(accepted===21,'exactly 21 accepted mutations');check(JSON.stringify(S.footballScore(settlement.football.rounds))==='[5,0]','expected score');check(settlement.football.first.length===10,'complete first trophy transcript');
 const prev=accepted;host.coop.relayMessage({t:'football',kind:'choice',sequence:1,round:10,choice:0});host.coop.relayMessage({t:'football',kind:'choice',sequence:1,round:9,choice:99});check(accepted===prev,'finished and malformed actions rejected');
}
verifyFootballRelay(fs.readFileSync(require('node:path').join(__dirname,'..','block-world-coop.js'),'utf8'),fs.readFileSync(require('node:path').join(__dirname,'..','src','block-world-settlement.js'),'utf8'),assert.ok);
console.log('Rapid football relay, independent cooldown, exact score and duplicate rejection PASS');
assert.match(html,/block-world-art-engine\.js/,'live game loads compiled enhanced art');
assert.match(html,/block-world-ui\.js/,'live game loads functional HUD controls');
assert.match(html,/block-world-premium-forest\.css/,'live game loads final forest mobile styling');
function boot(storage=new Map()){
  const nodes=new Map(),events=new Map(),clock={now:0,frame:null};
  const context=new Proxy({},{
    get(_o,k){return (k==='createLinearGradient'||k==='createRadialGradient')?()=>({addColorStop(){}}):k==='measureText'?()=>({width:50}):()=>{};},
    set(){return true;}
  });
  function node(initial=''){
    let id=initial;
    const el={
      style:{},children:[],events:{},attrs:{},classList:{add(){},remove(){},toggle(){return false;}},
      hidden:false,textContent:'',innerHTML:'',width:0,height:0,files:[],
      addEventListener(t,fn){(this.events[t]??=[]).push(fn);},
      setAttribute(k,v){this.attrs[k]=v;},
      getAttribute(k){return this.attrs[k];},
      appendChild(v){this.children.push(v);return v;},insertBefore(v,ref){this.children.unshift(v);return v;},
      append(...v){this.children.push(...v);},
      replaceChildren(...v){this.children=v;},
      after(){},click(){},remove(){},
      getContext(){return context;},
      getBoundingClientRect(){return {left:0,top:0,width:390,height:844};},
      setPointerCapture(){}
    };
    Object.defineProperty(el,'id',{get(){return id;},set(v){id=v;nodes.set(v,el);}});
    if(initial)nodes.set(initial,el);
    return el;
  }
  const document={
    body:node('body'),head:node('head'),hidden:false,
    getElementById(id){return nodes.get(id)??node(id);},
    createElement(){return node();},
    addEventListener(t,fn){(events.get(t)||events.set(t,[]).get(t)).push(fn);}
  };
  const window={innerWidth:390,innerHeight:844,devicePixelRatio:2,addEventListener(t,fn){(events.get(t)||events.set(t,[]).get(t)).push(fn);}};
  const localStorage={
    getItem(k){return storage.get(k)??null;},
    setItem(k,v){storage.set(k,String(v));},
    removeItem(k){storage.delete(k);}
  };
  const addEventListener=(t,fn)=>(events.get(t)||events.set(t,[]).get(t)).push(fn);
  const hook=/scheduleFrame\(\);\s*\}\)\(\);\s*$/;
  assert.match(js,hook,'current engine startup hook must exist');
  const testScript=js.replace(hook,
    'window.__inspect={players,world:()=>world,surface:()=>surface,cameraZoom:()=>cameraZoom,camera:()=>({x:camX,y:camY}),quest:()=>({questStage,goals}),blueprint:buildBlueprint,undo:undoBlock,visitPortal:()=>{questStage=4;players.forEach(p=>{p.x=portalX*TILE;p.y=surface[portalX]*TILE-p.h;});activateTeamPortal();}};scheduleFrame();})();');
  const sandbox={
    window,document,localStorage,navigator:{getGamepads:()=>[]},structuredClone,crypto:require('node:crypto').webcrypto,
    location:{href:'http://localhost/block-world.html'},
    setInterval(){return 1;},clearInterval(){},
    performance:{now:()=>clock.now},
    requestAnimationFrame(fn){clock.frame=fn;},
    addEventListener,confirm:()=>false,
    setTimeout(){return 1;},clearTimeout(){},
    Blob:class Blob{constructor(parts){this.parts=parts;}},
    URL:{createObjectURL:()=>'/test',revokeObjectURL(){}},
    console:{warn(){}}
  };
  vm.runInNewContext(art,sandbox,{filename:'block-world-art.js',timeout:10000});
  vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','block-world-construction.js'),'utf8'),sandbox,{filename:'block-world-construction.js'});
  vm.runInNewContext(testScript,sandbox,{filename:'block-world.html',timeout:10000});
  document.getElementById('toolbar-extra').hidden=true;
  vm.runInNewContext(mobileUi,sandbox,{filename:'block-world-ui.js',timeout:10000});
  const advance=(count=1)=>{for(let i=0;i<count;i++){clock.now+=17;assert.ok(clock.frame);clock.frame(clock.now);}};
  const click=(id,type='click')=>{
    const el=document.getElementById(id);
    assert.ok(el.events[type]?.length,'Missing '+id+' '+type+' listener');
    for(const fn of el.events[type])fn({preventDefault(){},pointerId:1});
  };
  return{window,document,localStorage,storage,advance,click};
}
const first=boot();
first.advance(16);
const game=first.window.__inspect;
assert.ok(first.window.BlockWorldArt,'procedural art engine registered');
assert.ok(first.window.BlockWorldArt.tile(1),'grass texture generated');
assert.ok(first.window.BlockWorldArt.tile(18),'diamond ore texture generated');

const terrain=first.window.BlockWorldArt.terrain;
assert.equal(typeof terrain,'function','seamless terrain renderer exposed');
const grassX=70,grassY=game.surface()[grassX];
const sample1=terrain(game.world(),game.world()[grassY][grassX],grassX,grassY);
const sample2=terrain(game.world(),game.world()[grassY][grassX],grassX,grassY);
assert.equal(sample1,sample2,'adjacency-derived terrain atlases use cached canvas frames');
const otherTerrain=terrain(game.world(),3,grassX,grassY);assert.equal(sample1.canvas,otherTerrain.canvas,'different materials use one atlas');
const hud=first.document.getElementById('hotbar'),originalSlots=hud.children.slice();first.window.BlockWorld2D.setStatus('test');assert.equal(hud.children[0],originalSlots[0],'status refresh reuses hotbar canvases');
assert.ok(first.window.BlockWorldArt.renderStats().terrainAtlasSlots<=256);
assert.ok(first.window.BlockWorldArt.getQuality()==='cinematic','cinematic mode is the visual default');
first.click('bw-quality');
assert.equal(first.window.BlockWorldVisuals.graphics(),'cinematic','graphics menu selects cinematic');
first.click('bw-quality');
assert.equal(first.window.BlockWorldVisuals.graphics(),'balanced','graphics menu selects balanced');
assert.equal(first.window.BlockWorld2D.renderMetrics().dpr,1,'balanced quality reduces backing-buffer cost');
const scenicArt=first.window.BlockWorldArt;let backing;const bgCtx={drawImage(canvas){backing=canvas;}};const scenic={w:390,h:844,camX:0,biome:1,time:8,dpr:1,zoom:1};
scenicArt.background(bgCtx,scenic);const paints=scenicArt.renderStats().backdropRenders;
assert.equal(backing.width,292,'balanced scenery uses bounded 75% backing width');assert.equal(backing.height,633);
scenicArt.background(bgCtx,scenic);scenicArt.background(bgCtx,{...scenic,time:9});
assert.equal(scenicArt.renderStats().backdropRenders,paints,'stationary scenery is reused within the four-second bucket');
scenicArt.background(bgCtx,{...scenic,time:11.5});assert.equal(scenicArt.renderStats().backdropRenders,paints+1,'dawn invalidates cache immediately even within the same time bucket');
scenicArt.background(bgCtx,{...scenic,time:12});assert.equal(scenicArt.renderStats().backdropRenders,paints+2,'stationary scenery refreshes at the next time bucket');
scenicArt.background(bgCtx,{...scenic,time:12,biome:2});assert.equal(scenicArt.renderStats().backdropRenders,paints+3,'biome changes repaint immediately');
scenicArt.background(bgCtx,{...scenic,time:12,biome:2,camX:160});assert.equal(scenicArt.renderStats().backdropRenders,paints+4,'coarse camera movement repaints immediately');
// Exact chunk signatures invalidate edits, including across adjacency boundaries.
const tiles=Array.from({length:16},()=>Array(16).fill(3)),layer={sx:0,sy:0,ex:16,ey:16,camX:0,camY:0,tileSize:40};let blits=0;
const layerCtx={drawImage(){blits++;}};
assert.equal(scenicArt.drawTerrainLayer(layerCtx,tiles,layer),true);
assert.equal(blits,4,'256 visible tiles composite into four main-canvas blits');
let cached=scenicArt.renderStats();scenicArt.drawTerrainLayer(layerCtx,tiles,layer);
assert.equal(scenicArt.renderStats().chunkPaints,cached.chunkPaints,'unchanged terrain reuses chunks');
tiles[4][7]=0;cached=scenicArt.renderStats();scenicArt.drawTerrainLayer(layerCtx,tiles,layer);
assert.equal(scenicArt.renderStats().chunkPaints,cached.chunkPaints+2,'boundary edit invalidates both affected chunks');
const beforeReverse=scenicArt.renderStats().chunkPaints;tiles[4][7]=3;scenicArt.drawTerrainLayer(layerCtx,tiles,layer);assert.equal(scenicArt.renderStats().chunkPaints,beforeReverse+2,'reversing a border edit refreshes both chunks');
const copyTiles=tiles.map(row=>row.slice());copyTiles[4][7]=62;const beforeCopy=scenicArt.renderStats().chunkPaints;scenicArt.drawTerrainLayer(layerCtx,copyTiles,layer);assert.equal(scenicArt.renderStats().chunkPaints,beforeCopy+2,'replacement world refreshes affected chunks');
const large=Array.from({length:64},()=>Array(64).fill(2));scenicArt.drawTerrainLayer(layerCtx,large,{...layer,ex:64,ey:64});
assert.ok(scenicArt.renderStats().terrainChunkSlots<=24,'bounded terrain canvas pool');
assert.equal(first.storage.get('jozefs-block-visual-quality-v1'),'balanced','graphics preference persists separately from world saves');
first.click('bw-quality');
assert.equal(first.window.BlockWorldVisuals.graphics(),'cinematic','auto mode restores full effects when performance allows');
assert.equal(first.window.BlockWorld2D.renderMetrics().dpr,2,'cinematic quality preserves high-resolution output');
first.window.BlockWorld2D.resetRenderMetrics();first.advance(3);assert.equal(first.window.BlockWorld2D.renderMetrics().frames.length,3,'performance probes count completed rendered game frames');

assert.equal(typeof first.window.BlockWorldArt.caveBackdrop,'function','caves render with a dark background instead of blue sky');
assert.ok(first.window.BlockWorldVisuals,'mobile controls initialized');
assert.ok(first.document.getElementById('toolbar-extra').children.includes(first.document.getElementById('bw-actions')),'world actions consolidated inside primary menu');
const compactMission=first.document.getElementById('bw-mission');
assert.equal(compactMission.getAttribute('aria-expanded'),'false','mission starts compact');
first.click('bw-mission');
assert.ok(['true','false'].includes(compactMission.getAttribute('aria-expanded')),'mission toggle is wired');

assert.equal(first.window.BlockWorldVisuals.menuOpen(),false,'menu starts closed');
first.click('menu-toggle');
assert.equal(first.window.BlockWorldVisuals.menuOpen(),true,'menu opens');
first.click('menu-toggle');
assert.equal(first.window.BlockWorldVisuals.menuOpen(),false,'menu closes');
const pad=first.document.getElementById('movement-pad');
pad.events.pointerdown[0]({clientX:30,pointerId:12});
assert.equal(first.window.BlockWorld2D.input().left,true,'joystick left sends live movement');
pad.events.pointermove[0]({clientX:350,pointerId:12});
assert.equal(first.window.BlockWorld2D.input().right,true,'joystick drag changes direction');
pad.events.pointerup[0]({pointerId:12});
assert.equal(first.window.BlockWorld2D.input().left,false,'joystick releases left');
assert.equal(first.window.BlockWorld2D.input().right,false,'joystick releases right');
assert.ok(first.document.getElementById('btn-attack').events.pointerdown?.length,'attack button handles touch');

const sprite=game.players[0];
assert.ok(sprite.renderX>=0&&sprite.renderY>=0,'sprite coordinates render');
assert.ok(first.window.BlockWorldArt.background,'biome-aware background present');
first.window.BlockWorldArt.character(first.document.getElementById('game').getContext(),sprite,0,{camX:0,camY:0,w:390,h:844,active:0,time:2});


assert.equal(game.world().length,110);
assert.equal(game.world()[0].length,280);
assert.equal(game.surface().length,280);
assert.ok(game.players.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.y>=0),'finite player coordinates');

assert.ok(game.cameraZoom()>=1.2,'new mobile worlds use a closer readable hero camera');
assert.ok(game.players.every(p=>{const cell=Math.floor(p.x/40);return cell>=56&&cell<112;}),'new characters spawn in Forest biome');

for(const p of game.players){
 const x=Math.floor((p.x+p.w/2)/40),top=game.surface()[x];
 for(let y=top-5;y<top;y++)assert.equal(game.world()[y][x],0,'spawn clearing must not contain a tree or leaves at x='+x);
}

const forestAction=first.document.getElementById('bw-actions').children.find(e=>e.textContent==='FOREST CAMP');
assert.ok(forestAction,'existing worlds include an accessible Forest Camp travel action');
const startWorld=game.world();
const originalDirt=startWorld[game.surface()[58]+2][58];
forestAction.events.click[0]();
assert.ok(game.players.every(p=>p.x/40>=55&&p.x/40<=66),'Forest Camp returns both heroes to the safe forest clearing');
assert.equal(game.world()[game.surface()[58]+2][58],originalDirt,'Forest Camp travel does not replace the existing world grid');

assert.equal(first.document.getElementById('health').textContent.includes('DADDY'),true);
assert.match(first.document.getElementById('bw-mission').innerHTML,/MISSION 1\/5/);
first.click('btn-switch','pointerdown');
assert.match(first.document.getElementById('health').textContent,/JOZEF/);
first.click('btn-switch','pointerup');
const p=game.players[1],cx=Math.floor(p.x/40)+p.facing*3,base=Math.floor((p.y+p.h)/40);
for(let y=Math.max(0,base-8);y<=base;y++)for(let x=cx;x<cx+9;x++)if(game.world()[y])game.world()[y][x]=0;
game.blueprint('home');
assert.ok(game.quest().goals.build>0,'blueprint places physical tiles');
first.click('save');
const beforeCancelledReset=JSON.stringify(first.window.BlockWorld2D.getWorld());
const beforeCancelledStorage=JSON.stringify([...first.storage]);
first.click('reset');
assert.equal(JSON.stringify(first.window.BlockWorld2D.getWorld()),beforeCancelledReset,'cancelled reset preserves the world');
assert.equal(JSON.stringify([...first.storage]),beforeCancelledStorage,'cancelled reset preserves all saved data');
const save=JSON.parse(first.storage.get('jozefs-world-block-v4'));
assert.equal(save.world.length,110);
assert.equal(save.players.length,2);
assert.ok(first.storage.get('jozef-block-adventure-v4'),'quest progress persisted');
const second=boot(first.storage);
second.advance(3);
assert.ok(second.window.__inspect.players.every(p=>Number.isFinite(p.y)),'saved world restores playable positions');
assert.ok(second.window.__inspect.quest().goals.build>0,'mission progress survives reload');
const game2=second.window.__inspect;
game2.visitPortal();
assert.match(second.document.getElementById('bw-mission').innerHTML,/Frost Moon/,'team portal actually changes realms');
assert.equal(game2.quest().goals.portal,1,'both-player portal awards shared completion');
const realmData={
  format:'DaddyJozefBlockRealms',version:1,realmIndex:0,realmBaseSeed:333,
  realms:{0:{seed:333,world:game2.world().map(row=>row.slice()),surface:game2.surface().slice(),
    players:game2.players.map(p=>({x:p.x,y:p.y}))}},
  questStage:5,goals:{wood:8,build:12,explore:1,diamond:1,portal:1},
  achievements:['Forest Expedition'],portalUnlocked:true,creative:true,selected:2,active:0,
  teamFollow:true,players:game2.players.map(p=>({x:p.x,y:p.y,health:100,inventory:p.inventory}))};
assert.equal(typeof second.window.BlockWorldImportRealms,'function');
second.window.BlockWorldImportRealms(realmData);
assert.match(second.document.getElementById('bw-mission').innerHTML,/Our Homeworld/,'realm package imported');
assert.equal(game2.quest().questStage,5);
console.log('Block World: startup, co-op, biomes, blueprints, local saves, portal travel and realm backup import PASS');

const constructionTest=boot();const api=constructionTest.window.BlockWorld2D;const original=api.getWorld();original.surface.fill(40);original.world=Array.from({length:110},(_,y)=>Array(280).fill(y>=40?1:0));original.players[0].x=58*40;assert.equal(api.useWorld(original),true);assert.equal(api.startConstruction('cabin'),true);const project=api.getConstruction();assert.equal(project.matched,0);for(const cell of project.cells)api.useEdit(cell.x,cell.y,cell.id);assert.equal(api.getConstruction().complete,true);api.saveHost();assert.equal(JSON.parse(constructionTest.storage.get('jozefs-world-block-v4')).constructionProject.id,'cabin');const savedProject=api.getWorld();assert.equal(savedProject.constructionProject.id,'cabin');assert.equal(api.useWorld(savedProject),true);assert.equal(api.getConstruction().complete,true);console.log('Site-bound construction and snapshot persistence PASS');

const actionTest=boot(new Map([['jw2d-family-role-v4','Daddy']]));const aapi=actionTest.window.BlockWorld2D,ai=actionTest.window.__inspect;
const flat=aapi.getWorld();flat.surface.fill(40);flat.world=Array.from({length:110},(_,y)=>Array(280).fill(y>=40?2:0));flat.players[0].x=58*40;flat.players[0].y=38*40;flat.players[0].facing=1;flat.players[1].x=80*40;flat.players[1].y=38*40;flat.players[0].inventory={7:4,4:0};flat.creative=false;assert.equal(aapi.useWorld(flat),true);
ai.world()[39][60]=4;assert.equal(aapi.action(0,'mine',{x:60,y:38},4),true);assert.equal(ai.quest().goals.wood,1,'fallback mined block advances actual collection');const mined=aapi.getWorld().craftOperations.at(-1);assert.equal(mined.kind,'mine');assert.equal(mined.x,60);assert.equal(mined.y,39);assert.equal(mined.tile,4);assert.equal(mined.held,0);
ai.world()[39][60]=3;const previousStone=ai.players[0].inventory[8]||0;assert.equal(aapi.action(0,'mine',{x:60,y:38},3),true);assert.equal(ai.players[0].inventory[8],previousStone+2,'Daddy mining bonus uses the actual mined cell');
ai.world()[38][60]=3;const before=ai.quest().goals.build;assert.equal(aapi.action(0,'place',{x:60,y:38},7),true);assert.equal(ai.world()[38][61],7);assert.equal(ai.quest().goals.build,before+1);assert.equal(ai.players[0].inventory[7],3);const placement=aapi.getWorld().craftOperations.at(-1);assert.equal(placement.kind,'place');assert.equal(placement.x,61);assert.equal(placement.y,38);assert.equal(placement.held,4);
aapi.setMode('creative');ai.undo();assert.equal(ai.world()[38][61],0);assert.equal(ai.players[0].inventory[7],4,'refund paid survival material even after switching mode');
assert.equal(aapi.action(0,'place',{x:170,y:20},7),false,'unreachable action reports failure');
console.log('Actual mine/place target, mission credit and undo accounting PASS');

const realmSource=boot(),realmApi=realmSource.window.BlockWorld2D;
realmSource.window.__inspect.visitPortal();const multi=realmApi.getWorld();
assert.equal(multi.realmIndex,1);assert.ok(multi.realmArchive.realms['0'],'previous realm included in full snapshot');
const otherDevice=boot(new Map([['jw2d-family-role-v4','Jozef']]));const otherApi=otherDevice.window.BlockWorld2D;
assert.equal(otherApi.useWorld(multi),true);assert.equal(JSON.stringify(otherApi.getWorld().realmArchive),JSON.stringify(multi.realmArchive),'inactive realms survive full snapshot handoff');
const bad=JSON.parse(JSON.stringify(multi));bad.realmArchive.realms['0'].world[0][0]=900;
const unchanged=JSON.stringify(otherApi.getWorld());assert.equal(otherApi.useWorld(bad),false);assert.equal(JSON.stringify(otherApi.getWorld()),unchanged,'malformed archive rejected before active world replacement');
console.log('Multi-realm archive transfer and malformed snapshot rejection PASS');

const economy=boot(),eco=economy.window.BlockWorld2D;const ew=eco.getWorld();
ew.surface.fill(40);ew.world=Array.from({length:110},(_,y)=>Array(280).fill(y>=40?2:0));ew.players[0].x=58*40;ew.players[0].y=38*40;ew.players[1].x=80*40;ew.players[1].y=38*40;ew.players[0].inventory={11:2,25:2,7:5,19:2,59:1};ew.players[0].hunger=50;ew.players[0].health=75;ew.creative=false;
assert.equal(eco.useWorld(ew),true);assert.equal(eco.craftFor(0,18),false,'smelting requires a furnace');assert.equal(eco.getWorld().players[0].inventory[11],2);
eco.useEdit(60,38,20);assert.equal(eco.craftFor(0,18),true);assert.equal(eco.getWorld().players[0].inventory[26],1);assert.equal(eco.getWorld().players[0].inventory[25],1);
assert.equal(eco.craftFor(0,10),false,'equipment requires a table');eco.useEdit(59,38,51);assert.equal(eco.craftFor(0,10),true);assert.equal(eco.getWorld().players[0].inventory[52],1);
assert.equal(eco.craftFor(0,17),true);assert.equal(eco.getWorld().players[0].hunger,80);assert.equal(eco.getWorld().players[0].health,83);assert.equal(eco.craftFor(0,17),false,'food is consumed once');
const discovery=eco.getWorld();discovery.players[1].x=120*40;assert.equal(eco.useWorld(discovery),true);economy.advance(3);assert.equal(eco.getWorld().explored[2],1,'either player can discover a biome');
console.log('Survival workstation, material transaction, food and cooperative exploration PASS');

const basic=eco.getWorld();basic.players[0].inventory[4]=3;assert.equal(eco.useWorld(basic),true);assert.equal(eco.craftFor(0,0),true);const recorded=eco.getWorld();assert.equal(recorded.craftOperations.at(-1).recipe,0);assert.equal(recorded.craftOperations.at(-1).before['4'],3);eco.saveHost();const restoredBasic=boot(economy.storage);assert.equal(restoredBasic.window.BlockWorld2D.getWorld().craftOperations.at(-1).id,recorded.craftOperations.at(-1).id);console.log('Actual game records durable replayable basic craft operations PASS');

const campTest=boot(),camp=campTest.window.BlockWorld2D;const cw=camp.getWorld();
cw.surface.fill(40);cw.world=Array.from({length:110},(_,y)=>Array(280).fill(y>=40?2:0));cw.players[0].x=58*40;cw.players[0].y=38*40;cw.players[0].inventory={7:3};cw.players[1].inventory={7:0};cw.creative=false;
assert.equal(camp.useWorld(cw),true);assert.equal(camp.foundSettlement(),false);assert.equal(camp.startConstruction('cabin'),true);const plan=camp.getConstruction();for(const cell of plan.cells)camp.useEdit(cell.x,cell.y,cell.id);
assert.equal(camp.foundSettlement(),true);const pos=camp.getWorld();pos.players.forEach(p=>{p.x=(plan.project.x+3)*40;p.y=(plan.project.y-1)*40;});assert.equal(camp.useWorld(pos),true);
assert.equal(camp.depotTransfer(0,7,'deposit'),true);assert.equal(camp.depotTransfer(1,7,'withdraw'),true);assert.equal(camp.getWorld().players[0].inventory[7],2);assert.equal(camp.getWorld().players[1].inventory[7],1);assert.equal(camp.depotTransfer(1,7,'withdraw'),false);
assert.equal(camp.depotTransfer(0,7,'deposit',3),false,'oversized transfer is atomic');assert.equal(camp.getWorld().players[0].inventory[7],2);assert.equal(camp.depotTransfer(0,7,'deposit',2),true);camp.saveHost();const reloadCamp=boot(campTest.storage).window.BlockWorld2D;assert.equal(reloadCamp.getWorld().settlement.stock[7],2);assert.equal(reloadCamp.getWorld().players[0].inventory[7],0);const depotLog=reloadCamp.getWorld().craftOperations.filter(o=>o.kind==='depot');assert.equal(depotLog.length,3);assert.equal(depotLog.at(-1).quantity,2);
camp.useEdit(plan.cells[0].x,plan.cells[0].y,0);assert.equal(camp.depotTransfer(0,7,'withdraw'),false,'damaged cabin pauses transfers');
console.log('Actual settlement founding, conserved shared supplies, durable reload and damage guard PASS');

const workshopTest=boot(),workshop=workshopTest.window.BlockWorld2D;const ww=workshop.getWorld();ww.surface.fill(40);ww.world=Array.from({length:110},(_,y)=>Array(280).fill(y>=40?2:0));ww.players[0].x=58*40;ww.players[0].y=38*40;ww.players[0].inventory={4:2,7:4,59:3};ww.creative=false;
assert.equal(workshop.useWorld(ww),true);assert.equal(workshop.startConstruction('cabin'),true);const wp=workshop.getConstruction();for(const cell of wp.cells)workshop.useEdit(cell.x,cell.y,cell.id);assert.equal(workshop.foundSettlement(),true);
const placed=workshop.getWorld();placed.players[0].x=(wp.project.x+3)*40;placed.players[0].y=(wp.project.y-1)*40;assert.equal(workshop.useWorld(placed),true);
for(const [id,n] of [[4,2],[7,4],[59,3]])for(let i=0;i<n;i++)assert.equal(workshop.depotTransfer(0,id,'deposit'),true);
assert.equal(workshop.campWork(0,'recruit'),false);workshop.useEdit(wp.project.x+3,wp.project.y-1,51);assert.equal(workshop.campWork(0,'recruit'),true);assert.equal(workshop.campWork(0,'saw'),true);assert.equal(workshop.getWorld().settlement.stock[4],0);assert.equal(workshop.campWork(0,'saw'),false);
workshopTest.advance(600);const mid=workshop.getWorld();assert.ok(mid.settlement.economy.order.remaining<15&&mid.settlement.economy.order.remaining>0);assert.equal(workshop.useWorld(mid),true);
workshopTest.advance(1200);const finished=workshop.getWorld();assert.equal(finished.settlement.economy.order,null);assert.equal(finished.settlement.stock[7],8);assert.equal(finished.settlement.economy.completed,1);
workshop.saveHost();const restoredWorkshop=boot(workshopTest.storage).window.BlockWorld2D;assert.equal(restoredWorkshop.getWorld().settlement.economy.completed,1);assert.equal(restoredWorkshop.getWorld().settlement.stock[7],8);
console.log('Actual settlement workshop recruitment, reserved input, timed production and reload PASS');

// Advance an actual completed workshop into a village. Seed only the test supplies;
// all production, upgrade, withdrawal and persistence go through the engine.
const villageStart=workshop.getWorld();villageStart.players[0].x=(wp.project.x+3)*40;villageStart.players[0].y=(wp.project.y-1)*40;villageStart.players[0].inventory={4:8,7:12,8:8,59:4};assert.equal(workshop.useWorld(villageStart),true);
for(const [id,n] of [[4,8],[7,12],[8,8],[59,4]])for(let i=0;i<n;i++)assert.equal(workshop.depotTransfer(0,id,'deposit'),true);
assert.equal(workshop.campWork(0,'upgrade'),false);assert.equal(workshop.campWork(0,'charcoal'),false);
assert.equal(workshop.campWork(0,'saw',2),true);assert.equal(workshop.getWorld().settlement.economy.order.batches,2);workshopTest.advance(1200);assert.equal(workshop.getWorld().settlement.economy.completed,2);assert.equal(workshop.getWorld().settlement.economy.order.kind,'saw');workshopTest.advance(1200);assert.equal(workshop.getWorld().settlement.economy.order,null);
assert.equal(workshop.getWorld().settlement.economy.completed,3);assert.equal(workshop.campWork(0,'upgrade'),false,'furnace must physically exist');
workshop.useEdit(wp.project.x+4,wp.project.y-1,20);assert.equal(workshop.campWork(0,'upgrade'),true);assert.equal(workshop.getWorld().settlement.economy.tier,2);assert.equal(workshop.campWork(0,'upgrade'),false,'village investment cannot repeat');assert.equal(workshop.campWork(0,'charcoal'),true);
workshop.useEdit(wp.project.x+4,wp.project.y-1,0);workshopTest.advance(120);assert.equal(workshop.getWorld().settlement.economy.order.remaining,20,'damaged furnace pauses production');workshop.useEdit(wp.project.x+4,wp.project.y-1,20);workshopTest.advance(1500);assert.equal(workshop.getWorld().settlement.stock[25],4);assert.equal(workshop.getWorld().settlement.economy.completed,4);assert.equal(workshop.depotTransfer(0,25,'withdraw'),true);workshop.saveHost();const vReload=boot(workshopTest.storage).window.BlockWorld2D.getWorld();assert.equal(vReload.settlement.economy.tier,2);assert.equal(vReload.settlement.stock[25],3);assert.equal(vReload.players[0].inventory[25],1);console.log('Actual village investment, furnace pause/resume, charcoal withdrawal and durable reload PASS');

const respawn=boot(),rg=respawn.window.BlockWorld2D,rw=rg.getWorld();
rw.creative=false;rw.guardian=null;rw.surface.fill(40);rw.world=Array.from({length:110},(_,y)=>Array(280).fill(y<40?0:y===109?14:2));
rw.players[0].x=58*40;rw.players[0].y=40*40-39;rw.players[0].health=0;
rw.players[1].x=90*40;rw.players[1].y=40*40-35;
rw.friends=[{x:58*40,y:40*40-16,home:58*40,vx:0,c:3,phase:0,hp:45}];
assert.equal(rg.useWorld(rw),true);respawn.advance(90);assert.equal(rg.getWorld().players[0].health,100,'respawn protected even beside a hostile creature');assert.equal(Math.floor(rg.getWorld().players[0].x/40),58);
respawn.advance(240);assert.ok(rg.getWorld().players[0].health<100,'ordinary contact becomes dangerous again after spawn protection');console.log('Guardian-independent respawn and bounded spawn protection PASS');

const autoWorld=workshop.getWorld();autoWorld.settlement.stock={4:12,7:0,19:8,25:8};autoWorld.settlement.economy.order=null;
autoWorld.players[0].x=(wp.project.x+2)*40;autoWorld.players[0].y=(wp.project.y-1)*40;
assert.equal(workshop.useWorld(autoWorld),true);assert.equal(workshop.campWork(0,'auto-on'),true);
workshopTest.advance(120);assert.equal(workshop.getWorld().settlement.economy.order.kind,'saw');
workshop.useEdit(wp.project.x+2,wp.project.y-1,3);const beforeBlock=workshop.getWorld().settlement.economy.order.remaining;
workshopTest.advance(240);assert.equal(workshop.getWorld().settlement.economy.order.remaining,beforeBlock,'blocked resident route pauses autonomous production');
workshop.useEdit(wp.project.x+2,wp.project.y-1,0);workshopTest.advance(1080);
assert.equal(workshop.getWorld().settlement.stock[7],8);
workshop.saveHost();const autoReload=boot(workshopTest.storage).window.BlockWorld2D;assert.equal(autoReload.getWorld().settlement.economy.auto,true);assert.equal(autoReload.campWork(0,'auto-off'),true);assert.equal(autoReload.getWorld().settlement.economy.auto,undefined);console.log('Autonomous village restocking, physical route blocking and reload PASS');

const gardenWorld=workshop.getWorld();gardenWorld.settlement.stock={7:6,19:2,59:4};gardenWorld.settlement.economy.order=null;delete gardenWorld.settlement.economy.auto;
gardenWorld.players[0].x=(wp.project.x+1)*40;gardenWorld.players[0].y=(wp.project.y-1)*40;
assert.equal(workshop.useWorld(gardenWorld),true);assert.equal(workshop.campWork(0,'recruit-gardener'),false);
workshop.useEdit(wp.project.x+2,wp.project.y-1,5);workshop.useEdit(wp.project.x+3,wp.project.y-1,50);
assert.equal(workshop.campWork(0,'recruit-gardener'),true);assert.equal(workshop.campWork(0,'recruit-gardener'),false);assert.equal(workshop.getWorld().settlement.stock[59],0);
workshopTest.advance(360);const gardenMid=workshop.getWorld().settlement.economy.gardener.remaining;assert.ok(gardenMid<12&&gardenMid>0);
workshop.useEdit(wp.project.x+3,wp.project.y-1,0);workshopTest.advance(240);assert.equal(workshop.getWorld().settlement.economy.gardener.remaining,gardenMid);
workshop.useEdit(wp.project.x+3,wp.project.y-1,50);workshopTest.advance(480);assert.equal(workshop.getWorld().settlement.stock[59],1);
workshop.saveHost();const gardenReload=boot(workshopTest.storage).window.BlockWorld2D;assert.equal(gardenReload.getWorld().settlement.economy.gardener.harvested,1);assert.equal(gardenReload.campWork(0,'garden-off'),true);assert.equal(gardenReload.getWorld().settlement.economy.gardener.enabled,false);console.log('Independent village garden, physical plot guard and durable food harvest PASS');

const parallel=workshop.getWorld();parallel.settlement.stock={4:2,7:0,59:0};parallel.settlement.economy.gardener={enabled:true,remaining:12,harvested:0};parallel.world[wp.project.y-1][wp.project.x]=5;parallel.world[wp.project.y-1][wp.project.x-1]=50;parallel.world[wp.project.y-1][wp.project.x+2]=0;parallel.world[wp.project.y-1][wp.project.x+3]=51;
assert.equal(workshop.useWorld(parallel),true);assert.equal(workshop.campWork(0,'saw'),true);workshopTest.advance(780);
assert.equal(workshop.getWorld().settlement.stock[59],1);assert.ok(workshop.getWorld().settlement.economy.order.remaining>0,'garden harvest precedes saw completion');
workshopTest.advance(240);assert.equal(workshop.getWorld().settlement.stock[7],8);assert.equal(workshop.getWorld().settlement.stock[59],1);console.log('Concurrent independent resident clocks and resource accounting PASS');

const timber=workshop.getWorld(),lp=wp.project;timber.settlement.stock={7:8,19:4,59:4};timber.settlement.economy.order=null;delete timber.settlement.economy.auto;delete timber.settlement.economy.gardener;
for(let x=lp.x-8;x<=lp.x+1;x++){timber.world[lp.y][x]=7;timber.world[lp.y-1][x]=0;}
timber.world[lp.y-1][lp.x+2]=50;timber.world[lp.y-1][lp.x-4]=4;
timber.players[0].x=(lp.x-3)*40;timber.players[0].y=(lp.y-1)*40;
assert.equal(workshop.useWorld(timber),true);assert.equal(workshop.campWork(0,'recruit-logger'),true);
assert.equal(workshop.markLogger(0,{x:lp.x+6,y:lp.y-1}),false);
workshopTest.advance(45);assert.equal(workshop.beginLoggerMark(),true);const camera=workshopTest.window.__inspect.camera(),zoom=workshopTest.window.__inspect.cameraZoom();for(const fn of workshopTest.document.getElementById('game').events.pointerdown)fn({pointerType:'mouse',clientX:((lp.x-4+.5)*40-camera.x)*zoom,clientY:((lp.y-1+.5)*40-camera.y)*zoom});assert.equal(workshop.getWorld().world[lp.y-1][lp.x-4],4,'designation tap does not mine');assert.ok(workshop.getWorld().settlement.economy.logger.target,'designation tap assigns work');
workshopTest.advance(600);const carrying=workshop.getWorld();assert.equal(carrying.world[lp.y-1][lp.x-4],0);assert.equal(carrying.settlement.economy.logger.cargo,1);assert.equal(carrying.settlement.stock[4]??0,0);
assert.equal(workshop.useWorld(carrying),true);workshopTest.advance(600);assert.equal(workshop.getWorld().settlement.stock[4],1);assert.equal(workshop.getWorld().settlement.economy.logger.delivered,1);console.log('Actual designated timber removal, carried inventory, reload and depot delivery PASS');

}
main().catch(error=>{console.error(error);process.exitCode=1;});
