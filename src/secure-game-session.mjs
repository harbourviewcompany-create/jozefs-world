// Opt-in isolated game session. The actual BlockWorld2D/BlockWorldCoop APIs are injected.
// Never instantiate the legacy cloud module or PeerJS fallback in this mode.
export function createSecureGameSession({client,game,coop,setPlayer,installRelay,onStatus=()=>{}}){
 if(!client||!game||!coop||typeof setPlayer!=='function'||typeof installRelay!=='function')throw Error('Explicit secure dependencies required');
 let mode='stopped',identity=null,relay=null,busy=false,stopped=true,heldWorld=null;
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
   status('guest');coop.automaticJoin();coop.relayOnline();return false;
  }
  // A previous operation could have committed even if its response was lost.
  // If the journal could not be written, retain the in-memory snapshot and try again before reading the remote world.
  if(heldWorld&&!hasRecovery())await client.save(heldWorld);
  if(hasRecovery()){
   const resolution=await (client.recoverDraft?.()??client.reconcilePending());
   if(resolution.status==='conflict'){freeze('Concurrent world edits retained for recovery');return false;}
  }
  heldWorld=null;
  const latest=await client.read();
  useWorld(latest.world);
  if(latest.world===null)await client.save(game.getWorld());
  status('host');coop.automaticHost();coop.relayOnline();return true;
 }
 async function start(options={}){
  if(busy||!stopped)throw Error('Session already started');
  stopped=false;busy=true;
  try{
   const state=await client.connect(options);identity=state.identity;
   setPlayer(identity.player);game.role(identity.player==='Jozef'?1:0);
   // Guest mode prevents local authoritative writes until the lease is obtained.
   coop.automaticJoin();status('connecting');
   await attach();await acquire();return {mode,identity};
  }catch(error){freeze('Connection failed; existing progress retained');throw error;}
  finally{busy=false;}
 }
 async function tick(){
  if(stopped||busy||!identity)return mode;
  busy=true;
  try{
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
    const snapshot=game.getWorld();client.stageDraft?.(snapshot);await client.save(snapshot);
    const project=game.getConstruction?.();if(project?.complete)await client.award('block:build:'+project.project.id);
   }else if(mode==='guest'){
    if(await client.claim())await acquire();
   }
  }catch(error){freeze('Cloud request interrupted; progress retained');}
  finally{busy=false;}
  return mode;
 }
 async function stop(){
  if(busy)throw Error('Session operation in progress');
  busy=true;try{if(mode==='host'){const snapshot=game.getWorld();client.stageDraft?.(snapshot);await client.save(snapshot);if(hasRecovery())throw Error('Newer progress pending');await client.release();}}
  catch(error){freeze('Save before exit interrupted; progress retained');throw error;}
  finally{if(mode!=='held'){stopped=true;installRelay(null);await client.closeRelay();coop.automaticJoin();status('stopped');}busy=false;}
 }
 return {start,tick,stop,status:()=>({mode,player:identity?.player??null})};
}
