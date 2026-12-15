'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.resolve(__dirname,'../src/block-world-engine-source.js'),'utf8');
test('mission HUD preserves DOM identity and updates exactly when presentation changes',()=>{
 const body=source.slice(source.indexOf('function questHud(){'),source.indexOf('function gain(field'));
 assert.ok(body.startsWith('function questHud'));
 let writes=0,markup='',node={set innerHTML(v){writes++;markup=v},get innerHTML(){return markup}};
 const run=new Function('lookup',body.replace("const q=$('bw-mission')","const q=lookup()")+"\nlet missionHudNode=null,missionHudMarkup=null;const Q=[['Gather','Find wood','wood',5]],zoneNames=['Forest','Desert'],players=[{x:0}];const TILE=40,biome=x=>x>1?1:0;let questStage=0,goals={wood:0},active=0;return {draw:questHud,progress:n=>goals.wood=n,position:x=>players[0].x=x,finish:()=>questStage=1};")(()=>node);
 run.draw();assert.equal(writes,1);assert.match(markup,/MISSION 1\/5/);const first=markup;
 for(let i=0;i<100;i++)run.draw();assert.equal(writes,1);assert.equal(markup,first);
 run.progress(2);run.draw();assert.equal(writes,2);assert.match(markup,/2 \/ 5/);run.draw();assert.equal(writes,2);
 run.position(120);run.draw();assert.equal(writes,3);assert.match(markup,/Desert/);
 run.finish();run.draw();assert.equal(writes,4);assert.match(markup,/OUR WORLD IS UNLOCKED/);
 for(let i=0;i<100;i++)run.draw();assert.equal(writes,4);
 node={set innerHTML(v){writes++;markup=v},get innerHTML(){return markup}};run.draw();assert.equal(writes,5);
});
test('unchanged HUD text is not written and changed text is retained',()=>{
 const line=source.split('\n').find(l=>l.startsWith('const setHudText='));
 const setText=new Function(line+'\nreturn setHudText;')();let n=0,v='';
 const node={get textContent(){return v},set textContent(x){v=x;n++}};
 setText(node,'DADDY');setText(node,'DADDY');assert.equal(n,1);setText(node,'JOZEF');assert.equal(n,2);assert.equal(v,'JOZEF');setText(null,'ignore');
});

test('page lifecycle owns one frame request and resumes without catch-up simulation',()=>{
 const lifecycle=source.slice(source.indexOf('let frameRequest=null,renderSuspended=false;'),source.indexOf('function frame(now){'));
 let counter=0,callbacks=new Map(),now=42;
 const api=new Function('requestAnimationFrame','cancelAnimationFrame','performance',lifecycle+'\nlet acc=4,lastTime=0;function frame(){frameRequest=null;scheduleFrame();}return {scheduleFrame,suspendRendering,resumeRendering,state:()=>({frameRequest,renderSuspended,acc,lastTime})};')(fn=>{callbacks.set(++counter,fn);return counter;},id=>callbacks.delete(id),{now:()=>now});
 api.scheduleFrame();api.scheduleFrame();assert.equal(callbacks.size,1);
 api.suspendRendering();api.suspendRendering();assert.equal(callbacks.size,0);assert.equal(api.state().acc,0);
 api.scheduleFrame();assert.equal(callbacks.size,0);
 api.resumeRendering();api.resumeRendering();assert.equal(callbacks.size,1);assert.equal(api.state().lastTime,42);
 const [id,fn]=[...callbacks][0];callbacks.delete(id);fn();assert.equal(callbacks.size,1);
 api.suspendRendering();assert.equal(callbacks.size,0);
});
