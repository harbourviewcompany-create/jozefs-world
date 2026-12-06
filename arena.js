/* JOZEF FC / ARENA: standalone top-down football game. No external APIs. */
(() => {
'use strict';
const $=id=>document.getElementById(id);
const canvas=$('arena-canvas');
if(!canvas)return;
const ctx=canvas.getContext('2d');
if(!ctx){$('arena-status').textContent='A newer browser with Canvas support is needed.';return;}
const W=420,H=600,GOAL={left:148,right:272,top:16},MATCH_LENGTH=75;
const KEY='jozefs-world-arena-v1', MATCH_SNAPSHOT_KEY='jozef-arena-match-snapshot-v1';
const systems=window.JozefArenaSystems;
if(!systems){$('arena-status').textContent='Arena game systems unavailable. Refresh to retry.';return;}
let experience=null, camera={x:210,y:300,zoom:1},replay=null,replayHistory=[],replayWait=0,joystick={x:0,y:0},lastStickSteer=0;
let padVector={x:0,y:0},padPrevious={},padConnected=false,padRaf=0;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const msg=s=>{const t=$('arena-status');if(t)t.textContent=s;};
const put=(id,s)=>{const e=$(id);if(e)e.textContent=String(s);};
const fresh=()=>({games:0,wins:0,draws:0,goals:0,best:0,stadium:0,coins:0,upgradeSpeed:0,upgradeShot:0,upgradePass:0});
function load(){
 try{
  const d=JSON.parse(localStorage.getItem(KEY)||'null');
  if(!d||typeof d!=='object'||Array.isArray(d))return fresh();
  const s=fresh();
  for(const k of Object.keys(s))s[k]=clamp(Number.isFinite(Number(d[k]))?Math.floor(Number(d[k])):0,0,99999);
  return s;
 }catch(_){return fresh();}
}
const lifetime=load();
// Wacky Rules and Ghost Races: optional, device-only extras for fun.
const WACKY_KEY='jozefs-world-wacky-v1',GHOST_KEY='jozefs-world-ghost-v1';
function loadWacky(){
 const out={choice:'off',played:0,wins:0};
 try{
  const d=JSON.parse(localStorage.getItem(WACKY_KEY)||'null');
  if(d&&typeof d==='object'&&!Array.isArray(d)){
   if(systems?.wackyChoiceValid?.(d.choice))out.choice=d.choice;
   out.played=clamp(Math.floor(Number(d.played))||0,0,99999);out.wins=clamp(Math.floor(Number(d.wins))||0,0,99999);
  }
 }catch(_){}
 return out;
}
function loadGhosts(){
 const out={mode:'off',name:'JOZEF',best:null,last:null,friend:null};
 try{
  const d=JSON.parse(localStorage.getItem(GHOST_KEY)||'null');
  if(d&&typeof d==='object'&&!Array.isArray(d)){
   if(['off','best','last','friend'].includes(d.mode))out.mode=d.mode;
   out.name=systems?.cleanGhostName?.(d.name)||'JOZEF';
   for(const k of ['best','last','friend'])out[k]=typeof d[k]==='string'&&d[k].length<=2600&&systems?.decodeGhost?.(d[k])?d[k]:null;
  }
 }catch(_){}
 return out;
}
const wackyPrefs=loadWacky(),ghostStore=loadGhosts();
const saveWacky=()=>{try{localStorage.setItem(WACKY_KEY,JSON.stringify(wackyPrefs));}catch(_){}};
const saveGhosts=()=>{try{localStorage.setItem(GHOST_KEY,JSON.stringify(ghostStore));}catch(_){}};
const saveLifetime=()=>{try{localStorage.setItem(KEY,JSON.stringify(lifetime));}catch(_){}};
let fx=systems.wackyEffects([]),coinState=systems.freshCoins(),activeGhost=null,ghostRec=null,ghostClock=0;
const venues=[
  {name:'NEIGHBOURHOOD COURT',accent:'#cafa60',need:0,rival:'THE ROOFTOP ROVERS',story:'The neighbourhood knows your name. Earn two wins to unlock the lights of Neon City.'},
  {name:'NEON CITY',accent:'#73f7da',need:2,rival:'MIDNIGHT CITY FC',story:'The city has heard about Jozef. Earn five total victories to enter the Legend Arena.'},
  {name:'LEGEND ARENA',accent:'#ffd180',need:5,rival:'THE NEON ROYALS',story:'The final gates are open. You face the city champions. Keep winning to write your own legend.'}
];
let mode='ready',time=MATCH_LENGTH,us=0,them=0,streak=0,flash=0,last=0,raf=0;
let lastFrameTick=0,rawFrameTick=0,slowFrameCount=0,stableFrameCount=0,autoBattery=false,checkpointElapsed=0;
let actor={x:210,y:494},mate={x:298,y:320},ball={x:210,y:482,owner:'actor',vx:0,vy:0};
let defenders=[],keeper={x:210,y:48},keys=new Set(),stick={x:0,y:0},target=null,shotCooldown=0,tackleCooldown=0,passCooldown=0;
const SHOT_ZONES=[{name:'LEFT POST',x:171},{name:'CENTRE',x:210},{name:'RIGHT POST',x:249}];
// Track individual touches: two directional buttons may be held together for diagonal runs.
const heldDirections=new Map();
function updateTouchVector(){
 let x=0,y=0;
 for(const dir of heldDirections.values()){x+=dir.x;y+=dir.y;}
 const len=Math.hypot(x,y);
 stick=len>1?{x:x/len,y:y/len}:{x,y};
}
let aim=0,skillCooldown=0,skillTime=0,keeperDestination=210,keeperReact=0,passRecipient=null,passRemaining=0,mateTime=0,shots=0,keeperSaves=0,lastHudTick=-1;
let passChain=0,blockedShots=0,looseBallElapsed=0,shotOrigin=null;
let rivalCarrier=-1,rivalElapsed=0,counterTime=0,counterRecoveries=0,rivalAttacks=0;
let playerVelocity={x:0,y:0},flow=0,positionResets=0;
function getSquad(){
 const api=window.JozefSquad?.getSquad?.();
 const val=api?.bonuses||{};
 return {
  speed:clamp((Number(val.speed)||0)+lifetime.upgradeSpeed*.035,0,.4),
  pass:clamp((Number(val.pass)||0)+lifetime.upgradePass*.035,0,.4),
  shot:clamp((Number(val.shot)||0)+lifetime.upgradeShot*.035,0,.4),
  defence:clamp(Number(val.defence)||0,0,.35),
  keeper:clamp(Number(val.keeper)||0,0,.35),
  lineup:{...(api?.slots||{})},
  tactic:['balanced','attack','defence'].includes(api?.tactic)?api.tactic:'balanced'
 };
}
let squad=getSquad();
// Small synthesized stadium sounds. Nothing is fetched or autoplayed.
// Jozef must enable Sound in My Club and interact with the game first.
let audioCtx=null;
function cue(event){
 if(window.JozefWorld?.getProgress?.()?.sound!==true)return;
 const Audio=window.AudioContext||window.webkitAudioContext;
 if(!Audio)return;
 try{
  if(!audioCtx)audioCtx=new Audio();
  const notes={
   start:[392,494],pass:[420],shot:[264,528],goal:[523,659,784,1046],
   save:[310,260],tackle:[220,174],victory:[523,659,784]
  }[event]||[];
  const now=audioCtx.currentTime;
  notes.forEach((hz,i)=>{
   const osc=audioCtx.createOscillator();
   const gain=audioCtx.createGain();
   osc.type=event==='goal'||event==='victory'?'triangle':'sine';
   const t=now+i*.10;
   osc.frequency.setValueAtTime(hz,t);
   gain.gain.setValueAtTime(.001,t);
   gain.gain.exponentialRampToValueAtTime(.045,t+.018);
   gain.gain.exponentialRampToValueAtTime(.001,t+.14);
   osc.connect(gain);gain.connect(audioCtx.destination);
   osc.start(t);osc.stop(t+.15);
  });
 }catch(_){/* Audio is strictly optional. Gameplay never depends on it. */}
}
function refreshGraphics(){
 const quality=experience?.prefs?.graphics||'auto';
 const cap=quality==='battery'?1:quality==='quality'?2:1.5;
 const dpr=Math.max(1,Math.min(window.devicePixelRatio||1,cap));
 const width=Math.round(W*dpr),height=Math.round(H*dpr);
 if(canvas.width!==width||canvas.height!==height){
  canvas.width=width;canvas.height=height;
 }
 ctx.setTransform(dpr,0,0,dpr,0,0);
 lastFrameTick=0;
}
refreshGraphics();
window.addEventListener('resize',refreshGraphics,{passive:true});
function resetPositions(){
 positionResets++;
 shotOrigin=null;playerVelocity={x:0,y:0};
 actor={x:210,y:493};mate={x:301,y:310};
 ball={x:actor.x,y:actor.y-14,owner:'actor',vx:0,vy:0};
 defenders=[{x:144,y:260,speed:89},{x:279,y:205,speed:90},{x:204,y:143,speed:82}];
 keeper={x:210,y:48};
 shotCooldown=0;tackleCooldown=1.2;passCooldown=0;passRecipient=null;passRemaining=0;mateTime=0;
 keeperDestination=210;keeperReact=0;passChain=0;looseBallElapsed=0;
 rivalCarrier=-1;rivalElapsed=0;counterTime=0;keys.clear();heldDirections.clear();stick={x:0,y:0};target=null;
}
function ensureShotQualityUI(){
 if($('arena-shot-quality')||!document.createElement)return;
 const c=document.querySelector('#arena .arena-aim-caption');
 const label=c?.querySelector('#arena-aim-label');
 if(!label)return;
 const span=document.createElement('span'),odds=document.createElement('b');
 odds.id='arena-shot-quality';odds.textContent='9%';
 span.append('SHOT ',odds);c.replaceChildren(span,label);
}
function hud(){
 ensureShotQualityUI();
 put('arena-score',us+' : '+them);put('arena-clock',String(Math.ceil(Math.max(0,time))).padStart(2,'0')+'s');
 const venue=venues[Math.min(venues.length-1,lifetime.stadium)];
 put('arena-venue',venue.name);put('arena-rival',venue.rival);put('arena-story',venue.story);
 put('arena-wins',lifetime.wins);put('arena-goals',lifetime.goals);
 put('arena-matches',lifetime.games);put('arena-tactic',squad.tactic.toUpperCase());
 put('arena-shots',shots);put('arena-keeper-saves',keeperSaves);
 put('arena-aim-label',SHOT_ZONES[aim].name);
 const shooter=ball.owner==='mate'?mate:actor;
 const chance=systems.flowShotProfile(systems.shotProfile(shooter.y,passChain,squad.shot+Math.min(.18,counterTime*.033),experience?.prefs.difficulty||'pro'),flow);
 put('arena-shot-quality',ball.owner==='rival'?'DEFEND':Math.round(chance.onTarget*100)+'%');
 const chanceLabel=$('arena-shot-quality');if(chanceLabel)chanceLabel.title=chance.label+' · Pass and move forward to improve your shooting chance.';

 const wackyChip=$('arena-wacky-chip');
 if(wackyChip){
  const label=fx.rules.map(id=>systems.WACKY_RULES.find(r=>r.id===id)).filter(Boolean).map(r=>r.icon+' '+r.label).join(' + ');
  wackyChip.hidden=!label||mode==='ready';wackyChip.textContent=label;
 }
 const ghostChip=$('arena-ghost-chip');
 if(ghostChip){
  const show=Boolean(activeGhost)&&mode!=='ready';ghostChip.hidden=!show;
  if(show)ghostChip.textContent='👻 '+activeGhost.name+' '+systems.ghostScoreAt(activeGhost,MATCH_LENGTH-time)+' · YOU '+us;
 }
 put('arena-skill-status',skillCooldown>0?'READY IN '+Math.ceil(skillCooldown)+'s':'SKILL READY');
 const skillButton=$('arena-skill');if(skillButton){skillButton.disabled=mode!=='playing'||skillCooldown>0;skillButton.textContent=experience?.prefs.mobileLayout==='immersive'?(ball.owner==='rival'?'TACKLE':'BOOST'):(ball.owner==='rival'?'TACKLE BURST L':'SKILL BURST L');}
 for(let i=0;i<3;i++){const b=$('arena-aim-'+i);if(b){b.setAttribute('aria-pressed',String(aim===i));b.classList.toggle('selected',aim===i);}}

 const b=$('arena-start');if(b)b.textContent=mode==='ready'?'KICK OFF →':mode==='playing'?'PAUSE':mode==='paused'?'RESUME →':'PLAY AGAIN →';
 canvas.setAttribute('aria-label','Football pitch, '+mode+'. Jozef FC '+us+' to '+them+'. '+Math.ceil(Math.max(0,time))+' seconds. Move with arrow keys or touch controls. Pass with J, shoot with K.');
}
// A short-lived, local-only checkpoint protects a match when mobile browsers
// suspend or discard a tab. Never stores accounts, contacts, or other user data.
function clearMatchSnapshot(){
 try{localStorage.removeItem?.(MATCH_SNAPSHOT_KEY);}catch(_){}
}
function saveMatchSnapshot(){
 if(mode!=='playing'&&mode!=='paused')return;
 try{
  localStorage.setItem(MATCH_SNAPSHOT_KEY,JSON.stringify({
   version:1,savedAt:Date.now(),time,us,them,shots,keeperSaves,
   actor,mate,ball,defenders,keeper,aim,skillCooldown,skillTime,
   shotCooldown,tackleCooldown,passCooldown,passChain,passRecipient,passRemaining,mateTime,keeperDestination,keeperReact,shotOrigin,looseBallElapsed,blockedShots,
   rivalCarrier,rivalElapsed,counterTime,counterRecoveries,rivalAttacks,flow,wacky:fx.rules
  }));
 }catch(_){}
}
function restoreMatchSnapshot(){
 try{
  const old=JSON.parse(localStorage.getItem(MATCH_SNAPSHOT_KEY)||'null');
  if(!old||old.version!==1||!Number.isFinite(old.savedAt)||
    Date.now()-old.savedAt>2*60*60*1000||old.savedAt>Date.now()+60000)return false;
  if(!(old.time>0&&old.time<=MATCH_LENGTH))return false;
  const validPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&
    p.x>=0&&p.x<=W&&p.y>=0&&p.y<=H;
  if(!validPoint(old.actor)||!validPoint(old.mate)||!validPoint(old.ball)||
    !validPoint(old.keeper)||!Array.isArray(old.defenders)||
    old.defenders.length!==3||!old.defenders.every(validPoint))return false;
  if(!['actor','mate','free','pass','shot','rival'].includes(old.ball.owner)||!Number.isFinite(old.ball.vx)||!Number.isFinite(old.ball.vy)||Math.abs(old.ball.vx)>1000||Math.abs(old.ball.vy)>1000||!old.defenders.every(d=>Number.isFinite(d.speed)&&d.speed>0&&d.speed<=500))return false;
  time=old.time;us=clamp(Number(old.us)||0,0,99);them=clamp(Number(old.them)||0,0,99);
  shots=clamp(Number(old.shots)||0,0,99);keeperSaves=clamp(Number(old.keeperSaves)||0,0,99);
  actor=old.actor;mate=old.mate;ball=old.ball;defenders=old.defenders;keeper=old.keeper;
  aim=clamp(Number(old.aim)||0,0,2);
  skillCooldown=clamp(Number(old.skillCooldown)||0,0,10);
  skillTime=clamp(Number(old.skillTime)||0,0,1);
  shotCooldown=clamp(Number(old.shotCooldown)||0,0,2);
  tackleCooldown=clamp(Number(old.tackleCooldown)||0,0,2);
  passCooldown=clamp(Number(old.passCooldown)||0,0,2);
  passChain=clamp(Number(old.passChain)||0,0,3);
  passRecipient=['actor','mate'].includes(old.passRecipient)?old.passRecipient:null;
  passRemaining=clamp(Number(old.passRemaining)||0,0,1.6);
  mateTime=clamp(Number(old.mateTime)||0,0,4);
  keeperDestination=clamp(Number(old.keeperDestination)||210,GOAL.left,GOAL.right);
  keeperReact=clamp(Number(old.keeperReact)||0,0,.5);
  shotOrigin=validPoint(old.shotOrigin)?old.shotOrigin:null;
  looseBallElapsed=clamp(Number(old.looseBallElapsed)||0,0,3.25);
  blockedShots=clamp(Number(old.blockedShots)||0,0,99);
  // Old snapshots omitted the intended receiver. Never grant a phantom pass.
  if(ball.owner==='pass'&&(!passRecipient||passRemaining<=0)){ball.owner='free';passRecipient=null;passRemaining=0;}
  rivalCarrier=clamp(Number(old.rivalCarrier)||0,-1,2);
  rivalElapsed=clamp(Number(old.rivalElapsed)||0,0,10);
  counterTime=clamp(Number(old.counterTime)||0,0,6);
  counterRecoveries=clamp(Number(old.counterRecoveries)||0,0,99);
  rivalAttacks=clamp(Number(old.rivalAttacks)||0,0,99);
  flow=clamp(Number(old.flow)||0,0,100);
  fx=systems.wackyEffects(Array.isArray(old.wacky)?old.wacky.slice(0,2):[]);coinState=systems.freshCoins();activeGhost=null;ghostRec=null;
  if(ball.owner==='rival'&&rivalCarrier<0)return false;
  squad=getSquad();mode='paused';playerVelocity={x:0,y:0};last=0;lastFrameTick=0;rawFrameTick=0;
  return true;
 }catch(_){return false;}
}
function start(){
 clearMatchSnapshot();checkpointElapsed=0;
 mode='playing';time=MATCH_LENGTH;us=0;them=0;streak=0;flash=0;last=0;
 shots=0;keeperSaves=0;blockedShots=0;counterRecoveries=0;rivalAttacks=0;flow=0;skillCooldown=0;skillTime=0;lastHudTick=-1;
 camera={x:210,y:300,zoom:1};replay=null;replayHistory=[];replayWait=0;joystick={x:0,y:0};padVector={x:0,y:0};experience?.reset();
 squad=getSquad();resetPositions();
 fx=systems.wackyEffects(systems.rulesForChoice(wackyPrefs.choice,Math.random));coinState=systems.freshCoins();
 activeGhost=ghostStore.mode==='off'?null:systems.decodeGhost(ghostStore[ghostStore.mode]);
 ghostRec={samples:[[actor.x,actor.y]],goals:[]};ghostClock=0;
 hud();cue('start');
 const twist=fx.rules.map(id=>systems.WACKY_RULES.find(r=>r.id===id)).filter(Boolean).map(r=>r.icon+' '+r.label).join(' + ');
 msg(twist?'WACKY RULES: '+twist+'! '+(activeGhost?'Race the ghost too!':'Have fun!'):
  activeGhost?'KICK OFF! Race '+activeGhost.name+"'s ghost — beat its goals!":'KICK OFF! Move, pass to your teammate, and shoot into the top goal.');
 last=0;lastFrameTick=0;rawFrameTick=0;
 cancelAnimationFrame(raf);raf=requestAnimationFrame(loop);
}
function pause(){
 if(mode==='playing'){mode='paused';clearCharge();cancelAnimationFrame(raf);keys.clear();heldDirections.clear();stick={x:0,y:0};joystick={x:0,y:0};padVector={x:0,y:0};experience?.clearJoystick();last=0;
  // Paused and restored matches show the complete field, including both goals.
  // Normal smooth follow-camera resumes when the match continues.
  camera={x:210,y:300,zoom:1};
  playerVelocity={x:0,y:0};
  saveMatchSnapshot();msg('Half-time breather. Your score is safe.');}
 else if(mode==='paused'){mode='playing';last=0;msg('Back on the ball!');raf=requestAnimationFrame(loop);}
 hud();
}
function end(){
 if(mode!=='playing')return;
 clearMatchSnapshot();
 mode='over';cancelAnimationFrame(raf);keys.clear();heldDirections.clear();stick={x:0,y:0};joystick={x:0,y:0};padVector={x:0,y:0};experience?.clearJoystick();
 lifetime.games=Math.min(99999,lifetime.games+1);
 lifetime.goals=Math.min(99999,lifetime.goals+us);
 lifetime.best=Math.max(lifetime.best,us);
 const won=us>them;
 if(won)lifetime.wins=Math.min(99999,lifetime.wins+1);
 else if(us===them)lifetime.draws=Math.min(99999,lifetime.draws+1);
 lifetime.stadium=lifetime.wins>=5?2:lifetime.wins>=2?1:0;
 const unlocked=won&&(lifetime.wins===2||lifetime.wins===5);

 try{localStorage.setItem(KEY,JSON.stringify(lifetime));}catch(_){}
 window.JozefWorld?.record?.('arena',{result:won?'win':us===them?'draw':'loss',goals:us});
 if(won)cue('victory');
 const result=won?'VICTORY!':us===them?'A HARD-FOUGHT DRAW.':'FULL TIME. REMATCH?';
 let extra='';
 try{extra=finishExtras(won);}catch(_){/* Wacky Rules and ghosts are extras: a full-time result never depends on them. */}
 msg(result+' '+us+'–'+them+'. '+(unlocked?'NEW STADIUM UNLOCKED!':won?'Your club has earned a win!':'Every match builds your skills.')+extra);
 finishReplay();
 window.dispatchEvent?.(new Event('jozef:progress'));
 // A fully finished match counts toward today's shared HQ activities.
 window.dispatchEvent?.(new Event('jozef:arena-completed'));
 hud();draw();experience?.finish({won,us,them,shots,saves:keeperSaves});
}
function finishExtras(won){
 let text='';
 const played=fx.rules.length>0;
 if(played){
  wackyPrefs.played=Math.min(99999,wackyPrefs.played+1);
  if(won){wackyPrefs.wins=Math.min(99999,wackyPrefs.wins+1);text+=' WACKY WIN #'+wackyPrefs.wins+'!';}
  saveWacky();
 }
 if(coinState.collected>0)text+=' '+coinState.collected+' GOLD COIN'+(coinState.collected===1?'':'S')+' GRABBED!';
 if(activeGhost){
  const mine={us,them},theirs={us:activeGhost.us,them:activeGhost.them};
  const better=systems.ghostRank(mine)>systems.ghostRank(theirs);
  text+=better?' YOU BEAT '+activeGhost.name+"'S GHOST ("+activeGhost.us+'–'+activeGhost.them+')!':
   systems.ghostRank(mine)===systems.ghostRank(theirs)?' YOU TIED THE GHOST!':' THE GHOST WON '+activeGhost.us+'–'+activeGhost.them+'. TRY AGAIN!';
 }
 if(ghostRec){
  const rec={name:ghostStore.name,us,them,goals:ghostRec.goals,rules:fx.rules,samples:ghostRec.samples};
  const code=systems.encodeGhost(rec);
  if(code){
   ghostStore.last=code;
   const old=ghostStore.best?systems.decodeGhost(ghostStore.best):null;
   if(!old||systems.ghostRank(rec)>systems.ghostRank(old))ghostStore.best=code;
   saveGhosts();
  }
  ghostRec=null;
 }
 refreshExtrasUI();
 return text;
}
function move(deltaX,deltaY,dt){
 const position=systems.movePlayer(actor,playerVelocity,
  {x:deltaX,y:deltaY},dt,190*(1+squad.speed),skillTime>0?1.85:1,fx.grip);
 actor.x=position.x;actor.y=position.y;
 playerVelocity={x:position.vx,y:position.vy};
}
function receive(){
 if(ball.owner!=='free')return;
 if(dist(ball,actor)<25*fx.pickup){ball.owner='actor';passChain=0;msg('POSSESSION! Advance or pass to find a better shot.');}
 else if(dist(ball,mate)<24*fx.pickup){ball.owner='mate';passChain=0;msg('Great recovery! Get closer to goal for the shot.');}
}
function setAim(i){
 if(!Number.isInteger(i)||i<0||i>=SHOT_ZONES.length)return;
 aim=i;hud();
 if(mode==='playing')msg('AIM SET: '+SHOT_ZONES[aim].name+'. Create space, then shoot!');
}
function skillMove(){
 if(mode!=='playing'||replay||skillCooldown>0)return;
 skillCooldown=5.5;skillTime=.66;experience?.haptic(20);
 const defending=ball.owner==='rival';
 const targets=defending?[]:systems.feintTargets(actor,defenders);
 for(const i of targets)defenders[i].stun=.82;
 if(targets.length)flow=systems.flowChange(flow,'feint');
 msg(defending?'TACKLE BURST! CLOSE DOWN THE BALL CARRIER!':
  targets.length?'FEINT! DEFENDER WRONG-FOOTED — RUN INTO SPACE!':
  'SKILL BURST! EXPLODE INTO SPACE!');
 hud();
}
function pass(){
 if(mode!=='playing'||replay||passCooldown>0)return;
 if(ball.owner!=='actor'&&ball.owner!=='mate'){msg('Recover the ball first!');return;}
 const sender=ball.owner==='actor'?actor:mate;
 const receiver=ball.owner==='actor'?mate:actor;
 const gap=dist(sender,receiver);
 if(gap>345){msg('Your teammate is too far away. Move closer!');return;}
 passRecipient=ball.owner==='actor'?'mate':'actor';
 const origin={x:sender.x,y:sender.y-8};
 const runner=passRecipient==='mate'?(counterTime>0?systems.counterSupportTarget(actor,mate,defenders,counterTime):systems.teammateDestination(actor,mate,squad.tactic,defenders)):null;
 const kick=systems.passVelocity(origin,receiver,runner,470*(1+squad.pass));
 ball={...origin,vx:kick.vx,vy:kick.vy,owner:'pass'};passRemaining=kick.seconds;
 passCooldown=.48;cue('pass');experience?.haptic(12);
 msg(passRecipient==='mate'?'PASS INTO SPACE! Find your teammate.':'RETURN PASS! Move to receive the ball.');
}
function shoot(holdCharge=0){
 if(mode!=='playing'||replay||shotCooldown>0)return;
 if(ball.owner!=='actor'&&ball.owner!=='mate'){msg('Get possession first!');return;}
 const p=ball.owner==='mate'?mate:actor;
 // Intentional corner aiming beats random, unstoppable goalkeeper animations.
 // Short-range attempts have tighter accuracy. Squad strength helps long shots.
 const quality=systems.flowShotProfile(systems.shotProfile(p.y,passChain,squad.shot+Math.min(.18,counterTime*.033)+Math.min(.06,holdCharge*.06),experience?.prefs.difficulty||'pro'),flow);
 const flowShot=Boolean(quality.flow);
 if(flowShot)flow=systems.flowChange(flow,'used');
 const placement=systems.shotTarget(aim,SHOT_ZONES,quality,Math.random(),Math.random(),GOAL.left,GOAL.right);
 const goalX=placement.x;
 const dy=GOAL.top-p.y,dx=goalX-p.x,div=Math.max(1,Math.hypot(dx,dy));
 const power=490+110*squad.shot+Math.min(1,Math.max(0,holdCharge))*100;
 ball={x:p.x,y:p.y-7,vx:dx/div*power,vy:dy/div*power,owner:'shot'};
 shotOrigin={x:ball.x,y:ball.y};
 // Keeper has to guess and commit. A save is earned, not guaranteed.
 keeperDestination=systems.keeperCommit(aim,SHOT_ZONES,experience?.prefs.difficulty||'pro',Math.random());
 keeperReact=.16/(systems.DIFFICULTIES[experience?.prefs.difficulty||'pro']?.keeper||1);shotCooldown=.65;mateTime=0;shots++;streak=.45;cue('shot');experience?.haptic(22);experience?.record('shots');
 msg(flowShot?'FLOW SHOT! POWERED-UP FINISH!':p.y>360?'LONG SHOT! Get closer or pass for a better chance.':
  'SHOOTING AT THE '+SHOT_ZONES[aim].name+'! '+(quality.passBonus?'GREAT BUILDUP!':'FIND THE CORNER!'));
 hud();
}
function resetAfterMiss(){
 flow=systems.flowChange(flow,'miss');
 resetPositions();shotCooldown=.8;flash=-.08;
 msg('OFF TARGET! BRING THE BALL FORWARD AND TRY AGAIN.');hud();
}
// Rival possession is a real, playable defensive phase, not an instant reset.
function rivalTakeover(index,reason='BALL LOST! CHASE THE RIVAL AND WIN IT BACK!'){
 if(mode!=='playing'||!defenders.length)return;
 rivalCarrier=clamp(Math.floor(index),0,defenders.length-1);
 const rival=defenders[rivalCarrier];
 ball={x:rival.x,y:rival.y-12,vx:0,vy:0,owner:'rival'};
 rivalElapsed=0;counterTime=0;passChain=0;passRecipient=null;passRemaining=0;mateTime=0;
 flow=systems.flowChange(flow,'lost');
 tackleCooldown=.75;looseBallElapsed=0;flash=-.14;cue('tackle');
 msg(reason);hud();
}
function recoverCounter(who){
 rivalCarrier=-1;rivalElapsed=0;counterTime=4.2;passChain=0;
 const winner=who==='mate'?mate:actor;
 ball={x:winner.x,y:winner.y-13,vx:0,vy:0,owner:who};
 tackleCooldown=1.25;passCooldown=0;looseBallElapsed=0;
 counterRecoveries++;flow=systems.flowChange(flow,'recovery');experience?.haptic([16,25,16]);
 msg(who==='mate'?'TEAMMATE WINS IT! PASS BACK TO JOZEF OR SHOOT!':
  'BALL WON! FAST BREAK — PASS TO YOUR RUNNER OR DRIBBLE!');
 hud();
}
function finishRivalAttack(){
 if(ball.owner!=='rival')return;
 rivalAttacks++;
 const carrier=defenders[rivalCarrier]||{x:210,y:535};
 const cover=Math.min(1,squad.defence*.8+squad.keeper*.9);
 const chance=systems.rivalThreatChance(carrier.y,experience?.prefs.difficulty||'pro',
  cover,dist(mate,carrier));
 if(Math.random()<chance){
  them++;flash=-.65;cue('tackle');resetPositions();
  msg('RIVALS SCORE AFTER A COUNTER! WIN THE BALL BACK!');
  if(them>=4){end();return;}
  hud();
 }else{
  keeperSaves++;recoverCounter('mate');cue('save');
  msg('YOUR TEAM STOPS THE COUNTER! BREAK FOR THE OTHER GOAL!');
 }
}
function updateRivalBreak(dt,difficulty){
 rivalElapsed+=dt;
 const runner=defenders[rivalCarrier];
 if(!runner){resetPositions();return;}
 const dest=systems.rivalRunTarget(runner,actor,rivalElapsed,
  experience?.prefs.difficulty||'pro');
 const dx=dest.x-runner.x,dy=dest.y-runner.y,length=Math.hypot(dx,dy);
 const speed=(94+10*Math.min(rivalElapsed,2))*difficulty.speed;
 if(length>1){
  const step=Math.min(length,speed*dt);
  runner.x=clamp(runner.x+dx/length*step,24,396);
  runner.y=clamp(runner.y+dy/length*step,80,545);
 }
 ball.x=runner.x;ball.y=runner.y-12;
 // Teammate chases the ball, providing an assisted defensive recovery.
 const tx=runner.x+(runner.x<210?17:-17),ty=runner.y+12;
 const mdx=tx-mate.x,mdy=ty-mate.y,ml=Math.hypot(mdx,mdy);
 if(ml>1){
  const step=Math.min(ml,(116+20*squad.defence)*dt);
  mate.x=clamp(mate.x+mdx/ml*step,24,396);
  mate.y=clamp(mate.y+mdy/ml*step,100,565);
 }
 if(dist(actor,runner)<(skillTime>0?48:30)){recoverCounter('actor');return;}
 if(dist(mate,runner)<23){recoverCounter('mate');return;}
 if(runner.y>=528||rivalElapsed>=6.25)finishRivalAttack();
}
function loseBall(tackler){
 if(tackleCooldown>0||ball.owner==='rival')return;
 const index=Number.isInteger(tackler)?tackler:Math.max(0,defenders.findIndex(d=>dist(d,actor)<40));
 rivalTakeover(index);
}
function startReplay(title){
 if(mode!=='playing'||replayHistory.length<6||window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)return;
 replay={title,frames:replayHistory.slice(-27),elapsed:0,duration:1.25};
 const banner=$('arena-replay-banner');if(banner){banner.hidden=false;banner.textContent=title+' · REPLAY · TAP PITCH TO SKIP';}
}
function captureHistory(dt){
 replayWait+=dt;if(replayWait<.057)return;
 replayWait=0;
 replayHistory.push({
  actor:{...actor},mate:{...mate},ball:{...ball},
  defenders:defenders.map(d=>({...d})),keeper:{...keeper},
  camera:{...camera},phase:MATCH_LENGTH-time,
  rivalCarrier,counterTime,aim,skillTime,flash,flow
 });
 if(replayHistory.length>37)replayHistory.shift();
}
function finishReplay(){
 replay=null;
 const banner=$('arena-replay-banner');if(banner)banner.hidden=true;
}
function goal(){
 const finish=passChain>=2?'ONE-TWO MAGIC!':passChain>=1?'TEAMWORK GOAL!':counterTime>0?'FAST-BREAK FINISH!':'GOOOOOAL!';
 us+=1;ghostRec?.goals?.push(Math.round((MATCH_LENGTH-time)*10)/10);flow=systems.flowChange(flow,'goal');flash=.75;cue('goal');experience?.haptic([40,40,40]);experience?.record('goals');startReplay('GOAL');
 msg(finish+' JOZEF FC SCORES! '+us+'–'+them);
 if(us>=5){resetPositions();end();return;}
 resetPositions();
}
function update(dt){
 time-=dt;flash=flash>0?Math.max(0,flash-dt):Math.min(0,flash+dt);
 skillCooldown=Math.max(0,skillCooldown-dt);skillTime=Math.max(0,skillTime-dt);
 counterTime=Math.max(0,counterTime-dt);
 if(ghostRec){
  ghostClock+=dt;
  while(ghostClock>=systems.GHOST_STEP){ghostClock-=systems.GHOST_STEP;if(ghostRec.samples.length<380)ghostRec.samples.push([actor.x,actor.y]);}
 }
 if(fx.coins){
  const grabbed=systems.stepCoins(coinState,dt,actor,Math.random);
  if(grabbed){
   lifetime.coins=Math.min(99999,lifetime.coins+grabbed);saveLifetime();
   flow=systems.flowChange(flow,'feint');cue('pass');experience?.haptic(10);
   msg('GOLD COIN! +'+grabbed+' STAR'+(grabbed===1?'':'S')+' · '+coinState.collected+' THIS MATCH');
  }
 }
 keeperReact=Math.max(0,keeperReact-dt);
 shotCooldown=Math.max(0,shotCooldown-dt);passCooldown=Math.max(0,passCooldown-dt);
 tackleCooldown=Math.max(0,tackleCooldown-dt);
 let dx=stick.x+joystick.x+padVector.x+(keys.has('ArrowRight')||keys.has('d')?1:0)-(keys.has('ArrowLeft')||keys.has('a')?1:0);
 let dy=stick.y+joystick.y+padVector.y+(keys.has('ArrowDown')||keys.has('s')?1:0)-(keys.has('ArrowUp')||keys.has('w')?1:0);
 if(target){
  const td=dist(actor,target);
  if(td>10){dx=target.x-actor.x;dy=target.y-actor.y;}else target=null;
 }
 if(fx.mirror){dx=-dx;dy=-dy;}
 move(dx,dy,dt);
 const difficulty=systems.DIFFICULTIES[experience?.prefs.difficulty||'pro']||systems.DIFFICULTIES.pro;
 if(ball.owner==='rival'){
  updateRivalBreak(dt,difficulty);
  if(time<=0){time=0;end();return;}
  if(Math.ceil(time*5)!==lastHudTick){lastHudTick=Math.ceil(time*5);hud();}
  return;
 }
 if(ball.owner==='actor'){ball.x=actor.x;ball.y=actor.y-15;}
 if(ball.owner==='mate'){ball.x=mate.x;ball.y=mate.y-12;mateTime+=dt;}
 const wanted=counterTime>0?systems.counterSupportTarget(actor,mate,defenders,counterTime):systems.teammateDestination(actor,mate,squad.tactic,defenders);
 const dir=dist(wanted,mate);
 if(dir>5){mate.x+=(wanted.x-mate.x)/dir*Math.min(dir,(counterTime>0?160:squad.tactic==='attack'?125:96)*dt);mate.y+=(wanted.y-mate.y)/dir*Math.min(dir,(counterTime>0?165:112)*dt);}
 // Hold possession long enough for the player to request a return pass.
 // Teammates make a shot of their own after a brief window.
 if(ball.owner==='mate'){
  mate.y=Math.max(138,mate.y-115*dt);
  if(mateTime>1.7&&mate.y<330&&shotCooldown<=0)shoot();
 }
 const leader=ball.owner==='mate'?mate:actor;
 for(let i=0;i<defenders.length;i++){
  const d=defenders[i];
  if(d.stun>0){d.stun=Math.max(0,d.stun-dt);continue;}
  const dest=systems.defenderDestination(i,d,actor,mate,ball);
  const distance=dist(d,dest);
  if(distance>3){
   const movement=Math.min(distance,d.speed*difficulty.speed*(1+Math.max(0,lifetime.wins)*.012)*dt);
   d.x=clamp(d.x+(dest.x-d.x)/distance*movement,22,398);
   d.y=clamp(d.y+(dest.y-d.y)/distance*movement,80,535);
  }
  if((ball.owner==='actor'||ball.owner==='mate')&&dist(d,leader)<22*difficulty.pressure&&tackleCooldown<=0&&skillTime<=0){
   loseBall(i);return;
  }
 }
 // The goalkeeper commits toward the chosen post after a realistic reaction delay.
 const keeperAim=ball.owner==='shot'?keeperDestination:210;
 const keeperSpeed=(ball.owner==='shot'&&keeperReact<=0?138:ball.owner==='shot'?0:72)*(systems.DIFFICULTIES[experience?.prefs.difficulty||'pro']?.keeper||1);
 keeper.x+=clamp(keeperAim-keeper.x,-keeperSpeed*dt,keeperSpeed*dt);
 if(ball.owner==='pass'){
  const receiving=passRecipient==='mate'?mate:actor;
  const next={x:ball.x+ball.vx*dt,y:ball.y+ball.vy*dt};
  const hit=systems.passContact(ball,next,receiving,tackleCooldown<=0?defenders:[],difficulty.pressure);
  if(hit?.kind==='intercept'){rivalTakeover(hit.index,'PASS INTERCEPTED! PRESS THE CARRIER!');return;}
  if(hit?.kind==='receive'){
   ball.owner=passRecipient;passRecipient=null;passRemaining=0;mateTime=0;ball.vx=0;ball.vy=0;
   ball.x=receiving.x;ball.y=receiving.y-13;
   passChain=Math.min(3,passChain+1);
   flow=systems.flowChange(flow,'pass');
   if(passChain>=2)flow=systems.flowChange(flow,'oneTwo');
   experience?.record('passes');hud();
   msg(ball.owner==='mate'?'PASS COMPLETE! Press PASS again for the one-two.':'ONE-TWO COMPLETE! SHOOT!');
  }else{
   ball.x=next.x;ball.y=next.y;passRemaining-=dt;
   if(passRemaining<=0||ball.x<14||ball.x>406||ball.y<64||ball.y>578){
    ball.x=clamp(ball.x,14,406);ball.y=clamp(ball.y,64,578);
    ball.owner='free';ball.vx*=.35;ball.vy*=.35;passRecipient=null;passRemaining=0;passChain=0;looseBallElapsed=0;
    msg('LOOSE PASS! Chase the ball and recover possession.');
   }
  }
 }
 if(ball.owner==='shot'||ball.owner==='free'){
  ball.x+=ball.vx*dt;ball.y+=ball.vy*dt;
  // Shots travel through the actual defenders. A clear passing or dribbling
  // lane earns the chance to test the goalkeeper.
  if(ball.owner==='shot'){
   // A defender can block a shot along its flight, not instantly erase it
   // at Jozef's feet. This creates a real reward for dribbling into space.
   const travelled=shotOrigin?dist(ball,shotOrigin):40;
   const blocker=travelled>34?defenders.find(d=>d.y<=ball.y+8&&
     dist(d,ball)<18*difficulty.pressure):null;
   if(blocker){
    ball.owner='free';looseBallElapsed=0;ball.vx=(ball.x-blocker.x)*6;
    ball.vy=175;blockedShots++;flash=-.15;
    cue('save');msg('SHOT BLOCKED! MOVE INTO SPACE AND TRY AGAIN.');
   }
  }
  if(ball.owner==='free'){
   // Rivals can collect a rebound if Jozef does not win the race.
   if(looseBallElapsed>.45){
    const winner=defenders.findIndex(d=>dist(d,ball)<22*difficulty.pressure);
    if(winner>=0){rivalTakeover(winner,'RIVAL COLLECTS THE REBOUND! CHASE HIM!');return;}
   }
   ball.vx*=Math.max(0,1-fx.friction*dt);ball.vy*=Math.max(0,1-fx.friction*dt);
   receive();
   if(ball.owner==='free'){
    looseBallElapsed+=dt;
    if(looseBallElapsed>3.25){
     resetPositions();shotCooldown=.65;
     msg('BALL RECOVERED! START A NEW ATTACK.');
     hud();return;
    }
   }else looseBallElapsed=0;
  }
  if(ball.owner==='shot'&&ball.y<64&&Math.abs(ball.x-keeper.x)<18*(systems.DIFFICULTIES[experience?.prefs.difficulty||'pro']?.keeper||1)){
    ball.owner='free';looseBallElapsed=0;ball.vy=220;ball.vx=ball.x<keeper.x?-85:85;
    keeperSaves++;cue('save');msg('WHAT A SAVE! FOLLOW UP ON THE REBOUND!');flash=-.22;experience?.haptic([15,30,15]);startReplay('GREAT SAVE');
  }else if(ball.owner==='shot'&&ball.y<=22){
    if(ball.x>GOAL.left&&ball.x<GOAL.right){goal();return;}
    resetAfterMiss();return;
  }
  if(ball.x<14||ball.x>406){ball.x=clamp(ball.x,14,406);ball.vx*=-fx.bounce;}
  if(ball.y>578){
   if(ball.owner==='free'){
    resetPositions();shotCooldown=.65;
    msg('OUT OF PLAY! RESTART AND BUILD AN ATTACK.');hud();return;
   }
   ball.y=578;ball.vy=-90;
  }
 }
 if(time<=0){time=0;end();return;}
 if(Math.ceil(time*5)!==lastHudTick){lastHudTick=Math.ceil(time*5);hud();}
}
function round(x,y,w,h,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
function player(x,y,color,number){
 ctx.shadowColor=color;ctx.shadowBlur=18;
 round(x-14,y-10,28,26,10,color);ctx.shadowBlur=0;
 ctx.fillStyle='#06171d';ctx.font='800 12px system-ui';ctx.textAlign='center';ctx.fillText(String(number),x,y+4);
 ctx.fillStyle='#e7b898';ctx.beginPath();ctx.arc(x,y-22,8,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#2a2422';ctx.beginPath();ctx.arc(x,y-24,8,Math.PI,0);ctx.fill();
 ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(x-2.4,y-22,1.4,0,Math.PI*2);ctx.arc(x+2.4,y-22,1.4,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#243044';ctx.beginPath();ctx.arc(x-2.3,y-22,.6,0,Math.PI*2);ctx.arc(x+2.3,y-22,.6,0,Math.PI*2);ctx.fill();
}
function draw(){
 const sample=replay&&replay.frames.length?
   replay.frames[Math.min(replay.frames.length-1,Math.floor(replay.elapsed/replay.duration*replay.frames.length))]:null;
 // Presentation layer is isolated from the physics. If graphics are blocked by
 // an older device, fall back to the original playable canvas renderer.
 if(window.JozefArenaGraphics?.render){
  try{
   const phaseNow=sample?.phase??(MATCH_LENGTH-time);
   const ghostPos=activeGhost&&(mode==='playing'||mode==='paused')?systems.ghostAt(activeGhost,phaseNow):null;
   const clubDesign=window.JozefClubDesign?.get?.();
   window.JozefArenaGraphics.render(ctx,{
    wacky:fx,coins:coinState.list,ghost:ghostPos?{x:ghostPos.x,y:ghostPos.y,name:activeGhost.name}:null,
    club:clubDesign&&clubDesign.custom?{primary:clubDesign.primary,secondary:clubDesign.secondary}:null,
    venue:venues[Math.min(lifetime.stadium,2)].name,stadium:lifetime.stadium,
    actor:sample?.actor||actor,mate:sample?.mate||mate,ball:sample?.ball||ball,
    defenders:sample?.defenders||defenders,keeper:sample?.keeper||keeper,
    rivalCarrier:sample?.rivalCarrier??rivalCarrier,counterTime:sample?.counterTime??counterTime,
    flow:sample?.flow??flow,
    advice:systems.tacticalRead(sample?.actor||actor,sample?.mate||mate,
     sample?.defenders||defenders,sample?.ball||ball,SHOT_ZONES[aim].x,
     systems.shotProfile((sample?.ball?.owner==='mate'?sample.mate:sample?.actor||actor).y,
       passChain,squad.shot,experience?.prefs.difficulty||'pro').onTarget),
    playerSpeed:Math.hypot(playerVelocity.x,playerVelocity.y),
    passChain, squad,identity:{
      ...(window.JozefWorld?.getProgress?.()||{}),
      ...(experience?.kitColor()?{kit:experience.kitColor()}:{})
    },camera:sample?.camera||camera,
    shotZones:SHOT_ZONES,aim:sample?.aim??aim,phase:sample?.phase??(MATCH_LENGTH-time),
    skillTime:sample?.skillTime??skillTime,flash:sample?.flash??flash,streak,time,us,them,mode:replay?'playing':mode,
    reducedMotion:Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches)
   });
   return;
  }catch(_){/* Keep football playable with the classic renderer. */}
 }
 const venue=venues[Math.min(lifetime.stadium,2)];
 const grad=ctx.createLinearGradient(0,0,0,H);
 if(lifetime.stadium>=2){grad.addColorStop(0,'#59442b');grad.addColorStop(.55,'#6a5540');grad.addColorStop(1,'#2b2b33');}
 else if(lifetime.stadium===1){grad.addColorStop(0,'#07435a');grad.addColorStop(.55,'#145b65');grad.addColorStop(1,'#092c45');}
 else{grad.addColorStop(0,'#0a463a');grad.addColorStop(.55,'#105443');grad.addColorStop(1,'#06302b');}
 ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
 for(let y=0;y<H;y+=80){ctx.fillStyle=y%160===0?'#eaffbd09':'#00000006';ctx.fillRect(0,y,W,80);}
 ctx.strokeStyle='#e6ffe763';ctx.lineWidth=2.3;
 ctx.strokeRect(18,20,384,562);
 ctx.beginPath();ctx.moveTo(18,300);ctx.lineTo(402,300);ctx.stroke();
 ctx.beginPath();ctx.arc(210,300,59,0,Math.PI*2);ctx.stroke();
 ctx.strokeRect(110,20,200,115);ctx.strokeRect(151,20,118,43);
 ctx.strokeRect(110,465,200,117);ctx.strokeRect(151,538,118,43);
 round(148,3,124,18,4,'#d3fe77');
 ctx.strokeStyle='#d3fe77';ctx.strokeRect(156,0,108,11);
 ctx.textAlign='center';ctx.fillStyle='#d6f6e9';ctx.font='800 13px system-ui';ctx.fillText('JOZEF FC // '+venue.name,210,593);
 // Defenders, keeper, partner and captain.
 for(const d of defenders)player(d.x,d.y,'#fb8170','X');
 player(keeper.x,48,'#ffca67','GK');
 // The squad Jozef builds is represented on the pitch, not just in menus.
 const shirts={rookie:'11',goal:'9',explorer:'7',captain:'10',scholar:'8',super:'11',champion:'99'};
 const teammateNo=shirts[squad.lineup.mid||squad.lineup.striker]||'7';
 const defenderNo=shirts[squad.lineup.back]||'5';
 const goalkeeperNo=shirts[squad.lineup.keeper]||'1';
 player(210+(actor.x-210)*.12,535,'#7bb9e7',defenderNo);
 player(210,560,'#eec875',goalkeeperNo);
 player(mate.x,mate.y,'#70dceb',teammateNo);
 const identity=window.JozefWorld?.getProgress?.()||{};
 const jersey=/^#[0-9a-fA-F]{6}$/.test(identity.kit)?identity.kit:'#d4fb73';
 const number=Number.isInteger(identity.number)&&identity.number>=1&&identity.number<=99?identity.number:11;
 // Translucent target, speed trail and directional shot preview.
 const targetX=SHOT_ZONES[aim].x;
 ctx.strokeStyle='#edffad88';ctx.lineWidth=2;
 ctx.beginPath();ctx.arc(targetX,17,14,0,Math.PI*2);ctx.stroke();
 ctx.fillStyle='#d9ff8c';ctx.font='800 11px system-ui';ctx.fillText('↓',targetX,34);
 if(ball.owner==='actor'){
   ctx.strokeStyle='#d0ff9580';ctx.setLineDash([5,5]);
   ctx.beginPath();ctx.moveTo(actor.x,actor.y-17);ctx.lineTo(targetX,25);ctx.stroke();ctx.setLineDash([]);
 }
 if(skillTime>0){
   ctx.strokeStyle='#caff91';ctx.lineWidth=3;ctx.beginPath();
   ctx.arc(actor.x,actor.y,25+Math.round(skillTime*8),0,Math.PI*2);ctx.stroke();
 }
 player(actor.x,actor.y,jersey,number);
 ctx.shadowColor=ball.owner==='shot'?'#ffe970':'#c9faff';ctx.shadowBlur=16;
 ctx.beginPath();ctx.arc(ball.x,ball.y,8,0,Math.PI*2);
 ctx.fillStyle='#fffbe5';ctx.fill();ctx.shadowBlur=0;
 ctx.font='11px system-ui';ctx.fillStyle='#173934';ctx.fillText('✦',ball.x,ball.y+4);
 if(flash){
  ctx.fillStyle=flash>0?'#d0ff4450':'#fa353535';ctx.fillRect(0,0,W,H);
  if(flash>0){
   ctx.fillStyle='#e5ffb8';ctx.textAlign='center';
   ctx.font='900 66px Impact,system-ui';ctx.fillText('GOOOAL!',210,290);
   ctx.font='800 17px system-ui';ctx.fillText('JOZEF FC // '+us+'–'+them,210,321);
  }
 }
 if(mode!=='playing'){
  ctx.fillStyle='#061a23cc';ctx.fillRect(15,210,390,166);
  ctx.textAlign='center';ctx.fillStyle='#dcfe92';ctx.font='900 39px Impact,system-ui';
  ctx.fillText(mode==='ready'?'YOUR PITCH. YOUR RULES.':mode==='paused'?'PAUSED':'FULL TIME',210,273);
  ctx.fillStyle='#e6fbf2';ctx.font='700 16px system-ui';
  ctx.fillText(mode==='ready'?'MOVE • PASS • SHOOT':mode==='paused'?'RESUME WHEN READY':us+' : '+them+'  /  PLAY AGAIN',210,312);
 }
}
function loop(t){
 if(mode!=='playing')return;
 if($('arena')?.classList?.contains('active')===false){pause();draw();return;}
 const graphics=experience?.prefs?.graphics||'auto';
 const rawDelta=rawFrameTick?Math.max(0,t-rawFrameTick):16.667;
 rawFrameTick=t;
 if(graphics==='auto'){
  if(rawDelta>23){slowFrameCount=Math.min(90,slowFrameCount+1);stableFrameCount=0;}
  else {slowFrameCount=Math.max(0,slowFrameCount-2);if(autoBattery&&rawDelta<19)stableFrameCount++;else stableFrameCount=0;}
  if(slowFrameCount>35)autoBattery=true;
  if(stableFrameCount>200){autoBattery=false;slowFrameCount=0;stableFrameCount=0;}
 }
 const fps=graphics==='battery'||(graphics==='auto'&&autoBattery)?30:60;
 if(lastFrameTick&&t-lastFrameTick<(1000/fps)-.7){
  raf=requestAnimationFrame(loop);
  return;
 }
 lastFrameTick=t;
 // Thumb charging is driven by a lightweight pointer-held timer, independent
 // of physics frame throttling. Gameplay should never freeze the power meter.
 const dt=last?clamp((t-last)/1000,0,.037):0;last=t;
 if(replay){
  replay.elapsed+=dt;
  if(replay.elapsed>=replay.duration)finishReplay();
 }else if(dt){
  checkpointElapsed+=dt;
  if(checkpointElapsed>=2.5){checkpointElapsed=0;saveMatchSnapshot();}
  captureHistory(dt);update(dt);
  camera=systems.cameraFor(actor,ball,mode,camera,dt,
   Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches),experience?.prefs.camera!==false);
 }
 draw();
 if(mode==='playing')raf=requestAnimationFrame(loop);
}
function bindMove(id,x,y){
 const b=$(id);if(!b)return;
 function down(ev){
  if(mode!=='playing')return;
  ev.preventDefault();
  // Separate pointer IDs allow iPhone players to hold up+left, up+right, etc.
  const key=ev.pointerId==null?id:ev.pointerId;
  heldDirections.set(key,{x,y});
  updateTouchVector();target=null;
  b.classList.add('is-pressed');
  if(b.setPointerCapture&&ev.pointerId!=null){
   try{b.setPointerCapture(ev.pointerId);}catch(_){}
  }
 }
 function up(ev){
  heldDirections.delete(ev.pointerId==null?id:ev.pointerId);
  updateTouchVector();
  if(![...heldDirections.values()].some(d=>d.x===x&&d.y===y))b.classList.remove('is-pressed');
 }
 b.addEventListener('pointerdown',down);
 b.addEventListener('pointerup',up);
 b.addEventListener('pointercancel',up);
 b.addEventListener('lostpointercapture',up);
 b.addEventListener('click',()=>{if(mode!=='playing')return;move(x,y,.13);});
}
bindMove('arena-up',0,-1);bindMove('arena-down',0,1);bindMove('arena-left',-1,0);bindMove('arena-right',1,0);
for(let i=0;i<3;i++)$('arena-aim-'+i)?.addEventListener('click',()=>setAim(i));
$('arena-skill')?.addEventListener('click',skillMove);
$('arena-pass')?.addEventListener('click',pass);
// Swipe left/right on SHOOT for the target corner. Holding briefly charges
// a modest power bonus. Classic clicks, keyboard and gamepads still shoot.
let shootTouch=null,suppressShootClickUntil=0,shootChargeTimer=0;
function paintShotCharge(){
 if(!shootTouch||mode!=='playing'){clearCharge();return;}
 const charge=systems.shotCharge(Date.now()-shootTouch.at);
 shootButton?.style.setProperty('--arena-charge',Math.round(charge*100)+'%');
 if(charge>=1&&!shootTouch.full){shootTouch.full=true;experience?.haptic(12);}
}
const shootButton=$('arena-shoot');
shootButton?.addEventListener('pointerdown',ev=>{
 if(experience?.prefs.mobileLayout!=='immersive'||mode!=='playing'||replay)return;
 if(ev.pointerType==='mouse'&&!window.matchMedia?.('(pointer:coarse)')?.matches)return;
 ev.preventDefault();
 shootTouch={id:ev.pointerId,x:ev.clientX,at:Date.now()};
 shootButton.classList.add('is-charging');
 shootButton.style.setProperty('--arena-charge','0%');
 if(shootChargeTimer)clearInterval(shootChargeTimer);
 shootChargeTimer=setInterval(paintShotCharge,40);
 try{shootButton.setPointerCapture(ev.pointerId);}catch(_){}
});
shootButton?.addEventListener('pointermove',ev=>{
 if(!shootTouch||shootTouch.id!==ev.pointerId)return;
 ev.preventDefault();
 const dx=ev.clientX-shootTouch.x;
 if(dx<-19&&aim!==0)setAim(0);
 else if(dx>19&&aim!==2)setAim(2);
 else if(Math.abs(dx)<10&&aim!==1)setAim(1);
 paintShotCharge();
});
function clearCharge(){
 if(shootChargeTimer)clearInterval(shootChargeTimer);
 shootChargeTimer=0;
 shootTouch=null;
 shootButton?.classList.remove('is-charging');
 shootButton?.style.setProperty('--arena-charge','0%');
}
shootButton?.addEventListener('pointerup',ev=>{
 if(!shootTouch||shootTouch.id!==ev.pointerId)return;
 ev.preventDefault();
 const dx=ev.clientX-shootTouch.x;
 if(dx<-19)setAim(0);
 else if(dx>19)setAim(2);
 else setAim(1);
 const charge=systems.shotCharge(Date.now()-shootTouch.at);
 suppressShootClickUntil=Date.now()+450;
 clearCharge();shoot(charge);
});
shootButton?.addEventListener('pointercancel',clearCharge);
shootButton?.addEventListener('lostpointercapture',clearCharge);
shootButton?.addEventListener('click',ev=>{
 if((ev?.detail||0)>0&&Date.now()<suppressShootClickUntil)return;
 shoot();
});
$('arena-start')?.addEventListener('click',()=>{if(mode==='ready'||mode==='over')start();else pause();if(mode!=='playing')draw();});
function aimMovementAtPointer(ev){
 const r=canvas.getBoundingClientRect();
 if(r.width<1||r.height<1)return;
 const point=systems.screenToWorld((ev.clientX-r.left)/r.width*W,(ev.clientY-r.top)/r.height*H,camera);
 target={x:clamp(point.x,24,396),y:clamp(point.y,102,565)};
}
let pitchPointer=null;
canvas.addEventListener('pointerdown',ev=>{
 if(mode==='ready'){start();return;}
 if(replay){finishReplay();return;}
 if(mode!=='playing')return;
 ev.preventDefault();
 pitchPointer=ev.pointerId;
 try{canvas.setPointerCapture?.(ev.pointerId);}catch(_){}
 aimMovementAtPointer(ev);
});
canvas.addEventListener('pointermove',ev=>{
 // Pointer capture keeps drag-to-move responsive when a finger crosses the pitch edge.
 if(mode==='playing'&&!replay&&pitchPointer===ev.pointerId)aimMovementAtPointer(ev);
});
canvas.addEventListener('pointerup',ev=>{
 if(pitchPointer===ev.pointerId)pitchPointer=null;
});
canvas.addEventListener('pointercancel',ev=>{
 if(pitchPointer===ev.pointerId){pitchPointer=null;target=null;}
});
canvas.addEventListener('lostpointercapture',ev=>{
 if(pitchPointer===ev.pointerId)pitchPointer=null;
});
document.addEventListener('keydown',ev=>{
 if(!$('arena')?.classList.contains('active'))return;
 if(['INPUT','TEXTAREA','SELECT'].includes(document.activeElement?.tagName||''))return;
 const k=ev.key.toLowerCase();
 if(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d'].includes(k)){ev.preventDefault();keys.add(k.startsWith('arrow')?'Arrow'+k.slice(5)[0].toUpperCase()+k.slice(6):k);target=null;}
 if(['1','2','3'].includes(k)){ev.preventDefault();if(!ev.repeat)setAim(Number(k)-1);}
 if(k==='l'){ev.preventDefault();if(!ev.repeat)skillMove();}
 if(k==='j'){ev.preventDefault();if(!ev.repeat)pass();}
 if(k==='k'){ev.preventDefault();if(!ev.repeat)shoot();}
 if(k==='escape'&&mode==='playing')pause();
});
document.addEventListener('keyup',ev=>{
 const k=ev.key.toLowerCase();
 keys.delete(k.startsWith('arrow')?'Arrow'+k.slice(5)[0].toUpperCase()+k.slice(6):k);
});
// Optional physical controllers. The polling loop only runs while a pad is
// connected, and stops on disconnect or when the page becomes hidden.
function pollGamepad(){
 padRaf=0;
 if(!padConnected||document.hidden)return;
 let pads=[];
 try{pads=Array.from(navigator.getGamepads?.()||[]).filter(Boolean);}catch(_){}
 const active=pads[0];
 if(active){
  const p=systems.readGamepad(active),previous=padPrevious;
  const edge=key=>p[key]&&!previous[key];
  const onArena=$('arena')?.classList?.contains('active')!==false;
  if(onArena){
   padVector=mode==='playing'&&!replay?{x:p.x,y:p.y}:{x:0,y:0};
   if(p.x||p.y)target=null;
   if(edge('toggle')&&$('arena-settings')?.hidden!==false&&$('arena-match-report')?.hidden!==false){
    if(mode==='ready'||mode==='over')start();
    else pause();
   }
   if(mode==='playing'){
    if(replay&&(edge('shoot')||edge('pass')||edge('skill')))finishReplay();
    else if(!replay){
     if(edge('pass'))pass();
     if(edge('shoot'))shoot();
     if(edge('skill'))skillMove();
     if(edge('aimLeft'))setAim((aim+2)%3);
     if(edge('aimRight'))setAim((aim+1)%3);
    }
   }
  }else padVector={x:0,y:0};
  padPrevious=p;
 }else{padVector={x:0,y:0};padPrevious={};}
 padRaf=requestAnimationFrame(pollGamepad);
}
function startGamepadPolling(){
 if(padRaf||!padConnected||document.hidden)return;
 padRaf=requestAnimationFrame(pollGamepad);
}
window.addEventListener('gamepadconnected',()=>{
 padConnected=true;padPrevious={};msg('CONTROLLER READY: A PASS · B SHOOT · X SKILL · START PAUSE');
 startGamepadPolling();
});
window.addEventListener('gamepaddisconnected',()=>{
 let hasPad=false;
 try{hasPad=Array.from(navigator.getGamepads?.()||[]).some(p=>p?.connected);}catch(_){}
 padConnected=hasPad;
 if(!hasPad){
  if(padRaf)cancelAnimationFrame(padRaf);
  padRaf=0;padPrevious={};padVector={x:0,y:0};
 }
});
try{padConnected=Array.from(navigator.getGamepads?.()||[]).some(p=>p?.connected);}catch(_){}
startGamepadPolling();

document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing'){pause();draw();}if(!document.hidden)startGamepadPolling();});
window.addEventListener('blur',()=>{if(mode==='playing'){pause();draw();}});
window.addEventListener('pagehide',()=>{if(mode==='playing')pause();});
window.addEventListener('jozef:squad-updated',()=>{squad=getSquad();hud();});

// Settings for Wacky Rules and Ghost Races.
let ghostNote='';
function ghostSummary(code){
 const g=code?systems.decodeGhost(code):null;
 return g?g.name+' '+g.us+'–'+g.them:'';
}
function refreshExtrasUI(){
 const choice=$('arena-wacky-choice');
 if(choice&&choice.value!==wackyPrefs.choice)choice.value=wackyPrefs.choice;
 const note=$('arena-wacky-note');
 if(note){
  const rule=systems.WACKY_RULES.find(r=>r.id===wackyPrefs.choice);
  const base=wackyPrefs.choice==='off'?'Normal football.':wackyPrefs.choice==='spin'?'A surprise twist every match!':
   wackyPrefs.choice==='double'?'TWO surprise twists every match!':rule?rule.icon+' '+rule.blurb:'Normal football.';
  note.textContent=base+(wackyPrefs.wins?' Wacky wins: '+wackyPrefs.wins+'.':'');
 }
 const mode=$('arena-ghost-mode');if(mode&&mode.value!==ghostStore.mode)mode.value=ghostStore.mode;
 const name=$('arena-ghost-name');if(name&&document.activeElement!==name)name.value=ghostStore.name;
 const slot=$('arena-ghost-share-slot'),share=$('arena-ghost-share');
 if(share){
  const code=ghostStore[slot?.value==='last'?'last':'best'];
  share.value=code||'';
  share.placeholder=code?'':'Finish a match to record a ghost';
 }
 const gn=$('arena-ghost-note');
 if(gn){
  gn.textContent=ghostNote||(ghostStore.best?'Best ghost: '+ghostSummary(ghostStore.best)+(ghostStore.friend?' · Friend: '+ghostSummary(ghostStore.friend):'')+'.':
   'Finish a match to record your first ghost.');
 }
}
function mountExtras(){
 $('arena-wacky-choice')?.addEventListener('change',ev=>{
  if(!systems.wackyChoiceValid(ev.target.value))return;
  wackyPrefs.choice=ev.target.value;saveWacky();refreshExtrasUI();
  if(mode==='ready'||mode==='over')msg(wackyPrefs.choice==='off'?'Wacky Rules off.':'Wacky Rules ready for the next kick-off!');
 });
 $('arena-ghost-mode')?.addEventListener('change',ev=>{
  if(!['off','best','last','friend'].includes(ev.target.value))return;
  ghostStore.mode=ev.target.value;
  ghostNote=ghostStore.mode!=='off'&&!ghostStore[ghostStore.mode]?'No ghost saved there yet. Play a match first, or load a friend’s code.':'';
  saveGhosts();refreshExtrasUI();
 });
 $('arena-ghost-name')?.addEventListener('change',ev=>{
  ghostStore.name=systems.cleanGhostName(ev.target.value)||'JOZEF';ev.target.value=ghostStore.name;saveGhosts();
 });
 $('arena-ghost-share-slot')?.addEventListener('change',refreshExtrasUI);
 $('arena-ghost-copy')?.addEventListener('click',()=>{
  const box=$('arena-ghost-share'),text=box?.value||'';
  if(!text){ghostNote='Nothing to copy yet. Finish a match first!';refreshExtrasUI();return;}
  const done=()=>{ghostNote='Copied! Send this ghost code to a friend.';refreshExtrasUI();};
  const fallback=()=>{try{box.select();document.execCommand?.('copy');done();}catch(_){ghostNote='Select the code and copy it by hand.';refreshExtrasUI();}};
  try{navigator.clipboard?.writeText?navigator.clipboard.writeText(text).then(done,fallback):fallback();}catch(_){fallback();}
 });
 $('arena-ghost-load')?.addEventListener('click',()=>{
  const box=$('arena-ghost-import'),ghost=systems.decodeGhost(box?.value||'');
  if(!ghost){ghostNote='That ghost code did not work. Paste the whole code.';refreshExtrasUI();return;}
  ghostStore.friend=systems.encodeGhost(ghost);ghostStore.mode='friend';
  ghostNote='Loaded '+ghost.name+"'s ghost ("+ghost.us+'–'+ghost.them+'). Kick off to race it!';
  if(box)box.value='';saveGhosts();refreshExtrasUI();
 });
 refreshExtrasUI();
}
mountExtras();
experience=window.JozefArenaExperience?.mount({
 lifetime,getMode:()=>mode,pause,start,
 saveLifetime:()=>{try{localStorage.setItem(KEY,JSON.stringify(lifetime));}catch(_){}},
 setJoystick:(x,y)=>{
  joystick={x,y};
  if(x||y){
   target=null;if(replay)finishReplay();
   // A delayed render must not make the thumb appear unresponsive.
   // Normally physics advances in the frame loop; this runs only when
   // a frame has been delayed and uses the same collision-clamped move().
   const now=performance.now();
   if(mode==='playing'&&!replay&&now-lastFrameTick>45&&now-lastStickSteer>16){
    const dt=lastStickSteer?Math.min(.033,(now-lastStickSteer)/1000):.018;
    move(x,y,dt);
    if(ball.owner==='actor'){ball.x=actor.x;ball.y=actor.y-15;}
   }
   lastStickSteer=now;
  }else lastStickSteer=0;
 },
 refreshGraphics,
 refreshSquad:()=>{squad=getSquad();hud();}
})||null;
window.JozefArena=Object.freeze({getProgress:()=>({...lifetime,score:us+'-'+them,mode,
  matchGoals:us,opponentGoals:them,shots,saves:keeperSaves,aim:SHOT_ZONES[aim].name,
  playerX:actor.x,playerY:actor.y,positionResets,cameraZoom:camera.zoom,ballOwner:ball.owner,passRecipient,passRemaining,skillReady:skillCooldown<=0,
  advice:systems.tacticalRead(actor,mate,defenders,ball,SHOT_ZONES[aim].x,systems.shotProfile(actor.y,passChain,squad.shot,experience?.prefs.difficulty||'pro').onTarget).kind,
  passChain,blockedShots,counterRecoveries,rivalAttacks,counterSeconds:counterTime,flow,
  shotChance:systems.flowShotProfile(systems.shotProfile((ball.owner==='mate'?mate:actor).y,passChain,squad.shot+Math.min(.18,counterTime*.033),experience?.prefs.difficulty||'pro'),flow).onTarget,
  difficulty:experience?.prefs.difficulty||'pro',coins:lifetime.coins,level:systems.progression(lifetime).level,
  controllerConnected:padConnected})});
if(restoreMatchSnapshot())msg('MATCH RESTORED! TAP RESUME WHEN READY.');
hud();draw();
})();
