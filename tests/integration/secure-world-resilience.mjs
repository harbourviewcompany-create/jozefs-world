// Actual HTTP transport faults against disposable Auth/PostgREST; no production connections.
// The client uses its real immutable journal with an injected HTTP adapter and in-memory
// durable-storage interface across client instances. Real browser persistence is tested separately.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {execFileSync} from 'node:child_process';
import {createSecureWorldClient} from '../../src/secure-world-client.mjs';
import {runEndurance} from './secure-world-endurance.mjs';
const base=new URL(process.env.API_URL||'http://127.0.0.1:54321');
const dbURL=process.env.DB_URL;
if(base.protocol!=='http:'||!['127.0.0.1','localhost'].includes(base.hostname)||!/^postgresql:\/\/[^@]+@(?:127\.0\.0\.1|localhost):\d+\//.test(dbURL||''))throw Error('Refuse non-local resilience test');
const key=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY;
if(!key)throw Error('Missing local public key');
const family='00000000-0000-4000-8000-000000000005';
const sql=query=>execFileSync('psql',[dbURL,'-X','-v','ON_ERROR_STOP=1','-At','-c',query],{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
sql("insert into jw_v2_private.worlds(family_id) values ('"+family+"'); insert into jw_v2_private.invites(token_hash,family_id,player,expires_at) values (sha256(convert_to(repeat('1',64),'UTF8')),'"+family+"','Daddy',now()+interval '1 hour'),(sha256(convert_to(repeat('2',64),'UTF8')),'"+family+"','Jozef',now()+interval '1 hour');");
async function request(path,token,args,endpoint=base){
 const r=await fetch(new URL(path,endpoint),{method:args===undefined?'GET':'POST',headers:{apikey:key,Authorization:'Bearer '+(token||key),'Content-Type':'application/json'},body:args===undefined?undefined:JSON.stringify(args),signal:AbortSignal.timeout(15000),redirect:'error'});
 let data;try{data=await r.json();}catch{data=null;}
 return {ok:r.ok,status:r.status,data};
}
async function signup(){
 const r=await request('/auth/v1/signup',null,{data:{resilience_test:true}});
 assert.ok(r.ok&&r.data?.access_token&&r.data.user?.id,'local synthetic signup failed');
 return {token:r.data.access_token,uid:r.data.user.id};
}
async function rpc(actor,name,args,code){
 const r=await request('/rest/v1/rpc/'+name,actor?.token,args);
 if(code){assert.equal(r.ok,false,name+' unexpectedly succeeded');assert.equal(r.data?.code,code,name+' wrong error');return r.data;}
 assert.ok(r.ok,name+' HTTP '+r.status+' '+(r.data?.code||''));return r.data;
}
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
let fault=null;const observations=[];
const server=createServer(async(req,res)=>{
 try{
  if(req.method!=='POST'||!/^\/rest\/v1\/rpc\/jw_v2_[a-z_]+$/.test(req.url||'')){res.writeHead(404).end();return;}
  const chunks=[];let length=0;
  for await(const part of req){length+=part.length;if(length>2000000)throw Error('oversized test request');chunks.push(part);}
  const body=Buffer.concat(chunks);
  const selected=req.url==='/rest/v1/rpc/jw_v2_save'?fault:null;
  const mode=typeof selected==='string'?selected:selected?.mode;
  if(selected)fault=null; // Consume exactly once; never fault unrelated RPCs.
  if(mode==='before-forward'){
   observations.push({mode,forwarded:false});
   req.socket.destroy();return;
  }
  const forward=()=>fetch(new URL(req.url,base),{method:'POST',headers:{apikey:key,Authorization:req.headers.authorization,'Content-Type':'application/json'},body,redirect:'error',signal:AbortSignal.timeout(15000)});
  if(mode==='delay'){await new Promise(resolve=>setTimeout(resolve,selected.ms));observations.push({mode,ms:selected.ms});}
  const upstream=await forward();
  const bytes=Buffer.from(await upstream.arrayBuffer());
  if(mode==='duplicate'){
   const second=await forward();const repeated=Buffer.from(await second.arrayBuffer());
   assert.equal(upstream.status,200);assert.equal(second.status,upstream.status);assert.equal(repeated.toString(),bytes.toString());
   observations.push({mode,status:second.status,revision:JSON.parse(bytes.toString())});
  }
  if(mode==='after-commit'){
   observations.push({mode,forwarded:true,status:upstream.status,revision:JSON.parse(bytes.toString())});
   req.socket.destroy();return;
  }
  res.writeHead(upstream.status,{'Content-Type':'application/json'});res.end(bytes);
 }catch{if(!res.headersSent)res.writeHead(502);res.end();}
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const proxy=new URL('http://127.0.0.1:'+server.address().port);
function client(actor,store){
 const db={auth:{getSession:async()=>({data:{session:{user:{id:actor.uid}}}}),getUser:async()=>{const r=await request('/auth/v1/user',actor.token);return r.ok?{data:{user:r.data}}:{error:{code:r.data?.code||'AUTH'}};}},
  rpc:async(name,args)=>{try{const r=await request('/rest/v1/rpc/'+name,actor.token,args,proxy);return r.ok?{data:r.data}:{error:{code:r.data?.code||'HTTP'}};}catch{return {error:{code:'NETWORK'}};}},
  removeChannel:async()=>{}};
 return createSecureWorldClient({db,storage:store,randomUUID});
}
const world={w:180,h:72,world:Array.from({length:72},()=>Array(180).fill(0)),surface:Array(180).fill(40),players:[{x:40,y:40,health:100,inventory:{7:10}},{x:80,y:40,health:100,inventory:{7:10}}]};
const edit=(w,x)=>{const v=structuredClone(w);v.world[40][x]=7;v.players[0].inventory[7]--;return v;};
const read=actor=>rpc(actor,'jw_v2_read',{p_family:family});
const assertCounts=revision=>{
 const q=sql("select (select revision from jw_v2_private.worlds where family_id='"+family+"'),(select count(*) from jw_v2_private.history where family_id='"+family+"'),(select count(*) from jw_v2_private.operations where family_id='"+family+"')");
 assert.equal(q,[revision,revision,revision].join('|'),'durable revision/history/receipt counts differ');
};
try{
 const daddy=await signup(),jozef=await signup(),outsider=await signup();
 const ds=storage(),js=storage();let d=client(daddy,ds),j=client(jozef,js);
 await d.connect({invitation:'1'.repeat(64)});await j.connect({invitation:'2'.repeat(64)});
 // Both contenders are dispatched without awaiting the other; PostgreSQL row CAS decides.
 const claims=await Promise.all([d.claim(),j.claim()]);
 assert.equal(claims.filter(Boolean).length,1,'lease race must have one winner');
 if(claims[1]){assert.equal(await j.release(),true);assert.equal(await d.claim(),true);}
 assert.equal(await d.save(world),1);assertCounts(1);
 // A real transport disconnection before forwarding: no RPC reaches the server.
 const first=edit(world,10);fault='before-forward';
 await assert.rejects(d.save(first),e=>e.code==='NETWORK');
 assert.deepEqual(observations.at(-1),{mode:'before-forward',forwarded:false});
 const op1=structuredClone(d.pending());assertCounts(1);
 assert.deepEqual((await read(jozef)).world,world);
 d=client(daddy,ds);await d.connect();assert.deepEqual(d.pending(),op1);
 assert.equal(await d.save(),2);assert.equal(d.pending(),null);assertCounts(2);
 assert.deepEqual((await read(jozef)).world,first);
 console.log('RESILIENCE real pre-forward disconnect and immutable journal recovery PASS');
 // A real socket termination after successful upstream response: commit occurred,
 // but the player never receives the response. Retry the SAME operation across reload.
 const second=edit(first,11);fault='after-commit';
 await assert.rejects(d.save(second),e=>e.code==='NETWORK');
 assert.deepEqual(observations.at(-1),{mode:'after-commit',forwarded:true,status:200,revision:3});
 const op2=structuredClone(d.pending());assertCounts(3);
 assert.deepEqual((await read(jozef)).world,second);
 d=client(daddy,ds);await d.connect();assert.deepEqual(d.pending(),op2);
 assert.equal(await d.save(),3);assertCounts(3);assert.equal(d.pending(),null);
 console.log('RESILIENCE real post-commit response loss and exactly-once replay PASS');
 // Two independent client journals on the same enrolled principal: concurrent,
 // incompatible coupled inventory/terrain edits. Never guess which side to merge.
 const left=client(daddy,storage()),right=client(daddy,storage());await Promise.all([left.connect(),right.connect()]);
 const candidates=[edit(second,12),edit(second,13)];
 const results=await Promise.allSettled([left.save(candidates[0]),right.save(candidates[1])]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1,'one CAS winner required');
 const lost=results.findIndex(x=>x.status==='rejected'),winner=1-lost,loser=[left,right][lost];
 assert.equal(results[winner].value,4);assert.equal(results[lost].reason.code,'40001');
 const pending=structuredClone(loser.pending());assert.deepEqual(pending.world,candidates[lost]);
 const resolution=await loser.reconcilePending();assert.equal(resolution.status,'conflict');
 assert.deepEqual(loser.pending(),pending);assertCounts(4);
 assert.deepEqual((await read(jozef)).world,candidates[winner]);
 assert.deepEqual(await rpc(jozef,'jw_v2_history_read',{p_family:family,p_revision:3}),second);
 await rpc(jozef,'jw_v2_save',{p_family:family,p_operation:randomUUID(),p_revision:4,p_world:second},'42501');
 console.log('RESILIENCE concurrent CAS saves, one winner and retained conflicting draft PASS');
 // A pending journal across device revocation must never be adopted by the new
 // principal. Keep the old client/report accessible for deliberate offline recovery.
 d=client(daddy,ds);await d.connect();const oldDraft=edit(candidates[winner],14);
 d.stageDraft(oldDraft);fault='before-forward';
 await assert.rejects(d.save(oldDraft),e=>e.code==='NETWORK');
 const oldPending=structuredClone(d.pending());assertCounts(4);
 const replacement=await signup();assert.match(daddy.uid,/^[0-9a-f-]{36}$/i);
 const replaceToken='3'.repeat(64);
 assert.equal(sql("select jw_v2_private.replace_device('"+family+"','"+daddy.uid+"',sha256(convert_to(repeat('3',64),'UTF8')),clock_timestamp()+interval '30 minutes')"),'1');
 await assert.rejects(d.refreshAuthorization(),e=>e.code==='42501');
 await assert.rejects(d.save(),e=>e.code==='42501');
 assert.deepEqual(d.pending(),oldPending);
 assert.deepEqual(d.recoveryReport().pending,oldPending);
 assert.deepEqual(d.recoveryReport().draft.world,oldDraft);
 // Even the old, already committed operation cannot bypass revocation.
 await rpc(daddy,'jw_v2_save',{p_family:family,p_operation:op2.operation,p_revision:op2.revision,p_world:op2.world},'42501');
 await rpc(daddy,'jw_v2_read',{p_family:family},'42501');
 await rpc(daddy,'jw_v2_history_read',{p_family:family,p_revision:1},'42501');
 await rpc(daddy,'jw_v2_claim',{p_family:family},'42501');
 assert.equal(await j.refreshAuthorization(),true);
 // Intentionally reuse the old storage adapter to prove UID-scoped isolation.
 const next=client(replacement,ds);const enrolled=await next.connect({invitation:replaceToken});
 assert.equal(enrolled.identity.player,'Daddy');assert.equal(enrolled.identity.relayEpoch,1);
 assert.equal(next.hasRecovery(),false);assert.equal(next.pending(),null);
 assert.deepEqual(d.pending(),oldPending);
 await rpc(outsider,'jw_v2_enroll',{p_token:replaceToken},'42501');
 assert.equal(await next.claim(),true);assert.deepEqual(enrolled.world,candidates[winner]);
 const resumed=edit(enrolled.world,15);assert.equal(await next.save(resumed),5);assertCounts(5);
 assert.deepEqual((await read(jozef)).world,resumed);
 assert.deepEqual(await rpc(jozef,'jw_v2_history_read',{p_family:family,p_revision:4}),candidates[winner]);
 await rpc(outsider,'jw_v2_read',{p_family:family},'42501');
 assert.deepEqual(d.pending(),oldPending);
 console.log('RESILIENCE device revocation with pending journal, epoch rotation, UID isolation and resumed save PASS');
 console.log('RESILIENCE PASS: pre/post commit transport loss, concurrent claims/saves, preserved conflict, revoked device and replacement');
 if(process.env.JW_ENDURANCE==='1')await runEndurance({base,key,family,actors:[replacement,jozef],clients:[next,j],stores:[ds,js],client,read,rpc,assertCounts,setFault:value=>{assert.equal(fault,null);fault=value;},observations,sql});
}finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
