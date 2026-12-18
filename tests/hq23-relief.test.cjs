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
