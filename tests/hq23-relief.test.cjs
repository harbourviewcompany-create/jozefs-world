'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{scene,mesh,surfaceFrame}=require('../hq23/relief.js');
const face={normal:[0,0,1],vertices:Array.from({length:6},(_,i)=>[.37*Math.cos(i*Math.PI/3),.37*Math.sin(i*Math.PI/3),Math.sqrt(1-.37**2)])};
for(const art of ['town','block','stadium','mountain','castle','cave','arena','club'])test('bounded, deterministic actual '+art+' mesh',()=>{
 const a=scene(art,4),b=scene(art,4);assert.deepEqual(a,b);assert.ok(a.length>10);
 const data=mesh({...face,art},4);assert.ok(data instanceof Float32Array);assert.equal(data.length%27,0);assert.ok(data.length/9<=1800);assert.ok([...data].every(Number.isFinite));
 let highest=0;for(let i=0;i<data.length;i+=9){const [x,y,z]=data.subarray(i,i+3);assert.ok(Math.hypot(x,y)<.24);highest=Math.max(highest,z);assert.ok(Math.abs(Math.hypot(...data.subarray(i+3,i+6))-1)<.001);assert.ok([...data.subarray(i+6,i+9)].every(x=>x>=0&&x<=1));}assert.ok(highest>1.09&&highest<1.20);
});

test('relief bases align with the actual triangulated inset surface',()=>{
 const frame=surfaceFrame(face);assert.equal(frame.depth(0,0),1.088);
 for(const art of ['town','block','stadium','mountain','castle','cave','arena','club']){
  const local=scene(art,4),data=mesh({...face,art},4);
  let i=0;for(const tri of local)for(const [x,y,z] of [tri.a,tri.b,tri.c]){
   const a=x*frame.radius,b=y*frame.radius,expected=frame.depth(a,b)+z*frame.radius*.70-.0018;
   assert.ok(Math.abs(data[i+2]-expected)<1e-6);i+=9;
  }
 }
 assert.throws(()=>frame.depth(1,1),/outside inset face/);
});

test('arena and football stadium have different physical architecture',()=>{
 const stadium=scene('stadium',4),arena=scene('arena',4);
 assert.notDeepEqual(arena,stadium);
 const maxHeight=tris=>Math.max(...tris.flatMap(t=>[t.a[2],t.b[2],t.c[2]]));
 assert.ok(maxHeight(arena)>.30,'arena has a raised dome');
 assert.ok(arena.some(t=>[t.a,t.b,t.c].some(p=>p[0]===0&&p[1]===0&&p[2]>.30)));
 assert.ok(scene('castle',4).length>scene('town',4).length,'castle includes extra fortifications');
});

test('art-registered sculptural surface is continuous, bounded, and sealed to the frame',()=>{
 const {sculptSurface,artHeight}=require('../hq23/relief.js');
 assert.equal(typeof sculptSurface,'function');
 assert.ok(artHeight('town',.75,.30)>artHeight('town',.56,.93)+.02);
 assert.ok(artHeight('stadium',.17,.48)>artHeight('stadium',.50,.55)+.02);
 assert.ok(artHeight('block',.81,.40)>artHeight('block',.51,.52)+.015);
 assert.ok(artHeight('mountain',.52,.35)>artHeight('mountain',.15,.08)+.02);
 for(const art of ['town','block','stadium','mountain','castle','cave','arena','club']){
  const item={...face,art},frame=surfaceFrame(item),a=sculptSurface(item),b=sculptSurface(item);
  assert.deepEqual(a,b);assert.ok(a.maxHeight>.018&&a.maxHeight<=.085,art);
  assert.equal(a.positions.length,a.normals.length);assert.ok(a.positions.length/3<=1000);
  const points=new Map();let edge=0,max=0;
  for(let i=0;i<a.positions.length;i+=3){
   const [x,y,z]=a.positions.subarray(i,i+3),n=[...a.normals.subarray(i,i+3)],h=z-frame.depth(x,y);
   assert.ok(h>=-1e-6&&h<=.085,art);assert.ok(Math.abs(Math.hypot(...n)-1)<.001);assert.ok(n[2]>0);
   if(Math.abs(h)<1e-6)edge++;max=Math.max(max,h);
   const key=[x,y].map(v=>v.toFixed(6)).join(',');if(points.has(key)){const prior=points.get(key);assert.ok(Math.abs(prior[0]-z)<1e-6);assert.deepEqual(prior[1],n);}else points.set(key,[z,n]);
  }
  assert.ok(edge>=30,art+' must seal to the bezel');assert.ok(Math.abs(max-a.maxHeight)<1e-6);
 }
});
