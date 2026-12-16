import test from 'node:test';
import assert from 'node:assert/strict';
import {createSecureWorldClient} from '../src/secure-world-client.mjs';
const uid='00000000-0000-4000-8000-000000000010',family='00000000-0000-4000-8000-000000000001',op='00000000-0000-4000-8000-000000000020';
const invitation='a'.repeat(64);
function fixture({hasSession=false,enrolled=false,failEnrollment=false,failSave=false,store=new Map(),player='Daddy'}={}){
 let session=hasSession?{user:{id:uid}}:null,remoteRevision=0,fail=failSave,member=enrolled,calls=[],channels=[];
 const db={auth:{getSession:async()=>({data:{session}}),getUser:async()=>({data:{user:session?.user}}),signInAnonymously:async()=>{calls.push(['auth']);session={user:{id:uid}};return {data:{session}}}},
  rpc:async(name,args)=>{calls.push([name,args]);if(name==='jw_v2_identity')return member?{data:{family_id:family,player}}:{error:{code:'42501'}};
    if(name==='jw_v2_enroll'){member=true;if(failEnrollment)return {error:{code:'NETWORK'}};return {data:{family_id:family,player}};}
    if(name==='jw_v2_read')return {data:{world:null,player,revision:remoteRevision}};
    if(name==='jw_v2_claim'||name==='jw_v2_release')return {data:true};
    if(name==='jw_v2_award')return {data:true};
    if(name==='jw_v2_progress')return {data:{xp:50,stars:5,completed:{'block:build:cabin':{xp:50,stars:5}}}};
    if(name==='jw_v2_save'){if(fail){fail=false;remoteRevision=1;return {error:{code:'NETWORK'}}}remoteRevision=1;return {data:1};}throw Error('Unexpected RPC');},
  realtime:{setAuth:async()=>{}},channel:(topic,options)=>{const ch={topic,options,handler:null,on(_kind,_opts,handler){this.handler=handler;return this},subscribe(handler){this.state=handler;handler('SUBSCRIBED');return this},async send(msg){calls.push(['relay',msg]);return 'ok'}};channels.push(ch);return ch},
  removeChannel:async()=>{}};
 const storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const api=createSecureWorldClient({db,storage,randomUUID:()=>op});
 return {api,db,store,calls,channels};
}
test('no account creation or legacy network calls without explicit invitation',async()=>{const f=fixture();await assert.rejects(f.api.connect(),/invitation/);assert.deepEqual(f.calls,[]);});
test('enrollment derives role from server rather than client selection',async()=>{const f=fixture({player:'Jozef'});const x=await f.api.connect({invitation});assert.equal(x.identity.player,'Jozef');assert.ok(f.calls.some(c=>c[0]==='jw_v2_enroll'));assert.equal(await f.api.claim(),true);assert.ok(![...f.store.values()].some(x=>x.includes(invitation)));});
test('authenticated but unenrolled device does not read data',async()=>{const f=fixture({hasSession:true});await assert.rejects(f.api.connect(),/enrollment/);assert.deepEqual(f.calls.map(c=>c[0]),['jw_v2_identity']);});
test('lost save response preserves exact operation across reload and retries',async()=>{const f=fixture({failSave:true});await f.api.connect({invitation});const world={example:'synthetic'};await assert.rejects(f.api.save(world));assert.equal(f.api.pending().operation,op);
 const g=fixture({hasSession:true,enrolled:true,store:f.store});await g.api.connect();await assert.rejects(g.api.save({different:true}),/Unresolved/);assert.equal(await g.api.save(),1);assert.equal(g.api.pending(),null);
 const saves=[...f.calls,...g.calls].filter(c=>c[0]==='jw_v2_save');assert.deepEqual(saves[0][1],saves[1][1]);});
test('private relay sends only on own role topic and receives only on other topic',async()=>{const f=fixture();await f.api.connect({invitation});const received=[];const relay=await f.api.openRelay(m=>received.push(m));assert.equal(f.channels[0].topic,'jw-v2:'+family+':Daddy');assert.equal(f.channels[1].topic,'jw-v2:'+family+':Jozef');assert.ok(f.channels.every(c=>c.options.config.private));assert.equal(f.channels[0].handler,null);f.channels[1].handler({payload:{t:'input'}});await Promise.resolve();assert.equal(received.length,1);await relay.send({t:'state'});f.channels[1].state('CHANNEL_ERROR');assert.equal(relay.connected(),false);await assert.rejects(relay.send({t:'state'}));});
test('storage failure prevents a save from reaching server',async()=>{const f=fixture();await f.api.connect({invitation});const db=f.db;const storage={getItem:k=>f.store.get(k)??null,setItem(){throw Error('full')},removeItem(){}};const api=createSecureWorldClient({db,storage,randomUUID:()=>op});await api.connect();await assert.rejects(api.save({synthetic:true}),/full/);assert.ok(!f.calls.some(c=>c[0]==='jw_v2_save'));});

test('lost enrollment response recovers server identity without replaying invitation',async()=>{const f=fixture({failEnrollment:true});await assert.rejects(f.api.connect({invitation}));const state=await f.api.connect();assert.equal(state.identity.player,'Daddy');assert.equal(f.calls.filter(c=>c[0]==='jw_v2_enroll').length,1);});

test('shared reward uses enrolled family and server-owned amount',async()=>{const f=fixture();await f.api.connect({invitation});const result=await f.api.award('block:build:cabin');assert.equal(result.progress.xp,50);assert.deepEqual(f.calls.find(c=>c[0]==='jw_v2_award')[1],{p_family:family,p_achievement:'block:build:cabin'});});

test('reconciliation retries idempotently before rebasing and preserves coupled local changes',async()=>{
 const base={w:180,h:72,world:Array.from({length:72},()=>Array(180).fill(0)),surface:Array(180).fill(40),players:[{x:40,y:40,inventory:{7:10},health:100},{x:80,y:40,inventory:{7:10},health:100}]};
 const local=structuredClone(base);local.world[40][10]=7;local.players[0].inventory[7]=9;
 const remote=structuredClone(base);remote.players[1].x=100;
 const f=fixture({hasSession:true,enrolled:true});let revision=1,world=base,attempts=[];
 const oldRpc=f.db.rpc;f.db.rpc=async(name,args)=>{
  if(name==='jw_v2_read')return {data:{world,player:'Daddy',revision}};
  if(name==='jw_v2_save'){attempts.push(structuredClone(args));if(args.p_revision!==revision)return {error:{code:'40001'}};world=args.p_world;revision++;return {data:revision};}
  return oldRpc(name,args);
 };
 let id=30;const api=createSecureWorldClient({db:f.db,storage:{getItem:k=>f.store.get(k)??null,setItem:(k,v)=>f.store.set(k,v),removeItem:k=>f.store.delete(k)},randomUUID:()=> '00000000-0000-4000-8000-'+String(++id).padStart(12,'0')});
 await api.connect();world=remote;revision=2;
 await assert.rejects(api.save(local),e=>e.code==='40001');
 const result=await api.reconcilePending();
 assert.equal(result.status,'rebased');assert.equal(result.revision,3);assert.equal(world.world[40][10],7);assert.equal(world.players[0].inventory[7],9);assert.deepEqual(attempts[0],attempts[1]);assert.notEqual(attempts[1].p_operation,attempts[2].p_operation);assert.equal(api.pending(),null);
});

test('secure relay delivers chunked full snapshot only after reassembly',async()=>{const f=fixture();await f.api.connect({invitation});const received=[];const relay=await f.api.openRelay(m=>received.push(m));const message={t:'world',w:{tiles:'🌲'.repeat(20000)}};await relay.send(message);const frames=f.calls.filter(c=>c[0]==='relay').map(c=>c[1].payload);assert.ok(frames.length>1);for(const payload of frames.reverse())f.channels[1].handler({payload});for(let i=0;i<100&&!received.length;i++)await new Promise(r=>setTimeout(r,5));assert.deepEqual(received,[message]);});

test('lease release is guarded by the durable save journal',async()=>{const f=fixture({failSave:true});await f.api.connect({invitation});await assert.rejects(f.api.save({tiles:1}));await assert.rejects(f.api.release(),/Pending save/);assert.ok(!f.calls.some(c=>c[0]==='jw_v2_release'));await f.api.save();assert.equal(await f.api.release(),true);});

test('a later durable draft survives a lost response and reload without replacing the immutable operation',async()=>{
 const world={w:180,h:72,world:Array.from({length:72},()=>Array(180).fill(0)),surface:Array(180).fill(40),players:[{x:40,y:40,inventory:{7:10},health:100},{x:80,y:40,inventory:{7:10},health:100}]};
 let remote=structuredClone(world),revision=1,fail=true,serial=90;const operations=new Map();
 const f=fixture({hasSession:true,enrolled:true}),rpc=f.db.rpc;
 f.db.rpc=async(name,args)=>{
  if(name==='jw_v2_read')return {data:{world:remote,revision,player:'Daddy'}};
  if(name==='jw_v2_save'){if(operations.has(args.p_operation))return {data:operations.get(args.p_operation)};if(args.p_revision!==revision)return {error:{code:'40001'}};remote=structuredClone(args.p_world);operations.set(args.p_operation,++revision);if(fail){fail=false;return {error:{code:'NETWORK'}};}return {data:revision};}
  return rpc(name,args);
 };
 const storage={getItem:k=>f.store.get(k)??null,setItem:(k,v)=>f.store.set(k,v),removeItem:k=>f.store.delete(k)};
 const make=()=>createSecureWorldClient({db:f.db,storage,randomUUID:()=> '00000000-0000-4000-8000-'+String(++serial).padStart(12,'0')});
 const a=make();await a.connect();const first=structuredClone(world);first.world[40][10]=7;first.players[0].inventory[7]=9;
 a.stageDraft(first);await assert.rejects(a.save(first));const original=a.pending().operation;
 const later=structuredClone(first);later.world[40][11]=7;later.players[0].inventory[7]=8;a.stageDraft(later);
 assert.equal(a.pending().operation,original);assert.equal(a.draft().world.players[0].inventory[7],8);
 const b=make();await b.connect();assert.equal(b.hasRecovery(),true);const result=await b.recoverDraft();
 assert.equal(result.status,'rebased');assert.equal(remote.world[40][10],7);assert.equal(remote.world[40][11],7);assert.equal(remote.players[0].inventory[7],8);assert.equal(revision,3);assert.equal(b.hasRecovery(),false);
});

test('historical restore creates a new CAS operation and refuses pending progress',async()=>{
 const f=fixture({hasSession:true,enrolled:true});let revision=5,remote={tiles:'current'};const historical={tiles:'original'},calls=[];const rpc=f.db.rpc;
 f.db.rpc=async(name,args)=>{
  if(name==='jw_v2_read')return {data:{world:remote,revision,player:'Daddy'}};
  if(name==='jw_v2_history_list')return {data:[{revision:4,created_at:'2026-01-01'}]};
  if(name==='jw_v2_history_read')return {data:historical};
  if(name==='jw_v2_save'){calls.push(args);assert.equal(args.p_revision,revision);remote=args.p_world;return {data:++revision};}
  return rpc(name,args);
 };
 await f.api.connect();assert.equal((await f.api.history())[0].revision,4);await assert.rejects(f.api.restoreVersion({revision:4,expectedRevision:3}),/revision changed/);
 const restored=await f.api.restoreVersion({revision:4,expectedRevision:5});assert.equal(restored.revision,6);assert.deepEqual(restored.world,historical);
 f.api.stageDraft({tiles:'unsaved'});await assert.rejects(f.api.restoreVersion({revision:4,expectedRevision:6}),/pending progress/);assert.equal(calls.length,1);
});

test('recovery export preserves pending and draft snapshots but contains no session credentials or invitation',async()=>{const f=fixture({failSave:true});await f.api.connect({invitation});await assert.rejects(f.api.save({tiles:1}));f.api.stageDraft({tiles:2});const report=f.api.recoveryReport();assert.equal(report.format,'JozefSecureWorldRecovery');assert.equal(report.pending.world.tiles,1);assert.equal(report.draft.world.tiles,2);assert.ok(!JSON.stringify(report).includes(invitation));assert.equal(f.api.hasRecovery(),true);});

test('authorization refresh rotates private topics and detaches old relay on revocation',async()=>{const f=fixture();await f.api.connect({invitation});const old=await f.api.openRelay(()=>{});const original=f.db.rpc;let epoch=1,revoked=false;f.db.rpc=async(name,args)=>name==='jw_v2_identity'?(revoked?{error:{code:'42501'}}:{data:{family_id:family,player:'Daddy',relay_epoch:epoch}}):original(name,args);assert.equal(await f.api.refreshAuthorization(),true);assert.equal(old.connected(),false);const next=await f.api.openRelay(()=>{});assert.equal(f.channels.at(-2).topic,'jw-v2:'+family+':Daddy:e1');assert.equal(f.channels.at(-1).topic,'jw-v2:'+family+':Jozef:e1');revoked=true;await assert.rejects(f.api.refreshAuthorization());assert.equal(next.connected(),false);});

test('enrolled reload retains verified role and journal without repeating enrollment',async()=>{
 const f=fixture({hasSession:true,enrolled:true,player:'Jozef'});
 const first=await f.api.connect();assert.equal(first.identity.player,'Jozef');
 f.api.stageDraft({tiles:'retained'});
 const next=createSecureWorldClient({db:f.db,storage:{getItem:k=>f.store.get(k)??null,setItem:(k,v)=>f.store.set(k,v),removeItem:k=>f.store.delete(k)},randomUUID:()=>op});
 const resumed=await next.connect();assert.deepEqual(resumed.identity,first.identity);assert.deepEqual(next.draft().world,{tiles:'retained'});
 assert.ok(!f.calls.some(c=>c[0]==='auth'||c[0]==='jw_v2_enroll'));
 const relay=await next.openRelay(()=>{});assert.equal(relay.connected(),true);
});
test('principal replacement closes relay and preserves old journal without remote writes',async()=>{
 const f=fixture({hasSession:true,enrolled:true});
 await f.api.connect();const relay=await f.api.openRelay(()=>{});f.api.stageDraft({tiles:'old principal'});
 f.db.auth.getUser=async()=>({data:{user:{id:'00000000-0000-4000-8000-000000000099'}}});
 await assert.rejects(f.api.refreshAuthorization(),/authorization changed/);
 assert.equal(relay.connected(),false);
 await assert.rejects(f.api.claim(),e=>e.code==='42501'&&/authorization changed/.test(e.message));
 await assert.rejects(f.api.openRelay(()=>{}),/authorization changed/);
 assert.deepEqual(f.api.recoveryReport().draft.world,{tiles:'old principal'});
 assert.ok(!f.calls.some(c=>c[0]==='jw_v2_save'||c[0]==='jw_v2_claim'));
});
test('retired relay cannot close successor or deliver late packets',async()=>{
 const f=fixture({hasSession:true,enrolled:true});await f.api.connect();
 const oldMessages=[],nextMessages=[],old=await f.api.openRelay(m=>oldMessages.push(m)),oldPeer=f.channels.at(-1);
 const next=await f.api.openRelay(m=>nextMessages.push(m));await old.close();
 assert.equal(old.connected(),false);assert.equal(next.connected(),true);
 oldPeer.handler({payload:{t:'input'}});f.channels.at(-1).handler({payload:{t:'input'}});
 await Promise.resolve();await Promise.resolve();
 assert.deepEqual(oldMessages,[]);assert.deepEqual(nextMessages,[{t:'input'}]);
});
