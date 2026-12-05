// Secure-only browser bootstrap. Requires an explicitly supplied service and SDK.
// No implicit legacy room fallback, no credentials in the URL or page markup.
import {createSecureWorldClient} from './secure-world-client.mjs';
import {createSecureGameSession} from './secure-game-session.mjs';
export function createSecureBrowserGame({createClient,url,publishableKey,game,coop,storage,installRelay,setPlayer,onStatus,namespace='jw-secure-v2'}){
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
 const session=createSecureGameSession({client,game,coop,setPlayer,installRelay,onStatus});
 return {client,session,db};
}
