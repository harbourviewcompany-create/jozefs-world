'use strict';
// Read-only hosted release preflight. No signups, private data access or writes.
const fs=require('node:fs'),path=require('node:path');
const networkCodes=new Set(['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','ECONNRESET','ETIMEDOUT','ENETUNREACH','EHOSTUNREACH','EPIPE','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','UND_ERR_SOCKET','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID','SELF_SIGNED_CERT_IN_CHAIN','DEPTH_ZERO_SELF_SIGNED_CERT']);
function configFromSource(source){
 const endpoint=source.match(/url:'(https:\/\/[a-z0-9]+\.supabase\.co)'/)?.[1];
 const key=source.match(/publishableKey:'(sb_publishable_[a-zA-Z0-9_-]+)'/)?.[1];
 if(!endpoint||!key)throw Error('Expected a browser-safe hosted project configuration');
 return {endpoint,key};
}
function transportReason(error){
 if(error?.name==='TimeoutError'||error?.name==='AbortError')return 'request-timeout';
 const candidates=[error?.code,error?.cause?.code,...(Array.isArray(error?.cause?.errors)?error.cause.errors.slice(0,8).map(e=>e?.code):[])];
 return candidates.find(v=>networkCodes.has(v))||'unclassified-transport-error';
}
async function preflight({endpoint,key,request=fetch,log=console.log}){
 if(typeof endpoint!=='string'||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(endpoint)||typeof key!=='string'||!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key))throw Error('Expected a browser-safe hosted project configuration');
 const headers={apikey:key,'Content-Type':'application/json'};
 async function probe(stage,route,options={}){
  let response;
  try{response=await request(endpoint+route,{...options,headers,signal:AbortSignal.timeout(15000),redirect:'error'});}
  catch(error){throw Error(stage+' unreachable: '+transportReason(error)+'; hosted security not verified');}
  log(stage+' HTTP status: '+response.status);
  return response;
 }
 const auth=await probe('Hosted Auth settings','/auth/v1/settings');
 if(!auth.ok)throw Error('Hosted Auth settings unavailable: HTTP '+auth.status);
 let settings;try{settings=await auth.json();}catch{throw Error('Hosted Auth settings returned invalid JSON');}
 const anonymous=settings?.external?.anonymous_users===true&&settings?.disable_signup!==true;
 log('Hosted accountless enrollment enabled: '+anonymous);
 // Require the previously observed database permission denial, not a generic gateway rejection.
 const denied=await probe('Hosted unauthenticated identity','/rest/v1/rpc/jw_v2_identity',{method:'POST',body:'{}'});
 let response;try{response=await denied.json();}catch{throw Error('Hosted identity denial returned invalid JSON');}
 if(![401,403].includes(denied.status)||response?.code!=='42501')throw Error('Hosted RPC database permission denial not verified');
 log('Hosted unauthenticated identity status: '+denied.status+' code: 42501');
 if(!anonymous)throw Error('Anonymous enrollment is not enabled; configure hosted Auth before release');
 log('Hosted Auth and anonymous RPC preflight PASS; private-only Realtime management setting still requires separate verification');
 return {anonymousEnrollment:true,anonymousRpcDenied:true,privateRealtimeVerified:false,productionReleaseAuthorized:false};
}
async function main(){await preflight(configFromSource(fs.readFileSync(path.join(__dirname,'../family-cloud-config.js'),'utf8')));}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={configFromSource,transportReason,preflight};
