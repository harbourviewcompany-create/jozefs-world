// Presentation only: the secure engine and server ledger remain authoritative.
const activeModes=new Set(['host','guest']);
export function journeyModel({status,world,camp,construction,stadium,football,progress,connected,next}={}){
 const active=activeModes.has(status?.mode);
 const player=active&&['Daddy','Jozef'].includes(status.player)?status.player:null;
 const ledger=progress&&Number.isSafeInteger(progress.xp)&&progress.xp>=0&&Number.isSafeInteger(progress.stars)&&progress.stars>=0&&progress.completed&&typeof progress.completed==='object'?progress:null;
 if(!player)return {active:false,team:'Private world not ready',mission:'Reconnect to continue',settlement:'Unavailable',pitch:'Unavailable',objective:'Reconnect to your saved world',canPlay:false,rewards:'Shared rewards unavailable'};
 const stage=Number.isInteger(world?.questStage)&&world.questStage>=0&&world.questStage<=5?world.questStage:null;
 const mission=stage===null?'Adventure progress unavailable':stage===5?'Adventure complete':'Adventure chapter '+(stage+1)+' of 5';
 const settlement=!camp?'Forest Camp not established':camp.economy?.tier===2?'Forest Village established':'Forest Camp established';
 const pitch=!stadium?'Football ground not built':stadium.away?'Return to stadium realm':!stadium.complete?'Football ground under construction':!stadium.near?'Walk to your football ground':'Football ground nearby';
 const canPlay=!!(stadium?.complete&&stadium.near&&!stadium.away&&football?.ready&&connected);
 const objective=canPlay?'Play the Village Cup together':stadium?.complete?pitch:camp?.economy?.tier===2&&next?.id==='village'?'Mark and build your football ground':next?.title||(construction?.complete?'Continue your settlement':'Build your first cabin');
 return {active:true,team:player+' · '+(connected?'Both players connected':status.mode==='host'?'Playing solo; partner can join':'Waiting for partner connection'),mission,settlement,pitch,objective,canPlay,rewards:ledger?ledger.xp+' shared XP · '+ledger.stars+' stars (server confirmed)':'Shared rewards unavailable'};
}
export function mountJourney({root,game,session,progress,connected,nextGoal,openFootball,doc=document}){
 const by=id=>doc.getElementById(id);
 const set=(id,value)=>{const el=by(id);if(el&&el.textContent!==value)el.textContent=value;};
 function refresh(){
  if(!root.open||doc.hidden||root.closest('[hidden]'))return;
  const status=session();
  const active=activeModes.has(status?.mode);
  const world=active?game.getState?.():null;
  const camp=active?game.getSettlement?.():null,construction=active?game.getConstruction?.():null;
  const model=journeyModel({status,world,camp,construction,stadium:active?game.getStadium?.():null,football:active?game.getFootball?.():null,progress:progress(),connected:active&&connected(),next:active?nextGoal(camp,{creative:world?.creative,construction}):null});
  for(const key of ['team','mission','settlement','pitch','objective','rewards'])set('jw-journey-'+key,model[key]);
  by('jw-journey-play').disabled=!model.canPlay;
 }
 root.addEventListener('toggle',refresh);
 by('jw-journey-play').addEventListener('click',()=>{refresh();if(!by('jw-journey-play').disabled)openFootball();});
 by('jw-journey-journal').addEventListener('click',()=>{const journal=by('bw-adventure');journal.open=true;root.open=false;journal.scrollIntoView({block:'start'});});
 let timer=null;
 const start=()=>{if(timer===null)timer=setInterval(refresh,1500);refresh();};
 const stop=()=>{if(timer!==null)clearInterval(timer);timer=null;};
 window.addEventListener('pagehide',stop);
 window.addEventListener('pageshow',start);
 start();
 return {refresh};
}
