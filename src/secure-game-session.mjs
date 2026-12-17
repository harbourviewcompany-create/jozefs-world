// Opt-in isolated game session. The actual BlockWorld2D/BlockWorldCoop APIs are injected.
// Never instantiate the legacy cloud module or PeerJS fallback in this mode.
export function createSecureGameSession({client,game,coop,setPlayer,installRelay,onStatus=()=>{},onProgress=()=>{}}){
 if(!client||!game||!coop||typeof setPlayer!=='function'||typeof installRelay!=='function')throw Error('Explicit secure dependencies required');
 let mode='stopped',identity=null,relay=null,busy=false,stopped=true,heldWorld=null,savedProjects=[],progressState=null,progressTicks=0;
 // Only the server-owned ledger grants rewards. Keep presentation failures separate from saves.
 const projectIds=()=>{const p=game.getConstruction?.(),ids=[];if(p?.complete&&['cabin','bridge','tower'].includes(p.project?.id))ids.push('block:build:'+p.project.id);if(game.getStadium?.()?.complete){ids.push('block:build:stadium');if(game.getFootball?.()?.trophy)ids.push('football:village-cup:first');}return ids;};
 async function syncProgress(force=false){
  if(!force&&++progressTicks<3)return;
  progressTicks=0;
  try{
   if(mode==='host'||mode==='leaving')for(const id of savedProjects){if(progressState?.completed?.[id])continue;try{const result=await client.award(id);if(result?.progress)progressState=result.progress;}catch(_){/* A pending award does not block other verified trophies or saves. */}}
   if(client.progress)progressState=await client.progress();
   if(progressState)onProgress(progressState);
  }catch(_){progressState=null;onProgress(null);}
 }
 const status=(next,detail='')=>{mode=next;onStatus({mode:next,detail,player:identity?.player??null});};
 const hasRecovery=()=>client.hasRecovery?.()??!!client.pending();
 const checkpoint=()=>{if(mode!=='host')return;const snapshot=game.getWorld();try{client.stageDraft?.(snapshot);}catch(error){heldWorld=snapshot;freeze('Local storage unavailable; progress held in memory');}};
 const previousChange=game.onDurableChange;
 game.onDurableChange=()=>{previousChange?.();checkpoint();};
 const freeze=detail=>{if(mode==='host'){heldWorld=game.getWorld();try{client.stageDraft?.(heldWorld);}catch(_){}}installRelay(null);coop.automaticJoin();status('held',detail);};
 function useWorld(world){if(world!==null&&game.useWorld(world)!==true)throw Error('World rejected by game engine');}
 async function attach(){
  if(!relay?.connected())relay=await client.openRelay(message=>{if(!stopped&&relay?.connected()&&(mode==='host'||mode==='guest'))coop.relayMessage(message);});
  installRelay({connected:()=>!stopped&&!!relay?.connected()&&(mode==='host'||mode==='guest'),send:message=>relay.send(message).catch(()=>false)});
 }
 async function acquire(){
  const owns=await client.claim();
  if(!owns){
   if(hasRecovery()||heldWorld){freeze('Pending local progress must be reconciled before joining');return false;}
   const latest=await client.read();useWorld(latest.world);
   savedProjects=[];status('guest');coop.automaticJoin();coop.relayOnline();await syncProgress(true);return false;
  }
  // A previous operation could have committed even if its response was lost.
  // If the journal could not be written, retain the in-memory snapshot and try again before reading the remote world.
  if(heldWorld&&hasRecovery()&&client.stageDraft)client.stageDraft(heldWorld);
  if(heldWorld&&!hasRecovery())await client.save(heldWorld);
  if(hasRecovery()){
   const resolution=await (client.recoverDraft?.()??client.reconcilePending());
   if(resolution.status==='conflict'){freeze('Concurrent world edits retained for recovery');return false;}
  }
  heldWorld=null;
  const latest=await client.read();
  useWorld(latest.world);
  if(latest.world===null)await client.save(game.getWorld());
  savedProjects=projectIds();status('host');coop.automaticHost();coop.relayOnline({refresh:false});await syncProgress(true);return true;
 }
 async function start(options={}){
  if(busy||!stopped)throw Error('Session already started');
  stopped=false;busy=true;
  try{
   // Freeze local authority before any asynchronous authentication request.
   installRelay(null);coop.automaticJoin();status('connecting');
   const state=await client.connect(options);identity=state.identity;
   setPlayer(identity.player);game.role(identity.player==='Jozef'?1:0);
   // Guest mode prevents local authoritative writes until the lease is obtained.
   await attach();await acquire();return {mode,identity};
  }catch(error){freeze('Connection failed; existing progress retained');if(!identity){stopped=true;await client.closeRelay();}throw error;}
  finally{busy=false;}
 }
 async function tick({background=false}={}){
  if(stopped||busy||!identity)return mode;
  busy=true;
  try{
   await client.refreshAuthorization?.();
   if(mode==='held'||!relay?.connected()){
    // Save the authoritative in-memory state only through the already-held lease.
    if(mode==='host'&&!hasRecovery()){const snapshot=game.getWorld();client.stageDraft?.(snapshot);await client.save(snapshot);mode='connecting';}
    freeze('Reconnecting secure world');await attach();await acquire();return mode;
   }
   if(mode==='host'){
    if(!await client.claim()){
     heldWorld=game.getWorld();
     // Do not silently replace local state on lease loss. The journal is written
     // before this stale write is refused; then preserve it for reconciliation.
     if(!client.pending())try{client.stageDraft?.(heldWorld);await client.save(heldWorld);}catch(_){}
     freeze('Ownership changed; local progress retained');return mode;
    }
    if(client.pending()){freeze('Interrupted save requires reconciliation');return mode;}
    // Renew ownership even when idle, but avoid writing unbounded duplicate history.
    if(background&&!hasRecovery()){await syncProgress();return mode;}
    const snapshot=game.getWorld(),completed=projectIds();client.stageDraft?.(snapshot);await client.save(snapshot);
    savedProjects=completed;await syncProgress(true);
   }else if(mode==='guest'){
    if(await client.claim())await acquire();else await syncProgress(!background);
   }
  }catch(error){freeze('Cloud request interrupted; progress retained');}
  finally{busy=false;}
  return mode;
 }
 // History preview is read-only and does not adopt a new save baseline.
 async function inspectHistory(revision){
  const expectedRevision=client.revision(),snapshot=await client.previewVersion(revision);
  const current=game.getWorld();
  if(!snapshot||snapshot.w!==current.w||snapshot.h!==current.h)throw Error('Historical world requires migration');
  return {revision,expectedRevision,summary:{realm:snapshot.realmIndex??0,mission:snapshot.questStage??0,players:snapshot.players?.length??0},canRestore:mode==='host'&&!hasRecovery()&&client.revision()===expectedRevision};
 }
 async function restore({revision,expectedRevision}){
  if(stopped||busy||mode!=='host'||hasRecovery()||client.revision()!==expectedRevision)throw Error('Save or resolve progress before restoring; refresh history');
  busy=true;const before=game.getWorld();
  // Pause authoritative simulation/input before making a protective save.
  status('restoring');installRelay(null);coop.automaticJoin();
  try{
   const preview=await client.previewVersion(revision);
   if(!preview||preview.w!==before.w||preview.h!==before.h)throw Error('Historical world requires migration');
   client.stageDraft?.(before);const protectedRevision=await client.save(before);
   if(hasRecovery())throw Error('Unresolved protective save');
   const result=await client.restoreVersion({revision,expectedRevision:protectedRevision});
   useWorld(result.world);savedProjects=projectIds();await attach();status('host');coop.automaticHost();coop.relayOnline({refresh:false});await syncProgress(true);
   return result;
  }catch(error){freeze('Historical recovery interrupted; check saved revisions');throw error;}
  finally{busy=false;}
 }
 function exportRecovery(){
  const report=client.recoveryReport();
  return {...report,heldWorld:heldWorld?structuredClone(heldWorld):null};
 }
 async function stop(){
  if(stopped)return;
  if(busy)throw Error('Session operation in progress');
  if(mode==='held'||(hasRecovery()&&mode!=='host'))throw Error('Resolve retained progress before leaving');
  busy=true;
  try{
   if(mode==='host'){
    heldWorld=game.getWorld();const completed=projectIds();status('leaving','Saving before travel');installRelay(null);coop.automaticJoin();
    client.stageDraft?.(heldWorld);await client.save(heldWorld);
    if(hasRecovery())throw Error('Newer progress pending');
    savedProjects=completed;await syncProgress(true);
    if(await client.release()!==true)throw Error('World ownership could not be released');
    heldWorld=null;
   }
   stopped=true;installRelay(null);await client.closeRelay();coop.automaticJoin();status('stopped');
  }catch(error){stopped=false;freeze('Save before exit interrupted; progress retained');throw error;}
  finally{busy=false;}
 }
 return {start,tick,stop,inspectHistory,restore,exportRecovery,checkpoint,status:()=>({mode,player:identity?.player??null})};
}
