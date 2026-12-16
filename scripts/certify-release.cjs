'use strict';
// Machine evidence plus separately reviewed operator attestations.
const WORKFLOWS=['family-backup-qa.yml','prime-offline-qa.yml','visual-regression-2026.yml','secure-world-local.yml','block-world-smoke.yml','versus-qa.yml','arena-tests.yml','hosted-shared-world.yml','secure-world-candidate.yml','worldcore-qa.yml','hq21-candidate.yml'];
const GATES=['hosted-schema-contract','private-realtime','device-authorization','backup-rollback','network-resilience','endurance','physical-two-iphone'];
function evaluate({sha,approval,workflows,attestation}){
 const failures=[];
 if(!/^[0-9a-f]{40}$/.test(sha||'')||approval!==sha)failures.push('exact candidate approval missing');
 for(const name of WORKFLOWS){
  const run=workflows?.[name];
  if(!run||run.head_sha!==sha||run.head_branch!=='main'||!['push','workflow_dispatch'].includes(run.event)||run.status!=='completed'||run.conclusion!=='success')failures.push('workflow '+name);
 }
 if(attestation?.sha!==sha)failures.push('attestation SHA mismatch');
 for(const gate of GATES){
  const entry=attestation?.gates?.[gate];
  if(entry?.result!=='PASS'||typeof entry.evidence!=='string'||!entry.evidence.trim())failures.push('attestation '+gate);
 }
 return {pass:failures.length===0,failures};
}
async function main(){
 const {GITHUB_SHA:sha,JW_APPROVED_SHA:approval,GITHUB_REPOSITORY:repo,GITHUB_TOKEN:token}=process.env;
 if(!token||!repo||process.env.GITHUB_REF!=='refs/heads/main'||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||sha!==approval)throw Error('Explicit same-SHA main dispatch required');
 let attestation;try{attestation=JSON.parse(process.env.JW_RELEASE_ATTESTATION||'null');}catch{throw Error('Invalid attestation');}
 const workflows={};
 for(const name of WORKFLOWS){
  const url='https://api.github.com/repos/'+repo+'/actions/workflows/'+encodeURIComponent(name)+'/runs?head_sha='+encodeURIComponent(sha)+'&branch=main&per_page=50';
  const response=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!response.ok)throw Error('Cannot verify '+name+': HTTP '+response.status);
  const body=await response.json();
  workflows[name]=body.workflow_runs?.filter(r=>r.head_sha===sha&&r.head_branch==='main'&&['push','workflow_dispatch'].includes(r.event)).sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt)[0];
 }
 const result=evaluate({sha,approval,workflows,attestation});console.log(JSON.stringify({sha,...result}));if(!result.pass)process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={WORKFLOWS,GATES,evaluate};
