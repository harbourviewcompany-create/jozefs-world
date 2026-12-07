'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const S=require('../arena-systems.js');

test('difficulty modifiers and limits',()=>{
 assert.equal(S.DIFFICULTIES.rookie.speed<S.DIFFICULTIES.pro.speed,true);
 assert.equal(S.DIFFICULTIES.legend.keeper>S.DIFFICULTIES.pro.keeper,true);
 assert.equal(S.shotAccuracy(490,0,'legend')>S.shotAccuracy(490,0,'rookie'),true);
 assert.ok(S.shotAccuracy(290,.3,'pro')<S.shotAccuracy(290,0,'pro'));
});
test('defenders choose distinct press, intercept and cover positions',()=>{
 const actor={x:150,y:300},mate={x:280,y:210},ball={owner:'actor'};
 const positions=[0,1,2].map(i=>S.defenderDestination(i,{x:200,y:200},actor,mate,ball));
 assert.equal(new Set(positions.map(p=>p.role)).size,3);
 assert.notDeepEqual([positions[0].x,positions[0].y],[positions[1].x,positions[1].y]);
 for(const p of positions){assert.ok(p.x>=22&&p.x<=398);assert.ok(p.y>=70&&p.y<=535);}
});
test('teammate avoids defender and stays on field',()=>{
 const actor={x:80,y:340},mate={x:200,y:270};
 const empty=S.teammateDestination(actor,mate,'balanced',[]);
 const covered=S.teammateDestination(actor,mate,'balanced',[{x:empty.x,y:empty.y}]);
 assert.notEqual(covered.x,empty.x);
 assert.ok(covered.x>=44&&covered.x<=376);
});
test('keeper guesses and sometimes reads chosen corner',()=>{
 const zones=[{x:171},{x:210},{x:249}];
 assert.equal(S.keeperCommit(0,zones,'pro',0),171);
 assert.notEqual(S.keeperCommit(0,zones,'pro',.98),171);
});
test('joystick is radial, diagonal and includes a dead zone',()=>{
 assert.deepEqual(S.joystickVector(2,2,40),{x:0,y:0,px:0,py:0});
 const a=S.joystickVector(90,90,40);
 assert.ok(Math.abs(Math.hypot(a.x,a.y)-1)<1e-9);
 assert.ok(a.x>0&&a.y>0);
});
test('camera follows attack without viewport overflow',()=>{
 let camera={x:210,y:300,zoom:1};
 for(let i=0;i<100;i++)camera=S.cameraFor({x:390,y:145},{x:390,y:145,owner:'actor'},'playing',camera,.016);
 assert.ok(camera.zoom>1.15&&camera.zoom<=1.34);
 const dx=210-210/camera.zoom,dy=300-300/camera.zoom;
 assert.ok(camera.x>=210-dx-1e-7&&camera.x<=210+dx+1e-7);
 assert.ok(camera.y>=300-dy-1e-7&&camera.y<=300+dy+1e-7);
 const point={x:260,y:330};const world=S.screenToWorld(point.x,point.y,camera);
 assert.ok(Math.abs((world.x-camera.x)*camera.zoom+210-point.x)<1e-8);
});
test('reduced motion and disabled camera remain fixed',()=>{
 assert.deepEqual(S.cameraFor({x:390,y:100},{x:390,y:100},'playing',{x:250,y:280,zoom:1.3},.1,true),{x:210,y:300,zoom:1});
 assert.deepEqual(S.cameraFor({x:390,y:100},{x:390,y:100},'playing',undefined,.1,false,false),{x:210,y:300,zoom:1});
});
test('daily challenges only reward once per day',()=>{
 let state=S.freshDaily('2026-10-10');
 const awarded=[];
 for(let i=0;i<5;i++){
  const result=S.awardDaily(state,'shots','2026-10-10');
  state=result.state;awarded.push(...result.newlyCompleted);
 }
 assert.deepEqual(awarded,['shots']);
 assert.equal(state.shots,5);
 assert.equal(state.rewarded.length,1);
 assert.equal(S.normalizeDaily(state,'2026-10-11').shots,0);
});
test('progression unlocks earned badges, higher level and cosmetic milestones',()=>{
 const initial=S.progression({games:0,wins:0,goals:0,best:0},S.freshDaily('2026-10-10'));
 const grown=S.progression({games:10,wins:6,goals:17,best:3},S.freshDaily('2026-10-10'));
 assert.ok(grown.level>initial.level);
 assert.ok(grown.earned>=4);
});

test('standard Bluetooth gamepad maps analog stick, buttons and pause',()=>{
 const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
 buttons[0].pressed=true;buttons[2].pressed=true;buttons[9].pressed=true;
 const input=S.readGamepad({connected:true,axes:[.65,-.85],buttons});
 assert.ok(input.x>0&&input.y<0);
 assert.ok(Math.hypot(input.x,input.y)<=1.001);
 assert.equal(input.pass,true);
 assert.equal(input.skill,true);
 assert.equal(input.shoot,false);
 assert.equal(input.toggle,true);
});
test('gamepad dead zone and D-pad override analog',()=>{
 const buttons=Array.from({length:16},()=>({pressed:false,value:0}));
 const idle=S.readGamepad({connected:true,axes:[.025,-.03],buttons});
 assert.equal(idle.x,0);
 assert.equal(idle.y,0);
 buttons[12].pressed=true;buttons[15].pressed=true;
 const dpad=S.readGamepad({connected:true,axes:[-.8,.6],buttons});
 assert.ok(dpad.x>.7&&dpad.y<-.7);
 assert.equal(S.readGamepad(null).shoot,false);
 assert.equal(S.readGamepad({connected:false,axes:[1,1]}).x,0);
});


test('kickoff camera starts wide and keeps the entire top goal in view',()=>{
 let cam={x:210,y:300,zoom:1};
 const jozef={x:210,y:493};
 for(let i=0;i<100;i++)cam=S.cameraFor(jozef,{x:210,y:480,owner:'actor'},'playing',cam,.016);
 assert.ok(cam.zoom<=1.005,'Kickoff must show the full football pitch');
 assert.ok(Math.abs(cam.x-210)<.01,'Kickoff must be centered');
 assert.ok(S.screenToWorld(210,0,cam).y<=1,'Top goal remains visible at kickoff');
});
test('attack zoom keeps both Jozef and goalkeeper inside the drawn field',()=>{
 let cam={x:210,y:300,zoom:1};
 const jozef={x:378,y:170};
 for(let i=0;i<115;i++){
  cam=S.cameraFor(jozef,{x:jozef.x,y:jozef.y-15,owner:'actor'},'playing',cam,.016);
 }
 assert.ok(cam.zoom>1.15,'Camera should zoom during a forward attack');
 const top=S.screenToWorld(210,0,cam),bottom=S.screenToWorld(210,600,cam);
 const left=S.screenToWorld(0,300,cam),right=S.screenToWorld(420,300,cam);
 assert.ok(top.y<=1,'Goal crossbar at y=15 must remain on screen');
 assert.ok(bottom.y>=jozef.y+20,'Captain must remain onscreen');
 assert.ok(left.x<=jozef.x&&right.x>=jozef.x,'Player on wing must stay in frame');
});
test('camera widens immediately when Jozef returns near the defensive end',()=>{
 const old={x:220,y:250,zoom:1.22};
 const jozef={x:210,y:563};
 const cam=S.cameraFor(jozef,{x:210,y:80,owner:'mate'},'playing',old,.016);
 assert.ok(cam.zoom<=600/(jozef.y+30)+1e-7,'No player loss on sudden counter');
 assert.ok(S.screenToWorld(210,600,cam).y>=jozef.y+29.99);
 assert.ok(S.screenToWorld(210,0,cam).y<=1);
});


test('distance matters: deep shot is low chance; moving and passing reward skill',()=>{
 const deep=S.shotProfile(493,0,0,'pro');
 const midfield=S.shotProfile(300,0,0,'pro');
 const attack=S.shotProfile(165,0,0,'pro');
 const combination=S.shotProfile(165,2,.2,'pro');
 assert.ok(deep.onTarget<.12,'own-half shot must rarely be on target');
 assert.ok(midfield.onTarget>deep.onTarget*2,'advancing improves the shot');
 assert.ok(attack.onTarget>.7,'good positioning is rewarded');
 assert.ok(combination.onTarget>attack.onTarget,'build-up passing improves accuracy');
 assert.ok(combination.onTarget<=1);
 assert.ok(S.shotProfile(220,0,0,'rookie').onTarget>
   S.shotProfile(220,0,0,'legend').onTarget,'rookie must remain accessible');
});
test('missed long shots genuinely miss the posts, not magically hit the target',()=>{
 const zones=[{x:171},{x:210},{x:249}],deep=S.shotProfile(493,0,0,'pro');
 for(const i of [0,1,2]){
  const missed=S.shotTarget(i,zones,deep,.5,.5,148,272);
  assert.equal(missed.onTarget,false);
  assert.ok(missed.x<148||missed.x>272,'shots should go outside actual goal');
 }
 for(const i of [0,1,2]){
  const accurate=S.shotTarget(i,zones,{onTarget:.9},0,.5,148,272);
  assert.equal(accurate.onTarget,true);
  assert.ok(accurate.x>148&&accurate.x<272);
 }
});
test('shot odds remain bounded for unexpected inputs',()=>{
 for(const y of [-300,0,140,320,560,1200]){
  const p=S.shotProfile(y,150,300,'legend');
  assert.ok(Number.isFinite(p.onTarget));
  assert.ok(p.onTarget>=.06&&p.onTarget<=.94);
 }
});


test('rival counter runs toward goal instead of scoring on contact',()=>{
 const carrier={x:80,y:280},actor={x:210,y:440};
 const rookie=S.rivalRunTarget(carrier,actor,1.2,'rookie');
 const legend=S.rivalRunTarget(carrier,actor,1.2,'legend');
 assert.ok(rookie.y>carrier.y);
 assert.ok(legend.y>rookie.y);
 for(const position of [rookie,legend]){
  assert.ok(position.x>=24&&position.x<=396);
  assert.ok(position.y>=70&&position.y<=545);
 }
});
test('recovery creates a wide forward pass and a teammate safety option',()=>{
 const jozef={x:140,y:425},mate={x:240,y:390};
 const baseline=S.counterSupportTarget(jozef,mate,[],0);
 const recovered=S.counterSupportTarget(jozef,mate,[],4);
 assert.ok(recovered.y<baseline.y,'fast break runner should get further forward');
 assert.ok(recovered.x>jozef.x,'teammate offers a wide passing lane');
 const shadow=S.counterSupportTarget(jozef,mate,[{...mate}],3);
 assert.notEqual(shadow.x,recovered.x,'runner should avoid a nearby defender');
 assert.ok(shadow.x>=40&&shadow.x<=380);
});
test('rival shots only occur after a defended advance, with bounded chance',()=>{
 const defensive=S.rivalThreatChance(300,'pro',0,.01);
 const unsafe=S.rivalThreatChance(540,'legend',0,100);
 const covered=S.rivalThreatChance(540,'legend',1,20);
 assert.ok(defensive>=.025&&defensive<=.42);
 assert.ok(unsafe>defensive);
 assert.ok(covered<unsafe);
 assert.ok(unsafe<=.42);
});


test('2026 movement accelerates smoothly, stops without sliding and respects pitch bounds',()=>{
 let actor={x:210,y:493},velocity={x:0,y:0};
 const early=S.movePlayer(actor,velocity,{x:0,y:-1},1/60,190);
 assert.ok(early.vy<0&&Math.abs(early.vy)<190,'first frame accelerates instead of teleporting to full speed');
 for(let i=0;i<65;i++){
  const p=S.movePlayer(actor,velocity,{x:0,y:-1},1/60,190);
  actor={x:p.x,y:p.y};velocity={x:p.vx,y:p.vy};
 }
 assert.ok(actor.y<330,'continuous input still carries Jozef up the field');
 const moving=Math.abs(velocity.y);
 for(let i=0;i<45;i++){
  const p=S.movePlayer(actor,velocity,{x:0,y:0},1/60,190);
  actor={x:p.x,y:p.y};velocity={x:p.vx,y:p.vy};
 }
 assert.ok(Math.abs(velocity.y)<moving*.01,'the player must decelerate when the thumb lifts');
 let edge={x:393,y:105},v={x:300,y:-300};
 for(let i=0;i<18;i++){
  const p=S.movePlayer(edge,v,{x:1,y:-1},1/60,190,1.85);
  edge={x:p.x,y:p.y};v={x:p.vx,y:p.vy};
 }
 assert.ok(edge.x<=396&&edge.y>=102,'boost cannot move Jozef outside the pitch');
});

test('tactical guide distinguishes clear goal lanes, blocks and a one-two',()=>{
 const actor={x:205,y:245},mate={x:305,y:185};
 assert.equal(S.findShotBlocker(actor,{x:210,y:16},[{x:207,y:140}]).y,140);
 assert.equal(S.findShotBlocker(actor,{x:210,y:16},[{x:385,y:140}]),null);
 const blocked=S.tacticalRead(actor,mate,[{x:207,y:140}],{owner:'actor'},210,.8);
 assert.equal(blocked.kind,'pass');
 assert.equal(blocked.threat,true);
 assert.equal(S.tacticalRead(actor,mate,[{x:385,y:140}],{owner:'actor'},210,.8).kind,'shoot');
 assert.equal(S.tacticalRead({x:210,y:493},mate,[],{owner:'actor'},210,.1).kind,'advance');
 assert.equal(S.tacticalRead(actor,mate,[],{owner:'rival'},210,.8).kind,'defend');
 assert.equal(S.tacticalRead(actor,mate,[],{owner:'mate'},210,.8).kind,'pass');
});


test('2026 open-corner guidance respects manual aim and physical defenders',()=>{
 const shooter={x:207,y:218},mate={x:314,y:180};
 // A marker stands on the left-channel shot, leaving a far-post alternative.
 const marker=[{x:185,y:118}];
 const left=S.bestShotLane(shooter,marker,171);
 assert.equal(left.selected,0);
 assert.equal(left.blocked[0],true);
 assert.equal(left.hasOpenLane,true);
 assert.ok(left.alternative>0,'a clear alternative should be recommended');
 const advice=S.tacticalRead(shooter,mate,marker,{owner:'actor'},171,.8);
 assert.equal(advice.kind,'aim');
 assert.equal(advice.recommendedAim,left.alternative);
 assert.match(advice.label,/SWIPE (CENTRE|RIGHT)/);
 const clear=S.tacticalRead(shooter,mate,[],{owner:'actor'},171,.8);
 assert.equal(clear.kind,'shoot');
 assert.equal(clear.recommendedAim,undefined,'a clear chosen corner must not be overridden');
 const crowded=S.tacticalRead(shooter,mate,[{x:207,y:128}],{owner:'actor'},210,.8);
 assert.ok(['aim','pass'].includes(crowded.kind));
});


test('feint affects only defenders close ahead, never the whole rival team',()=>{
 const captain={x:210,y:320},opponents=[
  {x:220,y:278},{x:300,y:278},{x:210,y:365},{x:204,y:240}
 ];
 assert.deepEqual(S.feintTargets(captain,opponents),[0],
  'the close defender ahead loses balance, not the whole pitch');
 assert.deepEqual(S.feintTargets(captain,[],76),[]);
 assert.deepEqual(S.feintTargets(captain,[{x:Infinity,y:30}]),[]);
 assert.deepEqual(S.feintTargets(captain,opponents,999),[0,1,3],
  'the radius must be bounded to avoid full-field stun');
});


test('shot power meter fills while held, clamps and remains deterministic',()=>{
 assert.equal(S.shotCharge(-100),0);
 assert.equal(S.shotCharge(0),0);
 assert.ok(Math.abs(S.shotCharge(450)-.5)<1e-9);
 assert.equal(S.shotCharge(900),1);
 assert.equal(S.shotCharge(2500),1);
 assert.equal(S.shotCharge(Number.NaN),0);
});


test('Flow builds from real football actions and never exceeds its limits',()=>{
 let flow=0;
 flow=S.flowChange(flow,'pass');
 assert.equal(flow,18);
 flow=S.flowChange(flow,'oneTwo');
 flow=S.flowChange(flow,'recovery');
 flow=S.flowChange(flow,'feint');
 assert.equal(flow,68);
 flow=S.flowChange(flow,'pass');
 flow=S.flowChange(flow,'pass');
 assert.equal(flow,100);
 assert.equal(S.flowChange(flow,'pass'),100,'extra passes cannot overflow the meter');
 assert.equal(S.flowChange(flow,'lost'),62,'a turnover reduces momentum');
 assert.equal(S.flowChange(6,'miss'),0,'misses cannot create negative momentum');
 assert.equal(S.flowChange(100,'used'),12,'Flow resets after empowered shot');
});
test('a full Flow meter improves only one shot, never guarantees a goal',()=>{
 const weak=S.shotProfile(493,0,0,'rookie');
 const strong=S.shotProfile(190,2,.2,'rookie');
 assert.equal(S.flowShotProfile(weak,99).onTarget,weak.onTarget);
 const boosted=S.flowShotProfile(weak,100);
 assert.ok(boosted.onTarget>weak.onTarget);
 assert.ok(boosted.onTarget<.25,'kickoff attempts must remain low probability');
 const boostedStrong=S.flowShotProfile(strong,100);
 assert.ok(boostedStrong.onTarget<=.94);
 assert.equal(boostedStrong.flow,true);
});

test('Rookie kickoff shots remain low probability, progression improves accuracy',()=>{
 const deep=S.shotProfile(493,0,0,'rookie').onTarget;
 const near=S.shotProfile(200,0,0,'rookie').onTarget;
 assert.ok(deep<.20,'Rookie kickoff shots must remain speculative');
 assert.ok(near>deep+.3,'Attacking toward the goal improves shot odds');
});

test('passing leads a moving runner and swept contact resolves the first physical interception',()=>{const kick=S.passVelocity({x:30,y:300},{x:200,y:300},{x:200,y:150},470);assert.ok(kick.vx>0&&kick.vy<0);assert.ok(Math.abs(Math.hypot(kick.vx,kick.vy)-470)<1e-6);const from={x:30,y:300},to={x:250,y:300},receiver={x:210,y:300};assert.equal(S.passContact(from,to,receiver,[{x:100,y:300}]).kind,'intercept');assert.equal(S.passContact(from,to,receiver,[{x:245,y:300}]).kind,'receive');assert.equal(S.passContact(from,to,{x:210,y:350},[]),null);});
