// The private link's single-use enrollment secret exists only in memory.
import {createSecureBrowserGame} from './secure-browser-game.mjs';
import {mountJourney} from './shared-world-journey.mjs';
const $=id=>document.getElementById(id),gate=$('jw-shared-gate'),message=$('jw-shared-gate-status'),retry=$('jw-shared-retry');
let invitation=window.JWConsumeInvitation?.()??null,instance=null,starting=false;
let stage='bootstrap',confirmedProgress=null,journey=null;
// Display server-confirmed family trophies, with no local-storage reward fallback.
const ledger=document.createElement('section');
ledger.id='jw-family-progress';ledger.setAttribute('aria-label','Our shared achievements');
const title=document.createElement('h3');title.textContent='Our shared achievements';
const totals=document.createElement('p');totals.setAttribute('role','status');totals.textContent='Checking saved achievements…';
const list=document.createElement('ul');list.style.paddingLeft='18px';
ledger.append(title,totals,list);$('bw-cloud-panel').append(ledger);
function showProgress(progress){
 confirmedProgress=progress;journey?.refresh();
 list.replaceChildren();
 if(!progress){totals.textContent='Shared achievements temporarily unavailable';return;}
 totals.textContent=progress.stars+' stars · '+progress.xp+' shared XP';
 for(const reward of Object.values(progress.completed)){
  if(!reward||typeof reward.kind!=='string')continue;
  const li=document.createElement('li');li.textContent=reward.kind;list.append(li);
 }
 if(!list.children.length){const li=document.createElement('li');li.textContent='Build your first completed cabin, bridge or tower.';list.append(li);}
}
// Non-secret diagnostics only. The token was captured in the first head script.
gate.dataset.invitation=invitation?'present':'absent';
if(invitation!==null&&!/^[a-f0-9]{64}$/.test(invitation))invitation=null;
const explain=state=>{
 const active=state.mode==='host'||state.mode==='guest';
 gate.hidden=active;message.textContent=state.player?state.player+' · '+(state.detail||state.mode):state.detail||'Connecting private world';
 $('bw-cloud-status').textContent=state.player?state.player+' · '+state.mode+(state.detail?' · '+state.detail:''):state.detail;
 if(!active)confirmedProgress=null;
 journey?.refresh();
};
document.addEventListener('keydown',event=>{if(!gate.hidden&&!gate.contains(event.target)){event.stopImmediatePropagation();event.preventDefault();}},true);
async function enter(){
 if(starting)return;starting=true;retry.disabled=true;
 try{
  if(!instance){stage='assets';
   if(!window.BlockWorld2D||!window.BlockWorldCoop||!window.supabase?.createClient)throw Error('Game assets unavailable; refresh this page');
   const config=window.JW_FAMILY_CLOUD;if(!config)throw Error('Shared world configuration unavailable');
   stage='client';instance=createSecureBrowserGame({createClient:window.supabase.createClient,url:config.url,publishableKey:config.publishableKey,game:window.BlockWorld2D,coop:window.BlockWorldCoop,storage:localStorage,namespace:'jw-shared-production-v2',recoveryRoot:$('bw-cloud-panel'),setPlayer:player=>localStorage.setItem('jw2d-family-role-v4',player),installRelay:relay=>{window.BlockWorldRelay=relay;},onStatus:explain,onProgress:showProgress});
   window.JWSharedGame=instance;
   journey=mountJourney({root:$('jw-journey'),game:window.BlockWorld2D,session:()=>instance.session.status(),progress:()=>confirmedProgress,connected:()=>{const d=window.BlockWorldConnectionDiagnostics?.();return !!(d?.channelOpen&&d?.ready);},nextGoal:(camp,options)=>window.JWSettlement?.nextGoal(camp,options),openFootball:()=>window.JWOpenFootball?.()});
  }
  stage='enrollment';const status=instance.session.status();
  if(status.player){await instance.session.tick();instance.startLifecycle();}
  else{await instance.start({invitation});invitation=null;}
 }catch(error){gate.hidden=false;gate.dataset.failureStage=stage;gate.dataset.failureCode=String(error.code||error.name||'UNKNOWN').slice(0,40);console.warn('Shared-world initialization failed',stage,String(error.code||error.name||'UNKNOWN').slice(0,40),String(error.message||'').replace(/[a-f0-9]{64}/gi,'[redacted]').slice(0,160));message.textContent=error.code==='42501'||error.message==='Private invitation required'||error.message==='Device enrollment required'?'Open your own private invitation link to enroll this device.': 'Unable to connect to the private world. Retry when your connection is available.';}
 finally{starting=false;retry.disabled=false;}
}
// Explicit travel must save and hand off before leaving. No private credentials in destinations.
let travelling=false;
document.addEventListener('click',async event=>{
 const link=event.target.closest?.('a[href]');if(!link||!instance?.session.status().player)return;
 const destination=new URL(link.href,location.href);
 if(destination.origin!==location.origin||destination.pathname===location.pathname)return;
 event.preventDefault();if(travelling)return;
 travelling=true;const travel=$('jw-travel-status');
 const say=text=>{travel.textContent=text;$('bw-cloud-status').textContent=text;$('jw-journey-travel').textContent=text;};
 try{
  say('Saving your world before leaving…');await instance.stop();
  if(instance.session.status().mode!=='stopped')throw Error('World not safely closed');
  location.assign(destination.href);
 }catch(error){say('Your adventure has not been left. Reconnect or resolve saved progress, then try again.');gate.hidden=false;message.textContent=travel.textContent;}
 finally{travelling=false;}
},true);
window.JWSharedSave=()=>instance?.session.tick();
retry.addEventListener('click',enter);enter();
