// HV-01 synthetic fixture: no persistence, network, identity, or production imports.
export const SIZE=48,STEP=1/60,SPEED=4;
const freeze=xs=>Object.freeze(xs.map(x=>Object.freeze(x)));
export const LANDMARKS=freeze([{id:'home',x:14,y:21},{id:'workshop',x:18,y:25},{id:'resident',x:19,y:22},{id:'bridge',x:24,y:24},{id:'pitch',x:35,y:24}]);
export const TREES=freeze([[9,16],[12,17],[15,15],[18,17],[8,22],[10,24],[8,27],[12,29],[15,30],[18,29],[31,15],[34,17],[39,19],[40,27],[33,31],[38,32]].map(([x,y],i)=>({id:'tree-'+i,x,y})));
export const ROCKS=freeze([[6,18],[11,20],[17,14],[9,31],[20,30],[30,19],[40,22],[37,30]].map(([x,y])=>({x,y})));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
export function terrain(x,y){return x>=23&&x<26&&!(y>=22.5&&y<=25.5)?'water':'land';}
export function createFixture(){return {version:1,seed:72631,player:{x:12,y:21},partner:{x:15.5,y:24},wood:0,gathered:[],cabin:false,reachedPitch:false,revision:0,tick:0};}
export function walkable(x,y){if(!Number.isFinite(x)||!Number.isFinite(y)||x<.4||y<.4||x>SIZE-.4||y>SIZE-.4)return false;return [-.28,.28].every(dx=>[-.28,.28].every(dy=>terrain(x+dx,y+dy)!=='water'));}
export function move(state,input){
 const x=Number.isFinite(input?.x)?Math.max(-1,Math.min(1,input.x)):0,y=Number.isFinite(input?.y)?Math.max(-1,Math.min(1,input.y)):0;
 const n=Math.max(1,Math.hypot(x,y)),dx=x/n*SPEED*STEP,dy=y/n*SPEED*STEP;
 const p={...state.player};if(walkable(p.x+dx,p.y))p.x+=dx;if(walkable(p.x,p.y+dy))p.y+=dy;
 return {...state,player:p,tick:state.tick+1};
}
export function contextual(state){
 const p=state.player,home=LANDMARKS[0],pitch=LANDMARKS[4];
 if(!state.cabin&&dist(p,home)<=2)return {id:'home',label:state.wood>=3?'Repair cabin · 3 wood':'Find 3 wood',enabled:state.wood>=3};
 const tree=TREES.filter(t=>!state.gathered.includes(t.id)&&dist(p,t)<=1.6).sort((a,b)=>dist(p,a)-dist(p,b)||a.id.localeCompare(b.id))[0];
 if(tree)return {id:tree.id,label:'Gather wood',enabled:true};
 if(state.cabin&&!state.reachedPitch&&dist(p,pitch)<=3)return {id:'pitch',label:'Discover football ground',enabled:true};
 return null;
}
export function interact(state,id){
 const action=contextual(state);if(!action||!action.enabled||action.id!==id)return {ok:false,state,reason:'Action unavailable'};
 let next;if(id==='home')next={...state,cabin:true,wood:state.wood-3};else if(id==='pitch')next={...state,reachedPitch:true};else next={...state,wood:state.wood+1,gathered:[...state.gathered,id]};
 return {ok:true,state:{...next,revision:state.revision+1},reason:action.label};
}
export function objective(state){return !state.cabin?(state.wood<3?'Gather wood · '+state.wood+'/3':'Return to the cabin'):state.reachedPitch?'Home Valley explored':'Cross the bridge to the football ground';}
export function cameraFor(state,width,height){const scale=Math.min(width/18,height/14),vw=width/scale,vh=height/scale;const clamp=(n,half)=>half*2>=SIZE?SIZE/2:Math.max(half,Math.min(SIZE-half,n));return {x:clamp(state.player.x,vw/2),y:clamp(state.player.y,vh/2),scale,width,height};}
