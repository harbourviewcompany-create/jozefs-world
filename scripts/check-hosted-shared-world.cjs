// Read-only hosted release preflight. No signups, data access or writes.
const fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../family-cloud-config.js'),'utf8');
const endpoint=source.match(/url:'(https:\/\/[a-z0-9]+\.supabase\.co)'/)?.[1];
const key=source.match(/publishableKey:'(sb_publishable_[a-zA-Z0-9_-]+)'/)?.[1];
if(!endpoint||!key)throw Error('Expected a browser-safe hosted project configuration');
async function main(){
 const headers={apikey:key,'Content-Type':'application/json'};
 const result=await fetch(endpoint+'/auth/v1/settings',{headers,signal:AbortSignal.timeout(15000),redirect:'error'});
 if(!result.ok)throw Error('Hosted Auth settings unavailable: HTTP '+result.status);
 const settings=await result.json();
 const anonymous=settings.external?.anonymous_users===true&&settings.disable_signup!==true;
 console.log('Hosted accountless enrollment enabled:',anonymous);
 // identity is read-only; anonymous API-key access must be denied. Never create an Auth user.
 const denied=await fetch(endpoint+'/rest/v1/rpc/jw_v2_identity',{method:'POST',headers,body:'{}',signal:AbortSignal.timeout(15000),redirect:'error'});
 let response;try{response=await denied.json();}catch{}
 console.log('Hosted unauthenticated identity status:',denied.status,'code:',response?.code||'unknown');
 if(![401,403].includes(denied.status))throw Error('Hosted RPC denial not verified');
 if(!anonymous)throw Error('Anonymous enrollment is not enabled; configure hosted Auth before release');
 console.log('Hosted Auth and anonymous RPC preflight PASS; private-only Realtime management setting still requires separate verification');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
