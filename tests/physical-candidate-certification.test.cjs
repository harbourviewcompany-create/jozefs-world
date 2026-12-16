'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {WORKFLOWS,BRANCH,REQUIRED_JOB_NAMES,evaluate}=require('../scripts/certify-physical-candidate.cjs');
const sha='a'.repeat(40);
function fixture(){
 const pr={head:{sha,ref:BRANCH},base:{ref:'main'},state:'open',merged:false,draft:true},runs={},jobs={};
 for(const name of WORKFLOWS){
  runs[name]={head_sha:sha,head_branch:BRANCH,event:'pull_request',status:'completed',conclusion:'success',id:1,run_attempt:1};
  jobs[name]=REQUIRED_JOB_NAMES[name].map((jobName,i)=>({id:i+1,name:jobName,status:'completed',conclusion:'success',steps:[{name:'Verify exact candidate checkout',conclusion:'success'}]}));
  if(name==='pages.yml')jobs[name].push({name:'deploy',conclusion:'skipped'});
 }
 return {sha,pr,after:structuredClone(pr),runs,jobs};
}
test('all exact-head checks pass without authorizing physical or production use',()=>{const r=evaluate(fixture());assert.equal(r.pass,true);assert.equal(r.physicalAcceptanceAuthorized,false);assert.equal(r.productionReleaseAuthorized,false);});
test('each mandatory workflow must be current, complete and successful',()=>{for(const name of WORKFLOWS){for(const change of [{head_sha:'b'.repeat(40)},{status:'in_progress'},{conclusion:'failure'},{conclusion:'cancelled'},{conclusion:'skipped'},{event:'push'}]){const x=fixture();Object.assign(x.runs[name],change);assert.equal(evaluate(x).pass,false);}const x=fixture();delete x.runs[name];assert.equal(evaluate(x).pass,false);}});
test('missing exact checkout, job or engine fails closed',()=>{for(const name of WORKFLOWS){const x=fixture();x.jobs[name][0].steps=[];assert.equal(evaluate(x).pass,false);const y=fixture();y.jobs[name].shift();assert.equal(evaluate(y).pass,false);}const z=fixture();z.jobs['versus-qa.yml'][0].name='other';assert.equal(evaluate(z).pass,false);});
test('moving candidate, merged PR or unexpected deployment fails',()=>{for(const patch of [{head:{sha:'b'.repeat(40),ref:BRANCH}},{state:'closed'},{merged:true},{draft:false}]){const x=fixture();Object.assign(x.after,patch);assert.equal(evaluate(x).pass,false);}const x=fixture();x.jobs['pages.yml'].at(-1).conclusion='success';assert.equal(evaluate(x).pass,false);});

test('Prime requires both browser engines and every workflow requires exact job names',()=>{const p=fixture();assert.equal(p.jobs['prime-offline-qa.yml'].length,2);for(const name of WORKFLOWS){const x=fixture();x.jobs[name][0].name='unexpected-job';assert.equal(evaluate(x).pass,false,name);const y=fixture();y.jobs[name].push({...y.jobs[name][0]});assert.equal(evaluate(y).pass,false,name);}const missing=fixture();missing.jobs['prime-offline-qa.yml'].pop();assert.equal(evaluate(missing).pass,false);});
