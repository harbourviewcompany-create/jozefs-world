import {createFixture,move,interact,contextual,objective,STEP} from './model.mjs';
import {makeRenderer} from './canvas-renderer.mjs';
const $=id=>document.getElementById(id),canvas=$('world'),renderer=makeRenderer(canvas);
let state=createFixture(),scene='title',frame=0,last=0,acc=0,disposed=false,pointer=null,touch={x:0,y:0},keys=new Set(),samples=[],starts=0,frames=0,activeAction=null;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
function clearInput(){keys.clear();touch={x:0,y:0};const old=pointer;pointer=null;if(old!==null){try{$('pad').releasePointerCapture(old)}catch{}}$('knob').style.transform='';}
function ui(){const running=scene==='world';$('title').hidden=scene!=='title';$('paused').hidden=scene!=='pause';$('hud').hidden=!running;$('controls').hidden=!running;$('hint').hidden=!running;
 const goal=objective(state);if($('goal').textContent!==goal)$('goal').textContent=goal;
 activeAction=contextual(state);const action=$('action');action.hidden=!running||!activeAction;action.disabled=!activeAction?.enabled;if(activeAction&&action.textContent!==activeAction.label)action.textContent=activeAction.label;
 const hint=state.reachedPitch?'Prototype route complete.':!state.cabin&&state.wood<3?'Walk near a tree to gather wood.':!state.cabin?'Walk to the cabin.':'Follow the path across the bridge.';if($('hint').textContent!==hint)$('hint').textContent=hint;
}
function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;acc=0;clearInput();}
function loop(now){frame=0;if(disposed||scene!=='world'||document.hidden)return;const dt=last?now-last:0;last=now;if(dt>0){samples.push(dt);if(samples.length>3600)samples.shift();}acc+=Math.min(dt/1000,.1);
 const x=(keys.has('ArrowRight')||keys.has('d')?1:0)-(keys.has('ArrowLeft')||keys.has('a')?1:0),y=(keys.has('ArrowDown')||keys.has('s')?1:0)-(keys.has('ArrowUp')||keys.has('w')?1:0);
 while(acc>=STEP){state=move(state,{x:x+touch.x,y:y+touch.y});acc-=STEP;}
 renderer.render(state,reduced?0:now);frames++;ui();frame=requestAnimationFrame(loop);
}
function start(){if(frame||disposed||scene!=='world'||document.hidden)return;last=0;acc=0;starts++;frame=requestAnimationFrame(loop);}
function setScene(next){stop();scene=next;ui();renderer.render(state);if(next==='world')start();}
const events=new AbortController(),opts={signal:events.signal};
function on(el,event,fn,extra={}){el.addEventListener(event,fn,{...opts,...extra});}
on($('start'),'click',()=>setScene('world'));on($('pause'),'click',()=>setScene('pause'));on($('resume'),'click',()=>setScene('world'));on($('restart'),'click',()=>{state=createFixture();samples=[];frames=0;setScene('world')});
on($('action'),'click',()=>{if(scene!=='world'||!activeAction)return;const result=interact(state,activeAction.id);if(result.ok){state=result.state;ui();renderer.render(state);}});
const movementKeys=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','a','d','w','s']);
on(window,'keydown',e=>{if(scene==='world'&&movementKeys.has(e.key)){e.preventDefault();keys.add(e.key)}else if(e.key==='Escape'&&scene!=='title'&&!e.repeat)setScene(scene==='world'?'pause':'world');});
on(window,'keyup',e=>keys.delete(e.key));on(window,'blur',clearInput);
const pad=$('pad');function update(e){if(pointer!==e.pointerId)return;const r=pad.getBoundingClientRect(),rad=r.width*.38,dx=(e.clientX-r.left-r.width/2)/rad,dy=(e.clientY-r.top-r.height/2)/rad,n=Math.max(1,Math.hypot(dx,dy));touch={x:dx/n,y:dy/n};$('knob').style.transform='translate('+touch.x*rad*.65+'px,'+touch.y*rad*.65+'px)';}
on(pad,'pointerdown',e=>{if(scene!=='world'||pointer!==null)return;e.preventDefault();pointer=e.pointerId;try{pad.setPointerCapture(pointer)}catch{clearInput();return}update(e)});
on(pad,'pointermove',update);for(const name of ['pointerup','pointercancel','lostpointercapture'])on(pad,name,e=>{if(e.pointerId===pointer)clearInput()});
on(document,'visibilitychange',()=>{if(document.hidden)stop();else start()});
on(window,'pagehide',()=>stop());on(window,'pageshow',()=>{renderer.resize();renderer.render(state);start()});
on(window,'resize',()=>{renderer.resize();renderer.render(state)});
renderer.resize();renderer.render(state);ui();
function quantile(sorted,p){return sorted.length?sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*p)-1)]:null;}
window.HV01=Object.freeze({snapshot:()=>JSON.parse(JSON.stringify(state)),metrics:()=>{const sorted=[...samples].sort((a,b)=>a-b);return {scene,frames,starts,activeLoop:frame?1:0,samples:sorted.length,p50:quantile(sorted,.5),p95:quantile(sorted,.95),p99:quantile(sorted,.99),over33:sorted.filter(x=>x>33.33).length}},dispose:()=>{if(disposed)return;disposed=true;stop();events.abort();renderer.dispose()}});
