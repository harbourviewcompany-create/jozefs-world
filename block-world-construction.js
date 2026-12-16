/* Persistent, site-bound construction plans. Shared snapshots carry only a small validated project descriptor. */
(function(root){
'use strict';
const specs={};
function define(id,title,width,height,cells){specs[id]=Object.freeze({title,width,height,cells:Object.freeze(cells.map(Object.freeze))});}
const cabin=[];for(let x=0;x<7;x++){cabin.push([x,0,7],[x,-4,7]);}
for(let y=-3;y<=-1;y++){cabin.push([6,y,4]);if(y===-3)cabin.push([0,y,4]);}
cabin.push([2,-2,12],[4,-2,12]);define('cabin','Forest Cabin',7,5,cabin);
const bridge=[];for(let x=0;x<9;x++){bridge.push([x,0,7]);if(x%4===0)bridge.push([x,-1,4]);}define('bridge','River Bridge',9,2,bridge);
const tower=[];for(let x=0;x<5;x++){tower.push([x,0,8],[x,-6,7]);}
for(let y=-5;y<=-1;y++){tower.push([4,y,3]);if(y<=-3)tower.push([0,y,3]);tower.push([2,y,48]);}
tower.push([1,-3,12],[3,-3,12]);define('tower','Lookout Tower',5,7,tower);
// A modest physical pitch with a continuous foundation, goal frames and stands.
const stadium=[];for(let x=0;x<19;x++)stadium.push([x,0,8]);
for(const x of [1,17]){for(let y=-3;y<=-1;y++)stadium.push([x,y,4]);stadium.push([x===1?2:16,-3,4]);}
for(const x of [3,4,14,15])stadium.push([x,-4,7]);
stadium.push([9,-4,12]);define('stadium','Forest Football Ground',19,5,stadium);
const has=id=>typeof id==='string'&&Object.hasOwn(specs,id);
function normalize(project,w,h){
 if(!project||!has(project.id)||!Number.isInteger(project.x)||!Number.isInteger(project.y)||!Number.isInteger(project.seed)||project.seed<1||!Number.isInteger(project.realm)||project.realm<0||project.realm>3)return null;
 const spec=specs[project.id];if(project.x<1||project.x+spec.width>w-1||project.y-spec.height+1<1||project.y>=h-1)return null;
 return {id:project.id,x:project.x,y:project.y,seed:project.seed,realm:project.realm};
}
function plan(project,w,h){const p=normalize(project,w,h);return p?specs[p.id].cells.map(([dx,dy,id])=>({x:p.x+dx,y:p.y+dy,id})):[];}
function start(id,{world,surface,playerX,seed,realm}){
 if(!has(id)||!Array.isArray(world)||!Array.isArray(surface)||!Number.isFinite(playerX))return null;
 const w=surface.length,h=world.length,spec=specs[id],near=Math.floor(playerX/40);
 for(const offset of [3,-spec.width-2,5,-spec.width-4,8,-spec.width-7,12,-spec.width-11]){
  const x=near+offset;if(x<1||x+spec.width>=w)continue;
  const ground=surface.slice(x,x+spec.width);if(!ground.every(Number.isInteger)||Math.max(...ground)-Math.min(...ground)>(id==='bridge'?5:id==='stadium'?1:2))continue;
  const p=normalize({id,x,y:Math.min(...ground)-1,seed,realm},w,h);
  if(p&&plan(p,w,h).every(c=>world[c.y]?.[c.x]===0))return p;
 }
 return null;
}
function assess(project,{world,seed,realm}){
 const p=normalize(project,world?.[0]?.length||0,world?.length||0);
 if(!p)return null;
 const spec=specs[p.id];if(p.seed!==seed||p.realm!==realm)return {project:p,title:spec.title,away:true,complete:false,cells:[],remaining:{},matched:0,total:spec.cells.length};
 const cells=plan(p,world[0].length,world.length).map(c=>({...c,actual:world[c.y][c.x]}));
 const remaining={};let matched=0,blocked=0;for(const c of cells){if(c.actual===c.id)matched++;else{remaining[c.id]=(remaining[c.id]||0)+1;if(c.actual!==0)blocked++;}}
 return {project:p,title:spec.title,away:false,complete:matched===cells.length,cells,remaining,matched,total:cells.length,blocked};
}
const api=Object.freeze({normalize,plan,start,assess});root.JWConstruction=api;if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
