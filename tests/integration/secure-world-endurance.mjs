// Real two-principal persistence and private WebSocket transport endurance.
// Invoked by secure-world-resilience.mjs after the initial targeted fault suite.
// Uses the same loopback proxy, actual Auth/PostgREST and existing client.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {randomUUID} from 'node:crypto';
import {makePlan,assessEndurance,MIN_DURATION_MS} from './endurance-policy.mjs';
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const until=async(predicate,limit=5000)=>{const t=performance.now();while(!predicate()){if(performance.now()-t>limit)throw Error('private relay receipt timeout');await wait(25);}};
async function openSocket(base,key,actor,topic){
 const url=new URL('/realtime/v1/websocket',base);url.protocol='ws:';url.searchParams.set('apikey',key);url.searchParams.set('vsn','1.0.0');
 const ws=new WebSocket(url),events=[],pending=new Map();let serial=0,joinRef=null;
 function close(){for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('socket closed'));}pending.clear();ws.close();}
 try{
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.event==='phx_reply'&&pending.has(m.ref)){const p=pending.get(m.ref);pending.delete(m.ref);clearTimeout(p.timer);p.resolve(m.payload);}else if(m.event==='broadcast'){events.push(m.payload?.payload);if(events.length>32)events.shift();}});
  await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('WebSocket open timeout')),10000);ws.addEventListener('open',()=>{clearTimeout(timer);resolve();},{once:true});ws.addEventListener('error',()=>{clearTimeout(timer);reject(Error('WebSocket open error'));},{once:true});});
  function push(event,payload,wireTopic=topic){
   const ref=String(++serial);if(event==='phx_join')joinRef=ref;
   return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(ref);reject(Error('private relay acknowledgement timeout'));},10000);pending.set(ref,{timer,resolve,reject});ws.send(JSON.stringify({topic:wireTopic,event,payload,ref,join_ref:event==='heartbeat'?undefined:joinRef}));});
  }
  assert.equal((await push('phx_join',{config:{private:true,broadcast:{ack:true,self:false},presence:{enabled:false,key:''},postgres_changes:[]},access_token:actor.token})).status,'ok');
  return {events,close,broadcast:payload=>push('broadcast',{type:'broadcast',event:'game',payload}),heartbeat:()=>push('heartbeat',{},'phoenix')};
 }catch(e){close();throw e;}
}
export async function runEndurance({base,key,family,actors,clients,stores,client,read,rpc,assertCounts,setFault,observations,sql}){
 const seed=20261214,plan=makePlan(seed),results=[],out='artifacts/multiplayer-endurance';
 mkdirSync(out,{recursive:true});
 const startedUtc=new Date().toISOString(),start=performance.now();
 let current=structuredClone((await read(actors[0])).world),owner=0,relay=null,relayOwner=-1;
 // Start an explicit synthetic resource budget via the real save RPC. Do not
 // conflate fixture resources with gameplay-earned progression.
 current.players[0].inventory[7]=1000;current.players[1].inventory[7]=1000;
 // Reserve a clean rectangle in this synthetic world for construction mutations.
 for(let y=50;y<54;y++)for(let x=20;x<170;x++)current.world[y][x]=0;
 const initialRevision=await clients[0].save(current);assertCounts(initialRevision);
 const initialWorld=structuredClone(current),inventoryStart=[1000,1000],placed=[0,0];
 let revision=initialRevision;
 const closeRelay=()=>{if(relay)for(const s of relay)s.close();relay=null;relayOwner=-1;};
 async function connectRelay(){
  closeRelay();const topic='realtime:jw-v2:'+family+':'+(owner===0?'Daddy':'Jozef')+':e1';
  const first=await openSocket(base,key,actors[owner],topic);
  try{relay=[first,await openSocket(base,key,actors[1-owner],topic)];relayOwner=owner;}catch(e){first.close();throw e;}
 }
 const persist=(status,error)=>writeFileSync(out+'/result.json',JSON.stringify({seed,startedUtc,initialRevision,plan,results,status,error,elapsedMs:Math.round(performance.now()-start),physicalDevice:false,renderedGameplay:false},null,2)+'\n');
 persist('running');
 try{
  for(const step of plan){
   const cycleStart=performance.now();
   if(step.mode==='handoff'){
    assert.equal(await clients[owner].release(),true);owner=1-owner;
    await clients[owner].read();assert.equal(await clients[owner].claim(),true);closeRelay();
   }else{await clients[owner].read();assert.equal(await clients[owner].claim(),true);}
   assert.equal(await clients[1-owner].claim(),false,'two owners during endurance');
   const target=structuredClone(current),x=20+(step.cycle-1)%150,y=50+Math.floor((step.cycle-1)/150);
   assert.equal(target.world[y][x],0);target.world[y][x]=7;target.players[owner].inventory[7]--;
   const saveStart=performance.now(),before=observations.length;
   const observed=()=>observations.at(-1);
   const reopen=async()=>{
    const journal=structuredClone(clients[owner].pending());assert.ok(journal?.operation);
    clients[owner]=client(actors[owner],stores[owner]);await clients[owner].connect();
    assert.deepEqual(clients[owner].pending(),journal);
    return journal;
   };
   const fail=async mode=>{
    setFault(mode);
    await assert.rejects(clients[owner].save(clients[owner].pending()?undefined:target),e=>e.code==='NETWORK');
   };
   let saved;
   if(step.mode==='before-forward'||step.mode==='after-commit'||step.mode==='burst'){
    const first=step.mode==='after-commit'?'after-commit':'before-forward';
    await fail(first);
    assert.equal(observed().mode,first);
    assertCounts(revision+(first==='after-commit'?1:0));
    const journal=await reopen();
    if(step.mode==='burst'){
     await fail('after-commit');assert.equal(observed().mode,'after-commit');assertCounts(revision+1);
     assert.deepEqual(await reopen(),journal);
    }
    saved=await clients[owner].save();
   }else{
    if(step.mode==='delay')setFault({mode:'delay',ms:step.delayMs});
    if(step.mode==='duplicate')setFault({mode:'duplicate'});
    saved=await clients[owner].save(target);
    if(step.mode==='delay'||step.mode==='duplicate')assert.equal(observed().mode,step.mode);
   }
   const recoveryMs=Math.round(performance.now()-saveStart);
   revision++;assert.equal(saved,revision);assert.equal(clients[owner].hasRecovery(),false);
   placed[owner]++;current=target;
   // Full remote snapshot and per-cycle durable ledger conservation, not merely ACK.
   for(const actor of actors){const state=await read(actor);assert.equal(state.revision,revision);assert.deepEqual(state.world,current);}
   assertCounts(revision);
   assert.deepEqual(await rpc(actors[1-owner],'jw_v2_history_read',{p_family:family,p_revision:revision}),current);
   for(let i=0;i<2;i++)assert.equal(current.players[i].inventory[7]+placed[i],inventoryStart[i]);
   assert.equal(current.world.slice(50,54).reduce((n,row)=>n+row.slice(20,170).filter(v=>v===7).length,0),step.cycle);
   // Every fault mode exercises actual private relay receipt, and reconnect mode
   // explicitly destroys both socket connections before recreating them.
   if(step.mode==='relay-reconnect')closeRelay();
   if(!relay||relayOwner!==owner)await connectRelay();
   const nonce=randomUUID();const payload={nonce,revision,cycle:step.cycle};
   assert.equal((await relay[0].broadcast(payload)).status,'ok');
   await until(()=>relay[1].events.some(e=>e?.nonce===nonce));
   assert.deepEqual(relay[1].events.find(e=>e?.nonce===nonce),payload);
   // Keep real Phoenix connections alive across the full run.
   if(step.cycle%4===0)for(const s of relay)assert.equal((await s.heartbeat()).status,'ok');
   results.push({...step,player:owner===0?'Daddy':'Jozef',revision,recoveryMs,conserved:true,relayVerified:true,observedFaults:observations.length-before,pass:true});
   console.log('ENDURANCE cycle '+step.cycle+'/'+plan.length+' '+step.mode+' revision='+revision+' recoveryMs='+recoveryMs+' PASS');
   persist('running');
   // Real wall-clock soak: 120 cycles at 2.5s minimum each, not a fast unit loop.
   await wait(Math.max(0,Math.ceil(MIN_DURATION_MS/plan.length-(performance.now()-cycleStart))));
  }
  // Ensure every historical snapshot and receipt remains reachable after the soak.
  assert.deepEqual(await rpc(actors[1-owner],'jw_v2_history_read',{p_family:family,p_revision:initialRevision}),initialWorld);
  const receipts=sql("select count(*)||'|'||count(distinct result_revision) from jw_v2_private.operations where family_id='"+family+"'");
  assert.equal(receipts,revision+'|'+revision);
  assertCounts(revision);
  const elapsedMs=Math.round(performance.now()-start),verdict=assessEndurance({seed,plan,results,elapsedMs,initialRevision,finalRevision:revision,finalHistory:revision,finalOperations:revision,expectedPlayers:['Daddy','Jozef']});
  assert.equal(verdict.pass,true,verdict.errors.join('; '));
  const latencies=results.map(x=>x.recoveryMs).sort((a,b)=>a-b);
  const report={seed,startedUtc,elapsedMs,initialRevision,finalRevision:revision,cycles:results.length,plan,results,finalHistory:revision,finalOperations:revision,resourcesConserved:true,p95RecoveryMs:latencies[Math.ceil(latencies.length*.95)-1],maxRecoveryMs:latencies.at(-1),physicalDevice:false,renderedGameplay:false,verdict};
  writeFileSync(out+'/result.json',JSON.stringify(report,null,2)+'\n');
  console.log('ENDURANCE PASS: '+results.length+' cycles, '+elapsedMs+'ms, final revision '+revision+', p95 recovery '+report.p95RecoveryMs+'ms');
 }catch(e){persist('failed',String(e.message).slice(0,500));throw e;}finally{closeRelay();}
}
