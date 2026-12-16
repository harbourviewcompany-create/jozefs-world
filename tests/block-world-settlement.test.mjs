import test from 'node:test';import assert from 'node:assert/strict';import '../src/block-world-settlement.js';
const S=globalThis.JWSettlement,site={id:'cabin',x:30,y:30,seed:42,realm:0};
const initial=()=>S.found({complete:true,away:false,project:site},280,110);
test('requires completed cabin and rejects malformed stock',()=>{assert.equal(S.found({complete:false,project:site},280,110),null);assert.ok(initial());assert.equal(S.normalize({...initial(),stock:{7:-1}},280,110),false);assert.equal(S.normalize({...initial(),stock:{999:1}},280,110),false);});
test('both players can share supplies without creating or destroying items',()=>{const s=initial(),a={7:3},b={7:0};const deposit=S.transfer({settlement:s,inventory:a,item:7,direction:'deposit'});assert.equal(deposit.inventory[7],2);assert.equal(deposit.settlement.stock[7],1);const withdraw=S.transfer({settlement:deposit.settlement,inventory:b,item:7,direction:'withdraw'});assert.equal(withdraw.inventory[7],1);assert.equal(withdraw.settlement.stock[7],0);assert.equal(S.transfer({settlement:withdraw.settlement,inventory:b,item:7,direction:'withdraw'}),null);assert.equal(a[7],3);assert.deepEqual(s.stock,{});});
test('camp must be intact, in current realm and within reach',()=>{const s=initial(),p={x:33*40,y:29*40},ok={assess:()=>({complete:true,away:false})};assert.equal(S.available(s,ok,{},p),true);assert.equal(S.available(s,ok,{}, {x:200*40,y:0}),false);assert.equal(S.available(s,{assess:()=>({complete:false})},{},p),false);assert.equal(S.available(s,{assess:()=>({complete:true,away:true})},{},p),false);});

test('worker recruitment reserves costs and production outputs are issued once after active time',()=>{let s={...initial(),stock:{7:4,59:3,4:2}};s=S.recruit(s);assert.equal(s.economy.worker,true);assert.equal(s.stock[7],0);assert.equal(s.stock[59],0);assert.equal(S.recruit(s),null);s=S.commission(s,'saw');assert.equal(s.stock[4],0);assert.equal(s.economy.order.remaining,15);assert.equal(S.commission(s,'saw'),null);assert.equal(S.advance(s,5,false),null);for(let i=0;i<3;i++)s=S.advance(s,5,true);assert.equal(s.stock[7],8);assert.equal(s.economy.completed,1);assert.equal(S.advance(s,5,true),null);assert.deepEqual(S.normalize(s,280,110),s);});
test('invalid production orders and unsupported recipes fail closed',()=>{const s=initial();assert.equal(S.commission(s,'constructor'),null);assert.equal(S.normalize({...s,economy:{worker:false,completed:0,order:{kind:'saw',remaining:15}}},280,110),false);assert.equal(S.normalize({...s,economy:{worker:true,completed:0,order:{kind:'saw',remaining:99}}},280,110),false);});

test('cancellation returns only the reserved input once and never issues output',()=>{let s=S.recruit({...initial(),stock:{7:4,59:3,4:2}});s=S.commission(s,'saw');s=S.advance(s,5,true);const cancelled=S.cancel(s);assert.equal(cancelled.stock[4],2);assert.equal(cancelled.stock[7],0);assert.equal(cancelled.economy.completed,0);assert.equal(S.cancel(cancelled),null);assert.equal(S.advance(cancelled,5,true),null);assert.equal(s.stock[4],0);});
test('full output depot holds a completed order without repeated mutations, and resumes when space is available',()=>{let s=S.recruit({...initial(),stock:{7:999999999,59:3,4:2}});s=S.commission(s,'saw');for(let i=0;i<3;i++)s=S.advance(s,5,true);assert.equal(s.economy.order.remaining,0);assert.equal(S.advance(s,1,true),null);s={...s,stock:{...s.stock,7:999999990}};s=S.advance(s,1,true);assert.equal(s.stock[7],999999998);assert.equal(s.economy.order,null);assert.equal(s.economy.completed,1);});

test('village unlocks a real production chain only after three orders and an atomic investment',()=>{let s=S.recruit({...initial(),stock:{7:16,8:8,59:7,4:12}});assert.equal(S.commission(s,'charcoal'),null);assert.equal(S.upgrade(s),null);for(let j=0;j<3;j++){s=S.commission(s,'saw');for(let i=0;i<3;i++)s=S.advance(s,5,true);}const before=s;const v=S.upgrade(s);assert.equal(v.economy.tier,2);assert.equal(v.stock[7],before.stock[7]-12);assert.equal(v.stock[8],0);assert.equal(v.stock[59],0);assert.equal(S.upgrade(v),null);s=S.commission(v,'charcoal');assert.equal(s.stock[4],2);for(let i=0;i<4;i++)s=S.advance(s,5,true);assert.equal(s.stock[25],4);assert.equal(s.economy.completed,4);assert.deepEqual(S.normalize(s,280,110),s);});
test('furnace production requires a real station and a valid village state',()=>{const s=initial(),world=Array.from({length:110},()=>Array(280).fill(0)),scene={world},construction={assess:()=>({complete:true,away:false})};world[29][33]=51;assert.equal(S.furnace(s,construction,scene),false);world[29][34]=20;assert.equal(S.furnace(s,construction,scene),true);assert.equal(S.normalize({...s,economy:{worker:true,completed:2,tier:2,order:null}},280,110),false);});

test('bounded bulk depot transfers are atomic and conserve supplies for both players',()=>{
 const s=initial(),a={7:20},b={7:1};
 const deposit=S.transfer({settlement:s,inventory:a,item:7,direction:'deposit',quantity:10});
 assert.equal(deposit.inventory[7],10);assert.equal(deposit.settlement.stock[7],10);
 const withdraw=S.transfer({settlement:deposit.settlement,inventory:b,item:7,direction:'withdraw',quantity:5});
 assert.equal(withdraw.inventory[7],6);assert.equal(withdraw.settlement.stock[7],5);
 for(const quantity of [0,-1,1.5,100,'5',null,Infinity])assert.equal(S.transfer({settlement:s,inventory:a,item:7,direction:'deposit',quantity}),null);
 assert.equal(S.transfer({settlement:s,inventory:a,item:7,direction:'deposit',quantity:21}),null);
 assert.equal(S.transfer({settlement:withdraw.settlement,inventory:b,item:7,direction:'withdraw',quantity:6}),null);
 assert.equal(S.transfer({settlement:{...s,stock:{7:999999998}},inventory:a,item:7,direction:'deposit',quantity:2}),null);
 assert.equal(a[7],20);assert.equal(b[7],1);assert.deepEqual(s.stock,{});
});

test('worker automatically completes bounded repeat orders with atomic reservations and reload',()=>{
 let s=S.recruit({...initial(),stock:{7:4,59:3,4:6}});
 s=S.commission(s,'saw',3);assert.equal(s.stock[4],4);assert.equal(s.economy.order.batches,3);
 s=S.advance(s,5,true);assert.equal(s.economy.order.batches,3);assert.deepEqual(S.normalize(s,280,110),s);
 for(let i=0;i<8;i++)s=S.advance(s,5,true);
 assert.equal(s.stock[4],0);assert.equal(s.stock[7],24);assert.equal(s.economy.completed,3);assert.equal(s.economy.order,null);
});
test('repeat orders stop on shortages; cancel refunds only current reservation',()=>{
 let s=S.recruit({...initial(),stock:{7:4,59:3,4:2}});
 for(const n of [0,4,-1,1.5,'2',null])assert.equal(S.commission(s,'saw',n),null);
 s=S.commission(s,'saw',3);assert.equal(S.normalize({...s,economy:{...s.economy,order:{...s.economy.order,batches:4}}},280,110),false);
 const refunded=S.cancel(s);assert.equal(refunded.stock[4],2);assert.equal(refunded.economy.order,null);
 for(let i=0;i<3;i++)s=S.advance(s,5,true);
 assert.equal(s.stock[7],8);assert.equal(s.economy.completed,1);assert.equal(s.economy.order,null);
});

test('next goal follows the actual settlement lifecycle and exact missing materials',()=>{assert.equal(S.nextGoal(null).id,'build');assert.equal(S.nextGoal(null,{construction:{project:site,complete:true}}).id,'found');let s={...initial(),available:true,workshop:true,furnace:true};assert.equal(S.nextGoal(s,{creative:true}).id,'survival');assert.equal(S.nextGoal({...s,available:false}).id,'return');assert.equal(S.nextGoal({...s,workshop:false}).id,'workshop');assert.deepEqual(S.nextGoal(s).missing,{7:4,59:3});s={...S.recruit({...s,stock:{7:4,59:3,4:6}}),available:true,workshop:true,furnace:true};assert.equal(S.nextGoal(s).id,'orders');s=S.commission(s,'saw',3);assert.equal(S.nextGoal(s).id,'production');for(let i=0;i<9;i++)s=S.advance(s,5,true);assert.deepEqual(S.nextGoal(s).missing,{8:8,59:4});assert.equal(S.nextGoal({...s,furnace:false}).id,'furnace');s={...s,stock:{...s.stock,8:8,59:4}};assert.equal(S.nextGoal(s).id,'upgrade');s=S.upgrade(s);assert.equal(S.nextGoal(s).id,'village');assert.deepEqual(S.nextGoal(s).missing,{4:4});});

test('village worker restocks reachable stations and protects reserve supplies',()=>{
 const world=Array.from({length:110},()=>Array(280).fill(0)),scene={world,seed:42,realm:0},C={assess:()=>({complete:true,away:false})};
 for(let x=30;x<37;x++)world[30][x]=7;world[29][34]=51;world[29][36]=20;
 let s={...initial(),stock:{4:10,7:0},economy:{worker:true,completed:3,tier:2,order:null}};
 assert.equal(S.setAuto(initial(),true),null);s=S.setAuto(s,true);assert.deepEqual(S.normalize(s,280,110),s);
 assert.deepEqual(S.residentRoute(s,C,scene,'saw'),{y:29,path:[31,32,33]});
 world[29][32]=3;assert.equal(S.residentRoute(s,C,scene,'saw'),null);assert.equal(S.autoOrder(s,C,scene),null);
 world[29][32]=0;s=S.autoOrder(s,C,scene);assert.equal(s.economy.order.kind,'saw');assert.equal(s.stock[4],8);
 for(let i=0;i<3;i++)s=S.advance(s,5,true);
 assert.equal(s.stock[7],8);s=S.autoOrder(s,C,scene);for(let i=0;i<3;i++)s=S.advance(s,5,true);
 assert.equal(s.stock[7],16);s=S.autoOrder(s,C,scene);assert.equal(s.economy.order.kind,'sticks');
 assert.equal(S.setAuto(s,false).economy.auto,undefined);
 assert.equal(S.normalize({...s,economy:{...s.economy,auto:'true'}},280,110),false);
});

test('gardener is recruited once, requires a reachable physical plot, and produces bounded food',()=>{
 const world=Array.from({length:110},()=>Array(280).fill(0)),scene={world,seed:42,realm:0},C={assess:()=>({complete:true,away:false})};
 for(let x=30;x<37;x++)world[30][x]=7;
 let s={...initial(),stock:{7:6,19:2,59:4},economy:{worker:true,completed:3,tier:2,order:null}};
 assert.equal(S.recruitGardener(s,C,scene),null);world[29][33]=5;world[29][34]=50;
 s=S.recruitGardener(s,C,scene);assert.ok(s);assert.equal(s.stock[7],0);assert.equal(s.stock[59],0);assert.equal(S.recruitGardener(s,C,scene),null);
 s=S.advanceGarden(s,5,C,scene);assert.equal(s.economy.gardener.remaining,7);assert.deepEqual(S.normalize(s,280,110),s);
 world[29][32]=3;assert.equal(S.advanceGarden(s,5,C,scene),null);world[29][32]=0;
 s=S.advanceGarden(s,5,C,scene);s=S.advanceGarden(s,2,C,scene);assert.equal(s.stock[59],1);assert.equal(s.economy.gardener.harvested,1);
 assert.equal(S.advanceGarden({...s,stock:{...s.stock,59:8}},1,C,scene),null);
 assert.equal(S.advanceGarden(S.setGarden(s,false),1,C,scene),null);
 assert.equal(S.normalize({...s,economy:{...s.economy,gardener:{enabled:true,remaining:0,harvested:1}}},280,110),false);
 assert.equal(S.normalize({...s,economy:{...s.economy,tier:1}},280,110),false);
});

test('stadium requires tier-2 village and a physical site, and survives normalization',()=>{const C={assess:()=>({complete:true}),start:()=>({id:'stadium',x:60,y:30,seed:42,realm:0})},scene={world:Array.from({length:110},()=>Array(280).fill(0))};let s=initial();assert.equal(S.planStadium(s,C,scene,{x:2400}),null);s={...s,economy:{worker:true,tier:2,completed:3,order:null}};s=S.planStadium(s,C,scene,{x:2400});assert.ok(s);assert.equal(S.planStadium(s,C,scene,{x:2400}),null);assert.deepEqual(S.normalize(s,280,110),s);assert.equal(S.normalize({...s,stadium:{...s.stadium,x:30}},280,110),false);});
test('ten alternating penalties use both players, reject duplicate actions and persist the first trophy',()=>{let s={...initial(),economy:{worker:true,tier:2,completed:3,order:null},stadium:{id:'stadium',x:60,y:30,seed:42,realm:0}};s=S.startFootball(s,0);assert.equal(S.startFootball(s,1),null);for(let r=0;r<10;r++){s=S.footballChoice(s,0,1,r,0);assert.equal(S.footballChoice(s,0,1,r,1),null);assert.equal(S.footballChoice(s,1,1,r-1,1),null);assert.deepEqual(S.normalize(s,280,110),s);s=S.footballChoice(s,1,1,r,r%2===0?1:0);}assert.deepEqual(S.footballScore(s.football.rounds),[5,0]);assert.equal(s.football.first.length,10);assert.equal(S.footballChoice(s,0,1,10,1),null);const trophy=structuredClone(s.football.first);s=S.startFootball(s,1);assert.deepEqual(s.football.first,trophy);assert.equal(S.footballChoice(s,1,1,0,1),null);assert.deepEqual(S.normalize(s,280,110),s);assert.equal(S.normalize({...s,football:{...s.football,pending:[0,1]}},280,110),false);});

test('designated wood is removed once, carried persistently, and deposited only at a real chest',()=>{
 const world=Array.from({length:110},()=>Array(280).fill(0)),scene={world,seed:42,realm:0},C={assess:()=>({complete:true,away:false}),plan:()=>[]};
 for(let x=20;x<49;x++)world[30][x]=7;world[29][32]=50;world[29][26]=4;
 let s={...initial(),stock:{7:8,19:4,59:4},economy:{worker:true,completed:3,tier:2,order:null}};
 s=S.recruitLogger(s,C,scene);assert.ok(s);assert.equal(s.stock[7],0);assert.equal(S.recruitLogger(s,C,scene),null);
 const target={x:26,y:29},player={x:26*40,y:29*40};
 assert.equal(S.markLogger(s,C,scene,target,{x:200*40,y:0}),null);
 s=S.markLogger(s,C,scene,target,player);assert.ok(s);assert.equal(S.markLogger(s,C,scene,target,player),null);
 let edits=0;for(let i=0;i<20&&!s.economy.logger.cargo;i++){const n=S.advanceLogger(s,C,scene);assert.ok(n);if(n.edit){assert.equal(world[n.edit.y][n.edit.x],4);world[n.edit.y][n.edit.x]=0;edits++;}s=n.settlement;}
 assert.equal(edits,1);assert.equal(s.stock[4]??0,0);assert.equal(s.economy.logger.cargo,1);assert.deepEqual(S.normalize(s,280,110),s);
 world[29][32]=0;assert.equal(S.advanceLogger(s,C,scene),null);world[29][32]=50;
 for(let i=0;i<20&&s.economy.logger.cargo;i++)s=S.advanceLogger(s,C,scene).settlement;
 assert.equal(s.stock[4],1);assert.equal(s.economy.logger.delivered,1);assert.equal(S.advanceLogger(s,C,scene),null);assert.equal(S.markLogger(s,C,scene,target,player),null);
 assert.equal(S.normalize({...s,economy:{...s.economy,logger:{...s.economy.logger,cargo:2}}},280,110),false);
});
