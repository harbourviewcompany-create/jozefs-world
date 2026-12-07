// Secure-only browser bootstrap. Requires an explicitly supplied service and SDK.
// No implicit legacy room fallback, no credentials in the URL or page markup.
import {createSecureWorldClient} from './secure-world-client.mjs';
import {createSecureGameSession} from './secure-game-session.mjs';
import {mountSecureRecovery} from './secure-recovery-panel.mjs';
export function createSecureBrowserGame({createClient,url,publishableKey,game,coop,storage,installRelay,setPlayer,onStatus,onProgress,namespace='jw-secure-v2',recoveryRoot=null,intervalMs=5000}){
 if(typeof createClient!=='function'||!storage||!game||!coop)throw Error('Explicit secure browser dependencies required');
 const endpoint=new URL(url);
 const local=endpoint.protocol==='http:'&&['localhost','127.0.0.1'].includes(endpoint.hostname);
 if(!local&&endpoint.protocol!=='https:')throw Error('Secure endpoint required');
 if(endpoint.username||endpoint.password||endpoint.pathname!=='/'||endpoint.search||endpoint.hash)throw Error('Invalid service endpoint');
 if(typeof publishableKey!=='string'||!publishableKey||publishableKey.startsWith('sb_secret_'))throw Error('Public client key required');
 if(publishableKey.split('.').length===3){let role;try{role=JSON.parse(atob(publishableKey.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role;}catch{throw Error('Invalid public client key');}if(role!=='anon')throw Error('Only anonymous public keys are allowed');}
 else if(!publishableKey.startsWith('sb_publishable_'))throw Error('Public client key required');
 const db=createClient(endpoint.origin,publishableKey,{auth:{storage,storageKey:namespace+':auth:'+endpoint.origin,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 const client=createSecureWorldClient({db,storage,namespace});
 const session=createSecureGameSession({client,game,coop,setPlayer,installRelay,onStatus,onProgress});
 const recovery=recoveryRoot?mountSecureRecovery({root:recoveryRoot,client,session}):null;
 let timer=null,inFlight=null,active=false;
 const run=()=>{if(!active||inFlight)return inFlight;inFlight=session.tick({background:true}).catch(()=>{}).finally(()=>{inFlight=null;});return inFlight;};
 const wake=()=>{if(!document.hidden)run();};
 const checkpoint=()=>session.checkpoint();
 function startLifecycle(){if(active)return;active=true;timer=setInterval(run,Math.max(1000,Math.min(10000,Number(intervalMs)||5000)));document.addEventListener('visibilitychange',wake);window.addEventListener('online',wake);window.addEventListener('pagehide',checkpoint);}
 async function stopLifecycle(){active=false;clearInterval(timer);timer=null;document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake);window.removeEventListener('pagehide',checkpoint);if(inFlight)await inFlight;}
 async function start(options){const result=await session.start(options);startLifecycle();return result;}
 async function stop(){await stopLifecycle();try{await session.stop();}catch(error){startLifecycle();throw error;}}
 return {client,session,db,recovery,start,stop,startLifecycle,stopLifecycle};
}
