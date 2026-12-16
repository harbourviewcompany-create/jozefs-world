/* Daddy & Jozef JozefWorld gameplay — 2026 */

(function(){
'use strict';
const $=id=>document.getElementById(id);
const canvas=$('game'),ctx=canvas.getContext('2d',{alpha:false});
if(!ctx){$('health').textContent='This browser needs Canvas 2D';return;}
const SHARED=window.JWSharedEntrypoint===true;
const TILE=40,W=280,H=110,KEY=SHARED?'jw-shared-v2-local':'jozefs-world-block-v4';
const localRoleIndex=()=>localStorage.getItem('jw2d-family-role-v4')==='Jozef'?1:0;
const names=['Air','Grass','Dirt','Stone','Wood','Leaves','Sand','Planks','Cobblestone','Gravel','Coal Ore','Iron Ore','Glass','Water','Bedrock','Clay','Snow','Gold Ore','Diamond Ore','Stick','Furnace','Copper Ore','Emerald Ore','Lapis Ore','Redstone Ore','Coal','Iron Ingot','Gold Ingot','Copper Ingot','Emerald','Lapis','Redstone','Tin Ore','Silver Ore','Ruby Ore','Sapphire Ore','Amethyst Ore','Crystal Ore','Deepslate','Obsidian','Tin Ingot','Silver Ingot','Ruby','Sapphire','Amethyst','Crystal','Torch','Brick','Ladder','Rope','Chest','Crafting Table','Wooden Pickaxe','Stone Pickaxe','Iron Pickaxe','Wooden Sword','Stone Sword','Iron Sword','Shield','Trail food','Mossy Stone','Ice','Cactus'];
const colors=['#000','#6ab553','#936039','#7c8994','#805231','#43834c','#e3c77d','#ba854f','#7a828b','#a7a4a0','#697780','#677b90','#a7eaf4','#369bc1','#31343c','#a88a77','#eef5fd','#a68956','#518baf','#ad8653','#646979','#9d7050','#6ca77b','#627caa','#885b65','#2a2a2a','#c8a882','#d4af37','#b0b0c0','#e0115f','#0f52ba','#9966cc','#7fffd4','#3a3a48','#1a0a2e','#c0c0c0','#e8e8f0','#ff4d6d','#4da6ff','#c77dff','#66ffe0','#f4d35e','#a0522d','#8b5a2b','#c4a484','#6b4226','#b8860b','#8b7355','#708090','#a8a8a8','#c0c0c0','#d4af37','#5c4033','#a8d5e5','#2d6a4f'];
const solid=id=>id!==0&&id!==5&&id!==13&&id!==46&&id!==48;
const blockable=window.JWBasicCraft.placeable;
const hotItems=[2,3,4,7,8,46,47,51];
const constrainedWebKit=()=>/AppleWebKit/.test(navigator.userAgent||'')&&!/Chrome|Chromium|Edg/.test(navigator.userAgent||'')&&(window.innerWidth||800)<=500;
let cssW=0,cssH=0,dpr=1,renderQuality=constrainedWebKit()?'balanced':'cinematic',renderedFrames=[],world=[],surface=[],creative=!SHARED,active=0,selected=2;
let focus=null,camX=0,camY=0,clock=0,ticks=0,dirty=false,saveTimer=0,constructionProject=null,settlement=null;
let creativeFlight=false,flightDown=false,survivalTimer=0,discoveredBiomes=new Set(),craftOperations=[];
let treasureClaims={},bossDefeated=false,creativeBrush=1,creativeMaterial=2;
let guardian=null,combatTick=0,damageNumbers=[];
function hurtHero(p,amount,x,y){if(p.health<=0||(p.respawnProtection||0)>0)return false;p.health=Math.max(0,p.health-amount);showDamage(p.x,p.y-16,amount,'hurt');spark(x,y,9);return true;}
function showDamage(x,y,amount,kind='hit'){damageNumbers.push({x,y,amount,kind,life:.8});if(damageNumbers.length>32)damageNumbers.shift();}
let noticeEnd=0,recipeIndex=0,craftingOpen=false,actionCooldown=0,lastTime=performance.now(),acc=0;
const touch={left:false,right:false,jump:false};
const down=new Set();
const textures={};
const players=[
 {name:'Daddy',x:0,y:0,vx:0,vy:0,w:22,h:39,ground:false,facing:1,health:100,hunger:100,weapon:0,armor:0,inventory:{},walk:0},
 {name:'Jozef',x:0,y:0,vx:0,vy:0,w:21,h:35,ground:false,facing:1,health:100,inventory:{},walk:0}
];
const recipes=[
 {name:'Planks ×4',needs:{4:1},makes:{7:4}},
 {name:'Sticks ×4',needs:{7:2},makes:{19:4}},
 {name:'Torch ×4',needs:{19:1,25:1},makes:{46:4}},
 {name:'Crafting Table',needs:{7:4},makes:{51:1}},
 {name:'Chest',needs:{7:8},makes:{50:1}},
 {name:'Ladder ×3',needs:{19:7},makes:{48:3}},
 {name:'Rope ×2',needs:{19:3},makes:{49:2}},
 {name:'Brick ×4',needs:{15:4,25:1},makes:{47:4}},
 {name:'Cobblestone Furnace',needs:{8:8},makes:{20:1}},
 {name:'Glass ×2',needs:{6:2,25:1},makes:{12:2}},
 {name:'Wooden Pickaxe',needs:{7:3,19:2},makes:{52:1}},
 {name:'Stone Pickaxe',needs:{8:3,19:2},makes:{53:1}},
 {name:'Iron Pickaxe',needs:{26:3,19:2},makes:{54:1}},
 {name:'Wooden Sword',needs:{7:2,19:1},makes:{55:1}},
 {name:'Stone Sword',needs:{8:2,19:1},makes:{56:1}},
 {name:'Iron Sword',needs:{26:2,19:1},makes:{57:1}},
 {name:'Shield',needs:{7:6,26:1},makes:{58:1}},
 {name:'Eat trail food',needs:{59:1},makes:{},eat:true},
 {name:'Iron Ingot',needs:{11:1,25:1},makes:{26:1}},
 {name:'Gold Ingot',needs:{17:1,25:1},makes:{27:1}},
 {name:'Copper Ingot',needs:{21:1,25:1},makes:{28:1}},
 {name:'Tin Ingot',needs:{32:1,25:1},makes:{40:1}},
 {name:'Silver Ingot',needs:{33:1,25:1},makes:{41:1}},
 {name:'Ruby (smelt)',needs:{34:1,25:1},makes:{42:1}},
 {name:'Sapphire (smelt)',needs:{35:1,25:1},makes:{43:1}},
 {name:'Amethyst (smelt)',needs:{36:1,25:1},makes:{44:1}},
 {name:'Crystal (smelt)',needs:{37:1,25:1},makes:{45:1}},
 {name:'Stone Bricks ×4',needs:{8:4},makes:{3:4}},
 {name:'Window Panels ×4',needs:{12:2,7:2},makes:{12:4}},
 {name:'Camp Supplies',needs:{4:3,7:3,19:2},makes:{20:1,7:2}},
 {name:'Explorer Lantern (4 torches)',needs:{21:1,12:1,25:1},makes:{46:4}},
 {name:'Treasure Display',needs:{17:1,7:3},makes:{12:2}}
];
// Keep recipe IDs stable across clients. In Survival, advanced recipes need a real nearby workstation.
const furnaceRecipes=new Set([7,9,18,19,20,21,22,23,24,25,26]);
const tableRecipes=new Set([4,5,6,10,11,12,13,14,15,16,27,28,29,30,31]);
function requiredStation(id){return furnaceRecipes.has(id)?20:tableRecipes.has(id)?51:null;}
function hasStation(p,station){
 if(!station||creative)return true;
 const cx=Math.floor((p.x+p.w/2)/TILE),cy=Math.floor((p.y+p.h/2)/TILE);
 for(let y=Math.max(0,cy-4);y<=Math.min(H-1,cy+4);y++)for(let x=Math.max(0,cx-4);x<=Math.min(W-1,cx+4);x++)
  if(get(x,y)===station&&Math.hypot((x+.5)*TILE-(p.x+p.w/2),(y+.5)*TILE-(p.y+p.h/2))<=TILE*4)return true;
 return false;
}
function craftTransaction(playerId,recipeId){
 if(![0,1].includes(playerId)||!Number.isInteger(recipeId)||recipeId<0||recipeId>=recipes.length||window.BlockWorld2D?.isGuest?.())return {ok:false,reason:'Craft unavailable'};
 const p=players[playerId],r=recipes[recipeId],station=requiredStation(recipeId);
 if(!hasStation(p,station))return {ok:false,reason:'Place and approach a '+names[station]};
 if(r.eat&&(creative||((p.hunger??100)>=100&&p.health>=100)))return {ok:false,reason:creative?'Food is used in Survival':'Already full and healthy'};
 if(Object.entries(r.needs).some(([id,n])=>!Number.isSafeInteger(p.inventory[id])||p.inventory[id]<n))return {ok:false,reason:'Not enough materials: '+ingredientLabel(r.needs)};
 const next={...p.inventory};
 for(const [id,n] of Object.entries(r.needs))next[id]-=n;
 for(const [id,n] of Object.entries(r.makes)){const amount=(next[id]||0)+n;if(!Number.isSafeInteger(amount)||amount>999999999)return {ok:false,reason:'Inventory limit reached'};next[id]=amount;}
 const operation=window.JWBasicCraft?.make({id:globalThis.crypto?.randomUUID?.(),player:playerId,recipe:recipeId,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0,creative,inventory:p.inventory});
 p.inventory=next;
 if(operation){craftOperations.push(operation);if(craftOperations.length>window.JWBasicCraft.MAX)craftOperations.shift();}
 if(r.eat){p.hunger=Math.min(100,(p.hunger??100)+30);p.health=Math.min(100,p.health+8);}
 queueSave();if(playerId===active){renderHotbar();if(craftingOpen)renderCrafting();}
 return {ok:true,reason:r.eat?'Trail food eaten · restored hunger and health':'Crafted '+r.name};
}
function resize(){
 cssW=window.innerWidth||800;cssH=window.innerHeight||600;dpr=Math.min(window.devicePixelRatio||1,renderQuality==='balanced'?(constrainedWebKit()&&cssW*cssH>240000?.75:1):2);
 const width=Math.floor(cssW*dpr),height=Math.floor(cssH*dpr);
 if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
 ctx.setTransform(dpr,0,0,dpr,0,0);ctx.imageSmoothingEnabled=false;
}
resize();addEventListener('resize',resize);
function rand(x,y,z=0){let v=Math.imul(x+z*13,374761393)+Math.imul(y+17,668265263);v=Math.imul(v^(v>>>13),1274126177);return ((v^(v>>>16))>>>0)/4294967296;}
function tex(id){
 if(window.BlockWorldArt)return window.BlockWorldArt.tile(id);
 if(textures[id])return textures[id];
 const c=document.createElement('canvas');c.width=c.height=32;
 const g=c.getContext('2d');const main=colors[id]||'#898989';g.fillStyle=main;g.fillRect(0,0,32,32);
 if(id===1){g.fillStyle='#5b3f2f';g.fillRect(0,9,32,23);g.fillStyle='#73ca62';g.fillRect(0,0,32,9);}
 if(id===4){for(let k=0;k<4;k++){g.fillStyle=k%2?'#5e3c24':'#a47040';g.fillRect(0,k*8,32,2);}}
 if(id===7){g.fillStyle='#66462b';for(let k=0;k<4;k++)g.fillRect(0,k*9,32,2);g.fillRect(16,0,2,32);}
 if([10,11,17,18,21,22,23,24,32,33,34,35,36,37,38].includes(id)){g.fillStyle=id===38?'#3a3a48':'#63747f';g.fillRect(0,0,32,32);}
 if(id===12){g.fillStyle='#bbf8ff';g.globalAlpha=.6;g.fillRect(3,3,26,26);g.globalAlpha=1;g.fillStyle='#f8ffff';g.fillRect(5,5,3,20);}
 if(id===20){g.fillStyle='#171f2c';g.fillRect(6,8,20,17);g.fillStyle='#f4a438';g.fillRect(10,17,12,5);}
 let fleck=id===1?'#439943':id===2?'#b68b57':id===5?'#79b963':id===6?'#f8e5a7':id===4?'#b38355':'#b2b9b5';
 if([10,11,17,18,21,22,23,24,32,33,34,35,36,37].includes(id)){fleck=({10:'#252a31',11:'#c3a5a0',17:'#f3c957',18:'#7bdef0',21:'#dc975e',22:'#49e49b',23:'#5b90f3',24:'#df5759',32:'#a8b8b0',33:'#e8e8f0',34:'#ff4d6d',35:'#4da6ff',36:'#c77dff',37:'#66ffe0'})[id];}
 if(id!==12){for(let n=0;n<37;n++){const x=Math.floor(rand(id,n)*31),y=Math.floor(rand(id,n,5)*30);g.globalAlpha=.28+rand(id,n,8)*.5;g.fillStyle=n%4===0?'#17242f':fleck;g.fillRect(x,y,2+Math.floor(rand(id,n,1)*4),2+Math.floor(rand(id,n,2)*3));}g.globalAlpha=1;}
 g.fillStyle='#00000024';g.fillRect(0,30,32,2);g.fillRect(30,0,2,32);
 textures[id]=c;return c;
}
function say(message,duration=2100){const el=$('notice');el.textContent=message;el.classList.add('visible');noticeEnd=performance.now()+duration;}
function get(x,y){return x<0||x>=W||y>=H?14:y<0?0:world[y][x];}
function set(x,y,id){if(x<0||x>=W||y<0||y>=H||get(x,y)===14)return false;world[y][x]=id;changedBlocks=changedBlocks.filter(c=>c.x!==x||c.y!==y);dirty=true;window.BlockWorld2D?.onBlockChanged?.(x,y,id);queueSave();return true;}
function generate(){
 world=Array.from({length:H},()=>Array(W).fill(0));surface=new Array(W);
 for(let x=0;x<W;x++){
  const top=Math.max(28,Math.min(52,Math.floor(36+Math.sin(x*.05)*6+Math.sin(x*.18)*2.5+Math.sin(x*.4)*1.2)));
  surface[x]=top;
  for(let y=top;y<H;y++){
   const depth=y-top;
   let id=y===top?1:depth<4?2:depth>55?38:3;
   if(depth>5){
    const r=rand(x,y);
    if(r<.08)id=8;
    if(r>.955)id=10;
    if(depth>8&&r>.978)id=11;
    if(depth>10&&r>.985)id=32;
    if(depth>12&&r>.988)id=21;
    if(depth>18&&r>.992)id=33;
    if(depth>22&&r>.994)id=17;
    if(depth>28&&r>.9955)id=23;
    if(depth>30&&r>.996)id=24;
    if(depth>32&&r>.9965)id=22;
    if(depth>36&&r>.997)id=34;
    if(depth>40&&r>.9974)id=35;
    if(depth>44&&r>.9978)id=36;
    if(depth>48&&r>.9982)id=18;
    if(depth>52&&r>.9986)id=37;
    if(depth>58&&r>.999)id=39;
   }
   if(y>=H-2)id=14;
   world[y][x]=id;
  }
 }
 for(let i=0;i<110;i++){
  const x=3+Math.floor(rand(i,3)* (W-6)),y=Math.min(H-8,surface[Math.min(W-1,x)]+8+Math.floor(rand(i,5)*55)),r=1+Math.floor(rand(i,7)*4);
  for(let oy=-r;oy<=r;oy++)for(let ox=-r*2;ox<=r*2;ox++){const xx=x+ox,yy=y+oy;if(xx>=2&&xx<W-2&&yy>surface[xx]+5&&yy<H-2&&((ox/(r*2))**2+(oy/r)**2)<1)world[yy][xx]=0;}
 }
 for(let x=6;x<W-6;x++)if(x<90||x>110){if(rand(x,10)<.12&&get(x,surface[x])===1){
  const trunk=3+Math.floor(rand(x,11)*3),y=surface[x];
  for(let j=1;j<=trunk;j++)world[y-j][x]=4;
  for(let dy=-2;dy<=1;dy++)for(let dx=-2;dx<=2;dx++)if(Math.abs(dx)+Math.abs(dy)<4&&rand(x+dx,y+dy,8)>.13&&get(x+dx,y-trunk+dy)===0)world[y-trunk+dy][x+dx]=5;
 }}
 for(let x=95;x<115;x++)for(let y=surface[x]-5;y<surface[x];y++)if(y>=0)world[y][x]=0;
}
function initPlayers(){
 [58,61].forEach((x,i)=>{const p=players[i];p.x=x*TILE;p.y=surface[x]*TILE-p.h-.1;p.vx=p.vy=0;p.ground=true;p.facing=1;p.walk=0;p.inventory={};p.health=100;p.hunger=100;p.weapon=0;p.armor=0;p.forageReadyAt=0;p.respawnProtection=0;});
 players[0].inventory={2:24,4:12,7:24,6:10,8:15};
 players[1].inventory={2:24,4:12,7:24,6:10,8:15};
}
function readSave(){
 try{
  const raw=localStorage.getItem(KEY);if(!raw)return false;const s=JSON.parse(raw);
  if(s.version!==4||!Array.isArray(s.world)||s.world.length!==H||s.world.some(row=>!Array.isArray(row)||row.length!==W))return false;
  world=s.world;settlement=window.JWSettlement?.normalize(s.settlement,W,H)||null;craftOperations=window.JWBasicCraft?.normalize(s.craftOperations)||[];constructionProject=window.JWConstruction?.normalize(s.constructionProject,W,H)||null;surface=new Array(W);for(let x=0;x<W;x++){
   let found=38;
   for(let y=0;y<H;y++){const id=world[y][x];if(id===1||id===6||id===16||id===3){found=y;break;}}
   surface[x]=found;
  }
  creative=!!s.creative;creativeFlight=false;treasureClaims=s.treasureClaims&&typeof s.treasureClaims==='object'?s.treasureClaims:{};bossDefeated=!!s.bossDefeated;guardian=s.guardian&&Number.isFinite(s.guardian.hp)?{...s.guardian}:null;active=s.active===1?1:0;selected=blockable.includes(s.selected)?s.selected:2;
  players.forEach((p,i)=>{const data=s.players?.[i];if(!data)return;p.x=Number.isFinite(data.x)?Math.max(0,Math.min(W*TILE-p.w,data.x)):p.x;p.y=Number.isFinite(data.y)?Math.max(0,Math.min(H*TILE-p.h,data.y)):p.y;p.inventory=data.inventory&&typeof data.inventory==='object'?data.inventory:p.inventory;p.health=Number.isFinite(data.health)?Math.max(0,Math.min(100,data.health)):100;p.hunger=Number.isFinite(data.hunger)?Math.max(0,Math.min(100,data.hunger)):100;p.weapon=Math.max(0,Math.min(3,Number(data.weapon)||0));p.armor=Math.max(0,Math.min(3,Number(data.armor)||0));p.facing=data.facing===-1?-1:1;p.vx=p.vy=0;});
  return true;
 }catch(err){console.warn('JozefWorld save unavailable',err);return false;}
}
function save(){
 if(!dirty)return;
 try{localStorage.setItem(KEY,JSON.stringify({version:4,world,creative,selected,active,treasureClaims,bossDefeated,guardian,constructionProject,settlement,craftOperations,players:players.map(p=>({x:p.x,y:p.y,facing:p.facing,inventory:p.inventory,health:p.health,hunger:p.hunger,weapon:p.weapon,armor:p.armor}))}));dirty=false;$('save').textContent='Saved ✓';setTimeout(()=>$('save').textContent='Save',1100);}
 catch(err){say('Storage full: progress could not be saved',4000);}
}
let durableNotificationQueued=false,campSeconds=0,gardenSeconds=0,loggerSeconds=0;
let residentVisualKey='',residentVisualRoute=null,gardenVisualKey='',gardenVisualRoute=null;
function gardenVisual(s){const p=s.site,y=p.y-1,key=[p.seed,p.realm,p.x,p.y,adventureSeed,window.__bw2dRealm?.get()??0,...Array.from({length:7},(_,i)=>world[y-5+i]?.slice(Math.max(0,p.x-2),p.x+9).join(',')||'')].join(':');if(key!==gardenVisualKey){gardenVisualKey=key;gardenVisualRoute=window.JWSettlement.gardenRoute(s,window.JWConstruction,{world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0});}return gardenVisualRoute;}
function residentVisual(s){const site=s.site,kind=s.economy.order?.kind||'saw',y=site.y-1;const key=[site.seed,site.realm,site.x,site.y,kind,...Array.from({length:7},(_,i)=>world[y-5+i]?.slice(Math.max(0,site.x-2),site.x+9).join(',')||'')].join(':');if(key!==residentVisualKey){residentVisualKey=key;residentVisualRoute=window.JWSettlement.residentRoute(s,window.JWConstruction,{world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0},kind);}return residentVisualRoute;}
function queueSave(){dirty=true;clearTimeout(saveTimer);saveTimer=setTimeout(save,1700);if(window.BlockWorld2D?.onDurableChange&&!durableNotificationQueued){durableNotificationQueued=true;Promise.resolve().then(()=>{durableNotificationQueued=false;window.BlockWorld2D?.onDurableChange?.();});}}
function collision(p,x,y){
 if(x<0||x+p.w>W*TILE||y+p.h>H*TILE)return true;
 const x0=Math.floor((x+.5)/TILE),x1=Math.floor((x+p.w-.5)/TILE),y0=Math.floor((y+.5)/TILE),y1=Math.floor((y+p.h-.5)/TILE);
 for(let yy=y0;yy<=y1;yy++)for(let xx=x0;xx<=x1;xx++)if(solid(get(xx,yy)))return true;
 return false;
}
function moveAxis(p,delta,axis){
 const steps=Math.ceil(Math.abs(delta)/6)||1,step=delta/steps;
 for(let j=0;j<steps;j++){
  const nx=p.x+(axis==='x'?step:0),ny=p.y+(axis==='y'?step:0);
  if(collision(p,nx,ny)){if(axis==='x')p.vx=0;else{if(step>0)p.ground=true;p.vy=0;}return;}
  p.x=nx;p.y=ny;
 }
}
function update(dt){
 if(craftingOpen&&!window.BlockWorld2D?.connected?.())return;
 clock+=dt;actionCooldown=Math.max(0,actionCooldown-dt);
 players.forEach((p,i)=>{
  p.actionT=Math.max(0,(p.actionT||0)-dt);p.respawnProtection=Math.max(0,(p.respawnProtection||0)-dt);
   const onlineHost=window.BlockWorld2D?.isHost?.(),localIndex=localRoleIndex();
  const remote=onlineHost&&i!==localIndex?window.BlockWorld2D.remoteInput:null;
  const left=remote?!!remote.left:onlineHost?(down.has('KeyA')||down.has('ArrowLeft')):(i===0?down.has('KeyA'):down.has('ArrowLeft'));
  const right=remote?!!remote.right:onlineHost?(down.has('KeyD')||down.has('ArrowRight')):(i===0?down.has('KeyD'):down.has('ArrowRight'));
  const dir=remote?Number(right)-Number(left):Number(right||(i===active&&touch.right))-Number(left||(i===active&&touch.left));
  p.vx=dir*205;
  if(dir){p.facing=dir;p.walk+=dt*12;}
  const wantsJump=(remote?!!remote.jump:onlineHost?(down.has('KeyW')||down.has('ArrowUp')):(i===0?down.has('KeyW'):down.has('ArrowUp')))||(i===active&&!remote&&touch.jump);
  if(creative&&creativeFlight){p.vy=wantsJump?-250:(flightDown&&i===active?250:0);p.ground=false;moveAxis(p,p.vx*dt,'x');moveAxis(p,p.vy*dt,'y');return;}
  if(wantsJump){
   if(p.ground){p.vy=-430;p.ground=false;if(remote)p.doubleUsed=false;if(i===active)spark(p.x+p.w/2,p.y+p.h,5);}
   else if(remote&&!p.remoteJumpPrev&&!p.doubleUsed&&p.vy> -290){p.vy=-370;p.doubleUsed=true;spark(p.x+p.w/2,p.y+p.h,9);}
  }
  if(remote)p.remoteJumpPrev=!!remote.jump;
  p.ground=false;p.vy=Math.min(760,p.vy+1100*dt);
  moveAxis(p,p.vx*dt,'x');moveAxis(p,p.vy*dt,'y');
  if(!p.ground&&collision(p,p.x,p.y+1)){p.ground=true;p.vy=0;if(remote)p.doubleUsed=false;}
 });
 if(!creative){survivalTimer+=dt;if(survivalTimer>=9){survivalTimer=0;for(const p of players){p.hunger=Math.max(0,(p.hunger??100)-1);if(p.hunger===0)p.health=Math.max(1,p.health-2);}queueSave();if(ticks%2===0)renderHotbar();}}
 const region=Math.floor(players[active].x/TILE/40);if(!discoveredBiomes.has(region)){discoveredBiomes.add(region);if(discoveredBiomes.size>1)say('New region discovered! Explore for hidden caves and resources.',2400);}
 ticks++;
 if(ticks%150===0&&players.some(p=>Math.abs(p.vx)>1||Math.abs(p.vy)>1))queueSave();
}
function blockCoords(){const p=players[active];return {x:Math.floor((p.x+p.w/2+p.facing*TILE*1.15)/TILE),y:Math.floor((p.y+p.h*.65)/TILE)};}
function reachable(x,y){const p=players[active];return Math.hypot((x+.5)*TILE-(p.x+p.w/2),(y+.5)*TILE-(p.y+p.h/2))<TILE*4.3;}
function aim(){if(focus&&reachable(focus.x,focus.y))return focus;focus=null;return blockCoords();}
function mine(){
 if(craftingOpen&&!(window.BlockWorld2D?.isHost?.()&&active!==localRoleIndex()))return;
 const a=aim();let x=a.x,y=a.y,id=get(x,y);
 if(!id){for(let dy=1;dy<=2&&!id;dy++){const test=get(x,y+dy);if(test&&reachable(x,y+dy)){id=test;y+=dy;}}}
 if(!id||id===14){say('Aim at a nearby block to mine');return;}
 if(!reachable(x,y)){say('Move closer to mine');return;}
 const p=players[active],reward=window.JWBasicCraft.miningYield(id,active);
 if(!reward)return false;
 const {item:drop,quantity:amount,goal}=reward,next=(p.inventory[drop]??0)+amount;
 if(!Number.isSafeInteger(next)||next>999999999){say('Inventory limit reached');return false;}
 const operation=window.JWBasicCraft.makeMine({id:globalThis.crypto?.randomUUID?.(),player:active,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0,creative,x,y,tile:id,inventory:p.inventory});
 if(set(x,y,0)){
  p.action='mine';p.actionT=.4;p.inventory[drop]=next;
  if(goal)gain(goal,1);
  if(operation){craftOperations.push(operation);if(craftOperations.length>window.JWBasicCraft.MAX)craftOperations.shift();}
  spark(x*TILE+20,y*TILE+20,9);chime();
  focus=null;renderHotbar();say('+'+amount+' '+names[drop],900);return true;
 }
 return false;
}
function place(){
 if(craftingOpen&&!(window.BlockWorld2D?.isHost?.()&&active!==localRoleIndex()))return;
 let a=aim(),x=a.x,y=a.y;
 if(get(x,y)!==0){x+=players[active].facing;if(get(x,y)!==0)y--;}
 if(!reachable(x,y)||get(x,y)!==0||selected===14){say('Aim at an empty nearby space');return;}
 const p=players[active];
 if(!creative&&(p.inventory[selected]||0)<1){say('Mine '+names[selected]+' first');return;}
 if(players.some(q=>x*TILE<q.x+q.w&&x*TILE+TILE>q.x&&y*TILE<q.y+q.h&&y*TILE+TILE>q.y)){say('Cannot build inside a player');return;}
 const operation=window.JWBasicCraft.makePlace({id:globalThis.crypto?.randomUUID?.(),player:active,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0,creative,x,y,tile:selected,inventory:p.inventory});
 if(set(x,y,selected)){
  p.action='mine';p.actionT=.33;
  const spent=creative?0:selected;
  if(spent)p.inventory[spent]--;
  gain('build');if(operation){craftOperations.push(operation);if(craftOperations.length>window.JWBasicCraft.MAX)craftOperations.shift();}changedBlocks.push({x,y,before:0,after:selected,spent,owner:active});if(changedBlocks.length>50)changedBlocks.shift();
  focus=null;renderHotbar();say('Placed '+names[selected],800);return true;
 }
 return false;
}
function creativeEdit(kind){
 if(!creative){say('Creative building tools require Creative mode');return;}
 if(window.BlockWorld2D?.isGuest?.()){say('Advanced building tools are currently host-only');return;}
 const a=aim(),radius=creativeBrush,changes=[];
 for(let dy=-radius+1;dy<radius;dy++)for(let dx=-radius+1;dx<radius;dx++){
  const x=a.x+dx,y=a.y+dy;if(x<1||x>=W-1||y<1||y>=H-1)continue;
  const before=get(x,y),id=kind==='erase'?0:kind==='replace'?(before?selected:before):selected;
  if(before===14||before===id)continue;
  if(id!==0&&players.some(q=>x*TILE<q.x+q.w&&x*TILE+TILE>q.x&&y*TILE<q.y+q.h&&y*TILE+TILE>q.y))continue;
  if(set(x,y,id))changes.push({x,y,before});
 }
 if(changes.length){gain('build',changes.length);renderHotbar();say(kind.toUpperCase()+' · '+changes.length+' blocks');}
 else say('Aim at an editable nearby area');
}
function claimTreasure(){
 if(window.BlockWorld2D?.isGuest?.()){window.BlockWorld2D.requestAdventure?.('treasure');return false;}
 const p=players[active],px=Math.floor(p.x/TILE),landmarks=[{x:40,name:'Old Camp',loot:{4:12,7:12,25:3}},{x:170,name:'Crystal Ridge',loot:{18:2,22:2,11:5,37:1}},{x:245,name:'Far Outpost',loot:{17:3,21:6,12:8,34:1}}];
 const l=landmarks.find(v=>Math.abs(v.x-px)<=5);
 if(!l){say('Find Old Camp, Crystal Ridge or Far Outpost to open treasure');return;}
 if(treasureClaims[l.x]){say(l.name+' treasure already collected');return;}
 if(Object.entries(l.loot).some(([id,n])=>!Number.isSafeInteger((p.inventory[id]||0)+n)||(p.inventory[id]||0)+n>999999999)){say('Inventory is full');return false;}
 treasureClaims[l.x]=true;
 for(const [id,n] of Object.entries(l.loot))p.inventory[id]=(p.inventory[id]||0)+n;
 spark(p.x,p.y,32);chime();queueSave();renderHotbar();say(l.name+' TREASURE FOUND!',3500);return true;
}
function challengeBoss(){
 if(window.BlockWorld2D?.isGuest?.()){window.BlockWorld2D.requestAdventure?.('guardian');return false;}
 const p=players[active],px=Math.floor(p.x/TILE);
 if(Math.abs(px-245)>9){say('Travel to Far Outpost to summon the guardian');return;}
 if(bossDefeated){say('The guardian has already been defeated');return;}
 if(creative){say('Switch to Survival for the guardian battle');return;}
 if(guardian?.hp>0){say('Guardian already active · attack to defeat it!');return;}
 const x=245*TILE,y=(surface[Math.min(W-1,245)]-2)*TILE;
 guardian={x,y,hp:240,maxHp:240,cooldown:1.3,phase:0,vx:0};
 queueSave();say('OUTPOST GUARDIAN AWAKENED · FIGHT TOGETHER!',3500);return true;
}
function craftEquipment(kind){
 if(typeof kind!=='string'||!/^(wood|iron|diamond)-(weapon|armor)$/.test(kind))return false;
 if(window.BlockWorld2D?.isGuest?.()){window.BlockWorld2D.requestAdventure?.('equipment',kind);return false;}
 const p=players[active],levels={wood:{id:4,n:6,level:1},iron:{id:26,n:4,level:2},diamond:{id:18,n:2,level:3}};
 const grade=levels[kind.split('-')[0]],slot=kind.endsWith('armor')?'armor':'weapon';
 if(!grade)return;
 if((p[slot]||0)>=grade.level){say('You already have this or better equipment');return;}
 if(!creative&&(p.inventory[grade.id]||0)<grade.n){say('Requires '+grade.n+' '+names[grade.id]);return;}
 if(!creative)p.inventory[grade.id]-=grade.n;
 p[slot]=grade.level;queueSave();renderHotbar();renderCrafting();say('Equipped '+kind.replace('-',' ')+' · level '+grade.level);return true;
}
function combatUpdate(dt){
 if(creative)return;
 combatTick+=dt;
 for(let i=damageNumbers.length-1;i>=0;i--){damageNumbers[i].life-=dt;damageNumbers[i].y-=30*dt;if(damageNumbers[i].life<=0)damageNumbers.splice(i,1);}
 for(const c of friends){
  if(c.c!==3)continue;
  c.hp=Number.isFinite(c.hp)?c.hp:45;
  c.hitTimer=Math.max(0,(c.hitTimer||0)-dt);
  const target=players.reduce((a,b)=>Math.abs(a.x-c.x)<Math.abs(b.x-c.x)?a:b);
  const distance=Math.abs(target.x-c.x);
  if(distance<220){c.vx=Math.sign(target.x-c.x)*42;}
  if(distance<25&&Math.abs(target.y-c.y)<35&&c.hitTimer<=0){
   c.hitTimer=1.7;const damage=target.armor?Math.max(2,9-target.armor*2):9;if(hurtHero(target,damage,target.x,target.y))say('Crystal slime! Avoid it or jump over it',1200);
  }
 }
 if(guardian&&guardian.hp>0){
 guardian.phase+=dt;guardian.cooldown-=dt;
 const target=players.reduce((a,b)=>Math.abs(a.x-guardian.x)<Math.abs(b.x-guardian.x)?a:b);
 const distance=Math.abs(target.x-guardian.x);
 if(distance<440&&distance>42)guardian.x+=Math.sign(target.x-guardian.x)*Math.min(62*dt,distance-42);
 const gx=Math.max(1,Math.min(W-2,Math.floor(guardian.x/TILE)));
 guardian.y=(surface[gx]-2)*TILE;
 if(distance<100&&guardian.cooldown<=0){
  guardian.cooldown=1.35;
  for(const p of players)if(Math.abs(p.x-guardian.x)<110&&Math.abs(p.y-guardian.y)<95){
   const damage=Math.max(4,20-(p.armor||0)*5);hurtHero(p,damage,p.x,p.y);
  }
  say('GUARDIAN SHOCKWAVE · jump back!',1200);
 }
 }
 // Ordinary creatures can also defeat a hero, even without an active boss.
 for(const p of players)if(p.health<=0){
  const spawn=players.indexOf(p)?61:58;p.x=spawn*TILE;p.y=surface[spawn]*TILE-p.h;p.vx=p.vy=0;p.health=100;p.hunger=75;p.respawnProtection=3;
  queueSave();say(p.name+' respawned at camp',1700);
 }
}
function combatDraw(){
 ctx.save();
 for(const c of friends){if(!Number.isFinite(c.hp)||c.hp<=0)continue;const x=c.x-camX,y=c.y-camY-12;if(x< -30||x>cssW/cameraZoom+30||y< -30||y>cssH/cameraZoom+30)continue;ctx.fillStyle='#102a35';ctx.fillRect(x-2,y,24,5);ctx.fillStyle=c.c===3?'#ff789a':'#7feaa2';ctx.fillRect(x-1,y+1,22*Math.min(1,c.hp/45),3);}
 for(const d of damageNumbers){const x=d.x-camX,y=d.y-camY;if(x<0||x>cssW/cameraZoom||y<0||y>cssH/cameraZoom)continue;ctx.globalAlpha=Math.min(1,d.life*2);ctx.font='900 16px system-ui';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#1b223e';ctx.strokeText('-'+d.amount,x,y);ctx.fillStyle=d.kind==='hurt'?'#ff8c9c':'#ffe18b';ctx.fillText('-'+d.amount,x,y);}ctx.globalAlpha=1;
 if(guardian&&guardian.hp>0){
  const x=guardian.x-camX,y=guardian.y-camY;
  if(x>-100&&x<cssW/cameraZoom+100&&y>-120&&y<cssH/cameraZoom+120){
   const pulse=Math.sin(guardian.phase*4)*4;
   ctx.fillStyle='#3d365f';ctx.fillRect(x-13,y-10+pulse,60,69);
   ctx.fillStyle='#a276eb';ctx.fillRect(x-8,y-17+pulse,50,23);
   ctx.fillStyle='#ffe6a4';ctx.fillRect(x+2,y-6+pulse,8,8);ctx.fillRect(x+25,y-6+pulse,8,8);
   ctx.fillStyle='#251a3b';ctx.fillRect(x-21,y-33,78,9);
   ctx.fillStyle='#f05279';ctx.fillRect(x-20,y-32,76*Math.max(0,guardian.hp)/guardian.maxHp,7);
   ctx.fillStyle='#fff';ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillText('OUTPOST GUARDIAN',x+17,y-41);
  }
 }
 ctx.restore();
}
function playerSwitch(){if(['Daddy','Jozef'].includes(localStorage.getItem('jw2d-family-role-v4'))){say('You are playing as '+localStorage.getItem('jw2d-family-role-v4')+' · change player from Menu');return;}if(window.BlockWorld2D?.connected?.()){say('Each device has its own player');return;}active=1-active;focus=null;dirty=true;renderHotbar();queueSave();say('Playing as '+players[active].name);}
let hotbarLayout='',hotbarSlots=[],missionHudNode=null,missionHudMarkup=null;
// Avoid replacing identical HUD text/attributes over a continuously composited canvas.
const setHudText=(node,value)=>{if(node&&node.textContent!==value)node.textContent=value;};
function renderHotbar(){
 const bar=$('hotbar');const ids=hotItems.includes(selected)?hotItems:[selected,...hotItems.slice(0,7)];
 const layout=ids.join(',')+':'+creative;
 if(layout!==hotbarLayout){hotbarLayout=layout;bar.replaceChildren();hotbarSlots=[];
 ids.forEach((id,k)=>{
  const slot=document.createElement('button');slot.className='slot'+(selected===id?' selected':'');slot.type='button';slot.title=names[id];slot.setAttribute('aria-label','Select '+names[id]);slot.setAttribute('aria-pressed',selected===id?'true':'false');
  const img=document.createElement('canvas');img.width=img.height=32;img.getContext('2d').drawImage(tex(id),0,0);
  slot.appendChild(img);
  let count=null;if(!creative){count=document.createElement('span');count.className='count';slot.appendChild(count);}
  slot.addEventListener('click',()=>{selected=id;focus=null;queueSave();renderHotbar();});
  bar.appendChild(slot);hotbarSlots.push({slot,count,id});
 });}
 for(const {slot,count,id} of hotbarSlots){const chosen=selected===id,css='slot'+(chosen?' selected':''),pressed=String(chosen);if(slot.className!==css)slot.className=css;if(slot.getAttribute('aria-pressed')!==pressed)slot.setAttribute('aria-pressed',pressed);if(count)setHudText(count,String(players[active].inventory[id]||0));}
 setHudText($('mode'),creative?'CREATIVE':'SURVIVAL');
 const modeChoice=$('bw-mode-choice'),modeValue=creative?'creative':'survival';if(modeChoice&&modeChoice.value!==modeValue)modeChoice.value=modeValue;
 setHudText($('bw-mode-description'),creative?'Unlimited building materials. Explore and build freely.':'Mine resources, craft supplies and survive environmental hazards.');
 setHudText($('health'),players[active].name.toUpperCase()+'  ♥ '+Math.round(players[active].health)+(creative?'  ✦ CREATIVE':'  ● FOOD '+Math.round(players[active].hunger??100))+'   LVL '+(1+Math.floor((goals.wood+goals.build+goals.diamond*4+goals.portal*10)/15)));
}
function ingredientLabel(need){return Object.entries(need).map(([id,n])=>n+' '+names[id]).join(', ');}
function renderCrafting(){
 $('craft-player').textContent='Active: '+players[active].name+' · '+(creative?'Creative':'Survival');
 const list=$('inv-list');list.replaceChildren();
 const p=players[active];const owned=Object.entries(p.inventory).filter(([id,n])=>Number(n)>0).sort((a,b)=>Number(a[0])-Number(b[0]));
 list.textContent=owned.length?owned.map(([id,n])=>names[id]+' ×'+n).join('    •    '):'No resources yet. Mine some nearby blocks.';
 let area=$('recipe-area');
 if(!area){area=document.createElement('div');area.id='recipe-area';area.className='recipe-area';$('craft-player').after(area);}
 area.replaceChildren();
 const label=document.createElement('label');label.textContent='Select recipe';
 const select=document.createElement('select');select.id='recipe';
 recipes.forEach((r,i)=>{const opt=document.createElement('option');opt.value=String(i);const station=requiredStation(i);opt.textContent=r.name+' ('+ingredientLabel(r.needs)+')'+(station?' · '+names[station]+(hasStation(p,station)?' ready':' needed'):'');select.appendChild(opt);});
 select.value=String(recipeIndex);select.addEventListener('change',()=>{recipeIndex=Number(select.value);renderCrafting();});
 const msg=document.createElement('div');msg.className='panel-info';msg.textContent='Gather wood and stone. Place a crafting table for equipment and a furnace for ore, glass and bricks. Forage in the forest to carry trail food. Creative mode keeps unlimited building blocks.';
 area.append(label,select,msg);
}
function openCrafting(){craftingOpen=true;touch.left=touch.right=touch.jump=false;$('crafting').setAttribute('aria-hidden','false');renderCrafting();}
function closeCrafting(){craftingOpen=false;$('crafting').setAttribute('aria-hidden','true');}
function craftItem(){const result=craftTransaction(active,recipeIndex);say(result.reason);return result.ok;}
function smeltItem(){recipeIndex=18;renderCrafting();say('Select an ingot recipe and press Craft near a furnace');}
Object.assign(window,{craftItem,smeltItem,closeCrafting});
function drawBackground(){
 if(window.BlockWorldArt){window.BlockWorldArt.background(ctx,{w:cssW/cameraZoom,h:cssH/cameraZoom,camX,camY,time:clock,biome:biome(Math.max(0,Math.min(W-1,Math.floor((camX+cssW/cameraZoom*.5)/TILE)))),dpr,zoom:cameraZoom});return;}
 const grad=ctx.createLinearGradient(0,0,0,cssH);grad.addColorStop(0,'#4e83d6');grad.addColorStop(.6,'#a4d8ec');grad.addColorStop(1,'#e8dab5');
 ctx.fillStyle=grad;ctx.fillRect(0,0,cssW,cssH);
 const sunX=cssW*.75-Math.sin(clock*.03)*25,sunY=cssH*.22;
 ctx.fillStyle='#ffe8a3';ctx.beginPath();ctx.arc(sunX,sunY,35,0,Math.PI*2);ctx.fill();
 for(let layer=0;layer<3;layer++){
  const offset=camX*(.08+layer*.1),baseline=cssH*.60+layer*58;
  ctx.fillStyle=['#90bad5','#6f9ab7','#507996'][layer];
  ctx.beginPath();ctx.moveTo(0,cssH);ctx.lineTo(0,baseline);
  for(let x=-80;x<cssW+100;x+=48)ctx.lineTo(x,baseline-25-Math.sin((x+offset)/175)*33-Math.sin((x+offset)/74)*13);
  ctx.lineTo(cssW,cssH);ctx.closePath();ctx.fill();
 }
}
let cameraZoom=(window.innerWidth||800)<650?1.25:1.08;
/* Preserve deliberate zoom settings while upgrading the old 100% mobile
   default once. Existing world terrain and progress remain untouched. */
function restoreCameraZoom(v){
 const n=Number(v);
 if(!Number.isFinite(n)||n<=0)return cameraZoom;
 if(n<=1.001&&(window.innerWidth||800)<650){
  try{
   if(!localStorage.getItem('jozef-block-camera-upgrade-v1')){
    localStorage.setItem('jozef-block-camera-upgrade-v1','1');
    return 1.25;
   }
  }catch(_){}
 }
 return Math.max(1,Math.min(2,n));
}

const sportsEntrances=[{x:68,sport:'soccer',name:'SOCCER FIELD',color:'#34d8a4'},{x:92,sport:'hockey',name:'ICE ARENA',color:'#8cdafa'},{x:117,sport:'football',name:'FOOTBALL STADIUM',color:'#ffd77c'},{x:140,sport:'baseball',name:'BASEBALL PARK',color:'#f9a777'}];
function nearbySportsEntrance(){if(SHARED){const p=settlement?.stadium,actor=players[active];if(creative||!p||p.seed!==adventureSeed||p.realm!==(window.__bw2dRealm?.get()??0)||Math.hypot(actor.x-(p.x+9.5)*40,actor.y-(p.y-1)*40)>440)return undefined;const s=window.JWSettlement.stadiumStatus(settlement,window.JWConstruction,{world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0},actor);return s?.complete&&s.near?{name:'FOREST FOOTBALL GROUND'}:undefined;}const p=players[active],x=(p.x+p.w/2)/TILE;return sportsEntrances.find(e=>Math.abs(x-e.x)<3.4);}
function enterSportsEntrance(){if(SHARED){if(nearbySportsEntrance())window.JWOpenFootball?.();else say('Build and approach your football ground first');return;}const e=nearbySportsEntrance();if(!e){say('Walk up to a stadium entrance first');return;}try{localStorage.setItem('jozefworld-sports-return',JSON.stringify({x:players[active].x,y:players[active].y}));}catch(_){}window.location.href='./jozefworld-sports.html?sport='+encodeURIComponent(e.sport);}
function drawSportsEntrances(){if(SHARED)return;for(const e of sportsEntrances){const y=surface[e.x]*TILE,px=e.x*TILE-camX,py=y-camY;if(px< -110||px>cssW/cameraZoom+110)continue;ctx.save();ctx.fillStyle='#172f48';ctx.fillRect(px-35,py-91,110,91);ctx.fillStyle=e.color;ctx.fillRect(px-39,py-97,118,13);ctx.fillStyle='#061d30';ctx.fillRect(px+1,py-65,42,65);ctx.fillStyle='#a8e5f7';ctx.fillRect(px+8,py-59,28,52);ctx.fillStyle='#0e3753';ctx.fillRect(px+13,py-52,18,45);ctx.font='bold 10px system-ui';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#0a1e32';ctx.fillStyle='#fff';ctx.strokeText(e.name,px+20,py-106);ctx.fillText(e.name,px+20,py-106);ctx.restore();}}
function draw(){
 ctx.setTransform(dpr*cameraZoom,0,0,dpr*cameraZoom,0,0);ctx.imageSmoothingEnabled=false;
 const viewW=cssW/cameraZoom,viewH=cssH/cameraZoom;
 const smooth=window.BlockWorld2D?.isGuest?.() ? .27 : 1;
  for(const q of players){q.renderX=Number.isFinite(q.renderX)?q.renderX+(q.x-q.renderX)*smooth:q.x;q.renderY=Number.isFinite(q.renderY)?q.renderY+(q.y-q.renderY)*smooth:q.y;}
  const p=players[active],partner=players[1-active];
  const separation=Math.abs(partner.renderX-p.renderX);
  const together=!window.BlockWorld2D?.connected?.()&&separation<viewW*.60;
  const centerX=p.renderX+p.w/2+(together?(partner.renderX-p.renderX)*.28:0);
  const goalX=centerX-viewW*.5+p.vx*.10,goalY=p.renderY+p.h/2-viewH*.46;
 camX+=(Math.max(0,Math.min(W*TILE-viewW,goalX))-camX)*.14;
 camY+=(Math.max(0,Math.min(H*TILE-viewH,goalY))-camY)*.14;
 drawBackground();
 if(window.BlockWorldArt?.caveBackdrop)window.BlockWorldArt.caveBackdrop(ctx,{surface,camX,camY,tileSize:TILE,w:viewW,h:viewH});
 const sx=Math.max(0,Math.floor(camX/TILE)-1),ex=Math.min(W,Math.ceil((camX+viewW)/TILE)+1);
 const sy=Math.max(0,Math.floor(camY/TILE)-1),ey=Math.min(H,Math.ceil((camY+viewH)/TILE)+1);
 if(!window.BlockWorldArt?.drawTerrainLayer?.(ctx,world,{sx,sy,ex,ey,camX,camY,tileSize:TILE}))for(let y=sy;y<ey;y++)for(let x=sx;x<ex;x++){
  const id=world[y][x];if(!id)continue;
  const dx=Math.round(x*TILE-camX),dy=Math.round(y*TILE-camY);
  if(window.BlockWorldArt?.drawTerrain)window.BlockWorldArt.drawTerrain(ctx,world,id,x,y,dx,dy,TILE+1);else ctx.drawImage(window.BlockWorldArt?.terrain?.(world,id,x,y)||tex(id),dx,dy,TILE+1,TILE+1);
 }
 drawSportsEntrances();
 // A resident and village sign are visible in the actual world, not just a menu.
 if(settlement?.site.seed===adventureSeed&&settlement.site.realm===(window.__bw2dRealm?.get()??0)&&settlement.site.x>=sx-8&&settlement.site.x<=ex){const camp=settlement.site,px=(camp.x+3.5)*TILE-camX,py=(camp.y-4.4)*TILE-camY;ctx.save();ctx.textAlign='center';ctx.font='bold 11px system-ui';ctx.fillStyle='#132b3d';ctx.fillRect(px-51,py-15,102,21);ctx.fillStyle='#ffe1a0';ctx.fillText(settlement.economy.tier===2?'FOREST VILLAGE':'FOREST CAMP',px,py);if(settlement.economy.worker){const route=residentVisual(settlement),o=settlement.economy.order,elapsed=o?window.JWSettlement.recipes[o.kind].seconds-o.remaining:0,step=route&&o?Math.min(route.path.length-1,elapsed):0,workerX=route?route.path[step]*TILE+TILE*.5:(camp.x+1.5)*TILE;const y=camp.y*TILE-camY-37,x=workerX-camX-12;ctx.fillStyle='#edbc8b';ctx.fillRect(x+3,y,18,15);ctx.fillStyle='#7b4c30';ctx.fillRect(x+2,y-3,20,5);ctx.fillStyle='#b88140';ctx.fillRect(x,y+16,24,17);ctx.fillStyle='#29364b';ctx.fillRect(x+3,y+31,7,8);ctx.fillRect(x+15,y+31,7,8);ctx.fillStyle='#fff4ce';ctx.fillText(settlement.economy.order?(settlement.economy.auto&&!route?'Rowan · blocked':route&&step<route.path.length-1?'Rowan · walking':'Rowan · working'):'Rowan · idle',x+12,y-8);if(settlement.economy.order){const o=settlement.economy.order,d=window.JWSettlement.recipes[o.kind].seconds;ctx.fillStyle='#203348';ctx.fillRect(x-4,y+43,32,4);ctx.fillStyle='#76e4ad';ctx.fillRect(x-4,y+43,32*(1-o.remaining/d),4);}}if(settlement.economy.gardener){const g=settlement.economy.gardener,route=gardenVisual(settlement),step=route?Math.min(route.path.length-1,12-g.remaining):0,x=((route?.path[step]??camp.x+2)+.5)*TILE-camX-10,y=camp.y*TILE-camY-36;ctx.fillStyle='#bb815a';ctx.fillRect(x+3,y,14,14);ctx.fillStyle='#488b59';ctx.fillRect(x,y+14,20,17);ctx.fillStyle='#34404c';ctx.fillRect(x+2,y+31,6,6);ctx.fillRect(x+12,y+31,6,6);ctx.fillStyle='#e0f5d4';ctx.fillText(!g.enabled?'Mira · resting':!route?'Mira · blocked':(settlement.stock[59]??0)>=8?'Mira · stocked':'Mira · foraging',x+10,y-18);}ctx.restore();}
 if(settlement?.economy.logger&&settlement.site.seed===adventureSeed&&settlement.site.realm===(window.__bw2dRealm?.get()??0)){const l=settlement.economy.logger,p=window.JWSettlement.loggerPos(settlement,l);if(p.x>=sx-1&&p.x<=ex){const x=p.x*TILE-camX+10,y=p.y*TILE-camY+3;ctx.save();ctx.fillStyle='#c99a70';ctx.fillRect(x+3,y,14,13);ctx.fillStyle='#497b91';ctx.fillRect(x,y+13,20,17);ctx.fillStyle='#38444c';ctx.fillRect(x+2,y+30,6,7);ctx.fillRect(x+12,y+30,6,7);if(l.cargo){ctx.fillStyle='#986838';ctx.fillRect(x+14,y+12,14,18);}ctx.textAlign='center';ctx.font='bold 11px system-ui';ctx.fillStyle='#fff4ce';ctx.fillText(!l.enabled?'Finn · resting':l.cargo?'Finn · hauling':l.target?'Finn · logging':'Finn · idle',x+10,y-5);ctx.restore();}if(l.target){const t=window.JWSettlement.loggerPos(settlement,l.target);if(t.x>=sx&&t.x<=ex){ctx.save();ctx.strokeStyle='#f9b956';ctx.lineWidth=2;ctx.strokeRect(t.x*TILE-camX+3,t.y*TILE-camY+3,TILE-6,TILE-6);ctx.restore();}}}
 const normalProject=window.JWConstruction?.assess(constructionProject,{world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0});
 for(const project of [normalProject,settlement?.stadium&&window.JWConstruction?.assess(settlement.stadium,{world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0})])if(project&&!project.away&&!project.complete){ctx.save();ctx.lineWidth=1.5;ctx.setLineDash([4,3]);for(const cell of project.cells){if(cell.actual===cell.id||cell.x<sx||cell.x>=ex||cell.y<sy||cell.y>=ey)continue;ctx.strokeStyle=cell.actual?'#ff8e72':'#85fff2';const px=cell.x*TILE-camX,py=cell.y*TILE-camY;ctx.strokeRect(px+2,py+2,TILE-4,TILE-4);ctx.fillStyle='#d9fff5';ctx.font='bold 8px system-ui';ctx.fillText(names[cell.id],px+2,py+12);}ctx.restore();}
 if(window.BlockWorldArt)window.BlockWorldArt.embellish(ctx,{world,surface,camX,camY,tileSize:TILE,w:viewW,h:viewH,time:clock});
 if(window.BlockWorldArt)players.forEach((q,i)=>window.BlockWorldArt.character(ctx,q,i,{camX,camY,w:viewW,h:viewH,active,time:clock}));
 else players.forEach((q,i)=>{
  const x=Math.round(q.renderX-camX),y=Math.round(q.renderY-camY),bob=q.ground&&Math.abs(q.vx)>5?Math.sin(q.walk)*1.8:0;
  ctx.fillStyle='#14294466';ctx.beginPath();ctx.ellipse(x+q.w/2,y+q.h+1,15,4,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=i===0?'#2365d0':'#3d9a55';ctx.fillRect(x+2,y+15+bob,q.w-4,17);
  ctx.fillStyle='#293e5d';ctx.fillRect(x+3,y+30+bob,7,9);ctx.fillRect(x+q.w-10,y+30-bob,7,9);
  ctx.fillStyle='#e8b78d';ctx.fillRect(x+3,y+3+bob,q.w-6,14);
  ctx.fillStyle=i===0?'#49352a':'#714c30';ctx.fillRect(x+2,y+bob,q.w-4,6);
  ctx.fillStyle='#1b2a3b';const eye=q.facing===1?x+q.w-8:x+5;ctx.fillRect(eye,y+9+bob,3,3);
  ctx.fillStyle='#f6fbff';ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.shadowColor='#001321';ctx.shadowBlur=4;ctx.fillText(q.name,x+q.w/2,y-8);ctx.shadowBlur=0;
  if(i===active){ctx.strokeStyle='#ffed83';ctx.lineWidth=2;ctx.strokeRect(x-4,y-4,q.w+8,q.h+8);}
 });
 const a=aim();
 if(a.x>=0&&a.x<W&&a.y>=0&&a.y<H&&reachable(a.x,a.y)){ctx.strokeStyle='#ffed7d';ctx.lineWidth=2;ctx.setLineDash([7,4]);ctx.strokeRect(Math.round(a.x*TILE-camX)+2,Math.round(a.y*TILE-camY)+2,TILE-4,TILE-4);ctx.setLineDash([]);}
 if(noticeEnd&&performance.now()>noticeEnd){$('notice').classList.remove('visible');noticeEnd=0;loggerMarkMode=false;}
}
// One animation owner per document, explicitly suspended during page teardown/BFCache.
let frameRequest=null,renderSuspended=false;
function scheduleFrame(){if(!renderSuspended&&frameRequest===null)frameRequest=requestAnimationFrame(frame);}
function suspendRendering(){renderSuspended=true;if(frameRequest!==null){cancelAnimationFrame(frameRequest);frameRequest=null;}acc=0;}
function resumeRendering(){if(!renderSuspended)return;renderSuspended=false;lastTime=performance.now();acc=0;scheduleFrame();}
function frame(now){
 frameRequest=null;if(renderSuspended)return;
 const dt=Math.min(.05,Math.max(0,(now-lastTime)/1000));lastTime=now;acc+=dt;
 let n=0;while(acc>=1/60&&n<4){if(!window.BlockWorld2D?.isGuest?.())update(1/60);acc-=1/60;n++;}
 if(window.BlockWorld2D?.isGuest?.())for(const hero of players)hero.actionT=Math.max(0,(hero.actionT||0)-dt);
 const sportsNear=nearbySportsEntrance(),sportsBtn=$('jw-enter-sports');if(sportsBtn){const hidden=!sportsNear;if(sportsBtn.hidden!==hidden)sportsBtn.hidden=hidden;if(sportsNear){const label='ENTER '+sportsNear.name;if(sportsBtn.textContent!==label)sportsBtn.textContent=label;}}
 draw();renderedFrames.push(performance.now());if(renderedFrames.length>420)renderedFrames.shift();window.BlockWorld2D?.onFrame?.(now);window.BlockWorldVisuals?.onFrame?.(now);scheduleFrame();
}
function bindButton(id,key,once){
 const el=$('btn-'+id);el.setAttribute('role','button');el.setAttribute('tabindex','0');el.setAttribute('aria-label',id==='switch'?'Switch active player':id);
 const press=e=>{e.preventDefault();el.setPointerCapture?.(e.pointerId);el.classList.add('pressed');if(once)once();else touch[key]=true;};
 const release=e=>{e.preventDefault();el.classList.remove('pressed');if(key)touch[key]=false;};
 el.addEventListener('pointerdown',press);el.addEventListener('pointerup',release);el.addEventListener('pointercancel',release);el.addEventListener('lostpointercapture',release);
 el.addEventListener('keydown',e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();if(once)once();else touch[key]=true;}});
 el.addEventListener('keyup',e=>{if(key&&(e.code==='Space'||e.code==='Enter'))touch[key]=false;});
}

/* Block World Adventures v4: cooperative objectives, seeded biomes, character
   skills, craft/build templates, exploration, visual effects and safe backups. */
let adventureSeed=Math.floor(Math.random()*999999)+1,questStage=0;
let goals={wood:0,build:0,explore:0,diamond:0,portal:0};
let explored={},teamFollow=true,nightClock=0,weatherType='clear',soundEnabled=false,particles=[];
let friends=[],achievements=[],changedBlocks=[],portalUnlocked=false,season=0,lastWorldX=0;
const Q=window.JWBasicCraft.missions;
const portalX=W-13;
const zoneNames=['Meadow','Forest','Desert','Snowfall Ridge','Crystal Cliffs'];
const biome=x=>Math.min(4,Math.max(0,Math.floor(x/W*5)));
const noise=(x,y,k=0)=>rand(x+adventureSeed%983,y+Math.floor(adventureSeed/983),k);
const tilesForBiome=[1,1,6,16,3];
const advSaveKey=SHARED?'jw-shared-v2-adventure':'jozef-block-adventure-v4';
function createAdventureUi(){
 const e=document.createElement('style');
 e.textContent='#bw-mission{position:fixed;z-index:14;top:132px;right:8px;max-width:min(245px,42vw);padding:9px 10px;border-radius:12px;border:1px solid #a4d2fa88;background:#0b2339dd;color:#eef8ff;font:11px/1.5 system-ui;pointer-events:none;backdrop-filter:blur(8px)}#bw-mission strong{display:block;color:#fff0a7;font-size:12px}#bw-mission small{opacity:.85}#bw-actions{position:fixed;z-index:17;top:140px;left:max(8px,env(safe-area-inset-left));max-width:54vw;display:flex;flex-wrap:wrap;gap:4px}#bw-actions button{margin:0;background:#092943de;border:1px solid #8fcef07a;padding:7px 9px;border-radius:9px;font:700 10px system-ui;backdrop-filter:blur(8px)}#bw-panel{position:fixed;z-index:31;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,94vw);max-height:78dvh;overflow-y:auto;padding:16px;border-radius:17px;border:1px solid #9ac5e9;background:#10243bf7;color:#eef9ff;font:13px/1.55 system-ui;box-shadow:0 20px 55px #0009}#bw-panel[hidden]{display:none!important}#bw-panel button{padding:10px;border-radius:10px;font-weight:700}#bw-panel p{font-size:12px}#bw-map-canvas{max-width:100%;width:100%;height:100px;image-rendering:pixelated}#bw-mission .progress{height:5px;background:#ffffff44;border-radius:10px;overflow:hidden;margin-top:6px}#bw-mission .progress i{display:block;height:100%;background:#ffe08d}@media(max-width:550px){#bw-mission{top:132px;right:5px;font-size:9px;padding:6px;max-width:43vw}#bw-mission strong{font-size:10px}#bw-actions{top:154px;max-width:53vw}#bw-actions button{padding:6px;font-size:9px}}@media(max-height:470px){#bw-mission{top:5px;right:17%;max-width:23vw}#bw-mission small{display:none}#bw-actions{top:53px}}';
 document.head.appendChild(e);
 const q=document.createElement('aside');q.id='bw-mission';q.setAttribute('aria-live','polite');document.body.appendChild(q);
 const actions=document.createElement('nav');actions.id='bw-actions';actions.setAttribute('aria-label','Adventure tools');document.body.appendChild(actions);
 const panel=document.createElement('section');panel.id='bw-panel';panel.hidden=true;document.body.appendChild(panel);
 function action(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',fn);actions.appendChild(b);return b;}
 const followButton=action('FOLLOW ✓',()=>{teamFollow=!teamFollow;followButton.textContent=teamFollow?'FOLLOW ✓':'FOLLOW OFF';say(teamFollow?'Companion follows the leader':'Both players move independently');queueSave();});
 action('FOREST CAMP',()=>travelToForest());
 action('BUILD KIT',()=>showKit());
 action('MAP',()=>showMap());
 action('TEAM PORTAL',()=>activateTeamPortal());
 action('UNDO',()=>undoBlock());
 if(!SHARED){action('EXPORT',()=>backupAdventure());action('IMPORT',()=>showImport());}
 action('HELP',()=>showHelp());
 function showKit(){
  panel.hidden=false;panel.replaceChildren();
  const h=document.createElement('h3');h.textContent='BUILDING BLUEPRINTS';panel.appendChild(h);
  const info=document.createElement('p');info.textContent='Select a structure. Creative: unlimited blocks. Survival: wood/planks and stone must be collected.';panel.appendChild(info);
  for(const [type,title] of [['home','Build our home'],['bridge','Build a bridge'],['tower','Build a watchtower']]){const b=document.createElement('button');b.textContent=title;b.onclick=()=>{buildBlueprint(type);panel.hidden=true;};panel.appendChild(b);}
  const x=document.createElement('button');x.textContent='Close';x.onclick=()=>panel.hidden=true;panel.appendChild(x);
 }
 function showMap(){
  panel.hidden=false;panel.innerHTML='<h3>OUR EXPLORATION MAP</h3><canvas id="bw-map-canvas" width="360" height="100"></canvas><p>Blue = Daddy · Green = Jozef · Gold = Team Portal</p>';
  const g=document.getElementById('bw-map-canvas').getContext('2d');g.fillStyle='#203a57';g.fillRect(0,0,360,100);
  for(let x=0;x<W;x++){let y=0;for(;y<H&&world[y][x]===0;y++);g.fillStyle=['#60ba5b','#328858','#dbbb72','#c5e6fa','#8c9ec2'][biome(x)];g.fillRect(x/W*360,y/H*95,3,100);}
  players.forEach((p,i)=>{g.fillStyle=i?'#8bf18f':'#6cb0ff';g.fillRect(p.x/(W*TILE)*360,Math.max(0,p.y/(H*TILE)*100-3),5,7);});
  g.fillStyle='#ffea81';g.fillRect(portalX/W*360,10,4,30);
  const b=document.createElement('button');b.textContent='Close map';b.onclick=()=>panel.hidden=true;panel.appendChild(b);
 }
 function showHelp(){
  panel.hidden=false;panel.innerHTML='<h3>DADDY & JOZEF · QUICK GUIDE</h3><p>Mobile: move, jump, tap any nearby tile to mine/place, and switch heroes. Follow keeps your companion nearby. Desktop: Daddy uses WASD and Jozef uses arrows simultaneously. E mines, R places, I opens inventory.</p><p>Complete five shared missions, explore five biomes, build together, and use TEAM PORTAL when both characters reach the glowing gate.</p><p>Backup: EXPORT creates a file. IMPORT restores a compatible JozefWorld save. Your older world is kept unless you choose New World.</p>';
  const b=document.createElement('button');b.textContent='Close';b.onclick=()=>panel.hidden=true;panel.appendChild(b);
 }
 function showImport(){
  panel.hidden=false;panel.replaceChildren();const h=document.createElement('h3');h.textContent='IMPORT A WORLD BACKUP';panel.appendChild(h);
  const input=document.createElement('input');input.type='file';input.accept='.json,application/json';panel.appendChild(input);
  const b=document.createElement('button');b.textContent='Restore selected file';b.onclick=async()=>{
    try{const file=input.files?.[0];if(!file||file.size>2000000)throw Error('Choose a backup under 2 MB.');
      const data=JSON.parse(await file.text());
      if(data.format==='DaddyJozefBlockRealms'){
       if(!window.BlockWorldImportRealms)throw Error('Realm importer unavailable');
       if(!confirm('Replace this world and all saved realms with the backup?'))return;
       window.BlockWorldImportRealms(data);panel.hidden=true;return;
      }
      if(data.format!=='DaddyJozefBlockWorld'||!Array.isArray(data.world)||data.world.length!==H||data.world.some(row=>!Array.isArray(row)||row.length!==W||row.some(id=>!Number.isInteger(id)||id<0||id>31)))throw Error('Invalid world save.');
      if(!confirm('Replace the current world with this backup?'))return;
      const original=localStorage.getItem(KEY);if(original)localStorage.setItem(KEY+'-backup',original);
      world=data.world;players.forEach((p,i)=>{const other=data.players?.[i];if(!other)return;p.x=Math.max(0,Math.min(W*TILE-p.w,other.x));p.y=Math.max(0,Math.min(H*TILE-p.h,other.y));p.inventory=other.inventory||{};p.vx=p.vy=0;});
      adventureSeed=data.seed||adventureSeed;questStage=data.questStage||0;goals=Object.assign({wood:0,build:0,explore:0,diamond:0,portal:0},data.goals||{});achievements=data.achievements||[];explored=data.explored||{};portalUnlocked=!!data.portalUnlocked;
      panel.hidden=true;queueSave();save();renderHotbar();questHud();say('Your world has been restored.');
    }catch(err){say('Import error: '+err.message,3500);}
  };panel.appendChild(b);
  const close=document.createElement('button');close.textContent='Cancel';close.onclick=()=>panel.hidden=true;panel.appendChild(close);
 }
 document.addEventListener('keydown',ev=>{if(ev.code==='Escape')panel.hidden=true;});
 questHud();
}
/* Teleport is a menu-only travel convenience, not a world reset. The host
   moves both players so co-op snapshots stay authoritative. */
function travelToForest(){
 if(window.BlockWorld2D?.isGuest?.()){say('Ask Daddy to open Forest Camp on the host device');return false;}
 const targets=[];
 for(let i=0;i<2;i++){
  const p=players[i],start=i===0?58:61;
  let spot=null;
  for(let distance=0;distance<=6&&!spot;distance++){
   for(const x of [start+distance,start-distance]){
    if(x<55||x>66)continue;
    let y=0;while(y<H-1&&get(x,y)===0)y++;
    const py=y*TILE-p.h-.2,px=x*TILE+(TILE-p.w)/2;
    if(y>2&&y<H-1&&!collision(p,px,py)) {spot={x:px,y:py};break;}
   }
  }
  if(!spot){say('Forest Camp is blocked. Clear the landing area first.');return false;}
  targets.push(spot);
 }
 players.forEach((p,i)=>{p.x=targets[i].x;p.y=targets[i].y;p.vx=p.vy=0;p.ground=true;p.renderX=p.x;p.renderY=p.y;});
 const viewWidth=cssW/cameraZoom,viewHeight=cssH/cameraZoom;
 camX=Math.max(0,Math.min(W*TILE-viewWidth,(players[0].x+players[1].x)/2-viewWidth/2));
 camY=Math.max(0,Math.min(H*TILE-viewHeight,players[active].y-viewHeight*.48));
 focus=null;queueSave();say('Back at Forest Camp — your world is preserved',2800);
 return true;
}
function questHud(){
 const q=$('bw-mission');if(!q)return;
 let markup;
 if(questStage>=Q.length)markup='<strong>★ OUR WORLD IS UNLOCKED</strong><small>Five missions completed. Keep exploring and creating.</small>';
 else{const m=Q[questStage],n=Math.min(goals[m[2]]||0,m[3]);
 markup='<strong>MISSION '+(questStage+1)+'/5 · '+m[0]+'</strong><small>'+m[1]+'</small><div class="progress"><i style="width:'+(n/m[3]*100)+'%"></i></div><small>'+n+' / '+m[3]+' · '+zoneNames[biome(Math.floor(players[active].x/TILE))]+'</small>';}
 if(q===missionHudNode&&markup===missionHudMarkup)return;
 q.innerHTML=markup;missionHudNode=q;missionHudMarkup=markup;
}
function gain(field,n=1){
 goals[field]=(goals[field]||0)+n;
 while(questStage<Q.length&&goals[Q[questStage][2]]>=Q[questStage][3]){
  achievements.push(Q[questStage][0]);questStage++;chime();say('MISSION COMPLETE · '+Q[questStage-1][0],3000);
 }
 questHud();queueSave();
}
let speaker;
function releaseSpeaker(){const ctx=speaker;speaker=null;if(ctx&&ctx.state!=='closed')try{ctx.close().catch(()=>{});}catch(_){}}
function chime(){if(!soundEnabled||renderSuspended)return;try{const A=window.AudioContext||window.webkitAudioContext;if(!A)return;if(!speaker||speaker.state==='closed')speaker=new A();const o=speaker.createOscillator(),g=speaker.createGain();o.frequency.value=690;g.gain.setValueAtTime(.035,speaker.currentTime);g.gain.exponentialRampToValueAtTime(.001,speaker.currentTime+.18);o.connect(g).connect(speaker.destination);o.onended=()=>{o.disconnect();g.disconnect();o.onended=null;};o.start();o.stop(speaker.currentTime+.18);}catch(_){}}
function backupAdventure(){
 save();const blob=new Blob([JSON.stringify({format:'DaddyJozefBlockWorld',version:4,seed:adventureSeed,world,creative,selected,active,players:players.map(p=>({x:p.x,y:p.y,inventory:p.inventory})),questStage,goals,achievements,explored,portalUnlocked})],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='daddy-jozef-world-'+adventureSeed+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),900);say('World backup downloaded');
}
function buildBlueprint(type){
 if(window.BlockWorld2D?.isGuest?.()){say('Blueprint tools are available on the active world host');return false;}
 const p=players[active],cx=Math.floor(p.x/TILE)+p.facing*3,base=Math.floor((p.y+p.h)/TILE);
 const cells=[];const add=(dx,dy,id)=>cells.push({x:cx+dx,y:base+dy,id});
 if(type==='home'){for(let x=0;x<9;x++){add(x,0,7);add(x,-6,7);}for(let y=-5;y<0;y++){add(0,y,4);add(8,y,4);}add(2,-3,12);add(6,-3,12);}
 else if(type==='bridge'){for(let x=0;x<15;x++){add(x,0,7);if(x%4===0)add(x,-1,4);}}
 else{for(let y=-9;y<0;y++){add(0,y,4);add(5,y,4);}for(let x=0;x<=5;x++){add(x,0,8);add(x,-9,7);}}
 const open=cells.filter(c=>c.x>0&&c.x<W&&c.y>0&&c.y<H-1&&get(c.x,c.y)===0&&!players.some(q=>c.x*TILE<q.x+q.w&&c.x*TILE+TILE>q.x&&c.y*TILE<q.y+q.h&&c.y*TILE+TILE>q.y));
 if(open.length<cells.length*.7){say('Find more open space for the blueprint');return;}
 const costs={};open.forEach(c=>costs[c.id]=(costs[c.id]||0)+1);
 if(!creative&&Object.entries(costs).some(([id,n])=>(p.inventory[id]||0)<n)){say('Not enough materials; mine or select Creative');return;}
 open.forEach(c=>{set(c.x,c.y,c.id);if(!creative)p.inventory[c.id]--;});
 gain('build',open.length);chime();renderHotbar();say(type.toUpperCase()+' BUILT · '+open.length+' blocks',2800);
}
function undoBlock(){
 if(window.BlockWorld2D?.isGuest?.()){say('Undo is available on the active world host');return false;}
 const c=changedBlocks.pop();if(!c){say('Nothing to undo yet');return;}
 if(get(c.x,c.y)!==c.after){say('The last block has changed');return;}
 if(set(c.x,c.y,c.before)){if(c.spent)players[c.owner].inventory[c.spent]=(players[c.owner].inventory[c.spent]||0)+1;goals.build=Math.max(0,(goals.build||0)-1);questHud();renderHotbar();say('Undid one block');}
}
function activateTeamPortal(){
 if(window.BlockWorld2D?.isGuest?.()){say('Ask the active host to open the team portal');return false;}
 const p0=players[0],p1=players[1],goal=portalX*TILE;
 if(Math.abs(p0.x-goal)>4*TILE||Math.abs(p1.x-goal)>4*TILE){say('Both Daddy and Jozef must reach the portal');return;}
 if(questStage<4){say('Complete your other missions before using the portal');return;}
 if(!portalUnlocked){portalUnlocked=true;gain('portal');spark(goal,(surface[portalX]-3)*TILE,60);chime();}
 say('WORLD PORTAL OPENED TOGETHER!',4000);
}
function spark(x,y,count=8){
 for(let i=0;i<count;i++)particles.push({x,y,vx:(Math.random()-.5)*170,vy:-50-Math.random()*130,ttl:.6+Math.random()*.6});
 if(particles.length>280)particles.splice(0,particles.length-280);
}
/* Actual in-world short-range combat for the premium ATTACK control. */
const nextAttackAt=[-10000,-10000];
function attackEnemy(){
 if(window.BlockWorld2D?.isGuest?.()){window.BlockWorld2D.requestAttack?.();return false;}
 const now=performance.now();
 if(now<nextAttackAt[active])return false;
 const p=players[active],px=p.x+p.w/2,py=p.y+p.h/2;
 if(guardian?.hp>0&&Math.hypot(guardian.x+15-px,guardian.y+20-py)<100){nextAttackAt[active]=now+400;p.action='attack';p.actionT=.42;const damage=18+(p.weapon||0)*13;guardian.hp=Math.max(0,guardian.hp-damage);showDamage(guardian.x,guardian.y-30,damage);spark(guardian.x,guardian.y,18);if(!guardian.hp){bossDefeated=true;guardian=null;for(const hero of players){hero.inventory[18]=(hero.inventory[18]||0)+3;hero.inventory[22]=(hero.inventory[22]||0)+5;}say('GUARDIAN DEFEATED TOGETHER · RARE LOOT!',4000);}queueSave();renderHotbar();return true;}
 let victim=null,best=72;
 for(const c of friends){
  const dx=c.x+9-px,dy=c.y+8-py,d=Math.hypot(dx,dy);
  if(d<best){best=d;victim=c;}
 }
 if(!victim){say('Move closer to a creature to attack',1150);return false;}
 nextAttackAt[active]=now+360;
 p.action='attack';p.actionT=.42;
 const damage=18+(p.weapon||0)*12;victim.hp=(Number.isFinite(victim.hp)?victim.hp:active===0?40:35)-damage;showDamage(victim.x,victim.y-18,damage);
 spark(victim.x+8,victim.y+7,15);chime();
 if(victim.hp<=0){
  friends.splice(friends.indexOf(victim),1);
  say(players[active].name+' defeated a creature!',1000);
 }else{
  victim.vx=(p.facing===1?1:-1)*Math.max(20,Math.abs(victim.vx||20));
 }
 dirty=true;queueSave();return true;
}
const baseGenerate=generate;
generate=function(){
 world=Array.from({length:H},()=>Array(W).fill(0));surface=new Array(W);
 for(let x=0;x<W;x++){
  const z=biome(x),v=Math.sin((x+adventureSeed%77)*.09)*3+Math.sin((x+adventureSeed%61)*.21)*2+Math.sin(x*.026)*4;
  const h=Math.max(26,Math.min(47,Math.floor([33,33,37,31,29][z]+v)));surface[x]=h;
  for(let y=h;y<H;y++){
   let id=y===h?tilesForBiome[z]:y<h+4?(z===2?6:z===3?16:2):3;
   if(y>h+6){const n=noise(x,y);if(n>.993&&y>h+18)id=18;else if(n>.976)id=11;else if(n>.955)id=10;else if(n>.942)id=8;
    if(y<H-3&&Math.sin(x*.21+y*.19+adventureSeed*.001)+Math.cos(x*.13-y*.14)>1.63)id=0;}
   world[y][x]=y===H-1?14:id;
  }
 }
 for(let x=3;x<W-3;x++){
  if(noise(x,3)<[.08,.21,.02,.10,.08][biome(x)]){
   let y=0;while(y<H-5&&get(x,y)===0)y++;
   if(y>=H-5)continue;const height=3+Math.floor(noise(x,4)*3);
   for(let k=1;k<=height;k++)world[y-k][x]=4;
   for(let ox=-2;ox<=2;ox++)for(let oy=-2;oy<=1;oy++)if(Math.abs(ox)+Math.abs(oy)<4){const xx=x+ox,yy=y-height+oy;if(xx>0&&xx<W&&yy>0&&get(xx,yy)===0)world[yy][xx]=biome(x)===3?16:5;}
   x+=2;
  }
 }
 for(const [start,end] of [[56,63],[68,77]])for(let x=start;x<=end;x++){
   // Anchor the landing clearance to actual terrain, not the topmost leaves.
   // Otherwise trees can leave solid trunks inside the player's spawn.
   const ground=surface[x];
   for(let y=Math.max(0,ground-9);y<ground;y++)world[y][x]=0;
  }
 const px=portalX;let sy=0;while(sy<H&&get(px,sy)===0)sy++;
 for(let j=1;j<=5;j++){world[sy-j][px-2]=18;world[sy-j][px+2]=18;}for(let x=px-2;x<=px+2;x++)world[sy-5][x]=18;
 const oreX=Math.floor(W*.7);let oreY=0;while(oreY<H&&get(oreX,oreY)===0)oreY++;world[Math.min(H-4,oreY+17)][oreX]=18;
 friends=Array.from({length:12},(_,i)=>{const x=8+Math.floor(noise(i,20)*(W-16));let y=0;while(y<H&&get(x,y)===0)y++;return {x:x*TILE,y:y*TILE-16,home:x*TILE,vx:(i%2?1:-1)*20,c:i%4,phase:i};});
 questStage=0;goals={wood:0,build:0,explore:0,diamond:0,portal:0};explored={};achievements=[];changedBlocks=[];portalUnlocked=false;
};
const baseRead=readSave;
readSave=function(){
 const wasLoaded=baseRead();
 try{const s=JSON.parse(localStorage.getItem(advSaveKey)||'null');if(s){adventureSeed=s.adventureSeed||adventureSeed;questStage=Math.max(0,Math.min(Q.length,s.questStage||0));goals=Object.assign(goals,s.goals||{});explored=s.explored||{};achievements=s.achievements||[];portalUnlocked=!!s.portalUnlocked;teamFollow=s.teamFollow!==false;cameraZoom=restoreCameraZoom(s.cameraZoom);}}catch(_){}
 return wasLoaded;
};
const baseSave=save;
save=function(){
 const should=dirty;baseSave();
 if(should)try{localStorage.setItem(advSaveKey,JSON.stringify({adventureSeed,questStage,goals,explored,achievements,portalUnlocked,teamFollow,cameraZoom}));}catch(_){}
};
const baseUpdate=update;
update=function(dt){
 baseUpdate(dt);if(craftingOpen&&!window.BlockWorld2D?.connected?.())return;
 nightClock+=dt;season+=dt;
 if(season>48){season=0;weatherType=noise(Math.floor(nightClock/48),1)>.68?'rain':'clear';}
 if(teamFollow&&!window.BlockWorld2D?.connected?.()&&
  !(active===0?['ArrowLeft','ArrowRight','ArrowUp'].some(k=>down.has(k)):['KeyA','KeyD','KeyW'].some(k=>down.has(k)))){
  const p=players[active],q=players[1-active],dx=p.x-q.x;
   if(Math.abs(dx)>85&&Math.abs(dx)<600){q.facing=Math.sign(dx);moveAxis(q,Math.sign(dx)*130*dt,'x');
     if(q.ground&&collision(q,q.x+q.facing*10,q.y)){q.vy=-430;q.ground=false;}}}
 friends.forEach(c=>{c.phase+=dt*2;c.x+=c.vx*dt;if(Math.abs(c.x-c.home)>TILE*3)c.vx=-c.vx;let y=0,xx=Math.max(0,Math.min(W-1,Math.floor(c.x/TILE)));while(y<H&&get(xx,y)===0)y++;c.y=y*TILE-16;});
 for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=250*dt;p.ttl-=dt;if(p.ttl<0)particles.splice(i,1);}
 const x=Math.floor(players[active].x/TILE),zones=new Set(players.map(p=>biome(Math.floor(p.x/TILE))));
 for(const z of zones)if(!explored[z]){explored[z]=1;if(z>=2)gain('explore');else queueSave();say('DISCOVERED · '+zoneNames[z],2200);}
 combatUpdate(dt);
 if(settlement?.economy?.worker&&!creative&&(settlement.economy.order||settlement.economy.auto)){campSeconds+=dt;if(campSeconds>=1){campSeconds-=1;const scene={world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0},S=window.JWSettlement,C=window.JWConstruction,o=settlement.economy.order;let next=null;
  if(o){const station=o.kind==='charcoal'?S.furnace(settlement,C,scene):S.workshop(settlement,C,scene);const reachable=!settlement.economy.auto||!!S.residentRoute(settlement,C,scene,o.kind);next=S.advance(settlement,1,station&&reachable);}
  else next=S.autoOrder(settlement,C,scene);
  if(next){const done=next.economy.completed>settlement.economy.completed,started=!o&&next.economy.order;settlement=next;queueSave();if(done)say('CAMP WORKSHOP · ORDER COMPLETE',2400);else if(started)say('ROWAN · '+S.recipes[next.economy.order.kind].title,1800);}
 }}else campSeconds=0;
 if(settlement?.economy?.gardener?.enabled&&!creative){gardenSeconds+=dt;if(gardenSeconds>=1){gardenSeconds-=1;const S=window.JWSettlement,scene={world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0};const next=S.advanceGarden(settlement,1,window.JWConstruction,scene);if(next){const harvested=next.economy.gardener.harvested>settlement.economy.gardener.harvested;settlement=next;queueSave();if(harvested)say('MIRA · TRAIL FOOD DELIVERED',1800);}}}else gardenSeconds=0;
 if(settlement?.economy?.logger?.enabled&&!creative){loggerSeconds+=dt;if(loggerSeconds>=1){loggerSeconds-=1;const next=window.JWSettlement.advanceLogger(settlement,window.JWConstruction,{world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0,project:constructionProject});if(next&&(!next.edit||get(next.edit.x,next.edit.y)===next.edit.before&&set(next.edit.x,next.edit.y,next.edit.after))){const delivered=next.settlement.economy.logger.delivered>settlement.economy.logger.delivered;settlement=next.settlement;queueSave();if(delivered)say('FINN · WOOD DELIVERED',1800);}}}else loggerSeconds=0;
 if(ticks%90===0){questHud();lastWorldX=x;}
};
const baseDraw=draw;
draw=function(){
 baseDraw();combatDraw();ctx.save();
 for(const c of friends){const x=c.x-camX,y=c.y-camY+Math.sin(c.phase)*2;if(x< -64||x>cssW/cameraZoom+64||y< -64||y>cssH/cameraZoom+64)continue;if(window.BlockWorldArt){window.BlockWorldArt.creature(ctx,c,{camX,camY,w:cssW/cameraZoom,h:cssH/cameraZoom});continue;}
   ctx.fillStyle=['#a4db87','#e4bd84','#86d9cf','#b2a1ed'][c.c];ctx.fillRect(x,y+4,18,11);ctx.fillRect(x+3,y,12,6);
   ctx.fillStyle='#203442';ctx.fillRect(x+5,y+5,2,2);ctx.fillRect(x+12,y+5,2,2);}
 if(!window.BlockWorldArt)players.forEach((p,i)=>{const x=Math.round(p.renderX-camX),y=Math.round(p.renderY-camY),step=Math.sin(p.walk)*Math.min(3,Math.abs(p.vx)/40);
   ctx.fillStyle='#27354c';ctx.fillRect(x+3,y+30,6,9+step);ctx.fillRect(x+p.w-9,y+30,6,9-step);
   ctx.fillStyle=i===0?'#2363cb':'#36b06d';ctx.fillRect(x+1,y+15,p.w-2,15);
   ctx.fillStyle='#edb992';ctx.fillRect(x+3,y+3,p.w-6,14);
   ctx.fillStyle=i===0?'#46372a':'#916a40';ctx.fillRect(x+2,y,p.w-4,6);
   ctx.fillStyle='#1e3043';ctx.fillRect(x+(p.facing>0?p.w-9:5),y+10,3,3);
 });
 for(const p of particles){const x=p.x-camX,y=p.y-camY;if(x<0||x>cssW||y<0||y>cssH)continue;ctx.globalAlpha=Math.min(1,p.ttl);ctx.fillStyle='#ffe6a4';ctx.fillRect(x,y,3,3);}ctx.globalAlpha=1;
 const px=(portalX-1)*TILE-camX;
 if(px> -180&&px<cssW+180){let sy=0;while(sy<H&&get(portalX,sy)===0)sy++;const py=(sy-5)*TILE-camY;ctx.fillStyle='rgba(161,95,253,'+(.4+.2*Math.sin(nightClock*2))+')';ctx.fillRect(px,py,3*TILE,5*TILE);
   ctx.font='bold 11px system-ui';ctx.textAlign='center';ctx.fillStyle='#fff9d0';ctx.fillText(portalUnlocked?'PORTAL OPEN':'TEAM PORTAL',px+60,py-9);}
 const dark=renderQuality==='balanced'?0:Math.max(0,Math.sin(nightClock/120*Math.PI*2))*.20;
 if(dark){ctx.fillStyle='rgba(12,18,57,'+dark+')';ctx.fillRect(0,0,cssW,cssH);}
 if(window.BlockWorldArt)window.BlockWorldArt.foreground(ctx,{w:cssW/cameraZoom,h:cssH/cameraZoom,time:nightClock});
 if(weatherType==='rain'){ctx.strokeStyle='#b8ddff88';for(let i=0;i<35;i++){const x=(i*83+nightClock*120)%(cssW+40),y=(i*97+nightClock*230)%(cssH+50);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+5,y+11);ctx.stroke();}}
 ctx.restore();
};
createAdventureUi();

/* Compact mobile action drawer, block catalog, survival hazards and recipes. */
(function(){
 const actions=$('bw-actions');
 if(!actions)return;
 actions.classList.add('closed');
 const menu=document.createElement('button');menu.type='button';menu.id='bw-menu-toggle';menu.textContent='☰ WORLD MENU';
 menu.setAttribute('aria-expanded','false');
 menu.addEventListener('click',()=>{
  const opened=actions.classList.toggle('closed')===false;
  menu.setAttribute('aria-expanded',String(opened));
  menu.textContent=opened?'✕ CLOSE MENU':'☰ WORLD MENU';
 });
 actions.insertBefore(menu,actions.firstChild);
 const picker=document.createElement('button');picker.type='button';picker.textContent='BLOCK CATALOG';
 picker.addEventListener('click',()=>{
  const panel=$('bw-panel');panel.hidden=false;panel.replaceChildren();
  const title=document.createElement('h3');title.textContent='CHOOSE A BUILDING BLOCK';panel.appendChild(title);
  const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(85px,1fr));gap:5px';
  blockable.forEach(id=>{
    const item=document.createElement('button');item.type='button';item.textContent=names[id];item.style.cssText='min-height:48px;padding:7px;border:1px solid #b4dbf178;background:#17334f;color:white;font-size:11px';
    item.addEventListener('click',()=>{selected=id;renderHotbar();panel.hidden=true;queueSave();say('Selected '+names[id]);});
    grid.appendChild(item);
  });panel.appendChild(grid);
  const close=document.createElement('button');close.type='button';close.textContent='Close';close.onclick=()=>panel.hidden=true;panel.appendChild(close);
 });
 actions.appendChild(picker);
 const toggleSound=document.createElement('button');toggleSound.type='button';toggleSound.textContent='SOUND OFF';
 toggleSound.addEventListener('click',()=>{
  soundEnabled=!soundEnabled;toggleSound.textContent=soundEnabled?'SOUND ON':'SOUND OFF';
  if(soundEnabled)chime();queueSave();
 });actions.appendChild(toggleSound);
 const playerSkill=document.createElement('p');playerSkill.id='bw-character-skill';playerSkill.style.cssText='position:fixed;top:117px;left:10px;z-index:12;margin:0;padding:4px 7px;border-radius:8px;background:#0e2543bb;color:#dcefff;font:10px system-ui;pointer-events:none';
 document.body.appendChild(playerSkill);
 const style=document.createElement('style');
 style.textContent='#bw-actions.closed button:not(:first-child){display:none}#bw-actions{top:150px;left:8px;max-width:min(200px,49vw)}#bw-actions:not(.closed){max-height:45dvh;overflow-y:auto;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:min(230px,58vw);padding:6px;background:#102943ef;border:1px solid #a3d5f760;border-radius:12px}#bw-actions:not(.closed) button:first-child{grid-column:1/-1}#bw-character-skill{max-width:65vw}@media(max-width:550px){#bw-actions{top:134px}#bw-character-skill{top:111px;font-size:9px}}@media(max-height:480px){#bw-character-skill{display:none}#bw-actions{top:57px}}';
 document.head.appendChild(style);
 const updateSkill=()=>playerSkill.textContent=active===0?'DADDY · Strong Builder':'JOZEF · Agile Explorer';
 updateSkill();
 const oldSwitch=playerSwitch;
 playerSwitch=function(){oldSwitch();updateSkill();};
 recipes.push({name:'Clay Blocks ×2',needs:{2:2,6:1},makes:{15:2}},
  {name:'Cobblestone ×2',needs:{3:2},makes:{8:2}},
  {name:'Emerald Jewel',needs:{22:1,26:1},makes:{29:1}},
  {name:'Lapis Crystal',needs:{23:1},makes:{30:1}},
  {name:'Redstone Powder ×2',needs:{24:1},makes:{31:2}});
 // Creature contact is handled only by combatUpdate; do not inflict duplicate damage.
 const prevUpdate=update;
 update=function(dt){
  prevUpdate(dt);if(craftingOpen&&!window.BlockWorld2D?.connected?.())return;
  for(const p of players){if(Math.abs(p.x-players[1-players.indexOf(p)].x)<TILE*2&&p.health>0&&p.health<100&&ticks%120===0)p.health=Math.min(100,p.health+2);}
 };
})();


/* Gamepad, camera UI and player role abilities. */
(function(){
 const toolbar=$('bw-actions');
 function addAction(label,callback){if(!toolbar)return;const b=document.createElement('button');b.type='button';b.textContent=label;b.addEventListener('click',callback);toolbar.appendChild(b);}
 addAction('ZOOM +',()=>setCameraZoom(cameraZoom+.2));
 addAction('ZOOM −',()=>setCameraZoom(cameraZoom-.2));
 const gamepadHeld={mine:false,place:false,switch:false,inventory:false};
 const baseInputUpdate=update;
 update=function(dt){
  if(typeof navigator!=='undefined'&&navigator.getGamepads){
   const pad=Array.from(navigator.getGamepads()||[]).find(Boolean);
   if(pad){
    const axis=pad.axes?.[0]||0;
    touch.left=axis<-.28;touch.right=axis>.28;
    touch.jump=!!pad.buttons?.[0]?.pressed;
    for(const [name,button,act] of [['mine',2,()=>mine()],['place',3,()=>place()],['switch',4,()=>playerSwitch()],['inventory',9,()=>craftingOpen?closeCrafting():openCrafting()]]){
     const pressed=!!pad.buttons?.[button]?.pressed;
     if(pressed&&!gamepadHeld[name])act();
     gamepadHeld[name]=pressed;
    }
   }
  }
  baseInputUpdate(dt);
 };
 // Mining bonuses are applied by the actual successful mine transaction above.
 let secondJumpUsed=false;
 const extraJump=()=>{
  if(active!==1)return;
  const p=players[1];
  if(!p.ground&&!secondJumpUsed&&p.vy>0){secondJumpUsed=true;p.vy=-370;spark(p.x,p.y+p.h,8);say('Jozef double jump!',850);}
 };
 $('btn-jump').addEventListener('pointerdown',extraJump);
 addEventListener('keydown',e=>{if(e.code==='ArrowUp'&&!e.repeat)extraJump();});
 const baseUpdateJump=update;
 update=function(dt){baseUpdateJump(dt);if(players[1].ground)secondJumpUsed=false;};
})();


/* IndexedDB autosave mirror and recovery, with legacy localStorage continuity. */
(function(){
 const DB_NAME=SHARED?'jw-shared-v2-disabled':'jozef-dad-block-world',STORE='worlds',ID='autosave';
 let opening=null;
 function openDB(){
  if(opening)return opening;
  if(typeof window.indexedDB==='undefined')return Promise.resolve(null);
  opening=new Promise(resolve=>{
   try{
    const request=window.indexedDB.open(DB_NAME,1);
    request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE);};
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>resolve(null);
    request.onblocked=()=>resolve(null);
   }catch(_){resolve(null);}
  });
  return opening;
 }
 function snapshot(){return {
  version:4,seed:adventureSeed,world:world.map(row=>row.slice()),creative,active,selected,
  players:players.map(p=>({x:p.x,y:p.y,facing:p.facing,inventory:Object.assign({},p.inventory)})),
  extra:{questStage,goals:Object.assign({},goals),explored:Object.assign({},explored),achievements:achievements.slice(),portalUnlocked,teamFollow,cameraZoom}
 };}
 function mirror(){
  openDB().then(db=>{
   if(!db)return;
   try{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(snapshot(),ID);tx.onerror=()=>console.warn('Block World IndexedDB write failed');}
   catch(err){console.warn('Block World IndexedDB storage unavailable',err);}
  });
 }
 const priorSave=save;
 save=function(){const write=dirty;priorSave();if(write)mirror();};
 const previousRead=readSave;
 readSave=function(){
  const loaded=previousRead();
  if(!loaded){
   openDB().then(db=>{
    if(!db)return;
    try{
     const transaction=db.transaction(STORE,'readonly'),get=transaction.objectStore(STORE).get(ID);
     get.onsuccess=()=>{
      const data=get.result;
      if(!data||data.version!==4||ticks>80||dirty||!Array.isArray(data.world)||data.world.length!==H||
         data.world.some(row=>!Array.isArray(row)||row.length!==W))return;
      world=data.world;adventureSeed=data.seed||adventureSeed;creative=!!data.creative;
      active=data.active===1?1:0;selected=blockable.includes(data.selected)?data.selected:2;
      players.forEach((p,i)=>{const q=data.players?.[i];if(!q)return;
       if(Number.isFinite(q.x))p.x=Math.max(0,Math.min(W*TILE-p.w,q.x));
       if(Number.isFinite(q.y))p.y=Math.max(0,Math.min(H*TILE-p.h,q.y));
       p.vx=p.vy=0;p.facing=q.facing===-1?-1:1;p.inventory=q.inventory&&typeof q.inventory==='object'?q.inventory:{};
      });
      const e=data.extra||{};questStage=Math.max(0,Math.min(Q.length,Number(e.questStage)||0));goals=Object.assign(goals,e.goals||{});
      explored=e.explored||{};achievements=Array.isArray(e.achievements)?e.achievements:[];portalUnlocked=!!e.portalUnlocked;
      teamFollow=e.teamFollow!==false;cameraZoom=restoreCameraZoom(e.cameraZoom);
      dirty=true;save();renderHotbar();questHud();say('Recovered your world from offline storage',3600);
     };
    }catch(err){console.warn('Offline recovery unavailable',err);}
   });
  }
  return loaded;
 };
})();


/* Persistent Realm Gates: shared adventures continue across four saveable worlds. */
(function(){
 const realmKey=SHARED?'jw-shared-v2-realms':'jozef-block-realms-v1';
 const names=['Our Homeworld','Frost Moon','Crystal Underworld','Sky Islands'];
 let realmIndex=0,realmBaseSeed=adventureSeed,realms={};
  window.__bw2dRealm=Object.freeze({get:()=>realmIndex,exportArchive,acceptArchive,setGuest:i=>{if(Number.isInteger(i)&&i>=0&&i<=3)realmIndex=i;},backupForReset:()=>{const old=localStorage.getItem(realmKey);if(old)localStorage.setItem(realmKey+'-backup',old);},reset:()=>{realmIndex=0;realmBaseSeed=adventureSeed;realms={};questHud();}});
 function captureRealm(){
  realms[realmIndex]={
   seed:adventureSeed,world:world.map(row=>row.slice()),surface:surface.slice(),
   players:players.map(p=>({x:p.x,y:p.y}))
  };
 }
 function validRealm(v){
  return v&&Array.isArray(v.world)&&v.world.length===H&&
   v.world.every(row=>Array.isArray(row)&&row.length===W&&row.every(n=>Number.isInteger(n)&&n>=0&&n<=62))&&
   Array.isArray(v.surface)&&v.surface.length===W&&v.surface.every(y=>Number.isInteger(y)&&y>=0&&y<H);
 }
 function validArchivedRealm(v){
  return validRealm(v)&&Number.isInteger(v.seed)&&v.seed>=1&&v.seed<=999999&&Array.isArray(v.players)&&v.players.length===2&&v.players.every(p=>p&&Number.isFinite(p.x)&&p.x>=0&&p.x<W*TILE&&Number.isFinite(p.y)&&p.y>=0&&p.y<H*TILE);
 }
 function exportArchive(){
  const other={};for(const [id,v] of Object.entries(realms))if(Number(id)!==realmIndex&&validArchivedRealm(v))other[id]=structuredClone(v);
  return {version:1,baseSeed:realmBaseSeed,realms:other};
 }
 function acceptArchive(archive,index){
  if(archive===undefined)return true; // Legacy snapshots have no archive; preserve local realm records for migration review.
  if(!Number.isInteger(index)||index<0||index>3||!archive||archive.version!==1||!Number.isInteger(archive.baseSeed)||archive.baseSeed<1||archive.baseSeed>999999||!archive.realms||typeof archive.realms!=='object'||Array.isArray(archive.realms))return false;
  const next={};for(const [id,v] of Object.entries(archive.realms)){
   if(!['0','1','2','3'].includes(id)||Number(id)===index||!validArchivedRealm(v))return false;
   next[id]=structuredClone(v);
  }
  realms=next;realmBaseSeed=archive.baseSeed;realmIndex=index;return true;
 }
 function tintRealm(index){
  if(index===0)return;
  for(let x=0;x<W;x++)for(let y=0;y<H-1;y++){
   const id=world[y][x];
   if(index===1){
    if(id===1)world[y][x]=16;
    else if(id===2)world[y][x]=3;
    else if(id===5)world[y][x]=16;
   }else if(index===2){
    if(id===1)world[y][x]=3;
    else if(id===2)world[y][x]=8;
    else if(id===10&&noise(x,y)>.46)world[y][x]=18;
    else if(id===3&&y>44&&noise(x,y,6)>.964)world[y][x]=18;
   }else if(index===3){
    if(id===1)world[y][x]=6;
    if(id===3&&y<surface[x]+7)world[y][x]=15;
   }
  }
  if(index===3){
   for(let x=9;x<W-7;x+=13){
    const y=Math.max(5,surface[x]-9-Math.floor(noise(x,5)*4));
    for(let j=0;j<8;j++)if(x+j<W)world[y][x+j]=7;
   }
  }
 }
 function enterRealm(index){
  if(window.BlockWorld2D?.isGuest?.()){say('The active host chooses the shared realm');return;}
  if(index<0||index>=names.length||(!portalUnlocked&&index>0)){say('Unlock the World Portal first');return;}
  captureRealm();
  const keep={stage:questStage,goals:Object.assign({},goals),achievements:achievements.slice(),
    explored:Object.assign({},explored),portalUnlocked,inventory:players.map(p=>Object.assign({},p.inventory)),
    health:players.map(p=>p.health)};
  realmIndex=index;
  if(validRealm(realms[index])){
   const state=realms[index];adventureSeed=state.seed;world=state.world.map(row=>row.slice());surface=state.surface.slice();
  }else{
   adventureSeed=(realmBaseSeed+index*19031)%999999+1;
   generate();tintRealm(index);
  }
  players.forEach((p,i)=>{
   const position=realms[index]?.players?.[i],x=position?.x??(i?74:71)*TILE;
   p.x=Math.max(0,Math.min(W*TILE-p.w,x));
   p.y=position?.y??surface[Math.floor(p.x/TILE)]*TILE-p.h;
   if(!Number.isFinite(p.y))p.y=30*TILE;
   p.vx=p.vy=0;p.ground=false;p.health=keep.health[i];p.inventory=keep.inventory[i];
  });
  questStage=keep.stage;goals=keep.goals;achievements=keep.achievements;explored=keep.explored;portalUnlocked=keep.portalUnlocked;
  camX=Math.max(0,players[active].x-cssW/2);camY=Math.max(0,players[active].y-cssH/2);
  changedBlocks=[];renderHotbar();questHud();queueSave();save();
  spark(players[active].x,players[active].y,28);chime();say('ENTERED '+names[realmIndex].toUpperCase(),3400);
 }
 function showRealmPicker(){
  const panel=$('bw-panel');panel.hidden=false;panel.replaceChildren();
  const title=document.createElement('h3');title.textContent='CHOOSE A REALM';panel.appendChild(title);
  const intro=document.createElement('p');intro.textContent='Explore unique worlds. Buildings and terrain in each realm are saved separately. Inventory, characters and team achievements travel with you.';panel.appendChild(intro);
  names.forEach((name,index)=>{
   const b=document.createElement('button');b.type='button';
   b.textContent=(index===realmIndex?'✓ ':'')+name+(index>0&&!portalUnlocked?' · LOCKED':'');
   b.disabled=index>0&&!portalUnlocked;
   b.addEventListener('click',()=>{panel.hidden=true;enterRealm(index);});panel.appendChild(b);
  });
  const close=document.createElement('button');close.textContent='Close';close.onclick=()=>panel.hidden=true;panel.appendChild(close);
 }
 const action=document.createElement('button');action.type='button';action.textContent='REALMS';
 action.addEventListener('click',showRealmPicker);$('bw-actions').appendChild(action);
 const earlierQuestHud=questHud;
 questHud=function(){
  earlierQuestHud();
  const el=$('bw-mission');
  if(el)el.innerHTML='<small style="display:block;color:#9ed7ff;font-weight:800">🌍 '+names[realmIndex]+'</small>'+el.innerHTML;
 };
 const earlierActivate=activateTeamPortal;
 activateTeamPortal=function(){
  const before=portalUnlocked;
  earlierActivate();
  if(!before&&portalUnlocked)enterRealm(1);
  else if(portalUnlocked)showRealmPicker();
 };
 const earlierSave=save;
 save=function(){
  const change=dirty;
  if(change)captureRealm();
  earlierSave();
  if(change){try{localStorage.setItem(realmKey,JSON.stringify({version:1,realmIndex,realmBaseSeed,realms}));}catch(e){console.warn('Realm cache full; world remains backed up in IndexedDB/localStorage',e);}}
 };
 const earlierRead=readSave;
 readSave=function(){
  const loaded=earlierRead();
  try{
   const raw=localStorage.getItem(realmKey),s=raw?JSON.parse(raw):null;
   if(s?.version===1&&s.realms&&typeof s.realms==='object'){
    realms={};for(const [key,v] of Object.entries(s.realms))if(['0','1','2','3'].includes(key)&&validRealm(v))realms[key]=v;
    realmIndex=Math.max(0,Math.min(3,Number(s.realmIndex)||0));realmBaseSeed=s.realmBaseSeed||adventureSeed;
    const current=realms[realmIndex];if(loaded&&validRealm(current)){surface=current.surface.slice();adventureSeed=current.seed||adventureSeed;}
   }
  }catch(e){console.warn('Realm backup could not be loaded',e);}
  questHud();return loaded;
 };
 /* Realm reset is invoked only after the main reset confirmation and backup. */

 window.BlockWorldImportRealms=function(data){
  if(data?.format!=='DaddyJozefBlockRealms'||data.version!==1||!data.realms||typeof data.realms!=='object')throw Error('Invalid realm backup format');
  const restored={};
  for(const [id,v] of Object.entries(data.realms)){
   if(!['0','1','2','3'].includes(id)||!validRealm(v))throw Error('Invalid realm map dimensions');
   if(v.world.some(row=>row.some(n=>!Number.isInteger(n)||n<0||n>62)))throw Error('Invalid realm tiles');
   restored[id]=v;
  }
  const idx=Math.max(0,Math.min(3,Number(data.realmIndex)||0));
  if(!restored[idx])throw Error('Active realm missing');
  try{
   const original=localStorage.getItem(realmKey),legacy=localStorage.getItem(KEY);
   if(original)localStorage.setItem(realmKey+'-backup',original);
   if(legacy)localStorage.setItem(KEY+'-backup',legacy);
  }catch(_){}
  realms=restored;realmIndex=idx;realmBaseSeed=Number(data.realmBaseSeed)||adventureSeed;
  const stored=realms[realmIndex];world=stored.world.map(row=>row.slice());surface=stored.surface.slice();
  adventureSeed=Number(stored.seed)||realmBaseSeed;
  creative=!!data.creative;selected=blockable.includes(data.selected)?data.selected:2;
  active=data.active===1?1:0;teamFollow=data.teamFollow!==false;
  players.forEach((p,i)=>{
   const v=data.players?.[i]||stored.players?.[i]||{};
   p.x=Number.isFinite(v.x)?Math.max(0,Math.min(W*TILE-p.w,v.x)):(i?74:71)*TILE;
   p.y=Number.isFinite(v.y)?Math.max(0,Math.min(H*TILE-p.h,v.y)):surface[Math.floor(p.x/TILE)]*TILE-p.h;
   p.vx=p.vy=0;
   p.health=Number.isFinite(v.health)?Math.max(1,Math.min(100,v.health)):100;
   p.inventory=v.inventory&&typeof v.inventory==='object'?v.inventory:p.inventory;
  });
  questStage=Math.max(0,Math.min(Q.length,Number(data.questStage)||0));
  goals=Object.assign({wood:0,build:0,explore:0,diamond:0,portal:0},data.goals||{});
  achievements=Array.isArray(data.achievements)?data.achievements:[];portalUnlocked=!!data.portalUnlocked;
  changedBlocks=[];renderHotbar();questHud();dirty=true;save();
  say('All saved realms restored',3500);
 };
 const oldBackup=backupAdventure;
 backupAdventure=function(){
  captureRealm();
  const packageData={format:'DaddyJozefBlockRealms',version:1,realmIndex,realmBaseSeed,realms,questStage,goals,achievements,portalUnlocked,creative,selected,active,teamFollow,players:players.map(p=>({x:p.x,y:p.y,inventory:Object.assign({},p.inventory),health:p.health}))};
  const blob=new Blob([JSON.stringify(packageData)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;
  a.download='daddy-jozef-realms-'+realmBaseSeed+'.json';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),900);say('Downloaded all realm backups');
 };
})();

bindButton('left','left');bindButton('right','right');bindButton('jump','jump');
bindButton('mine',null,mine);bindButton('place',null,place);bindButton('switch',null,playerSwitch);
bindButton('attack',null,attackEnemy);
addEventListener('keydown',e=>{if(e.code==='KeyF'&&!e.repeat&&!craftingOpen)attackEnemy();});
const canvasTouches=new Map();let tapTimer=0,pinchGap=0,loggerMarkMode=false;
function doWorldTap(clientX,clientY){
 if(craftingOpen)return;
 const rect=canvas.getBoundingClientRect();
 const x=Math.floor(((clientX-rect.left)/cameraZoom+camX)/TILE),y=Math.floor(((clientY-rect.top)/cameraZoom+camY)/TILE);
 if(loggerMarkMode){loggerMarkMode=false;if(!reachable(x,y)||get(x,y)!==4){say('Not reachable timber · mark again to retry');return;}const target={x,y},game=window.BlockWorld2D;if(game.isGuest()){game.requestLoggerMark?.(target);say('Requesting wood designation…');}else say(game.markLogger(localRoleIndex(),target)?'Wood marked for Finn':'Finn cannot reach that wood or is busy');return;}
 if(!reachable(x,y)){say('Move closer to interact');return;}
 focus={x,y};if(get(x,y)!==0)mine();else place();
}
function setCameraZoom(v){cameraZoom=Math.max(1,Math.min(2,Math.round(v*20)/20));queueSave();say('Camera '+Math.round(cameraZoom*100)+'%',800);}
canvas.addEventListener('pointerdown',e=>{
 if(craftingOpen)return;
 if(e.pointerType==='touch'){
  canvasTouches.set(e.pointerId,{x:e.clientX,y:e.clientY,ox:e.clientX,oy:e.clientY});
  if(canvasTouches.size===2){
   clearTimeout(tapTimer);
   const v=[...canvasTouches.values()];pinchGap=Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y);return;
  }
  if(canvasTouches.size===1){tapTimer=setTimeout(()=>{if(canvasTouches.size<=1)doWorldTap(e.clientX,e.clientY);},130);return;}
 }
 doWorldTap(e.clientX,e.clientY);
});
canvas.addEventListener('pointermove',e=>{
 if(!canvasTouches.has(e.pointerId))return;
 const p=canvasTouches.get(e.pointerId);p.x=e.clientX;p.y=e.clientY;
 if(Math.hypot(p.x-p.ox,p.y-p.oy)>14)clearTimeout(tapTimer);
 if(canvasTouches.size===2){
  clearTimeout(tapTimer);
  const v=[...canvasTouches.values()],d=Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y);
  if(pinchGap>4&&d>4)cameraZoom=Math.max(1,Math.min(2,cameraZoom*d/pinchGap));
  pinchGap=d;
 }
});
for(const ev of ['pointerup','pointercancel','lostpointercapture']){
 canvas.addEventListener(ev,e=>{canvasTouches.delete(e.pointerId);if(!canvasTouches.size)pinchGap=0;});
}
canvas.addEventListener('wheel',e=>{e.preventDefault();setCameraZoom(cameraZoom+(e.deltaY<0?.1:-.1));},{passive:false});
addEventListener('keydown',e=>{if(e.code==='Equal'||e.code==='NumpadAdd')setCameraZoom(cameraZoom+.15);if(e.code==='Minus'||e.code==='NumpadSubtract')setCameraZoom(cameraZoom-.15);});
canvas.addEventListener('contextmenu',e=>e.preventDefault());
addEventListener('keydown',e=>{
 if(['ArrowLeft','ArrowRight','ArrowUp','Space','Tab'].includes(e.code))e.preventDefault();
 if(e.repeat){down.add(e.code);return;}
 down.add(e.code);
 if(e.code==='Tab')playerSwitch();
 else if(e.code==='KeyE'||e.code==='Space')mine();
 else if(e.code==='KeyR'||e.code==='KeyF')place();
 else if(e.code==='KeyI'){craftingOpen?closeCrafting():openCrafting();}
 else if(e.code==='Escape'){loggerMarkMode=false;closeCrafting();}
 else if(e.code.startsWith('Digit')){const idx=Number(e.code.slice(5))-1;if(idx>=0&&idx<9){selected=hotItems[idx];renderHotbar();queueSave();}}
});
addEventListener('keyup',e=>down.delete(e.code));
addEventListener('blur',()=>{down.clear();touch.left=touch.right=touch.jump=false;save();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)save();});
addEventListener('pagehide',()=>{suspendRendering();save();releaseSpeaker();});
addEventListener('pageshow',resumeRendering);
$('inventory').addEventListener('click',()=>craftingOpen?closeCrafting():openCrafting());
$('save').addEventListener('click',()=>{if(SHARED){window.JWSharedSave?.();say('Requesting shared world save');return;}dirty=true;save();say('World saved on this device');});
function chooseGameMode(next){
 if(window.BlockWorldCoop?.role?.()==='guest'){window.BlockWorldCoop?.requestMode?.(next);say('Switching to '+next+' mode…');return;}
 const wanted=next==='creative';if(creative===wanted){renderHotbar();return;}
 creative=wanted;if(!creative)creativeFlight=false;queueSave();renderHotbar();const flightButton=$('bw-flight');if(flightButton){flightButton.hidden=!creative;flightButton.textContent='FLY: OFF';}
 window.BlockWorldCloud?.save?.();
 say(creative?'Creative mode: unlimited building':'Survival mode: gather, craft and survive');
}
$('mode').addEventListener('click',()=>chooseGameMode(creative?'survival':'creative'));
$('bw-mode-choice')?.addEventListener('change',e=>chooseGameMode(e.target.value));
$('bw-brush')?.addEventListener('change',e=>{creativeBrush=Math.max(1,Math.min(4,Number(e.target.value)||1));});
for(const kind of ['fill','erase','replace'])$('bw-'+kind)?.addEventListener('click',()=>creativeEdit(kind));
$('bw-treasure')?.addEventListener('click',claimTreasure);
$('bw-boss')?.addEventListener('click',challengeBoss);
$('bw-equipment')?.addEventListener('change',e=>{if(e.target.value)craftEquipment(e.target.value);e.target.value='';});
$('bw-flight')?.addEventListener('click',()=>{if(!creative){say('Flying is available in Creative mode');return;}creativeFlight=!creativeFlight;$('bw-flight').textContent='FLY: '+(creativeFlight?'ON':'OFF');say(creativeFlight?'Flying enabled · hold JUMP to rise':'Flying disabled');});
function forageFood(){
 if(window.BlockWorld2D?.isGuest?.()){window.BlockWorld2D.requestAdventure?.('forage');return false;}
 if(creative){say('Food is only needed in Survival');return false;}
 const p=players[active],x=Math.floor(p.x/TILE);
 if(![1,4].includes(get(x,Math.floor((p.y+p.h+3)/TILE)))&&get(x,Math.floor(p.y/TILE)-1)!==5){say('Find a grassy forest to forage for berries');return false;}
 if((p.inventory[59]||0)>=12){say('Trail food pouch is full (12)');return false;}
 if((p.forageReadyAt||0)>clock){say('Let the forest recover before gathering again');return false;}
 p.forageReadyAt=clock+12;p.inventory[59]=(p.inventory[59]||0)+1;renderHotbar();queueSave();say('Gathered trail food · open inventory to eat');return true;
}
$('bw-forage')?.addEventListener('click',forageFood);
addEventListener('keydown',e=>{if(e.code==='KeyS'||e.code==='ArrowDown')flightDown=true;});
addEventListener('keyup',e=>{if(e.code==='KeyS'||e.code==='ArrowDown')flightDown=false;});
$('reset').addEventListener('click',()=>{
 if(SHARED){say('Use shared-world recovery instead');return;}
 if(window.BlockWorld2D?.connected?.()||window.BlockWorld2D?.isGuest?.()){say('Leave co-op before starting a new world');return;}
 if(!confirm('Start a new JozefWorld adventure? This permanently replaces the saved world on this device.'))return;
 try{const previous=localStorage.getItem(KEY),adventure=localStorage.getItem(advSaveKey);if(previous)localStorage.setItem(KEY+'-backup',previous);if(adventure)localStorage.setItem(advSaveKey+'-backup',adventure);window.__bw2dRealm?.backupForReset?.();}catch(_){say('Cannot reset safely: export a backup or free storage first',4000);return;}
 adventureSeed=Math.floor(Math.random()*999999)+1;constructionProject=null;settlement=null;craftOperations=[];generate();window.__bw2dRealm?.reset?.();initPlayers();creative=true;treasureClaims={};bossDefeated=false;guardian=null;active=0;selected=2;focus=null;camX=camY=0;queueSave();renderHotbar();say('Fresh new world created');
});
$('crafting').setAttribute('role','dialog');$('crafting').setAttribute('aria-modal','true');$('crafting').setAttribute('aria-hidden','true');

/* Two-device gameplay bridge: host simulates both heroes, guest renders snapshots. */
(function(){
 const API={
  remoteInput:{left:false,right:false,jump:false},
  isHost:()=>false,isGuest:()=>false,connected:()=>false,
  onBlockChanged:null,onDurableChange:null,onFrame:null,requestAction:null,
  setRenderQuality:level=>{if(!['cinematic','balanced'].includes(level)||level===renderQuality)return;renderQuality=level;resize();},
  renderMetrics:()=>({frames:renderedFrames.slice(),dpr,quality:renderQuality}),
  resetRenderMetrics:()=>{renderedFrames=[];},
  getWorld:()=>({
   w:W,h:H,world:world.map(r=>r.slice()),surface:surface.slice(),
   players:players.map(p=>({x:p.x,y:p.y,vx:p.vx,vy:p.vy,facing:p.facing,ground:p.ground,health:p.health,hunger:p.hunger,weapon:p.weapon,armor:p.armor,action:p.action,actionT:p.actionT||0,inventory:{...p.inventory}})),
   creative,settlement:settlement?structuredClone(settlement):null,craftOperations:structuredClone(craftOperations),realmArchive:window.__bw2dRealm?.exportArchive(),constructionProject:constructionProject?{...constructionProject}:null,treasureClaims:{...treasureClaims},bossDefeated,adventureSeed,realmIndex:window.__bw2dRealm?.get()??0,questStage,goals:{...goals},
   friends:friends.map(c=>({...c})),guardian:guardian?{...guardian}:null,bossDefeated,nightClock,weatherType,
   achievements:achievements.slice(),explored:{...explored},portalUnlocked
  }),
  startConstruction:(id,player=active)=>{if(API.isGuest()||![0,1].includes(player)||!window.JWConstruction||!['cabin','bridge','tower'].includes(id))return false;
   const previous=API.getConstruction();
   if(API.isHost()&&player!==localRoleIndex()&&previous&&(!previous.complete||(previous.project.id==='cabin'&&!settlement)))return false;
   const next=window.JWConstruction.start(id,{world,surface,playerX:players[player].x,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0});if(!next)return false;constructionProject=next;queueSave();return true;},
  planStadium:(player=active)=>{if(API.isGuest()||creative||![0,1].includes(player))return false;const next=window.JWSettlement.planStadium(settlement,window.JWConstruction,{world,surface,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0},players[player]);if(!next)return false;settlement=next;queueSave();return true;},
  footballAction:(player,kind,sequence,round,choice)=>{if(!SHARED||API.isGuest()||!API.isHost()||creative||![0,1].includes(player))return false;
   const S=window.JWSettlement,scene={world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0};
   if(!players.every(p=>{const t=S.stadiumStatus(settlement,window.JWConstruction,scene,p);return t?.complete&&t.near;}))return false;
   const next=kind==='start'?S.startFootball(settlement,sequence):kind==='choice'?S.footballChoice(settlement,player,sequence,round,choice):null;if(!next)return false;settlement=next;queueSave();return true;},
  getFootball:()=>{const S=window.JWSettlement,scene={world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0},f=settlement?.football;
   return {ready:!creative&&API.connected()&&players.every(p=>{const t=S.stadiumStatus(settlement,window.JWConstruction,scene,p);return t?.complete&&t.near;}),sequence:f?.sequence??0,round:f?.rounds.length??0,score:S.footballScore(f?.rounds??[]),chosen:f?.pending.map(x=>x!==null)??[false,false],last:f?.rounds.at(-1)?.slice()??null,trophy:!!f?.first};},
  getStadium:()=>window.JWSettlement.stadiumStatus(settlement,window.JWConstruction,{world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0},players[localRoleIndex()]),
  getConstruction:()=>window.JWConstruction?.assess(constructionProject,{world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0})||null,
  foundSettlement:(player=active)=>{if(API.isGuest()||![0,1].includes(player)||settlement)return false;const next=window.JWSettlement?.found(API.getConstruction(),W,H);if(!next)return false;
   if(!window.JWSettlement.available(next,window.JWConstruction,{world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0},players[player]))return false;
   settlement=next;queueSave();return true;},
  getSettlement:()=>{if(!settlement)return null;const scene={world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0};return {...structuredClone(settlement),available:window.JWSettlement.available(settlement,window.JWConstruction,scene,players[localRoleIndex()]),workshop:window.JWSettlement.workshop(settlement,window.JWConstruction,scene),furnace:window.JWSettlement.furnace(settlement,window.JWConstruction,scene),garden:!!window.JWSettlement.gardenRoute(settlement,window.JWConstruction,scene)};},
  depotTransfer:(player,item,direction,quantity=1)=>{if(API.isGuest()||![0,1].includes(player)||creative||!window.JWSettlement?.available(settlement,window.JWConstruction,{world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0},players[player]))return false;
   const change=window.JWSettlement.transfer({settlement,inventory:players[player].inventory,item,direction,quantity});if(!change)return false;
   const op=window.JWBasicCraft?.makeDepot({id:globalThis.crypto?.randomUUID?.(),player,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0,creative,settlement,inventory:players[player].inventory,item,direction,quantity});
   settlement=change.settlement;players[player].inventory=change.inventory;
   if(op){craftOperations.push(op);if(craftOperations.length>window.JWBasicCraft.MAX)craftOperations.shift();}
   queueSave();renderHotbar();return true;},
  beginLoggerMark:()=>{const l=settlement?.economy?.logger;if(creative||!l||!l.enabled||l.target||l.cargo)return false;loggerMarkMode=true;say('Tap a reachable wood block to assign Finn',6000);return true;},
  markLogger:(player,target)=>{if(API.isGuest()||creative||![0,1].includes(player)||!settlement)return false;const next=window.JWSettlement.markLogger(settlement,window.JWConstruction,{world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0,project:constructionProject},target,players[player]);if(!next)return false;settlement=next;queueSave();return true;},
  campWork:(player,kind,batches=1)=>{if(API.isGuest()||creative||![0,1].includes(player)||!settlement)return false;const scene={world,seed:adventureSeed,realm:window.__bw2dRealm?.get()??0};if(!window.JWSettlement.available(settlement,window.JWConstruction,scene,players[player])||(!['auto-off','cancel','garden-on','garden-off','recruit-gardener','recruit-logger','logger-on','logger-off'].includes(kind)&&!window.JWSettlement.workshop(settlement,window.JWConstruction,scene)))return false;
   if(['upgrade','charcoal'].includes(kind)&&!window.JWSettlement.furnace(settlement,window.JWConstruction,scene))return false;
   const S=window.JWSettlement;let next=kind==='recruit-logger'?S.recruitLogger(settlement,window.JWConstruction,scene):kind==='logger-on'?S.setLogger(settlement,true):kind==='logger-off'?S.setLogger(settlement,false):kind==='recruit-gardener'?S.recruitGardener(settlement,window.JWConstruction,scene):kind==='garden-on'?S.setGarden(settlement,true):kind==='garden-off'?S.setGarden(settlement,false):kind==='auto-on'?S.setAuto(settlement,true):kind==='auto-off'?S.setAuto(settlement,false):kind==='upgrade'?S.upgrade(settlement):kind==='recruit'?S.recruit(settlement):kind==='cancel'?S.cancel(settlement):S.commission(settlement,kind,batches);if(kind==='cancel'&&next?.economy.auto)next=S.setAuto(next,false);if(!next)return false;settlement=next;campSeconds=0;gardenSeconds=0;queueSave();return true;},
  setMode:next=>chooseGameMode(next),
  getState:()=>({
   players:players.map(p=>({x:p.x,y:p.y,vx:p.vx,vy:p.vy,facing:p.facing,ground:p.ground,health:p.health,hunger:p.hunger,weapon:p.weapon,armor:p.armor,action:p.action,actionT:p.actionT||0,inventory:{...p.inventory}})),
   creative,settlement:settlement?structuredClone(settlement):null,adventureSeed,constructionProject:constructionProject?{...constructionProject}:null,realmIndex:window.__bw2dRealm?.get()??0,questStage,goals:{...goals},portalUnlocked,
   friends:friends.map(c=>({...c})),nightClock,weatherType
  }),
  useWorld:s=>{
   if(!s||s.w!==W||s.h!==H||!Array.isArray(s.world)||s.world.length!==H||!s.world.every(row=>Array.isArray(row)&&row.length===W&&row.every(n=>Number.isInteger(n)&&n>=0&&n<=62))||!Array.isArray(s.surface)||s.surface.length!==W||!s.surface.every(y=>Number.isInteger(y)&&y>=0&&y<H)||!Array.isArray(s.players)||s.players.length!==2||!s.players.every(p=>p&&Number.isFinite(p.x)&&p.x>=0&&p.x<W*TILE&&Number.isFinite(p.y)&&p.y>=0&&p.y<H*TILE&&p.inventory&&typeof p.inventory==='object'&&!Array.isArray(p.inventory)))return false;
   const ops=window.JWBasicCraft?.normalize(s.craftOperations);if(ops===null)return false;
   const camp=window.JWSettlement?.normalize(s.settlement,W,H);if(camp===false)return false;
   if(window.__bw2dRealm?.acceptArchive(s.realmArchive,s.realmIndex)===false)return false;
   settlement=camp||null;campSeconds=0;gardenSeconds=0;loggerSeconds=0;residentVisualKey='';residentVisualRoute=null;gardenVisualKey='';gardenVisualRoute=null;craftOperations=ops||[];changedBlocks=[];world=s.world.map(r=>r.slice());surface=s.surface.slice();constructionProject=window.JWConstruction?.normalize(s.constructionProject,W,H)||null;
   players.forEach((p,i)=>{
    const q=s.players[i];if(!q)return;
    for(const k of ['x','y','vx','vy','facing','health','hunger','weapon','armor','actionT'])if(Number.isFinite(q[k]))p[k]=q[k];
    if(['mine','attack','idle'].includes(q.action))p.action=q.action;
    p.ground=!!q.ground;p.inventory={...q.inventory};
   });
   active=localStorage.getItem('jw2d-family-role-v4')==='Jozef'?1:0;creative=!!s.creative;treasureClaims=s.treasureClaims&&typeof s.treasureClaims==='object'?{...s.treasureClaims}:{};bossDefeated=!!s.bossDefeated;guardian=s.guardian&&Number.isFinite(s.guardian.hp)?{...s.guardian}:null;creativeFlight=false;adventureSeed=s.adventureSeed;
   window.__bw2dRealm?.setGuest(s.realmIndex);questStage=s.questStage;goals={...s.goals};
   achievements=Array.isArray(s.achievements)?s.achievements.slice():[];
   explored={...s.explored};portalUnlocked=!!s.portalUnlocked;
   if(Array.isArray(s.friends)&&s.friends.length<=40)friends=s.friends.map(c=>({...c}));
   if('guardian' in s)guardian=s.guardian&&Number.isFinite(s.guardian.hp)?{...s.guardian}:null;
   if(typeof s.bossDefeated==='boolean')bossDefeated=s.bossDefeated;
   if(Number.isFinite(s.nightClock))nightClock=s.nightClock;
   if(['clear','rain','snow'].includes(s.weatherType))weatherType=s.weatherType;
   teamFollow=false;focus=null;dirty=false;renderHotbar();questHud();return true;
  },
  useState:s=>{
   if(!s||!Array.isArray(s.players)||s.players.length!==2)return;
   const oldInventory=JSON.stringify(players[localRoleIndex()].inventory),oldCreative=creative;
   players.forEach((p,i)=>{
    const q=s.players[i];if(!q)return;
    for(const k of ['x','y','vx','vy','facing','health','hunger','weapon','armor','actionT'])if(Number.isFinite(q[k]))p[k]=q[k];
    if(['mine','attack','idle'].includes(q.action))p.action=q.action;
    p.ground=!!q.ground;
    if(q.inventory&&typeof q.inventory==='object')p.inventory={...q.inventory};
   });
   if(typeof s.creative==='boolean')creative=s.creative;
   if('constructionProject' in s)constructionProject=window.JWConstruction?.normalize(s.constructionProject,W,H)||null;
   if('settlement' in s){const camp=window.JWSettlement?.normalize(s.settlement,W,H);if(camp!==false)settlement=camp||null;}
   if(Number.isInteger(s.adventureSeed))adventureSeed=s.adventureSeed;
   if(Array.isArray(s.friends)&&s.friends.length<=40)friends=s.friends.map(c=>({...c}));
   if(Number.isFinite(s.nightClock))nightClock=s.nightClock;
   if(['clear','rain','snow'].includes(s.weatherType))weatherType=s.weatherType;
   if(Number.isInteger(s.questStage))questStage=s.questStage;
   if(s.goals&&typeof s.goals==='object')goals={...s.goals};
   portalUnlocked=!!s.portalUnlocked;
   if(oldInventory!==JSON.stringify(players[localRoleIndex()].inventory)||oldCreative!==creative){renderHotbar();if(craftingOpen)renderCrafting();}
   questHud();
  },
  useEdit:(x,y,id)=>{if(Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<W&&y>=0&&y<H&&get(x,y)!==14&&Number.isInteger(id)&&id>=0&&id<=62)world[y][x]=id;},
  role:id=>{active=id===1?1:0;focus=null;touch.left=touch.right=touch.jump=false;down.clear();renderHotbar();questHud();},
  action:(id,kind,a,tile)=>{
   if(!Number.isInteger(id)||id<0||id>1||!['mine','place'].includes(kind)||!a||!Number.isInteger(a.x)||!Number.isInteger(a.y))return false;
   const previous=active,previousFocus=focus,oldSelected=selected;
   active=id;focus={x:a.x,y:a.y};
   if(!reachable(a.x,a.y)){active=previous;focus=previousFocus;return false;}
   let result=false;
   try{if(kind==='place'){if(!blockable.includes(tile))return false;selected=tile;result=place()===true;}else result=mine()===true;}
   finally{active=previous;focus=previousFocus;selected=oldSelected;}
   return result;
  },
  setStick:value=>{touch.left=value<-.22;touch.right=value>.22;},
  adventure:(id,kind,value)=>{
   if(API.isGuest()||![0,1].includes(id)||!['forage','treasure','guardian','equipment'].includes(kind))return false;
   const previous=active;active=id;
   try{return (kind==='forage'?forageFood():kind==='treasure'?claimTreasure():kind==='guardian'?challengeBoss():craftEquipment(value))===true;}
   finally{active=previous;renderHotbar();}
  },
  attack:id=>{
   if(id!==0&&id!==1)return false;
   const previous=active;active=id;
   const hit=attackEnemy();active=previous;return hit;
  },
  input:()=>({
   left:touch.left||down.has('ArrowLeft')||down.has('KeyA'),
   right:touch.right||down.has('ArrowRight')||down.has('KeyD'),
   jump:touch.jump||down.has('ArrowUp')||down.has('KeyW')
  }),
  aim:()=>aim(),selected:()=>selected,
  setStatus:message=>{say(message,2500);renderHotbar();},
  craftFor:(playerId,recipeId)=>craftTransaction(playerId,recipeId).ok,
  giveTo:(from,id)=>{
   if(![0,1].includes(from)||!Number.isInteger(id)||id<1||id>62)return false;
   const a=players[from],b=players[1-from];
   if(Math.hypot(a.x-b.x,a.y-b.y)>TILE*4.5||(a.inventory[id]||0)<1)return false;
   a.inventory[id]--;b.inventory[id]=(b.inventory[id]||0)+1;
   queueSave();renderHotbar();return true;
  },
  regroup:(owner)=>{
   if(![0,1].includes(owner))return false;
   const dest=players[1-owner],p=players[owner];
   if(Math.hypot(p.x-dest.x,p.y-dest.y)<TILE*5)return false;
   const base=Math.floor(dest.x/TILE),side=dest.facing===1?1:-1;
   for(let step=2;step<=9;step++){
    const x=base+side*step;if(x<=0||x>=W-1)continue;
    const y=surface[x]*TILE-p.h-1,px=x*TILE;
    if(!collision(p,px,y)&&get(x,surface[x]-1)===0){
     p.x=px;p.y=y;p.vx=p.vy=0;p.ground=false;queueSave();return true;
    }
   }
   return false;
  },
  localCraft:()=>({open:craftingOpen,index:recipeIndex}),
  saveHost:()=>{dirty=true;save();}
 };
 const normalMine=mine,normalPlace=place,normalSave=save,normalCraft=craftItem;
 craftItem=function(){
  if(API.isGuest()){API.requestCraft?.(recipeIndex);say('Crafting in the shared world…',1000);return;}
  return normalCraft();
 };
 window.craftItem=()=>craftItem();
 const normalAttack=attackEnemy;
 attackEnemy=function(){if(API.isGuest()){API.requestAttack?.();return false;}return normalAttack();};
 mine=function(){if(API.isGuest()){API.requestAction?.('mine',aim(),selected);return;}return normalMine();};
 place=function(){if(API.isGuest()){API.requestAction?.('place',aim(),selected);return;}return normalPlace();};
 save=function(){if(SHARED){dirty=false;return;}if(API.isGuest())return;return normalSave();};
 window.BlockWorld2D=API;
})();

$('jw-enter-sports')?.addEventListener('click',enterSportsEntrance);addEventListener('keydown',e=>{if(e.code==='KeyE'&&!e.repeat&&nearbySportsEntrance()){e.preventDefault();enterSportsEntrance();}});
generate();initPlayers();const restored=SHARED?false:readSave();renderHotbar();say(restored?'Welcome back to your saved world!':'Daddy & Jozef: explore, mine and build!',3600);
scheduleFrame();
})();

