/* Shared settlement stockpile: site-bound, conservative material accounting. */
(function(root){
'use strict';
const items=[4,7,8,19,25,26,12,59], MAX=999999999;
const validQty=n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX;
function normalize(s,w,h){
 if(s==null)return null;
 if(s.version!==1||!s.site||s.site.id!=='cabin'||!Number.isInteger(s.site.x)||s.site.x<1||s.site.x+7>=w||!Number.isInteger(s.site.y)||s.site.y<5||s.site.y>=h-1||!Number.isInteger(s.site.seed)||s.site.seed<1||s.site.seed>999999||!Number.isInteger(s.site.realm)||s.site.realm<0||s.site.realm>3||!s.stock||typeof s.stock!=='object'||Array.isArray(s.stock)||Object.entries(s.stock).some(([id,n])=>!items.includes(Number(id))||String(Number(id))!==id||!validQty(n)))return false;
 return {version:1,site:{id:'cabin',x:s.site.x,y:s.site.y,seed:s.site.seed,realm:s.site.realm},stock:{...s.stock}};
}
function found(project,w,h){
 if(!project?.complete||project.away||project.project?.id!=='cabin')return null;
 return normalize({version:1,site:project.project,stock:{}},w,h)||null;
}
function available(s,construction,scene,player){
 if(!s||!construction||!player)return false;
 const status=construction.assess(s.site,scene);
 if(!status?.complete||status.away)return false;
 const x=(s.site.x+3.5)*40,y=(s.site.y-1)*40;
 return Math.hypot(player.x-x,player.y-y)<=40*7;
}
function transfer({settlement,inventory,item,direction}){
 if(!settlement||!inventory||!items.includes(item)||!['deposit','withdraw'].includes(direction))return null;
 const held=inventory[item]??0,stock=settlement.stock[item]??0;
 if(!validQty(held)||!validQty(stock))return null;
 const delta=direction==='deposit'?1:-1,nextHeld=held-delta,nextStock=stock+delta;
 if(!validQty(nextHeld)||!validQty(nextStock))return null;
 return {inventory:{...inventory,[item]:nextHeld},settlement:{...settlement,site:{...settlement.site},stock:{...settlement.stock,[item]:nextStock}}};
}
root.JWSettlement=Object.freeze({normalize,found,available,transfer,items:Object.freeze(items)});
})(typeof window!=='undefined'?window:globalThis);
