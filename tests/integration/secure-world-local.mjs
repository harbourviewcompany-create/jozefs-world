// No hosted credentials, npm dependencies or live player records.
// Exercises actual Auth/PostgREST and Phoenix Realtime protocol in the disposable CLI stack.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {rehearseLegacyMigration,verifyMigration} from '../../src/legacy-world-migration.mjs';
import {createRequire} from 'node:module';
const C=createRequire(import.meta.url)('../../block-world-construction.js');
const base=new URL(process.env.API_URL||'http://127.0.0.1:54321');
if(base.protocol!=='http:'||!['127.0.0.1','localhost'].includes(base.hostname))throw Error('Refusing non-local Supabase URL');
const key=process.env.ANON_KEY||process.env.PUBLISHABLE_KEY;
if(!key)throw Error('Missing local public API key');
const family='00000000-0000-4000-8000-000000000001';
async function req(path,token,body){
 const r=await fetch(new URL(path,base),{method:body===undefined?'GET':'POST',headers:{apikey:key,Authorization:'Bearer '+(token||key),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 let data;try{data=await r.json();}catch{data=null;}
 return {ok:r.ok,status:r.status,data};
}
async function signup(){const result=await req('/auth/v1/signup',null,{data:{test:true}});assert.ok(result.ok,'anonymous signup HTTP '+result.status);assert.ok(result.data?.access_token,'missing anonymous session');return result.data.access_token;}
async function rpc(token,name,args,allow=true){const r=await req('/rest/v1/rpc/'+name,token,args);assert.equal(r.ok,allow,name+' HTTP '+r.status+' '+(r.data?.code||''));return r.data;}
const daddy=await signup(),jozef=await signup(),outsider=await signup();
assert.equal((await rpc(daddy,'jw_v2_enroll',{p_token:'a'.repeat(64)})).player,'Daddy');
assert.equal((await rpc(jozef,'jw_v2_enroll',{p_token:'b'.repeat(64)})).player,'Jozef');
await rpc(outsider,'jw_v2_enroll',{p_token:'a'.repeat(64)},false);
await rpc(outsider,'jw_v2_read',{p_family:family},false);
await rpc(null,'jw_v2_read',{p_family:family},false);
assert.equal((await rpc(daddy,'jw_v2_identity',{})).player,'Daddy');
assert.equal((await rpc(jozef,'jw_v2_identity',{})).player,'Jozef');
assert.equal(await rpc(daddy,'jw_v2_claim',{p_family:family}),true);
assert.equal(await rpc(jozef,'jw_v2_claim',{p_family:family}),false);
const world={w:180,h:72,world:Array.from({length:72},()=>Array(180).fill(0)),surface:Array(180).fill(40),players:[{x:40,y:40,health:100,inventory:{7:10}},{x:80,y:40,health:100,inventory:{7:10}}]};
const operation=randomUUID(),args={p_family:family,p_operation:operation,p_revision:0,p_world:world};
assert.equal(await rpc(daddy,'jw_v2_save',args),1);
assert.equal(await rpc(daddy,'jw_v2_save',args),1);
assert.equal((await rpc(jozef,'jw_v2_read',{p_family:family})).revision,1);
await rpc(jozef,'jw_v2_save',{...args,p_operation:randomUUID(),p_revision:1},false);
await rpc(daddy,'jw_v2_save',{...args,p_operation:randomUUID()},false);
const award={p_family:family,p_achievement:'block:build:cabin'};
await rpc(daddy,'jw_v2_award',award,false);
const built=structuredClone(world);built.adventureSeed=42;built.realmIndex=0;
built.constructionProject=C.start('cabin',{world:built.world,surface:built.surface,playerX:40*40,seed:42,realm:0});
assert.ok(built.constructionProject);
for(const cell of C.plan(built.constructionProject,built.w,built.h))built.world[cell.y][cell.x]=cell.id;
assert.equal(await rpc(daddy,'jw_v2_save',{...args,p_operation:randomUUID(),p_revision:1,p_world:built}),2);
assert.equal(await rpc(daddy,'jw_v2_award',award),true);
assert.equal(await rpc(jozef,'jw_v2_award',award),false);
assert.equal((await rpc(jozef,'jw_v2_progress',{p_family:family})).xp,50);
await rpc(outsider,'jw_v2_progress',{p_family:family},false);
const history=await rpc(daddy,'jw_v2_history_list',{p_family:family,p_before:null,p_limit:10});
assert.deepEqual(history.map(v=>v.revision),[2,1]);await rpc(outsider,'jw_v2_history_read',{p_family:family,p_revision:1},false);
const historical=await rpc(daddy,'jw_v2_history_read',{p_family:family,p_revision:1});
assert.equal(await rpc(daddy,'jw_v2_save',{...args,p_operation:randomUUID(),p_revision:2,p_world:historical}),3);
assert.deepEqual(await rpc(daddy,'jw_v2_history_read',{p_family:family,p_revision:2}),built);
console.log('Actual anonymous authentication, enrollment, access denial, transactional saves, shared reward and non-destructive historical recovery PASS');
// Explicit synthetic migration rehearsal using a revision that contains real construction.
const source=structuredClone(built);
source.questStage=2;source.goals={wood:8,build:12,explore:0,diamond:0,portal:0};source.achievements=['Forest Expedition'];
source.realmArchive={version:1,baseSeed:42,realms:{1:{seed:43,world:structuredClone(world.world),surface:world.surface.slice(),players:[{x:40,y:40},{x:80,y:40}]}}};
assert.equal(await rpc(daddy,'jw_v2_save',{...args,p_operation:randomUUID(),p_revision:3,p_world:source}),4);
const plan=rehearseLegacyMigration(source);assert.equal(verifyMigration(plan),true);
assert.equal(await rpc(daddy,'jw_v2_save',{...args,p_operation:randomUUID(),p_revision:4,p_world:plan.candidate}),5);
const migrated=await rpc(jozef,'jw_v2_read',{p_family:family});assert.deepEqual(migrated.world,plan.candidate);
assert.deepEqual(await rpc(daddy,'jw_v2_history_read',{p_family:family,p_revision:4}),source);
assert.equal((await rpc(jozef,'jw_v2_progress',{p_family:family})).xp,50);
assert.equal(await rpc(daddy,'jw_v2_save',{...args,p_operation:randomUUID(),p_revision:5,p_world:source}),6);
assert.deepEqual((await rpc(jozef,'jw_v2_read',{p_family:family})).world,source);
assert.deepEqual(await rpc(daddy,'jw_v2_history_read',{p_family:family,p_revision:5}),plan.candidate);
assert.equal((await rpc(jozef,'jw_v2_progress',{p_family:family})).xp,50);
console.log('Actual synthetic 180x72 to 280x110 migration and non-destructive rollback with realm archive and reward preservation PASS');
const sockets=[];
async function socket(token){
 const url=new URL('/realtime/v1/websocket',base);url.protocol='ws:';url.searchParams.set('apikey',key);url.searchParams.set('vsn','1.0.0');
 const ws=new WebSocket(url);sockets.push(ws);const replies=new Map(),events=[],joins=new Map();let ref=0;
 ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.event==='phx_reply'&&replies.has(m.ref)){replies.get(m.ref)(m.payload);replies.delete(m.ref);}else events.push(m);});
 await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('WebSocket open timeout')),10000);ws.addEventListener('open',()=>{clearTimeout(t);resolve();},{once:true});ws.addEventListener('error',()=>{clearTimeout(t);reject(Error('WebSocket connect error'));},{once:true});});
 function send(topic,event,payload){const id=String(++ref);if(event==='phx_join')joins.set(topic,id);return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{replies.delete(id);reject(Error(event+' reply timeout on '+topic));},10000);replies.set(id,p=>{clearTimeout(timer);resolve(p);});ws.send(JSON.stringify({topic,event,payload,ref:id,join_ref:joins.get(topic)}));});}
 return {join:topic=>send(topic,'phx_join',{config:{private:true,broadcast:{ack:true,self:false},presence:{enabled:false,key:''},postgres_changes:[]},access_token:token}),broadcast:(topic,payload)=>send(topic,'broadcast',{type:'broadcast',event:'game',payload}),events};
}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const topic='realtime:jw-v2:'+family+':Daddy';
try{
 const d=await socket(daddy),j=await socket(jozef),o=await socket(outsider);
 assert.equal((await d.join(topic)).status,'ok','authorized sender joins');
 assert.equal((await j.join(topic)).status,'ok','authorized partner receives');
 const denied=await o.join(topic);assert.notEqual(denied.status,'ok','outsider private subscription must fail');
 console.log('Private join and outsider denial PASS');
 const nonce=randomUUID();
 assert.equal((await d.broadcast(topic,{t:'state',nonce})).status,'ok','authorized role publishes');
 for(let i=0;i<50&&!j.events.some(m=>m.event==='broadcast'&&m.payload?.payload?.nonce===nonce);i++)await wait(100);
 assert.ok(j.events.some(m=>m.event==='broadcast'&&m.payload?.payload?.nonce===nonce),'real authorized broadcast received');
 console.log('Authorized broadcast acknowledgement and receipt PASS');
 // Some server builds drop a forbidden broadcast without a reply. A timeout alone
 // is not proof: prove non-delivery and a subsequent positive control on the same sockets.
 const ownTopic='realtime:jw-v2:'+family+':Jozef';
 assert.equal((await j.join(ownTopic)).status,'ok','partner joins own sender channel');
 assert.equal((await d.join(ownTopic)).status,'ok','partner receiver joins');
 const spoof=randomUUID();let denial;
 try{denial=await j.broadcast(topic,{t:'state',nonce:spoof});}
 catch(error){if(!String(error).includes('broadcast reply timeout on '+topic))throw error;denial={status:'no-ack'};}
 assert.notEqual(denial.status,'ok','opposite role cannot publish');
 const control=randomUUID();
 assert.equal((await j.broadcast(ownTopic,{t:'state',nonce:control})).status,'ok','same sender can publish to own role');
 for(let i=0;i<50&&!d.events.some(m=>m.event==='broadcast'&&m.payload?.payload?.nonce===control);i++)await wait(100);
 assert.ok(d.events.some(m=>m.event==='broadcast'&&m.payload?.payload?.nonce===control),'same receiver received positive control');
 assert.ok(!d.events.some(m=>m.event==='broadcast'&&m.payload?.payload?.nonce===spoof),'forbidden spoof did not reach partner');
 console.log('Forbidden publish outcome: '+denial.status+'; same-socket positive control PASS');
 console.log('Actual private Realtime join, broadcast and role-specific publish denial PASS');
}finally{for(const ws of sockets)ws.close();}

// Operator-only local replacement. Never execute against a linked/remote database.
const dbURL=process.env.DB_URL;if(!/^postgresql:\/\/[^@]+@(?:127\.0\.0\.1|localhost):\d+\//.test(dbURL||''))throw Error('Refusing non-local replacement rehearsal');
const old=(await req('/auth/v1/user',daddy)).data.id;
assert.match(old,/^[0-9a-f-]{36}$/i);
const token='9'.repeat(64);
await rpc(daddy,'replace_device',{},false);
execFileSync('psql',[dbURL,'-v','ON_ERROR_STOP=1','-At','-c',"select jw_v2_private.replace_device('"+family+"','"+old+"',sha256(convert_to(repeat('9',64),'UTF8')),clock_timestamp()+interval '30 minutes')"],{stdio:['ignore','pipe','pipe']});
await rpc(daddy,'jw_v2_identity',{},false);await rpc(daddy,'jw_v2_claim',{p_family:family},false);await rpc(daddy,'jw_v2_history_list',{p_family:family,p_before:null,p_limit:10},false);
const replacement=await signup();assert.equal((await rpc(replacement,'jw_v2_enroll',{p_token:token})).player,'Daddy');
assert.equal((await rpc(jozef,'jw_v2_identity',{})).relay_epoch,1);
assert.equal(await rpc(replacement,'jw_v2_claim',{p_family:family}),true);
assert.deepEqual((await rpc(replacement,'jw_v2_read',{p_family:family})).world,source);
assert.equal((await rpc(replacement,'jw_v2_progress',{p_family:family})).xp,50);
try{const oldSocket=await socket(daddy),newSocket=await socket(replacement),partner=await socket(jozef),current=topic+':e1';
 assert.notEqual((await oldSocket.join(current)).status,'ok');
 assert.notEqual((await partner.join(topic)).status,'ok');
 assert.equal((await newSocket.join(current)).status,'ok');assert.equal((await partner.join(current)).status,'ok');
 const nonce=randomUUID();assert.equal((await newSocket.broadcast(current,{t:'state',nonce})).status,'ok');
 for(let i=0;i<50&&!partner.events.some(m=>m.event==='broadcast'&&m.payload?.payload?.nonce===nonce);i++)await wait(100);
 assert.ok(partner.events.some(m=>m.event==='broadcast'&&m.payload?.payload?.nonce===nonce));
 console.log('Actual operator-only replacement, rotated private topics and retained world/progression PASS');
}finally{for(const ws of sockets)ws.close();}
