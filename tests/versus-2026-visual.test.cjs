'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
// Require real versioned script tags, unique and ordered, independently of cache-busting release numbers.
function scriptOrder(html,...names){const tags=[...html.matchAll(/<script\b[^>]*\bsrc="([^"?]+)\?v=([A-Za-z0-9._-]+)"[^>]*>/g)].map(m=>m[1]);let last=-1;for(const name of names){const i=tags.indexOf(name);assert.equal(tags.filter(x=>x===name).length,1,'unique versioned '+name);assert.ok(i>last,name+' must follow its dependency');last=i;}}
function render(){
 const events=[];
 const gradient={addColorStop(){}};
 const c=new Proxy({}, {get(target,key){
   if(key==='createLinearGradient'||key==='createRadialGradient')return()=>{events.push(['gradient']);return gradient;};
   if(key==='fillText')return text=>events.push(['text',text]);
   if(key==='fillRect'||key==='strokeRect')return()=>events.push([key]);
   if(key==='roundRect')return()=>events.push(['roundRect']);
   if(key==='arc'||key==='ellipse')return()=>events.push([key]);
   if(key==='setLineDash')return()=>{};
   return target[key]||(()=>{});
 },set(target,key,value){target[key]=value;return true;}});
 const window={};vm.runInNewContext(read('versus-visual-2026.js'),{window,Math},{timeout:3000});
 return {c,events,g:window.JozefVersusVisual};
}
test('stadium, actors, glowing star and ball render offline without external assets',()=>{
 const {c,events,g}=render();
 assert.equal(typeof g.stadium,'function');
 g.stadium(c,720,420);
 g.player(c,{x:280,y:200,face:1,vx:2,vy:0},'#6dd5ff','Jozef',true,true,30);
 g.player(c,{x:460,y:200,face:-1,vx:0,vy:0},'#d7ff4a','Dad',false,true,30);
 g.star(c,{x:340,y:140},30,false);
 g.ball(c,{x:280,y:200},5);
 assert.ok(events.filter(e=>e[0]==='roundRect').length>8,'layered stadium and sprites');
 assert.ok(events.filter(e=>e[0]==='ellipse').length>8,'heads, shadows and figure details');
 assert.ok(events.some(e=>e[0]==='text'&&e[1]==='Jozef'));
 assert.ok(events.some(e=>e[0]==='text'&&e[1]==='Dad'));
});
test('both published pages use the new renderer before gameplay and retain all match actions',()=>{
 const html=read('index.html');
 assert.equal(html,read('world.html'),'published homepage and world must be identical');
 scriptOrder(html,'versus-visual-2026.js','versus.js');
 for(const id of ['versus-score-jozef','versus-score-dad','versus-clock','versus-stick','versus-aim','versus-deke','versus-pass','versus-sprint','versus-kick','versus-again','versus-leave']){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id+' id must be unique');
 }
 assert.match(read('versus.js'),/screenScale=Math.max\(width\/vw,height\/vh\)/,'uniform cover camera, not stretch');
 assert.match(read('site-experience.css'),/2026 SOCCER SHOWDOWN/);
 assert.match(read('sw.js'),/versus-visual-2026\.js/);
});

test('portrait cameras are relative to the local attacking team and buttons preserve their icon',()=>{
 const src=read('versus.js');
 assert.match(src,/cameraFlipped=next&&\(room\.together\|\|room\.who==='Jozef'\)/);
 assert.match(src,/cameraFlipped\?-vector\.y:vector\.y/);
 assert.match(src,/querySelector\('\.vs-action-label'\)/);
 assert.match(src,/is-coop/);
 assert.match(read('versus-visual-2026.js'),/cameraFlipped\?Math\.PI\/2:-Math\.PI\/2/);
});

test('both player names and kit numbers stay readable when sprites face left',()=>{
 const {c,g,events}=render();
 const scaleCalls=[];
 c.scale=(x,y)=>scaleCalls.push([x,y]);
 g.player(c,{x:340,y:230,vx:0,vy:0,face:-1},'#d7ff4a','Dad',true,true,50,false);
 assert.equal(scaleCalls.filter(([x,y])=>x===-1&&y===1).length,3,
   'sprite mirroring is inverted for jersey and nameplate text');
 assert.ok(events.some(([kind,label])=>kind==='text'&&label==='Dad'));
});
test('mobile portrait camera uses full screen width with camera-follow, not a shrunken pitch',()=>{
 const js=read('versus.js');
 assert.match(js,/screenScale=width\/vw/);
 assert.match(js,/const focus=Math\.max\(distance\(state\.ball\.x\),distance\(me\.x\)\)/);
 assert.match(js,/cameraYReady/);
 assert.match(js,/room\.practice&&room\.who==='Dad'\?'ROVERS'/);
});


test('kinematic pose, shot halo and goalkeeper save animate in canvas without affecting gameplay',()=>{
 const {c,g,events}=render();
 g.player(c,{x:140,y:210,vx:5,vy:0,face:-1},'#e2ff69','Dad',true,true,42,false,'kick');
 g.player(c,{x:52,y:210,vx:0,vy:0,face:1},'#f6f7fc','Keeper',false,true,48,true,'save');
 g.impact(c,240,180,9,'shot',false);
 g.impact(c,60,210,6,'save',false);
 g.ball(c,{x:350,y:210,spin:.012},8,70);
 assert.ok(events.some(([kind,label])=>kind==='text'&&label==='Dad'));
 assert.ok(events.filter(([kind])=>kind==='ellipse').length>8);
});
test('host controlled tackle, spin and visual action state stay finite and available to both players',()=>{
 const code=read('versus.js');
 const physics=read('versus-physics.js');
 assert.match(code,/state\.lastShot=\{who,x:state\.ball\.x,y:state\.ball\.y,age:0,assistedBy\}/);
 assert.match(code,/state\.call='TAKEAWAY'/);
 assert.match(code,/dekeButton\.classList\.toggle\('can-tackle',canTackle\)/);
 assert.match(code,/shot\.aim-1\)\*\.016/);
 assert.match(physics,/body\.spin\*=\.984/);
});
test('curved shots remain bounded and lose spin rather than gaining energy',()=>{
 const window={};
 vm.runInNewContext(read('versus-physics.js'),{window,Math},{timeout:3000});
 const {BALL,integrate}=window.JozefPhysics;
 const a={x:180,y:200,vx:9,vy:0,spin:.025};
 const b={x:180,y:200,vx:9,vy:0,spin:-.025};
 for(let t=0;t<18;t++){integrate(a,BALL);integrate(b,BALL);}
 assert.ok(a.y>200&&b.y<200,'opposite spin steers the ball in opposite directions');
 assert.ok(Math.abs(a.spin)<.025&&Math.abs(b.spin)<.025,'spin decays');
 assert.ok(Math.hypot(a.vx,a.vy)<9,'kinetic energy decays');
 assert.ok(a.x<350&&a.x>195,'travel remains bounded');
});


test('mode selector, rule engine and match detail HUD appear in both entrypoints',()=>{
 const html=read('index.html');
 assert.equal(html,read('world.html'));
 scriptOrder(html,'versus-modes-2026.js','versus.js');
 for(const id of ['versus-match-mode','versus-mode-description','versus-match-detail','versus-mode-label']){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,'unique '+id);
 }
 for(const name of ['classic','first5','golden','penalties','cup','duo']){
  assert.match(html,new RegExp('option value="'+name+'"'));
 }
 assert.match(read('sw.js'),/versus-modes-2026\.js/);
});

test('tutorial and match-end reporting are present on both mobile entrypoints',()=>{
 const html=read('index.html');
 for(const id of ['versus-tutorial-open','versus-tutorial-next','versus-tutorial-close','versus-finish','versus-finish-next','versus-finish-exit','versus-progress-code','versus-progress-export','versus-progress-import']){
  assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,'single '+id);
 }
 scriptOrder(html,'versus-experience-2026.js','versus.js');
 assert.match(read('sw.js'),/versus-experience-2026\.js/);
 assert.match(read('site-experience.css'),/\.vs-finish/);
 assert.match(read('versus-experience-2026.js'),/JozefVersusExperience/);
});

test('match report lists host-supplied goals and saves without inserting HTML',()=>{
 const markup=read('index.html'),ux=read('versus-experience-2026.js'),game=read('versus.js');
 for(const id of ['versus-finish-highlights','versus-finish-moments'])
  assert.equal((markup.match(new RegExp('id="'+id+'"','g'))||[]).length,1);
 assert.match(ux,/list\.replaceChildren\(\)/);
 assert.match(ux,/line\.textContent=/);
 assert.match(game,/recordMoment\('GOAL'/);
 assert.match(game,/recordMoment\('SAVE'/);
 assert.match(game,/state\.highlights=\[\]/);
 assert.match(game,/state\.highlights\.length>8/);
});

test('goal prediction uses actual spin trajectory and never mutates the live ball',()=>{const window={};vm.runInNewContext(read('versus-physics.js'),{window,Math,Number});const P=window.JozefPhysics,ball={x:510,y:205,vx:12,vy:0,spin:.01},before={...ball},mouth=y=>y>145&&y<275;const arrival=P.predictGoal(ball,'right',720,420,mouth);assert.ok(arrival&&arrival.y>205&&arrival.frames>0);assert.deepEqual(ball,before);assert.equal(P.predictGoal({...ball,vx:0,vy:0,spin:0},'right',720,420,mouth),null);});
test('swept contact detects an opponent during kick cooldown and ignores only the kicker',()=>{const window={};vm.runInNewContext(read('versus-physics.js'),{window,Math,Number});const P=window.JozefPhysics,kicker={x:0,y:0},near={x:50,y:0},far={x:90,y:0};const hit=P.firstContact({x:0,y:0},{x:120,y:0},[far,kicker,near],kicker);assert.equal(hit.player,near);assert.ok(hit.t>0&&hit.t<.5);assert.equal(P.firstContact({x:50,y:0},{x:65,y:0},[near],kicker),null);});
test('balanced players and balls retain animation and labels without creating per-frame gradients',()=>{const {c,g,events}=render();g.player(c,{x:100,y:200,vx:3,vy:0,face:1},'#6dd5ff','Jozef',true,true,10,false,'kick',true);g.ball(c,{x:100,y:200},8,10,true);assert.equal(events.filter(e=>e[0]==='gradient').length,0);assert.ok(events.some(([k,v])=>k==='text'&&v==='Jozef'));});

test('balanced pitch avoids live backdrop filtering without changing cinematic canvas or physics',()=>{
 const code=read('versus.js'),css=read('ui-refine-2026.css'),built=read('site-experience.css');
 assert.match(code,/\$\('versus'\)\.classList\.toggle\('versus-balanced',balanced\)/);
 assert.match(css,/#versus\.versus-balanced\.is-playing[^{]*\{[\s\S]*?backdrop-filter:none!important/);
 assert.ok(built.includes(css.trimEnd()),'published stylesheet must include candidate rule');
 assert.match(code,/while\(accumulator>=1\/60\)\{step\(\);accumulator-=1\/60;\}/);
 assert.match(code,/Math\.min\(dpr,Math\.sqrt\(240000\/\(width\*height\)\)\)/);
});
test('Versus page teardown releases audio once and permits lazy recreation',()=>{
 const code=read('versus.js'),source=code.slice(code.indexOf('let soundContext=null;'),code.indexOf('function tone(freqs, type)'));
 const api=new Function(source+';return {set:x=>soundContext=x,release:releaseVersusAudio,current:()=>soundContext};')();
 let closed=0;api.set({state:'running',close(){closed++;return Promise.resolve();}});
 api.release();api.release();assert.equal(closed,1);assert.equal(api.current(),null);
 api.set({state:'closed',close(){closed++;return Promise.resolve();}});api.release();assert.equal(closed,1);
 assert.match(code,/pagehide',\(\)=>\{window\.speechSynthesis\?\.cancel\(\);releaseVersusAudio\(\);\}/);
 assert.match(code,/if\(!soundContext\|\|soundContext\.state==='closed'\)soundContext=new AudioCtx\(\)/);
});

test('match presentation cleanup cancels stale effects and prevents inactive audio without replacing the page-owned context',()=>{
 const code=read('versus.js'),start=code.indexOf('function matchPresentationActive()'),end=code.indexOf('function tone(freqs, type)');
 assert.ok(start>=0&&end>start);
 const factory=new Function('document','window','$','clearTimeout',`let room={phase:'playing'},state={call:'Full time'},trail=[1],sparks=[2],shake=4,goalFxFrames=9,lastCall='Full time',callFlashUntil=42,callFlashTimer=7,kickoffCallTimer=8;
 ${code.slice(start,end)}
 return {active:matchPresentationActive,reset:resetMatchPresentation,room,snapshot:()=>({call:state.call,trail:trail.length,sparks:sparks.length,shake,goalFxFrames,lastCall,callFlashUntil,callFlashTimer})};`);
 let cancelled=0,cleared=[],removed=[],visible=true;const document={hidden:false,querySelector:()=>({classList:{remove:x=>removed.push(x)}})};
 const api=factory(document,{speechSynthesis:{cancel:()=>cancelled++}},()=>({classList:{contains:()=>visible}}),x=>cleared.push(x));
 assert.equal(api.active(),true);api.room.phase='finished';assert.equal(api.active(),true);api.room.phase='lobby';assert.equal(api.active(),false);api.room.phase='playing';document.hidden=true;assert.equal(api.active(),false);document.hidden=false;visible=false;assert.equal(api.active(),false);
 api.reset();assert.deepEqual(api.snapshot(),{call:'',trail:0,sparks:0,shake:0,goalFxFrames:0,lastCall:'',callFlashUntil:0,callFlashTimer:null});assert.deepEqual(cleared,[7,8]);assert.deepEqual(removed,['goal']);assert.equal(cancelled,1);
 assert.match(code,/function tone\(freqs, type\) \{\s*if\(!matchPresentationActive\(\)\)return;/);
 assert.match(code,/function freshMatch\(\)\{resetMatchPresentation\(\);/);
 assert.match(code,/room\.phase='lobby';cameraYReady=false;cameraPhase='';resetMatchPresentation\(\);/);
});


test('retired Versus connections cannot mutate a replacement match',()=>{
 const code=read('versus.js'),start=code.indexOf('function wire(conn,resuming=false)'),end=code.indexOf('function connect(host,together=false)');
 assert.ok(start>=0&&end>start);
 const make=new Function(`let room={conn:null,phase:'connecting',host:false,other:'',otherPeer:''},connectTimer=null,lastPacket=0,events=[];const clearTimeout=()=>{},performance={now:()=>1},syncUI=()=>{},send=m=>events.push(m),onData=m=>events.push(m),queueMicrotask=()=>{},say=()=>{};
 ${code.slice(start,end)};return {room,wire,events};`);
 const api=make();const connection=peer=>({peer,open:false,handlers:{},on(k,f){this.handlers[k]=f;},close(){}});
 const old=connection('old'),next=connection('new');api.wire(old);old.handlers.data({type:'first'});assert.equal(api.events.length,1);
 api.room.conn=null;api.wire(next);old.handlers.data({type:'stale'});assert.equal(api.events.length,1);
 next.handlers.data({type:'current'});assert.equal(api.events.length,2);
 api.room.phase='playing';next.handlers.open();assert.equal(api.room.phase,'playing','delayed open must not rewind active play');
 assert.match(code,/peer\.on\('connection',conn=>\{\s*if\(room\.peer!==peer\)\{conn\.close\(\);return;\}/);
 assert.match(code,/msg\.type==='hello'&&!room\.host&&!room\.reconnecting&&\['connecting','waiting'\]\.includes\(room\.phase\)/);
});
test('match timers and layout are scoped to their owner',()=>{
 const code=read('versus.js');assert.match(code,/clearTimeout\(kickoffCallTimer\);kickoffCallTimer=null/);assert.match(code,/state\.matchId===matchId&&room\.phase==='playing'/);assert.match(code,/if\(lastLayoutPlaying!==playing\)\{\s*lastLayoutPlaying=playing;/);
});

test('match-owned star respawn and call timers are cancelled and cannot mutate successor matches',()=>{
 const code=read('versus.js'),start=code.indexOf('let starRespawnTimer='),end=code.indexOf('let shake',start);
 const cancelled=[];const make=new Function('clearTimeout',code.slice(start,end)+';return {set:()=>{starRespawnTimer=11;resetCallTimer=12;},cancel:cancelMatchTimers,read:()=>[starRespawnTimer,resetCallTimer]};');
 const api=make(id=>cancelled.push(id));api.set();api.cancel();assert.deepEqual(cancelled,[11,12]);assert.deepEqual(api.read(),[null,null]);
 assert.match(code,/starRespawnTimer=setTimeout\(\(\)=>\{starRespawnTimer=null;if\(state\.matchId===matchId&&room\.phase==='playing'/);
 assert.match(code,/resetCallTimer=setTimeout\(\(\)=>\{resetCallTimer=null;if\(state\.matchId===matchId&&room\.phase==='playing'&&state\.call===resetCall/);
 assert.match(code,/function freshMatch\(\)\{resetMatchPresentation\(\);cancelMatchTimers\(\)/);
});
