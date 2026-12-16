'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {configFromSource,preflight,transportReason}=require('../scripts/check-hosted-shared-world.cjs');
const config={endpoint:'https://testproject.supabase.co',key:'sb_publishable_synthetic'};
const response=(status,data)=>({status,ok:status>=200&&status<300,json:async()=>data});
const settings=response(200,{external:{anonymous_users:true},disable_signup:false}),denial=response(401,{code:'42501'});
function fixture(replies){const calls=[],logs=[];return {calls,logs,run:()=>preflight({...config,log:x=>logs.push(x),request:async(url,options)=>{calls.push({url,options});const next=replies.shift();if(next instanceof Error)throw next;return next;}})};}
test('exact read-only probes require database-level denial and do not authorize release',async()=>{
 const f=fixture([settings,denial]),result=await f.run();
 assert.deepEqual(result,{anonymousEnrollment:true,anonymousRpcDenied:true,privateRealtimeVerified:false,productionReleaseAuthorized:false});
 assert.deepEqual(f.calls.map(c=>[c.url,c.options.method??'GET']),[[config.endpoint+'/auth/v1/settings','GET'],[config.endpoint+'/rest/v1/rpc/jw_v2_identity','POST']]);
 assert.ok(f.calls.every(c=>c.options.redirect==='error'&&c.options.signal));
 assert.equal(f.calls[1].options.body,'{}');assert.ok(f.logs.every(x=>!x.includes(config.key)));
});
test('generic gateway rejection, missing endpoint, unexpected success and malformed denial fail closed',async()=>{
 for(const denied of [response(401,{code:'PGRST301'}),response(403,{}),response(404,{code:'PGRST202'}),response(200,{code:'42501'}),response(503,{}),{status:401,json:async()=>{throw Error('bad JSON')}}]){
  await assert.rejects(fixture([settings,denied]).run(),/not verified|invalid JSON/);
 }
});
test('network diagnostics distinguish stages and redact raw causes without retry',async()=>{
 const e=new Error('secret in raw fetch error',{cause:{code:'ENOTFOUND'}});
 for(const [replies,stage,count] of [[[e],'Hosted Auth settings',1],[[settings,e],'Hosted unauthenticated identity',2]]){
  const f=fixture(replies);await assert.rejects(f.run(),err=>err.message.includes(stage)&&err.message.includes('ENOTFOUND')&&!err.message.includes('secret'));assert.equal(f.calls.length,count);
 }
 assert.equal(transportReason({name:'TimeoutError'}),'request-timeout');
 assert.equal(transportReason({cause:{code:'unknown sensitive string'}}),'unclassified-transport-error');
});
test('disabled enrollment or unavailable Auth settings cannot pass',async()=>{
 await assert.rejects(fixture([response(200,{external:{anonymous_users:false}}),denial]).run(),/not enabled/);
 await assert.rejects(fixture([response(503,{})]).run(),/HTTP 503/);
 assert.throws(()=>configFromSource("url:'https://example.com',publishableKey:'sb_secret_fake'"));
});
