import {encodeRelay,createRelayReceiver} from './secure-world-relay.mjs';
import {reconcileWorld} from './world-reconciliation.mjs';
// Isolated v2 client candidate. Not loaded by production HTML.
// Inject a dedicated Supabase client and durable storage. Never fall back to legacy open RPCs.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLES=['Daddy','Jozef'];
const rev=n=>Number.isSafeInteger(n)&&n>=0;
const validId=x=>typeof x==='string'&&UUID.test(x);
function unwrap(result){if(result?.error)throw Object.assign(new Error('Secure world request failed'),{code:result.error.code||'NETWORK'});return result?.data;}
export function createSecureWorldClient({db,storage,randomUUID=()=>crypto.randomUUID(),namespace='jw-secure-v2'}){
 if(!db||!storage)throw Error('Explicit isolated service and storage required');
 let identity=null,localRevision=null,baseWorld=null,channels=[],ready=false,saveBusy=false,relayEpoch=0,authorizationLost=false;
 function get(key){const raw=storage.getItem(key);return raw?JSON.parse(raw):null;}
 function put(key,value){storage.setItem(key,JSON.stringify(value));}
 function requireIdentity(){if(!identity)throw Error('Device not enrolled');return identity;}
 const journalKey=()=>{const i=requireIdentity();return namespace+':pending:'+i.family+':'+i.uid;};
 const draftKey=()=>journalKey()+':draft';
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 const clone=v=>JSON.parse(JSON.stringify(v));
 function draft(){return get(draftKey());}
 function stageDraft(world){
  requireIdentity();if(!world||!rev(localRevision))throw Error('World not ready');
  const pending=get(journalKey()),previous=draft();
  // A later checkpoint is a descendant of the in-flight snapshot, never a new
  // baseline inferred from a subsequent server read.
  const base=pending?pending.world:previous?previous.base:baseWorld;
  if(previous&&same(previous.world,world)&&same(previous.base,base))return previous;
  const value={base:clone(base),world:clone(world),at:Date.now()};
  put(draftKey(),value);return value;
 }
 function hasRecovery(){return !!(get(journalKey())||draft());}
 function clearMatchingDraft(world){const d=draft();if(d&&same(d.world,world))storage.removeItem(draftKey());}
 async function rpc(name,args){if(authorizationLost)throw Object.assign(Error('Device authorization changed; reconnect explicitly'),{code:'42501'});return unwrap(await db.rpc(name,args));}
 async function closeRelay(){relayEpoch++;ready=false;const old=channels;channels=[];await Promise.allSettled(old.map(c=>db.removeChannel(c)));}
 async function connect({invitation=null,captchaToken}={}){
  if(saveBusy)throw Error('Save already in progress');
  await closeRelay();identity=null;localRevision=null;baseWorld=null;authorizationLost=false;
  if(invitation!==null&&!/^[a-f0-9]{64}$/.test(invitation))throw Error('Invalid invitation');
  let session=unwrap(await db.auth.getSession())?.session;
  // No anonymous user creation without an explicit invitation.
  if(!session&&invitation===null)throw Error('Private invitation required');
  if(!session)session=unwrap(await db.auth.signInAnonymously(captchaToken?{options:{captchaToken}}:{}))?.session;
  const uid=unwrap(await db.auth.getUser())?.user?.id;
  if(!validId(uid)||session?.user?.id!==uid)throw Error('Session validation failed');
  // Recover enrollment from the authenticated principal even after losing the RPC response.
  // A client-side role or family identifier is never trusted.
  let member;
  try{member=await rpc('jw_v2_identity',{});}
  catch(error){
   if(error.code!=='42501')throw error;
   if(invitation===null)throw Error('Device enrollment required');
   member=await rpc('jw_v2_enroll',{p_token:invitation});
  }
  if(!validId(member?.family_id)||!ROLES.includes(member.player))throw Error('Invalid enrollment response');
  const family=member.family_id;
  const state=await rpc('jw_v2_read',{p_family:family});
  if(state?.player!==member.player||!rev(state.revision))throw Error('Invalid world response');
  if(!rev(state.relay_epoch??0))throw Error('Invalid relay epoch');identity={uid,family,player:state.player,relayEpoch:state.relay_epoch??0};localRevision=state.revision;baseWorld=state.world===null?null:JSON.parse(JSON.stringify(state.world));
  return {...state,identity:{...identity},pending:get(journalKey())};
 }
 async function read(){
  if(saveBusy)throw Error('Save already in progress');
  const i=requireIdentity();const data=await rpc('jw_v2_read',{p_family:i.family});
  if(!rev(data?.revision)||data.player!==i.player)throw Error('Invalid world response');
  localRevision=data.revision;baseWorld=data.world===null?null:JSON.parse(JSON.stringify(data.world));return {...data,pending:get(journalKey())};
 }
 async function refreshAuthorization(){
  const i=requireIdentity();let member;
  if(authorizationLost)throw Object.assign(Error('Device authorization changed; reconnect explicitly'),{code:'42501'});
  try{
   // Validate the actual authenticated principal, not just the family role.
   const user=unwrap(await db.auth.getUser())?.user;
   if(!validId(user?.id)||user.id!==i.uid){authorizationLost=true;throw Object.assign(Error('Device authorization changed'),{code:'42501'});}
   member=await rpc('jw_v2_identity',{});
  }catch(error){if(error.code==='42501')authorizationLost=true;await closeRelay();throw error;}
  if(member?.family_id!==i.family||member.player!==i.player||!rev(member.relay_epoch??0)){authorizationLost=true;await closeRelay();throw Object.assign(Error('Device authorization changed'),{code:'42501'});}
  const epoch=member.relay_epoch??0;if(epoch!==i.relayEpoch){i.relayEpoch=epoch;await closeRelay();return true;}return false;
 }
 async function claim(){return (await rpc('jw_v2_claim',{p_family:requireIdentity().family}))===true;}
 async function release(){if(saveBusy||hasRecovery())throw Error('Pending save must finish before lease release');return (await rpc('jw_v2_release',{p_family:requireIdentity().family}))===true;}
 async function save(world){
  requireIdentity();if(saveBusy)throw Error('Save already in progress');
  const key=journalKey();let pending=get(key);
  if(pending&&world!==undefined&&JSON.stringify(pending.world)!==JSON.stringify(world))throw Error('Unresolved save pending; export or retry before replacing');
  if(!pending){
   if(!world||!rev(localRevision))throw Error('Read world before saving');
   pending={operation:randomUUID(),revision:localRevision,base:baseWorld,world:JSON.parse(JSON.stringify(world))};
   if(!validId(pending.operation))throw Error('Invalid operation identifier');
   put(key,pending); // If storage fails, no network mutation.
  }
  saveBusy=true;
  try{
   const result=await rpc('jw_v2_save',{p_family:identity.family,p_operation:pending.operation,p_revision:pending.revision,p_world:pending.world});
   if(!rev(result)||result!==pending.revision+1)throw Error('Unexpected save revision');
   if(result>=localRevision){localRevision=result;baseWorld=JSON.parse(JSON.stringify(pending.world));}storage.removeItem(key);clearMatchingDraft(pending.world);return result;
  }finally{saveBusy=false;}
 }
 // Retry the exact operation first: a lost response may mean it already committed.
 async function reconcilePending(){
  requireIdentity();if(saveBusy)throw Error('Save already in progress');
  const key=journalKey(),old=get(key);if(!old)return {status:'nothing-pending'};
  try{return {status:'saved',revision:await save()};}
  catch(error){if(error.code!=='40001')throw error;}
  const data=await read();const plan=reconcileWorld(old.base,old.world,data.world);
  if(plan.status==='conflict')return {...plan,revision:data.revision};
  // Only replace a journal after a definitive stale-write rejection and safe analysis.
  if(plan.status==='remote'){storage.removeItem(key);return {status:'remote',revision:data.revision,world:plan.world};}
  const replacement={operation:randomUUID(),revision:data.revision,base:data.world,world:plan.world};
  if(!validId(replacement.operation)||replacement.operation===old.operation)throw Error('New operation identifier required');
  put(key,replacement);
  return {status:'rebased',revision:await save(),world:plan.world};
 }
 // Recover the older immutable operation before applying the later durable draft.
 async function recoverDraft(){
  requireIdentity();if(saveBusy)throw Error('Save already in progress');
  if(get(journalKey())){
   const result=await reconcilePending();
   if(result.status==='conflict')return result;
  }
  const d=draft();if(!d)return {status:'saved'};
  const remote=await read();
  // Exact equality with a recorded draft is safe only as an observed snapshot,
  // not as proof of arbitrary duplicate gameplay events.
  if(same(d.world,remote.world)){clearMatchingDraft(d.world);return {status:'saved',revision:remote.revision,world:remote.world};}
  const plan=d.base===null&&remote.world===null?{status:'rebase',world:d.world}:reconcileWorld(d.base,d.world,remote.world);
  if(plan.status==='conflict')return {...plan,revision:remote.revision};
  if(plan.status==='remote'){clearMatchingDraft(d.world);return {status:'remote',revision:remote.revision,world:remote.world};}
  // Save an immutable operation first; keep the draft until that operation is acknowledged.
  const revision=await save(plan.world);
  clearMatchingDraft(d.world);
  return {status:'rebased',revision,world:plan.world};
 }
 async function history({before=null,limit=20}={}){
  if(!Number.isInteger(limit)||limit<1||limit>50||(before!==null&&!rev(before)))throw Error('Invalid history cursor');
  const data=await rpc('jw_v2_history_list',{p_family:requireIdentity().family,p_before:before,p_limit:limit});
  if(!Array.isArray(data)||data.length>limit||data.some(v=>!rev(v.revision)))throw Error('Invalid history response');return data;
 }
 async function previewVersion(revision){
  if(!rev(revision)||revision===0)throw Error('Invalid history revision');
  return rpc('jw_v2_history_read',{p_family:requireIdentity().family,p_revision:revision});
 }
 async function restoreVersion({revision,expectedRevision}){
  if(saveBusy||hasRecovery())throw Error('Resolve pending progress before restore');
  if(!rev(expectedRevision)||expectedRevision!==localRevision)throw Error('Current revision changed; refresh before restore');
  const snapshot=await previewVersion(revision);
  // Recheck without adopting a different baseline. CAS prevents any remote edit
  // between preview and restoration from being silently overwritten.
  if(saveBusy||hasRecovery()||localRevision!==expectedRevision)throw Error('Current revision changed; refresh before restore');
  if(!await claim())throw Error('Only the active owner can restore');
  if(saveBusy||hasRecovery()||localRevision!==expectedRevision)throw Error('Current revision changed; refresh before restore');
  const restoredRevision=await save(snapshot);
  return {revision:restoredRevision,world:snapshot};
 }
 async function progress(){const i=requireIdentity();const value=await rpc('jw_v2_progress',{p_family:i.family});if(!value||!rev(value.xp)||!rev(value.stars)||typeof value.completed!=='object'||!value.completed)throw Error('Invalid progression response');return value;}
 async function award(achievement){if(typeof achievement!=='string'||!/^[a-z0-9:_-]{1,80}$/.test(achievement))throw Error('Invalid achievement');const i=requireIdentity();const added=await rpc('jw_v2_award',{p_family:i.family,p_achievement:achievement});if(typeof added!=='boolean')throw Error('Invalid award response');return {added,progress:await progress()};}
 function pending(){return get(journalKey());}
 function recoveryReport(){requireIdentity();return {format:'JozefSecureWorldRecovery',version:1,createdAt:new Date().toISOString(),revision:localRevision,pending:clone(pending()),draft:clone(draft())};}
 function revision(){requireIdentity();return localRevision;}
 async function openRelay(onMessage){
  const i=requireIdentity();await refreshAuthorization();
  const closing=closeRelay(),epoch=relayEpoch;await closing;
  if(epoch!==relayEpoch||identity!==i||authorizationLost)throw Error('Relay superseded');
  const receiver=createRelayReceiver();
  // Server-side policies restrict send to the member's own role topic and receive to the opposite topic.
  await db.realtime.setAuth();
  if(epoch!==relayEpoch||identity!==i||authorizationLost)throw Error('Relay superseded');
  const other=i.player==='Daddy'?'Jozef':'Daddy';const suffix=i.relayEpoch?':e'+i.relayEpoch:'';
  const own=db.channel('jw-v2:'+i.family+':'+i.player+suffix,{config:{private:true,broadcast:{self:false,ack:true}}});
  const peer=db.channel('jw-v2:'+i.family+':'+other+suffix,{config:{private:true,broadcast:{self:false}}});
  channels=[own,peer];
  peer.on('broadcast',{event:'game'},({payload})=>{
   if(!ready||epoch!==relayEpoch)return;
   receiver.accept(payload).then(message=>{if(message&&ready&&epoch===relayEpoch)onMessage(message);}).catch(()=>{});
  });
  try{
   await Promise.all(channels.map(c=>new Promise((resolve,reject)=>{
    let done=false;const timeout=setTimeout(()=>{if(!done){done=true;reject(Error('Private relay timeout'));}},10000);
    c.subscribe(state=>{
     if(state==='SUBSCRIBED'){if(!done){done=true;clearTimeout(timeout);resolve();}}
     else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(state)){if(epoch===relayEpoch)ready=false;if(!done){done=true;clearTimeout(timeout);reject(Error('Private relay unavailable'));}}
    });
   })));
   if(epoch!==relayEpoch)throw Error('Relay superseded');ready=true;
  }catch(e){if(epoch===relayEpoch)await closeRelay();throw e;}
  return {send:async payload=>{
   if(!ready||!channels.includes(own))throw Error('Private relay disconnected');
   const frames=await encodeRelay(payload);
   for(const frame of frames){if(!ready||epoch!==relayEpoch)throw Error('Private relay disconnected');const result=await own.send({type:'broadcast',event:'game',payload:frame});if(result!=='ok')throw Error('Private relay send failed');}
   return true;
  },connected:()=>ready&&epoch===relayEpoch&&channels.includes(own),close:async()=>{if(epoch===relayEpoch)await closeRelay();}};
 }
 return {connect,read,refreshAuthorization,claim,release,save,pending,reconcilePending,stageDraft,draft,hasRecovery,recoverDraft,history,previewVersion,restoreVersion,recoveryReport,revision,progress,award,openRelay,closeRelay};
}
