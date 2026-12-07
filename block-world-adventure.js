/* Read-only shared adventure journal. Uses authoritative game state; never writes guest saves. */
(()=>{
'use strict';
const $=id=>document.getElementById(id),g=window.BlockWorld2D;
if(!g||!$('bw-adventure'))return;
const missions=[
 'Gather wood to prepare your first camp.',
 'Build a shelter together before exploring farther.',
 'Explore the world and discover new places.',
 'Search deeper for rare materials and diamonds.',
 'Unlock the portal and visit another realm.',
 'Adventure complete! Keep building your shared home.'
];
const goalNames={wood:'Wood gathered',build:'Blocks built',explore:'Exploration',diamond:'Diamonds',portal:'Portals'};
function update(){
 const panel=$('bw-adventure');if(!panel.open)return;
 const s=g.getState?.();if(!s)return;
 const stage=Math.min(5,Math.max(0,Number(s.questStage)||0));
 $('bw-adventure-mission').textContent=missions[stage];
 $('bw-adventure-progress').value=stage;
 const coop=window.BlockWorldConnectionDiagnostics?.();
 $('bw-adventure-team').textContent=coop?.channelOpen&&coop?.ready?'Dad and Jozef are playing together':coop?.role==='host'?'Playing solo · the other player can join anytime':coop?.role==='guest'?'Joining the ongoing shared world':'Playing solo · the shared world is always available';
 const goals=Object.entries(s.goals||{}).filter(([key,value])=>key in goalNames&&Number.isFinite(value));
 $('bw-adventure-goals').textContent=goals.map(([key,value])=>goalNames[key]+': '+Math.max(0,Math.floor(value))).join(' · ');
 $('bw-adventure-regroup').disabled=!(coop?.channelOpen&&coop?.ready);
 const health=(s.players||[]).map((p,i)=>(i?'Jozef':'Dad')+': '+Math.max(0,Math.round(p.health||0))+' HP');
 const team=$('bw-adventure-health');if(team)team.textContent=health.join(' · ');
}
$('bw-adventure').addEventListener('toggle',update);
$('bw-adventure-regroup').addEventListener('click',()=>{
 const s=g.getState?.(),c=window.BlockWorldCoop;
 if(!s||!c?.connected?.()){g.setStatus?.('Connect both players before regrouping.');return;}
 const who=localStorage.getItem('jw2d-family-role-v4')==='Jozef'?1:0;
 const success=g.regroup?.(who);
 g.setStatus?.(success?'Regrouped with your teammate.':'Move farther apart before regrouping.');
});

const secure=window.JWSharedEntrypoint===true;
const backupKey=secure?'jw-shared-v2-unused-backups':'jozefs-block-shared-backups-v1';
let backupTimer=0;
const isGuest=()=>window.BlockWorldCoop?.role?.()==='guest';
const hostCanSave=()=>!isGuest();
const notifyBackup=t=>{const e=$('bw-backup-status');if(e)e.textContent=t;};
function backups(){try{const b=JSON.parse(localStorage.getItem(backupKey)||'[]');return Array.isArray(b)?b:[]}catch(_){return []}}
function snapshot(){const world=g.getWorld?.();if(!world||!Number.isInteger(world.w)||!Number.isInteger(world.h)||!['180x72','280x110'].includes(world.w+'x'+world.h)||!Array.isArray(world.world)||world.world.length!==world.h)return null;return {format:'JozefBlockSharedBackup',version:1,createdAt:new Date().toISOString(),world};}
function backup(){if(!hostCanSave()){notifyBackup('Backups are available on the active world device.');return false;}const b=snapshot();if(!b)return false;try{const history=backups();history.unshift(b);localStorage.setItem(backupKey,JSON.stringify(history.slice(0,3)));g.saveHost?.();notifyBackup('Saved '+new Date(b.createdAt).toLocaleString()+' · '+Math.min(history.length,3)+' restore points on this device');return true;}catch(_){notifyBackup('Storage is full. Export a backup file instead.');return false;}}
function exportBackup(){const b=snapshot();if(!b)return;const blob=new Blob([JSON.stringify(b)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='dad-jozef-shared-world-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('bw-backup-now').onclick=backup;
$('bw-backup-export').onclick=exportBackup;
$('bw-backup-import').onclick=()=>{if(isGuest()){notifyBackup('Restore is available while playing solo.');return;}$('bw-backup-import-file').click();};
$('bw-backup-import-file').onchange=async e=>{const file=e.target.files?.[0];if(!file||file.size>2500000)return notifyBackup('Invalid or oversized backup file.');try{const b=JSON.parse(await file.text()),w=b.world;if(b.format!=='JozefBlockSharedBackup'||b.version!==1||!Number.isInteger(w?.w)||!Number.isInteger(w?.h)||!['180x72','280x110'].includes(w.w+'x'+w.h)||!Array.isArray(w.world)||w.world.length!==w.h||!w.world.every(row=>Array.isArray(row)&&row.length===w.w&&row.every(v=>Number.isInteger(v)&&v>=0&&v<=62))||!Array.isArray(w.surface)||w.surface.length!==w.w||!w.surface.every(Number.isFinite)||!Array.isArray(w.players)||w.players.length!==2||!w.players.every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.health)&&p.inventory&&typeof p.inventory==='object')||!Number.isInteger(w.questStage)||w.questStage<0||w.questStage>5||!Number.isInteger(w.realmIndex)||w.realmIndex<0||w.realmIndex>3||!w.goals||typeof w.goals!=='object')throw Error('Invalid world data');if(window.BlockWorldCoop?.connected?.())throw Error('Disconnect the other player before restoring');if(!confirm('Replace the current world with this backup?'))return;if(!backup())throw Error('Could not preserve current world');if(!g.useWorld(w))throw Error('Restore rejected');g.saveHost?.();notifyBackup('Backup restored. The other player can join anytime.');}catch(_){notifyBackup('Backup could not be restored. Disconnect multiplayer and verify the backup file.');}finally{e.target.value='';}};
const materialNames={3:'Stone',4:'Wood',7:'Planks',8:'Cobblestone',12:'Glass',48:'Ladder'};
function refreshChallenge(){
 const e=$('bw-build-progress');if(!e)return;
 const status=g.getConstruction?.();if(!status){e.textContent='Choose a blueprint to begin.';return;}
 if(status.away){e.textContent=status.title+' · Return to the original realm to continue.';return;}
 const needs=Object.entries(status.remaining).map(([id,n])=>n+' '+(materialNames[id]||id)).join(', ');
 e.textContent=status.title+' · '+status.matched+'/'+status.total+' blocks · site X '+status.project.x+(status.complete?' · STRUCTURE COMPLETE!':' · Remaining: '+needs+(status.blocked?' · Clear '+status.blocked+' wrong blocks':'')+' · Follow the turquoise outlines.');
 if(status.complete&&hostCanSave()&&!secure){
  const awarded=window.JWUniverse?.award?.('block:build:'+status.project.id,'Cooperative build · '+status.title,5);
  if(awarded){g.saveHost?.();g.setStatus?.('TEAM BUILD COMPLETE · +50 WORLD XP');}
 }
}
$('bw-build-start').onclick=()=>{
 const id=$('bw-build-blueprint').value;
 if(isGuest()){g.requestConstruction?.('start',id);g.setStatus?.('Requesting a shared construction site…');return;}
 if(!g.startConstruction?.(id)){g.setStatus?.('Find an open, level area near your character.');return;}
 g.saveHost?.();refreshChallenge();g.setStatus?.('Construction site marked · follow the turquoise block outlines.');
};
setInterval(()=>{if(!document.hidden){refreshChallenge();if(!secure&&hostCanSave()&&Date.now()-backupTimer>300000){backupTimer=Date.now();backup();}}},12000);

function refreshStadium(){
 const e=$('bw-stadium-status');if(!e)return;const s=g.getStadium?.(),camp=g.getSettlement?.();
 const needs=s?Object.entries(s.remaining).map(([id,n])=>n+' '+(materialNames[id]||id)).join(', '):'';
 const msg=!s?(camp?.economy?.tier===2?'Find a flat, clear area away from the cabin and mark your football ground.':'Establish Forest Village to unlock football construction.'):s.away?'Return to the original stadium realm.':s.complete?'Football ground complete · '+(s.near?'you are at the pitch.':'walk to site X '+s.project.x+'.'):s.matched+'/'+s.total+' blocks at X '+s.project.x+' · remaining: '+needs;
 if(e.textContent!==msg)e.textContent=msg;
}
$('bw-stadium-plan')?.addEventListener('click',()=>{if(isGuest())g.requestConstruction?.('stadium');else g.setStatus?.(g.planStadium?.()?'Football ground marked · follow turquoise outlines.':'Need Forest Village, Survival and a clear site away from camp.');refreshStadium();});
// The shared pitch uses the already-authorized co-op session, not a separate sports room.
const footballPanel=$('bw-football-panel'),footballLanes=['Left','Centre','Right'];
function refreshFootball(){
 if(!footballPanel||footballPanel.hidden)return;
 const m=g.getFootball?.();if(!m)return;const me=localStorage.getItem('jw2d-family-role-v4')==='Jozef'?1:0,active=m.sequence>0&&m.round<10,shoot=m.round%2===me;
 $('bw-football-score').textContent='Daddy '+m.score[0]+' — '+m.score[1]+' Jozef';
 const last=m.last?(m.last[0]===m.last[1]?'Last shot saved! ':'Last shot scored! '):'';
 $('bw-football-message').textContent=!m.ready?'Both players must be connected and at the intact pitch.':active?last+'Penalty '+(m.round+1)+'/10 · '+(m.chosen[me]?'Waiting for partner…':shoot?'Choose where to shoot.':'Choose where to dive.'):m.sequence?last+(m.score[0]===m.score[1]?'Draw!':(m.score[0]>m.score[1]?'Daddy':'Jozef')+' wins!'):'Start your first ten-penalty match.';
 $('bw-football-trophy').textContent=m.trophy?'Village Cup earned · first match saved in shared world.':'Finish your first match together to earn the Village Cup.';
 $('bw-football-start').disabled=!m.ready||active;
 for(let i=0;i<3;i++){const b=$('bw-football-lane-'+i);b.textContent=(shoot?'Shoot ':'Dive ')+footballLanes[i];b.disabled=!m.ready||!active||m.chosen[me];}
}
function footballAction(kind,choice){const m=g.getFootball?.();if(!m?.ready)return;const me=localStorage.getItem('jw2d-family-role-v4')==='Jozef'?1:0;if(isGuest())g.requestFootball?.(kind,m.sequence,m.round,choice);else g.footballAction?.(me,kind,m.sequence,m.round,choice);refreshFootball();}
if(secure&&footballPanel){
 window.JWOpenFootball=()=>{footballPanel.hidden=false;refreshFootball();};
 $('bw-football-open')?.addEventListener('click',window.JWOpenFootball);
 $('bw-football-close')?.addEventListener('click',()=>{footballPanel.hidden=true;});
 $('bw-football-start')?.addEventListener('click',()=>footballAction('start'));
 for(let i=0;i<3;i++)$('bw-football-lane-'+i)?.addEventListener('click',()=>footballAction('choice',i));
 setInterval(refreshFootball,300);
}else if($('bw-football-open'))$('bw-football-open').hidden=true;
function refreshSettlement(){
 const status=$('bw-camp-status'),camp=g.getSettlement?.();if(!status)return;
 const objective=$('bw-camp-next'),next=window.JWSettlement?.nextGoal(camp,{creative:g.getState?.().creative,construction:g.getConstruction?.()});
 if(objective&&next){const names={...materialNames,19:'Sticks',25:'Coal',26:'Iron',59:'Trail food'};const needs=Object.entries(next.missing).map(([id,n])=>n+' '+(names[id]||id)).join(', ');const text='NEXT · '+next.title+' — '+next.detail+(needs?' Missing: '+needs+'.':'');if(objective.textContent!==text)objective.textContent=text;}
 if(!camp){status.textContent='Complete the Forest Cabin, then establish your settlement.';return;}
 const names={4:'Wood',7:'Planks',8:'Cobblestone',19:'Sticks',25:'Coal',26:'Iron',12:'Glass',59:'Trail food'};
 const supplies=Object.entries(camp.stock).filter(([,n])=>n>0).map(([id,n])=>names[id]+' ×'+n).join(' · ');
 status.textContent=(camp.economy?.tier===2?'Forest Village':'Forest Camp')+' · '+(camp.available?'Nearby':'Return to the intact cabin')+' · '+(supplies||'Depot empty')+' · Transfers in Survival only.';
 const village=$('bw-village-status');if(village)village.textContent=camp.economy?.tier===2?'Village established · charcoal production unlocked.':'Village goal: complete 3 workshop orders, place a furnace, deposit 12 planks, 8 cobblestone and 4 food. Orders: '+(camp.economy?.completed??0)+'/3.';
 const auto=$('bw-village-auto-status');if(auto)auto.textContent=camp.economy?.auto?'Automatic restocking enabled · keeps 4 input units in reserve. Clear a walkable path from Rowan to each station.':'Automatic restocking disabled · unlock Forest Village to enable.';
 const garden=$('bw-garden-status');if(garden){const m=camp.economy?.gardener;const msg=!m?'Recruit Mira: 6 planks, 2 sticks, 4 food. Place leaves beside a chest on the cabin floor with a clear path.':!m.enabled?'Mira · resting':!camp.garden?'Mira · restore the leafy plot, chest and clear path':(camp.stock[59]??0)>=8?'Mira · food depot stocked':'Mira · '+m.remaining+'s to harvest · '+m.harvested+' delivered';if(garden.textContent!==msg)garden.textContent=msg;}
 const logger=$('bw-logger-status');if(logger){const l=camp.economy?.logger,msg=!l?'Recruit Finn: 8 planks, 4 sticks, 4 food and accessible chest.':!l.enabled?'Finn · resting':l.cargo?'Finn · carrying wood to depot':l.target?'Finn · designated wood · '+l.work+' work steps left':'Finn · select a wood block outside cabin, then Mark wood. Delivered: '+l.delivered;if(logger.textContent!==msg)logger.textContent=msg;}
 const work=$('bw-camp-work-status');if(work){const e=camp.economy;work.textContent=!camp.workshop?'Place a crafting table inside or beside the intact cabin.':!e?.worker?'Recruit Rowan the carpenter: 4 planks + 3 trail food from depot.':e.order?'Rowan · '+e.order.kind+' · '+(e.order.remaining===0?'Waiting for depot space':e.order.remaining+' active seconds remaining')+' · '+(e.order.batches??1)+' batch(es) left':'Rowan · Ready for work · '+e.completed+' orders completed';}
}
$('bw-camp-found')?.addEventListener('click',()=>{if(isGuest()){g.requestConstruction?.('found');g.setStatus?.('Requesting Forest Camp…');return;}if(g.foundSettlement?.()){g.setStatus?.('FOREST CAMP ESTABLISHED');refreshSettlement();}else g.setStatus?.('Complete and approach the intact cabin before founding camp.');});
function depot(direction){
 const id=Number($('bw-camp-material').value),quantity=Number($('bw-camp-quantity')?.value??1);if(isGuest()){g.requestDepot?.(id,direction,quantity);return;}
 const player=localStorage.getItem('jw2d-family-role-v4')==='Jozef'?1:0;
 g.setStatus?.(g.depotTransfer?.(player,id,direction,quantity)?'Camp supplies updated · '+quantity:'Choose a smaller quantity or approach the intact cabin in Survival.');
 refreshSettlement();
}
$('bw-camp-deposit')?.addEventListener('click',()=>depot('deposit'));
$('bw-camp-withdraw')?.addEventListener('click',()=>depot('withdraw'));
function work(kind){const batches=['saw','sticks','charcoal'].includes(kind)?Number($('bw-camp-batches')?.value??1):1;if(isGuest()){g.requestCampWork?.(kind,batches);return;}const player=localStorage.getItem('jw2d-family-role-v4')==='Jozef'?1:0;g.setStatus?.(g.campWork?.(player,kind,batches)?'Camp workshop order accepted':'Stand near the intact camp in Survival with required supplies and a crafting table.');refreshSettlement();}
$('bw-camp-recruit')?.addEventListener('click',()=>work('recruit'));
$('bw-camp-saw')?.addEventListener('click',()=>work('saw'));
$('bw-camp-sticks')?.addEventListener('click',()=>work('sticks'));
$('bw-village-upgrade')?.addEventListener('click',()=>{if(confirm('Invest 12 planks, 8 cobblestone and 4 food to establish Forest Village?'))work('upgrade');});
$('bw-village-charcoal')?.addEventListener('click',()=>work('charcoal'));
$('bw-logger-recruit')?.addEventListener('click',()=>work('recruit-logger'));
$('bw-logger-on')?.addEventListener('click',()=>work('logger-on'));
$('bw-logger-off')?.addEventListener('click',()=>work('logger-off'));
$('bw-logger-mark')?.addEventListener('click',()=>{const t=g.loggerTarget?.();if(isGuest())g.requestLoggerMark?.(t);else {const player=localStorage.getItem('jw2d-family-role-v4')==='Jozef'?1:0;g.setStatus?.(g.markLogger?.(player,t)?'Wood marked for Finn':'Select reachable wood outside protected buildings; Finn must be idle.');}refreshSettlement();});
$('bw-garden-recruit')?.addEventListener('click',()=>work('recruit-gardener'));
$('bw-garden-on')?.addEventListener('click',()=>work('garden-on'));
$('bw-garden-off')?.addEventListener('click',()=>work('garden-off'));
$('bw-village-auto-on')?.addEventListener('click',()=>work('auto-on'));
$('bw-village-auto-off')?.addEventListener('click',()=>work('auto-off'));
$('bw-camp-cancel')?.addEventListener('click',()=>{if(confirm('Cancel the current order and return its reserved materials?'))work('cancel');});
setInterval(()=>{update();if($('bw-adventure').open){refreshChallenge();refreshSettlement();refreshStadium();}},1500);
})();