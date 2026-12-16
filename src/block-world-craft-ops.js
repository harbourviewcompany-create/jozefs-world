/* Bounded replay contract for simple, station-free crafting transactions. */
(function(root){
'use strict';
const MAX=64, uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const placeable=Object.freeze([1,2,3,4,5,6,7,8,9,10,11,12,15,16,17,18,20,21,22,23,24,32,33,34,35,36,37,38,39,46,47,48,49,50,51,60,61,62]);
const missions=Object.freeze([
 ['The Forest Expedition','Collect eight pieces of wood','wood',8],
 ['Our First Headquarters','Place twelve blocks or build a house','build',12],
 ['Explore the New Frontier','Travel to the desert biome','explore',1],
 ['The Hidden Treasure','Mine a diamond ore deep underground','diamond',1],
 ['The Team Portal','Bring both heroes to the portal and activate it','portal',1]
].map(Object.freeze));
const miningDrops=Object.freeze({1:2,3:8,10:25,22:29,23:30,24:31});
function miningYield(tile,player){
 if(!Number.isInteger(tile)||tile<1||tile>62||tile===14||![0,1].includes(player))return null;
 return {item:miningDrops[tile]??tile,quantity:player===0&&tile===3?2:1,goal:tile===4?'wood':tile===18?'diamond':null};
}
const recipes={0:[{4:1},{7:4}],1:[{7:2},{19:4}],2:[{19:1,25:1},{46:4}],3:[{7:4},{51:1}],8:[{8:8},{20:1}]};
const getRecipe=id=>Number.isInteger(id)&&Object.hasOwn(recipes,id)?recipes[id]:null;
const keys=r=>[...new Set([...Object.keys(r[0]),...Object.keys(r[1])])].sort();
const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<=999999999;
const value=(inventory,key)=>Object.hasOwn(inventory,key)?inventory[key]:null;
function validDepot(op){
 const s=op?.site;
 return !!(op?.kind==='depot'&&typeof op.id==='string'&&uuid.test(op.id)&&[0,1].includes(op.player)&&Number.isInteger(op.seed)&&op.seed>=1&&op.seed<=999999&&Number.isInteger(op.realm)&&op.realm>=0&&op.realm<=3&&op.creative===false&&s?.id==='cabin'&&s.seed===op.seed&&s.realm===op.realm&&Number.isInteger(s.x)&&s.x>=1&&s.x<=272&&Number.isInteger(s.y)&&s.y>=5&&s.y<=108&&[4,7,8,19,25,26,12,59].includes(op.item)&&['deposit','withdraw'].includes(op.direction)&&Number.isSafeInteger(op.quantity)&&op.quantity>=1&&op.quantity<=99&&(op.held===null||amount(op.held))&&(op.stock===null||amount(op.stock)));
}
function validPlace(op){
 return !!(op?.kind==='place'&&typeof op.id==='string'&&uuid.test(op.id)&&[0,1].includes(op.player)&&Number.isInteger(op.seed)&&op.seed>=1&&op.seed<=999999&&Number.isInteger(op.realm)&&op.realm>=0&&op.realm<=3&&typeof op.creative==='boolean'&&Number.isInteger(op.x)&&op.x>=0&&op.x<280&&Number.isInteger(op.y)&&op.y>=0&&op.y<110&&placeable.includes(op.tile)&&(op.creative?op.held===null:amount(op.held)&&op.held>0));
}
function validMine(op){
 return !!(op?.kind==='mine'&&typeof op.id==='string'&&uuid.test(op.id)&&miningYield(op.tile,op.player)&&Number.isInteger(op.seed)&&op.seed>=1&&op.seed<=999999&&Number.isInteger(op.realm)&&op.realm>=0&&op.realm<=3&&typeof op.creative==='boolean'&&Number.isInteger(op.x)&&op.x>=0&&op.x<280&&Number.isInteger(op.y)&&op.y>=0&&op.y<110&&(op.held===null||amount(op.held)));
}
function valid(op){
 if(op?.kind==='mine')return validMine(op);
 if(op?.kind==='place')return validPlace(op);
 if(op?.kind==='depot')return validDepot(op);
 if(op?.kind!==undefined)return false;
 const r=getRecipe(op?.recipe);
 return !!(r&&typeof op.id==='string'&&uuid.test(op.id)&&[0,1].includes(op.player)&&Number.isInteger(op.seed)&&op.seed>=1&&op.seed<=999999&&Number.isInteger(op.realm)&&op.realm>=0&&op.realm<=3&&typeof op.creative==='boolean'&&op.before&&typeof op.before==='object'&&!Array.isArray(op.before)&&Object.keys(op.before).length===keys(r).length&&keys(r).every(k=>Object.hasOwn(op.before,k)&&(op.before[k]===null||amount(op.before[k]))));
}
function make({id,player,recipe,seed,realm,creative,inventory}){
 const r=getRecipe(recipe);if(!r||!inventory)return null;
 const op={id,player,recipe,seed,realm,creative,before:Object.fromEntries(keys(r).map(k=>[k,value(inventory,k)]))};
 return valid(op)?op:null;
}
function makeDepot({id,player,seed,realm,creative,settlement,inventory,item,direction,quantity=1}){
 if(!settlement?.site||!inventory||!settlement.stock)return null;
 const s=settlement.site;
 const op={kind:'depot',id,player,seed,realm,creative,site:{id:s.id,x:s.x,y:s.y,seed:s.seed,realm:s.realm},item,direction,quantity,held:value(inventory,item),stock:value(settlement.stock,item)};
 return validDepot(op)?op:null;
}
function makePlace({id,player,seed,realm,creative,x,y,tile,inventory}){
 const op={kind:'place',id,player,seed,realm,creative,x,y,tile,held:creative?null:inventory?.[tile]};
 return validPlace(op)?op:null;
}
function makeMine({id,player,seed,realm,creative,x,y,tile,inventory}){
 const reward=miningYield(tile,player);if(!reward||!inventory)return null;
 const op={kind:'mine',id,player,seed,realm,creative,x,y,tile,held:value(inventory,reward.item)};
 return validMine(op)?op:null;
}
function applyMine(world,op){
 const p=world.players?.[op.player],reward=miningYield(op.tile,op.player);
 if(!p?.inventory||world.world?.[op.y]?.[op.x]!==op.tile||value(p.inventory,reward.item)!==op.held)return false;
 const next=(op.held??0)+reward.quantity;if(!amount(next))return false;
 if(reward.goal&&(!world.goals||!amount(world.goals[reward.goal])||world.goals[reward.goal]>=999999999||!Number.isInteger(world.questStage)||world.questStage<0||world.questStage>missions.length||!Array.isArray(world.achievements)))return false;
 world.world[op.y][op.x]=0;p.inventory={...p.inventory,[reward.item]:next};
 if(reward.goal){
  world.goals={...world.goals,[reward.goal]:world.goals[reward.goal]+1};
  while(world.questStage<missions.length&&world.goals[missions[world.questStage][2]]>=missions[world.questStage][3]){
   world.achievements.push(missions[world.questStage][0]);world.questStage++;
  }
 }
 return true;
}
function applyPlace(world,op){
 const p=world.players?.[op.player],g=world.goals;
 if(!p?.inventory||world.world?.[op.y]?.[op.x]!==0||!g||!amount(g.build)||g.build>=999999999||!Number.isInteger(world.questStage)||world.questStage<0||world.questStage>missions.length||!Array.isArray(world.achievements))return false;
 if(!op.creative&&value(p.inventory,op.tile)!==op.held)return false;
 world.world[op.y][op.x]=op.tile;
 if(!op.creative)p.inventory={...p.inventory,[op.tile]:op.held-1};
 world.goals={...g,build:g.build+1};
 while(world.questStage<missions.length&&world.goals[missions[world.questStage][2]]>=missions[world.questStage][3]){
  world.achievements.push(missions[world.questStage][0]);world.questStage++;
 }
 return true;
}
function applyDepot(world,op){
 const p=world.players?.[op.player],s=world.settlement;
 if(!p?.inventory||!s?.stock||!s.site||!Object.keys(op.site).every(k=>s.site[k]===op.site[k])||value(p.inventory,op.item)!==op.held||value(s.stock,op.item)!==op.stock)return false;
 const result=root.JWSettlement?.transfer({settlement:s,inventory:p.inventory,item:op.item,direction:op.direction,quantity:op.quantity});
 if(!result)return false;
 p.inventory=result.inventory;world.settlement=result.settlement;return true;
}
function apply(world,op){
 if(!valid(op)||world.adventureSeed!==op.seed||world.realmIndex!==op.realm||world.creative!==op.creative)return false;
 if(op.kind==='mine')return applyMine(world,op);
 if(op.kind==='place')return applyPlace(world,op);
 if(op.kind==='depot')return applyDepot(world,op);
 const p=world.players?.[op.player],r=getRecipe(op.recipe);
 if(!p?.inventory||keys(r).some(k=>value(p.inventory,k)!==op.before[k]))return false;
 const next={...p.inventory};
 for(const [k,n] of Object.entries(r[0])){if(!amount(next[k])||next[k]<n)return false;next[k]-=n;}
 for(const [k,n] of Object.entries(r[1])){const v=(next[k]||0)+n;if(!amount(v))return false;next[k]=v;}
 p.inventory=next;return true;
}
function normalize(list){
 if(list===undefined)return [];
 if(!Array.isArray(list)||list.length>MAX||!list.every(valid)||new Set(list.map(o=>o.id)).size!==list.length)return null;
 return list.map(o=>o.kind==='mine'?{kind:'mine',id:o.id,player:o.player,seed:o.seed,realm:o.realm,creative:o.creative,x:o.x,y:o.y,tile:o.tile,held:o.held}:o.kind==='place'?{kind:'place',id:o.id,player:o.player,seed:o.seed,realm:o.realm,creative:o.creative,x:o.x,y:o.y,tile:o.tile,held:o.held}:o.kind==='depot'?{kind:'depot',id:o.id,player:o.player,seed:o.seed,realm:o.realm,creative:false,site:{id:o.site.id,x:o.site.x,y:o.site.y,seed:o.site.seed,realm:o.site.realm},item:o.item,direction:o.direction,quantity:o.quantity,held:o.held,stock:o.stock}:{id:o.id,player:o.player,recipe:o.recipe,seed:o.seed,realm:o.realm,creative:o.creative,before:{...o.before}});
}
root.JWBasicCraft=Object.freeze({MAX,make,makeDepot,makePlace,makeMine,miningYield,apply,normalize,placeable,missions});
})(typeof window!=='undefined'?window:globalThis);
