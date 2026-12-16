'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {planFor,assessFrame,enduranceProfile}=require('./integration/secure-world-browser-endurance.cjs');
test('browser fault schedule has deterministic balanced coverage',()=>{
 const p=planFor(20261214);assert.deepEqual(p,planFor(20261214));assert.notDeepEqual(p,planFor(20261215));assert.equal(p.length,30);
 for(const mode of new Set(p.map(x=>x.mode)))assert.equal(p.filter(x=>x.mode===mode).length,5);
 assert.equal(new Set(p.map(x=>x.mode)).size,6);
});
test('frame certification rejects hidden, insufficient and slow measurements',()=>{
 const good={frames:Array.from({length:250},(_,i)=>i*16.7),visibility:'visible',overflow:0,canvasCount:10};
 assert.equal(assessFrame(good).pass,true);
 for(const patch of [{visibility:'hidden'},{overflow:2},{frames:[1,2,3]},{frames:Array.from({length:130},(_,i)=>i*40)},{frames:Array.from({length:250},(_,i)=>i*2)},{canvasCount:0}])assert.equal(assessFrame({...good,...patch}).pass,false);
});

test('thirty-minute profile preserves the first 30 cycles and balances 180 fault cycles',()=>{
 const p=planFor(20261214,30);assert.equal(p.length,180);assert.deepEqual(p.slice(0,30),planFor(20261214,5));
 assert.deepEqual(enduranceProfile(30),{cycles:180,minMs:1800000});
 for(const mode of new Set(p.map(x=>x.mode)))assert.equal(p.filter(x=>x.mode===mode).length,30);
 assert.equal(new Set(p.map(x=>x.mode)).size,6);assert.equal(new Set(p.map(x=>x.cycle)).size,180);
 for(const invalid of [0,1,4,6,29,31,NaN,'30'])assert.throws(()=>enduranceProfile(invalid));
});
