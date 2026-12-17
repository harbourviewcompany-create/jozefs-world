'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const kit=require('../family-backup.js');
function storage(init={}){
 const m=new Map(Object.entries(init));
 return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k),state:m};
}
const grid=(version=3)=>({version,world:Array.from({length:72},()=>Array(180).fill(2)),players:[{x:10,y:10},{x:20,y:20}]});
const world3D=()=>({version:1,seed:994,edits:[['2,11,3',4]],hero:{x:3,y:12,z:7},realm:0});
const realms=()=>({version:1,baseSeed:994,dimensions:{0:{seed:994,edits:[['2,11,3',4]],bossHp:110}}});
test('family backup transfers all games, 2D/3D realms and IndexedDB recovery, not private pairing codes',async()=>{
 const s=storage({
  'jozefs-world-player-v1':JSON.stringify({xp:1520,goals:11}),
  'jozefs-world-block-v3':JSON.stringify(grid()),
  'jozefs-block-3d-v1':JSON.stringify(world3D()),
  'jozefs-block-3d-dimensions-v1':JSON.stringify(realms()),
  'jozefs-world-family-pair-v1':'SECRET_128_BIT_FAMILY_CODE',
  'jozefs-world-ghost-v1':JSON.stringify({best:'JG1.'+'x'.repeat(1100)})
 });
 const previous=grid(4);previous.seed=998;
 const backup=kit.create(s,previous);
 assert.equal(backup.format,kit.FORMAT);
 assert.equal(backup.version,2);
 assert.deepEqual(backup.indexedDb2D,previous);
 assert.equal(backup.data['jozefs-world-family-pair-v1'],undefined);
 assert.ok(JSON.stringify(backup).length<kit.MAX_BYTES);
 const other=storage({'jozefs-world-player-v1':'{"xp":10}','jozefs-world-family-pair-v1':'my-own-family-pair'});
 let mirror=null;
 const result=await kit.restore(JSON.stringify(backup),other,{read:async()=>null,write:async x=>{mirror=x;}});
 assert.equal(result.activities,5);
 assert.equal(result.worlds,4);
 assert.equal(JSON.parse(other.getItem('jozefs-world-player-v1')).xp,1520);
 assert.equal(other.getItem('jozefs-world-family-pair-v1'),'my-own-family-pair');
 assert.equal(JSON.parse(other.getItem('jozefs-block-3d-dimensions-v1')).dimensions[0].bossHp,110);
 assert.equal(mirror.seed,998);
});
test('rejects mutated worlds and unlisted private state before touching storage',async()=>{
 const s=storage({'jozefs-world-player-v1':'{"xp":4}'});
 const base=kit.create(s);
 for(const invalid of [
   {...base,data:{...base.data,'jozefs-world-family-pair-v1':'SECRET'}},
   {...base,data:{...base.data,'jozefs-world-block-v3':JSON.stringify({version:3,world:[[9]]})}},
   {...base,data:{...base.data,'jozefs-block-3d-v1':JSON.stringify({...world3D(),edits:[['__proto__',1]]})}},
   {...base,data:{...base.data,'jozefs-world-player-v1':'{"xp":-99}'}},
   {...base,indexedDb2D:{version:4,world:[]}},
   {...base,version:5}
 ]){
   await assert.rejects(kit.restore(invalid,s),Error);
   assert.equal(s.getItem('jozefs-world-player-v1'),'{"xp":4}');
 }
});
test('storage write failure rolls back every changed world and the recovery snapshot',async()=>{
 const backup=kit.create(storage({
  'jozefs-world-player-v1':'{"xp":100}',
  'jozefs-block-3d-v1':JSON.stringify(world3D())
 }),grid(4));
 const m=new Map([['jozefs-world-player-v1','{"xp":15}'],['jozefs-block-3d-v1','{"version":1}']]);
 let attempts=0,mirror=grid(4);mirror.seed=17;
 const s={
   getItem:k=>m.get(k)??null,
   setItem(k,v){if(k==='jozefs-block-3d-v1'&&attempts++===0)throw Error('Quota exceeded');m.set(k,v);},
   removeItem:k=>m.delete(k)
 };
 const db={read:async()=>mirror,write:async x=>{mirror=x;}};
 await assert.rejects(kit.restore(backup,s,db),/Quota exceeded/);
 assert.equal(JSON.parse(m.get('jozefs-world-player-v1')).xp,15);
 assert.equal(JSON.parse(m.get('jozefs-block-3d-v1')).version,1);
 assert.equal(mirror.seed,17);
});
test('older game records on a new device survive partial family backup restores',async()=>{
 const pack=kit.create(storage({'jozefs-world-player-v1':'{"xp":99}'}));
 const second=storage({'jozefs-world-tour-v1':'{"season":8}'});
 await kit.restore(pack,second);
 assert.equal(second.getItem('jozefs-world-tour-v1'),'{"season":8}');
 assert.equal(JSON.parse(second.getItem('jozefs-world-player-v1')).xp,99);
});
test('legacy backup format remains delegated to existing Clubhouse importer',()=>{
 assert.throws(()=>kit.validate({format:'jozefs-world-local-backup',version:1,data:{}}),/Unrecognized/);
});
const currentGrid=()=>({version:4,world:Array.from({length:110},()=>Array(280).fill(60)),players:[{x:400,y:800,inventory:{51:1,59:2}},{x:440,y:800,inventory:{7:8}}],constructionProject:{id:'cabin'},settlement:{economy:{stock:{4:8}}},craftOperations:[]});
test('current v4 280x110 local world and IndexedDB mirror round-trip without dropping fields',async()=>{
 const world=currentGrid(),raw=JSON.stringify(world),mirror={...currentGrid(),seed:99,extra:{questStage:2}};
 const source=storage({'jozefs-world-block-v4':raw,'jw-shared-v2-local':raw,'jozefs-world-family-pair-v1':'PRIVATE'});
 const pack=kit.create(source,mirror);
 assert.equal(pack.data['jozefs-world-block-v4'],raw);
 assert.equal(Object.hasOwn(pack.data,'jw-shared-v2-local'),false);
 assert.equal(Object.hasOwn(pack.data,'jozefs-world-family-pair-v1'),false);
 const target=storage({'jozefs-world-block-v3':JSON.stringify(grid())});
 let restoredMirror=null;
 const result=await kit.restore(JSON.stringify(pack),target,{read:async()=>null,write:async value=>{restoredMirror=value;}});
 assert.equal(target.getItem('jozefs-world-block-v4'),raw);
 assert.deepEqual(restoredMirror,mirror);
 assert.equal(result.worlds,2);
 assert.equal(target.getItem('jozefs-world-block-v3'),JSON.stringify(grid()));
});
test('v4 export and restore reject malformed current grids before writing anything',async()=>{
 const good=JSON.stringify(currentGrid()),target=storage({'jozefs-world-block-v4':good});
 const pack=kit.create(target);
 for(const invalid of [grid(4),{...currentGrid(),version:3},{...currentGrid(),world:currentGrid().world.slice(1)}]){
   const raw=JSON.stringify(invalid);
   assert.throws(()=>kit.create(storage({'jozefs-world-block-v4':raw})),/Invalid current 2D world/);
   await assert.rejects(kit.restore({...pack,data:{'jozefs-world-block-v4':raw}},target),/Invalid current 2D world/);
 }
 for(const tile of [-1,63,1.5,'2']){
   const invalid=currentGrid();invalid.world[0][0]=tile;
   assert.throws(()=>kit.create(storage({}),invalid),/Invalid 2D recovery snapshot/);
   await assert.rejects(kit.restore({...pack,indexedDb2D:invalid},target,{read:async()=>{throw Error('must not read DB');},write:async()=>{throw Error('must not write DB');}}),/Invalid 2D recovery snapshot/);
 }
 assert.equal(target.getItem('jozefs-world-block-v4'),good);
});

const frontierWorld=()=>{
 const buildings={},constructionTimes={};
 for(let i=0;i<340;i++){const k=(i%48)+','+Math.floor(i/48);buildings[k]='road';constructionTimes[k]=1797516000000+i;}
 return {version:1,seed:72631,year:7,stock:{wood:24,stone:12,food:35,coins:60},buildings,constructionTimes,citizenRoster:[],simulationCheckpoint:{version:1,year:7,revision:2,citizens:[{id:'1',job:'farmer',activity:'working',x:12,z:14}]}};
};
const kingdomWorld=()=>({version:1,turn:8,coins:110,wood:35,food:50,population:4,happiness:75,research:0,trophies:0,tiles:Array.from({length:64},(_,i)=>i===27?'home':null),history:['Founded'],achievements:[],policy:'balanced'});
test('Frontier and Kingdom transfer preserves modern timestamps, large maps, citizens and nested recovery history',async()=>{
 const raw=JSON.stringify(frontierWorld()),history=JSON.stringify([{at:1797516000000,reason:'Previous world',raw}]);
 const records={'jw-frontier-v1':raw,'jw-frontier-backups-v1':history,'jw-frontier-avatar-v1':'{"x":12.5,"y":14}','jw-kingdom-v1':JSON.stringify(kingdomWorld())};
 assert.ok(raw.length>10000);
 const pack=kit.create(storage({...records,'jw-frontier-guide-dismissed':'1','jw-shared-v2-local':'private'}));
 assert.deepEqual({...pack.data},records);
 const target=storage({'jozefs-world-family-pair-v1':'KEEP'});
 const result=await kit.restore(JSON.stringify(pack),target);
 for(const [key,value] of Object.entries(records))assert.equal(target.getItem(key),value);
 assert.equal(result.worlds,2);
 assert.equal(target.getItem('jozefs-world-family-pair-v1'),'KEEP');
});
test('civilization backup rejects corrupt coordinates, unknown structures, nested history, and inherited Kingdom types',async()=>{
 const world=frontierWorld(),key='jw-frontier-v1',raw=JSON.stringify(world),target=storage({[key]:raw}),pack=kit.create(target);
 const bad=[
 [key,JSON.stringify({...world,buildings:{'48,0':'home'}})],
 [key,JSON.stringify({...world,buildings:{'0,0':'constructor'}})],
 ['jw-frontier-backups-v1',JSON.stringify([{at:1797516000000,reason:'Previous world',raw:'{"version":1}'}])],
 ['jw-frontier-avatar-v1','{"x":48,"y":10}'],
 ['jw-kingdom-v1',JSON.stringify({...kingdomWorld(),tiles:Array(64).fill('constructor')})]
 ];
 for(const [k,v] of bad)await assert.rejects(kit.restore({...pack,data:{...pack.data,[k]:v}},target),/Invalid/);
 assert.equal(target.getItem(key),raw);
});
test('restore reports incomplete local rollback rather than masking it with original write error',async()=>{
 const pack=kit.create(storage({'jozefs-world-player-v1':'{"xp":100}','jw-kingdom-v1':JSON.stringify(kingdomWorld())}));
 const target=storage({'jozefs-world-player-v1':'{"xp":10}'});
 const set=target.setItem;
 target.setItem=(k,v)=>{if(k==='jw-kingdom-v1'||v==='{"xp":10}')throw Error('Storage failed');set(k,v);};
 await assert.rejects(kit.restore(pack,target),/could not be rolled back/);
});
