/* Shared settlement stockpile: site-bound, conservative material accounting. */
(function(root){
'use strict';
const items=[4,7,8,19,25,26,12,59], MAX=999999999;
const validQty=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX;
const recipes=Object.freeze({saw:{title:'Saw timber',input:4,amount:2,output:7,yield:8,seconds:15},sticks:{title:'Cut sticks',input:7,amount:2,output:19,yield:4,seconds:10},charcoal:{title:'Make charcoal',input:4,amount:4,output:25,yield:4,seconds:20,tier:2}});
const recruitCost=Object.freeze({7:4,59:3}),upgradeCost=Object.freeze({7:12,8:8,59:4});
const missing=(stock,cost)=>Object.fromEntries(Object.entries(cost).filter(([id,n])=>(stock[id]??0)<n).map(([id,n])=>[id,n-(stock[id]??0)]));
const freshEconomy=()=>({worker:false,order:null,completed:0,tier:1});
const localCell=p=>!!p&&Number.isInteger(p.x)&&p.x>=-12&&p.x<=18&&Number.isInteger(p.y)&&p.y>=-5&&p.y<=3;
function normalizeLogger(l){if(!l||!localCell(l)||![0,1].includes(l.cargo)||typeof l.enabled!=='boolean'||!validQty(l.delivered)||!Number.isInteger(l.work)||l.work<0||l.work>3)return false;
 if(l.target!==null&&(!localCell(l.target)||l.target.x>=0&&l.target.x<=6||l.cargo!==0||l.work===0))return false;
 if(l.target===null&&l.work!==0)return false;
 return {enabled:l.enabled,x:l.x,y:l.y,cargo:l.cargo,target:l.target===null?null:{x:l.target.x,y:l.target.y},work:l.work,delivered:l.delivered};}
function economy(raw){if(raw===undefined)return freshEconomy();if(!raw||typeof raw.worker!=='boolean'||!validQty(raw.completed))return false;const tier=raw.tier??1;if(![1,2].includes(tier)||(tier===2&&(!raw.worker||raw.completed<3)))return false;let order=null;if(raw.order!==null){const o=raw.order,r=o&&Object.hasOwn(recipes,o.kind)?recipes[o.kind]:null;if(!raw.worker||!r||(r.tier??1)>tier||!Number.isInteger(o.remaining)||o.remaining<0||o.remaining>r.seconds)return false;const batches=o.batches??1;if(!Number.isSafeInteger(batches)||batches<1||batches>3||('batches'in o&&o.batches===null))return false;order={kind:o.kind,remaining:o.remaining,...(batches>1?{batches}: {})};}if(raw.auto!==undefined&&(typeof raw.auto!=='boolean'||raw.auto&&tier!==2))return false;let gardener;if(raw.gardener!==undefined){const g=raw.gardener;if(tier!==2||!g||typeof g.enabled!=='boolean'||!Number.isInteger(g.remaining)||g.remaining<1||g.remaining>12||!validQty(g.harvested))return false;gardener={enabled:g.enabled,remaining:g.remaining,harvested:g.harvested};}const logger=raw.logger===undefined?undefined:normalizeLogger(raw.logger);if(logger===false||logger&&tier!==2)return false;return {worker:raw.worker,order,completed:raw.completed,tier,...(raw.auto?{auto:true}:{}),...(gardener?{gardener}:{}),...(logger?{logger}:{})};}
const lane=n=>Number.isInteger(n)&&n>=0&&n<=2;
const roundsValid=r=>Array.isArray(r)&&r.length<=10&&r.every(x=>Array.isArray(x)&&x.length===2&&x.every(lane));
function footballState(f){
 if(!f||!Number.isSafeInteger(f.sequence)||f.sequence<1||f.sequence>1000000||!roundsValid(f.rounds)||!Array.isArray(f.pending)||f.pending.length!==2||!f.pending.every(x=>x===null||lane(x))||f.pending.every(lane)||f.rounds.length===10&&f.pending.some(lane))return false;
 if(f.first!==null&&(!roundsValid(f.first)||f.first.length!==10))return false;
 if((f.sequence>1||f.rounds.length===10)!==(f.first!==null))return false;
 if(f.sequence===1&&f.rounds.length===10&&JSON.stringify(f.first)!==JSON.stringify(f.rounds))return false;
 return {sequence:f.sequence,rounds:f.rounds.map(x=>x.slice()),pending:f.pending.slice(),first:f.first?.map(x=>x.slice())??null};
}
function footballScore(rounds){const score=[0,0];rounds.forEach(([shot,save],i)=>{if(shot!==save)score[i%2]++;});return score;}
function startFootball(s,expected){
 const f=s?.football;if(!s?.stadium||!Number.isSafeInteger(expected)||expected!==(f?.sequence??0)||f&&f.rounds.length!==10||expected>=1000000)return null;
 return {...s,football:{sequence:expected+1,rounds:[],pending:[null,null],first:f?.first??null}};
}
function footballChoice(s,player,sequence,round,choice){
 const f=s?.football;if(!f||![0,1].includes(player)||!lane(choice)||sequence!==f.sequence||round!==f.rounds.length||round>=10||f.pending[player]!==null)return null;
 const pending=f.pending.slice();pending[player]=choice;
 if(pending.some(x=>x===null))return {...s,football:{...f,pending}};
 const shooter=round%2,rounds=[...f.rounds,[pending[shooter],pending[1-shooter]]];
 return {...s,football:{...f,rounds,pending:[null,null],first:f.first??(rounds.length===10?rounds.map(x=>x.slice()):null)}};
}
function normalize(s,w,h){
 if(s==null)return null;
 if(s.version!==1||!s.site||s.site.id!=='cabin'||!Number.isInteger(s.site.x)||s.site.x<1||s.site.x+7>=w||!Number.isInteger(s.site.y)||s.site.y<5||s.site.y>=h-1||!Number.isInteger(s.site.seed)||s.site.seed<1||s.site.seed>999999||!Number.isInteger(s.site.realm)||s.site.realm<0||s.site.realm>3||!s.stock||typeof s.stock!=='object'||Array.isArray(s.stock)||Object.entries(s.stock).some(([id,n])=>!items.includes(Number(id))||String(Number(id))!==id||!validQty(n)))return false;
 const state=economy(s.economy);if(state===false)return false;
 if(state.logger&&[state.logger,state.logger.target].filter(Boolean).some(p=>s.site.x+p.x<1||s.site.x+p.x>=w-1||s.site.y-1+p.y<1||s.site.y-1+p.y>=h-1))return false;
 let stadium;
 if(s.stadium!==undefined){
  const t=s.stadium;if(state.tier!==2||!t||t.id!=='stadium'||t.seed!==s.site.seed||t.realm!==s.site.realm||!Number.isInteger(t.x)||t.x<1||t.x+19>w-1||!Number.isInteger(t.y)||t.y<5||t.y>=h-1||Math.abs(t.x-s.site.x)<19&&t.x<s.site.x+7&&t.x+19>s.site.x)return false;
  stadium={id:'stadium',x:t.x,y:t.y,seed:t.seed,realm:t.realm};
 }
 let football;if(s.football!==undefined){if(!stadium||(football=footballState(s.football))===false)return false;}
 return {version:1,site:{id:'cabin',x:s.site.x,y:s.site.y,seed:s.site.seed,realm:s.site.realm},stock:{...s.stock},economy:state,...(stadium?{stadium}:{}),...(football?{football}:{})};
}
function found(project,w,h){
 if(!project?.complete||project.away||project.project?.id!=='cabin')return null;
 return normalize({version:1,site:project.project,stock:{}},w,h)||null;
}
function available(s,construction,scene,player){
 if(!s||!construction||!player)return false;
 const status=construction.assess(s.site,scene);
 if(!status?.complete||status.away)return false;
 const x=(s.site.x+3.5)*40,y=(s.site.y-1)*40;
 return Math.hypot(player.x-x,player.y-y)<=40*7;
}
function planStadium(s,construction,scene,player){
 if(s?.economy?.tier!==2||s.stadium||!construction||!player||!construction.assess(s.site,scene)?.complete)return null;
 const site=construction.start('stadium',{...scene,playerX:player.x});
 if(!site||site.realm!==s.site.realm||site.seed!==s.site.seed||site.x<s.site.x+7&&site.x+19>s.site.x)return null;
 const next=normalize({...s,stadium:site},scene.world[0].length,scene.world.length);return next||null;
}
function stadiumStatus(s,construction,scene,player){
 if(!s?.stadium||!construction)return null;
 const status=construction.assess(s.stadium,scene);if(!status)return null;
 const x=(s.stadium.x+9.5)*40,y=(s.stadium.y-1)*40;
 return {...status,near:!!player&&!status.away&&Math.hypot(player.x-x,player.y-y)<=40*11};
}
function transfer({settlement,inventory,item,direction,quantity=1}){
 if(!settlement||!inventory||!items.includes(item)||!['deposit','withdraw'].includes(direction)||!Number.isSafeInteger(quantity)||quantity<1||quantity>99)return null;
 const held=inventory[item]??0,stock=settlement.stock[item]??0;
 if(!validQty(held)||!validQty(stock))return null;
 const delta=direction==='deposit'?quantity:-quantity,nextHeld=held-delta,nextStock=stock+delta;
 if(!validQty(nextHeld)||!validQty(nextStock))return null;
 return {inventory:{...inventory,[item]:nextHeld},settlement:{...settlement,site:{...settlement.site},stock:{...settlement.stock,[item]:nextStock}}};
}
function workshop(s,construction,scene){
 if(!s||!construction||!scene?.world)return false;
 const status=construction.assess(s.site,scene);
 if(!status?.complete||status.away)return false;
 // A crafting table must actually exist inside or beside the intact cabin.
 for(let y=s.site.y-5;y<=s.site.y;y++)for(let x=s.site.x-2;x<=s.site.x+8;x++)if(scene.world[y]?.[x]===51)return true;
 return false;
}
function furnace(s,construction,scene){
 if(!workshop(s,construction,scene))return false;
 for(let y=s.site.y-5;y<=s.site.y;y++)for(let x=s.site.x-2;x<=s.site.x+8;x++)if(scene.world[y]?.[x]===20)return true;
 return false;
}
function upgrade(s){
 const e=s?.economy;if(!e?.worker||e.tier!==1||e.order||e.completed<3)return null;
 const cost=upgradeCost;
 if(Object.entries(cost).some(([id,n])=>(s.stock[id]??0)<n))return null;
 const stock={...s.stock};for(const [id,n] of Object.entries(cost))stock[id]-=n;
 return {...s,stock,economy:{...e,tier:2}};
}
function recruit(s){
 if(!s||!s.economy||s.economy.worker||Object.keys(missing(s.stock,recruitCost)).length)return null;
 const stock={...s.stock};for(const [id,n] of Object.entries(recruitCost))stock[id]-=n;
 return {...s,stock,economy:{...s.economy,worker:true}};
}
function commission(s,kind,batches=1){
 if(!Number.isSafeInteger(batches)||batches<1||batches>3)return null;
 const r=typeof kind==='string'&&Object.hasOwn(recipes,kind)?recipes[kind]:null;
 if(!s?.economy?.worker||s.economy.order||s.economy.completed>=MAX||!r||(r.tier??1)>s.economy.tier||(s.stock[r.input]??0)<r.amount)return null;
 return {...s,stock:{...s.stock,[r.input]:s.stock[r.input]-r.amount},economy:{...s.economy,order:{kind,remaining:r.seconds,...(batches>1?{batches}: {})}}};
}
function cancel(s){
 const o=s?.economy?.order,r=o&&recipes[o.kind];if(!r)return null;
 const n=(s.stock[r.input]??0)+r.amount;if(!validQty(n))return null;
 return {...s,stock:{...s.stock,[r.input]:n},economy:{...s.economy,order:null}};
}
// Supported cabin-floor cells form a small uniform-cost graph.
function residentRoute(s,construction,scene,kind){
 if(!s?.economy?.worker||!workshop(s,construction,scene)||kind==='charcoal'&&!furnace(s,construction,scene))return null;
 const world=scene.world,y=s.site.y-1,start=s.site.x+1,min=Math.max(1,s.site.x-2),max=Math.min(world[0].length-2,s.site.x+8);
 const clear=id=>[0,5,46,48].includes(id),support=id=>Number.isInteger(id)&&![0,5,13,46,48].includes(id);
 const can=x=>x>=min&&x<=max&&clear(world[y]?.[x])&&support(world[y+1]?.[x]);
 if(!can(start))return null;
 const id=kind==='charcoal'?20:51,queue=[[start]],seen=new Set([start]);
 for(let i=0;i<queue.length;i++){
  const path=queue[i],x=path.at(-1);
  if([x-1,x+1].some(n=>world[y]?.[n]===id))return {y,path};
  for(const n of [x-1,x+1])if(can(n)&&!seen.has(n)){seen.add(n);queue.push([...path,n]);}
 }
 return null;
}
function setAuto(s,enabled){
 if(!s?.economy?.worker||s.economy.tier!==2||typeof enabled!=='boolean'||!!s.economy.auto===enabled)return null;
 const e={...s.economy};if(enabled)e.auto=true;else delete e.auto;
 return {...s,economy:e};
}
function autoOrder(s,construction,scene){
 if(!s?.economy?.auto||s.economy.order)return null;
 for(const [kind,target,reserve] of [['saw',16,4],['sticks',8,4],['charcoal',8,4]]){
  const r=recipes[kind];
  if((s.stock[r.output]??0)>=target||(s.stock[r.input]??0)<r.amount+reserve||!residentRoute(s,construction,scene,kind))continue;
  const next=commission(s,kind);if(next)return next;
 }
 return null;
}
// Mira grows renewable trail food at a reachable leafy plot beside a real chest.
// No destructive harvesting, passive wall-clock accrual or output above the target.
const gardenCost=Object.freeze({7:6,19:2,59:4}), gardenTarget=8, gardenSeconds=12;
function gardenRoute(s,construction,scene){
 if(!s||!construction||!scene?.world)return null;
 const status=construction.assess(s.site,scene);if(!status?.complete||status.away)return null;
 const w=scene.world,y=s.site.y-1,start=s.site.x+1,min=Math.max(1,s.site.x-2),max=Math.min(w[0].length-2,s.site.x+8);
 const can=x=>x>=min&&x<=max&&[0,5,46,48].includes(w[y]?.[x])&&Number.isInteger(w[y+1]?.[x])&&![0,5,13,46,48].includes(w[y+1]?.[x]);
 if(!can(start))return null;
 const queue=[[start]],seen=new Set([start]);
 for(let i=0;i<queue.length;i++){const path=queue[i],x=path.at(-1);
  // The plot is a leaf block and its adjacent harvest chest, not a generic timer.
  if(w[y][x]===5&&[x-1,x+1].some(n=>w[y]?.[n]===50))return {y,path};
  for(const n of [x-1,x+1])if(can(n)&&!seen.has(n)){seen.add(n);queue.push([...path,n]);}
 }return null;
}
function recruitGardener(s,construction,scene){
 if(s?.economy?.tier!==2||s.economy.gardener||Object.keys(missing(s.stock,gardenCost)).length||!gardenRoute(s,construction,scene))return null;
 const stock={...s.stock};for(const [id,n] of Object.entries(gardenCost))stock[id]-=n;
 return {...s,stock,economy:{...s.economy,gardener:{enabled:true,remaining:gardenSeconds,harvested:0}}};
}
function setGarden(s,enabled){
 const g=s?.economy?.gardener;if(!g||typeof enabled!=='boolean'||g.enabled===enabled)return null;
 return {...s,economy:{...s.economy,gardener:{...g,enabled}}};
}
function advanceGarden(s,seconds,construction,scene){
 const g=s?.economy?.gardener;if(!g?.enabled||!Number.isInteger(seconds)||seconds<1||seconds>5||(s.stock[59]??0)>=gardenTarget||g.harvested>=MAX||!gardenRoute(s,construction,scene))return null;
 const remaining=g.remaining-seconds;
 if(remaining>0)return {...s,economy:{...s.economy,gardener:{...g,remaining}}};
 return {...s,stock:{...s.stock,59:(s.stock[59]??0)+1},economy:{...s.economy,gardener:{...g,remaining:gardenSeconds,harvested:g.harvested+1}}};
}
// Bounded local graph and persistent one-unit hauling inventory. Only explicitly
// designated blocks can be harvested; protect cabin and all active blueprints.
const loggerCost=Object.freeze({7:8,19:4,59:4}),woodTarget=12;
const loggerPos=(s,p)=>({x:s.site.x+p.x,y:s.site.y-1+p.y});
function loggerGraph(s,C,scene){
 if(!scene?.world||!C||!s||!C.assess(s.site,scene)?.complete)return null;
 const w=scene.world,clear=id=>[0,5,46,48].includes(id);
 const tile=p=>{const q=loggerPos(s,p);return w[q.y]?.[q.x];};
 const can=p=>localCell(p)&&clear(tile(p))&&Number.isInteger(tile({x:p.x,y:p.y+1}))&&![0,5,13,46,48].includes(tile({x:p.x,y:p.y+1}));
 const near=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y)===1;
 const protectedTile=p=>[s.site,s.stadium,scene.project].filter(Boolean).some(q=>q.seed===s.site.seed&&q.realm===s.site.realm&&C.plan(q,w[0].length,w.length).some(c=>{const t=loggerPos(s,p);return c.x===t.x&&c.y===t.y;}));
 function route(start,goal){if(!can(start))return null;const key=p=>p.x+','+p.y,queue=[{p:start,path:[]}],seen=new Set([key(start)]);
  for(let i=0;i<queue.length;i++){const {p,path}=queue[i];if(goal(p))return path;
   for(const dx of [-1,1])for(const dy of [0,-1,1]){const q={x:p.x+dx,y:p.y+dy};if(!can(q)||seen.has(key(q)))continue;
    if(dy===-1&&!clear(tile({x:p.x,y:p.y-1}))||dy===1&&!clear(tile({x:q.x,y:q.y-1})))continue;
    seen.add(key(q));queue.push({p:q,path:[...path,q]});
   }
  }return null;}
 const atDepot=p=>[-1,1].some(dx=>p.x+dx>=-2&&p.x+dx<=8&&p.y>=-3&&p.y<=1&&tile({x:p.x+dx,y:p.y})===50);
 return {tile,can,near,protectedTile,route,atDepot};
}
function recruitLogger(s,C,scene){
 if(s?.economy?.tier!==2||s.economy.logger||Object.keys(missing(s.stock,loggerCost)).length)return null;
 const graph=loggerGraph(s,C,scene),start={x:1,y:0};if(!graph?.route(start,graph.atDepot))return null;
 const stock={...s.stock};for(const [id,n] of Object.entries(loggerCost))stock[id]-=n;
 return {...s,stock,economy:{...s.economy,logger:{enabled:true,...start,cargo:0,target:null,work:0,delivered:0}}};
}
function loggerState(s,l){return {...s,economy:{...s.economy,logger:l}};}
function setLogger(s,enabled){const l=s?.economy?.logger;if(!l||typeof enabled!=='boolean'||enabled===l.enabled)return null;return loggerState(s,{...l,enabled});}
function markLogger(s,C,scene,target,player){
 const l=s?.economy?.logger;if(!l||l.cargo||l.target||!player||!target||!Number.isInteger(target.x)||!Number.isInteger(target.y))return null;
 const p={x:target.x-s.site.x,y:target.y-s.site.y+1},g=loggerGraph(s,C,scene);
 if(!localCell(p)||p.x>=0&&p.x<=6||!g||g.tile(p)!==4||g.protectedTile(p)||Math.hypot((target.x+.5)*40-player.x-10,(target.y+.5)*40-player.y-17)>172)return null;
 if(!g.route(l,q=>g.near(q,p)))return null;
 return loggerState(s,{...l,target:p,work:3});
}
function advanceLogger(s,C,scene){
 const l=s?.economy?.logger,g=l?.enabled&&loggerGraph(s,C,scene);if(!g||!g.can(l))return null;
 const change=(patch,edit=null,stock=s.stock)=>({settlement:{...loggerState(s,{...l,...patch}),stock},edit});
 if(l.cargo){const path=g.route(l,g.atDepot);if(!path)return null;if(path.length)return change(path[0]);
  if((s.stock[4]??0)>=woodTarget||l.delivered>=MAX)return null;
  return change({cargo:0,delivered:l.delivered+1},null,{...s.stock,4:(s.stock[4]??0)+1});}
 if(!l.target)return null;
 if(g.tile(l.target)!==4||g.protectedTile(l.target))return change({target:null,work:0});
 if((s.stock[4]??0)>=woodTarget)return null;
 const path=g.route(l,q=>g.near(q,l.target));if(!path)return null;if(path.length)return change({...path[0],work:3});
 if(l.work>1)return change({work:l.work-1});
 return change({cargo:1,target:null,work:0},{...loggerPos(s,l.target),before:4,after:0});
}
function advance(s,seconds,working){
 if(!s?.economy?.order||!working||!Number.isInteger(seconds)||seconds<1||seconds>5)return null;
 const o=s.economy.order,r=recipes[o.kind],remaining=Math.max(0,o.remaining-seconds);
 if(remaining===0&&(s.stock[r.output]??0)+r.yield<=MAX&&s.economy.completed<MAX){
  const finished={...s,stock:{...s.stock,[r.output]:(s.stock[r.output]??0)+r.yield},economy:{...s.economy,order:null,completed:s.economy.completed+1}};
  // Reserve only the next batch, never all future inputs. Stop safely if supplies run out.
  return (o.batches??1)>1?(commission(finished,o.kind,o.batches-1)||finished):finished;
 }
 if(remaining===o.remaining)return null; // Full depot: no duplicate checkpoint or revision.
 return {...s,economy:{...s.economy,order:{...o,remaining}}};
}
// Read-only next objective derived from the same economy and station checks as gameplay.
function nextGoal(camp,{creative=false,construction=null}={}){
 const goal=(id,title,detail,requirements={})=>({id,title,detail,missing:requirements});
 if(!camp){
  if(construction?.project?.id==='cabin'&&construction.away)return goal('return','Return to the cabin realm','Continue your original construction site.');
  if(construction?.project?.id==='cabin'&&construction.complete)return goal('found','Establish Forest Camp','Approach the completed cabin and tap Establish Camp.');
  return goal('build','Build a forest cabin','Choose the cabin blueprint, gather the missing materials and complete its marked blocks.',construction?.project?.id==='cabin'?construction.remaining:{});
 }
 if(creative)return goal('survival','Switch to Survival','The settlement economy uses earned resources.');
 if(!camp.available)return goal('return','Return to Forest Camp','Approach the intact cabin in its original realm.');
 if(!camp.workshop)return goal('workshop','Build a workshop','Place a crafting table inside or beside the cabin.');
 const e=camp.economy;
 if(!e.worker){const need=missing(camp.stock,recruitCost);return goal(Object.keys(need).length?'recruit-supplies':'recruit','Recruit Rowan','Deposit the required planks and trail food, then recruit your carpenter.',need);}
 if(e.order)return goal('production','Finish the current order',e.order.remaining===0?'Make room in the shared depot.':'Keep playing in the camp realm while your carpenter works.');
 if(e.tier===2){if(!camp.furnace)return goal('furnace','Restore the furnace','Place a furnace near your workshop to resume charcoal production.');return goal('village','Develop Forest Village',e.auto?'Keep Rowan supplied and maintain clear routes to stations.':'Enable automatic restocking, make charcoal and explore together.',missing(camp.stock,{4:recipes.charcoal.amount}));}
 if(e.completed<3)return goal('orders','Complete three workshop orders',(3-e.completed)+' more order(s) needed. Saw wood or cut sticks.',camp.stock[7]>=2?{}:missing(camp.stock,{4:recipes.saw.amount}));
 if(!camp.furnace)return goal('furnace','Build a furnace','Place a furnace near the workshop before upgrading.');
 const need=missing(camp.stock,upgradeCost);
 return goal(Object.keys(need).length?'upgrade-supplies':'upgrade','Establish Forest Village','Deposit the required supplies, then upgrade your camp.',need);
}
root.JWSettlement=Object.freeze({normalize,found,available,transfer,workshop,furnace,upgrade,recruit,commission,cancel,advance,residentRoute,setAuto,autoOrder,gardenRoute,recruitGardener,setGarden,advanceGarden,recruitLogger,setLogger,markLogger,advanceLogger,loggerPos,nextGoal,planStadium,stadiumStatus,startFootball,footballChoice,footballScore,recipes,items:Object.freeze(items)});
})(typeof window!=='undefined'?window:globalThis);
