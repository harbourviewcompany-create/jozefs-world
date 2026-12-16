'use strict';
// Read-only CI preflight, not deployment approval or hosted security certification.
const WORKFLOWS=['arena-tests.yml','family-backup-qa.yml','hosted-shared-world.yml','pages.yml','prime-offline-qa.yml','visual-regression-2026.yml','worldcore-qa.yml','block-world-smoke.yml','secure-world-candidate.yml','secure-world-local.yml','versus-qa.yml','hq21-candidate.yml'];
const BRANCH='release/hq21-secure-world-20261216';
const REQUIRED_JOB_NAMES={
 'arena-tests.yml':['arena-unit','arena-mobile'],
 'family-backup-qa.yml':['backup-qa'],
 'hosted-shared-world.yml':['hosted-read-only'],
 'pages.yml':['validate'],
 'hq21-candidate.yml':['review'],
 'prime-offline-qa.yml':['offline (chromium)','offline (webkit)'],
 'visual-regression-2026.yml':['screenshot-qa'],
 'worldcore-qa.yml':['globe'],
 'block-world-smoke.yml':['block-world','browser-performance','webkit-forensics'],
 'secure-world-candidate.yml':['isolated-database','independent-cluster-recovery'],
 'secure-world-local.yml':['local-only'],
 'versus-qa.yml':['browser-multiplayer (chromium)','browser-multiplayer (webkit)']
};
const REQUIRED_JOBS=Object.fromEntries(Object.entries(REQUIRED_JOB_NAMES).map(([name,jobs])=>[name,jobs.length]));
function evaluate({sha,pr,after,runs,jobs}){
 const failures=[],evidence={};
 if(!/^[0-9a-f]{40}$/.test(sha||'')||pr?.head?.sha!==sha||pr?.head?.ref!==BRANCH||pr?.state!=='open'||pr?.merged!==false||pr?.draft!==true||pr?.base?.ref!=='main')failures.push('active draft recovery identity changed');
 if(after?.head?.sha!==sha||after?.head?.ref!==BRANCH||after?.state!=='open'||after?.draft!==true||after?.merged!==false||after?.base?.ref!=='main')failures.push('recovery identity changed during inspection');
 for(const name of WORKFLOWS){
  const run=runs?.[name];
  if(!run||run.head_sha!==sha||run.head_branch!==BRANCH||run.event!=='pull_request'||run.status!=='completed'||run.conclusion!=='success'||!Number.isInteger(run.id)||!Number.isInteger(run.run_attempt)){failures.push(name+': missing/current run not successful');continue;}
  const all=jobs?.[name];
  if(!Array.isArray(all)){failures.push(name+': job evidence missing');continue;}
  const active=all.filter(j=>!(name==='pages.yml'&&j.name==='deploy'&&j.conclusion==='skipped'));
  if(active.length!==REQUIRED_JOBS[name]||new Set(active.map(j=>j.name)).size!==active.length||!REQUIRED_JOB_NAMES[name].every(expected=>active.some(j=>j.name===expected))){failures.push(name+': missing, duplicate or unexpected jobs');continue;}
  if(name==='pages.yml'&&(!all.some(j=>j.name==='deploy'&&j.conclusion==='skipped')||all.length!==2)){failures.push(name+': production deploy was not explicitly skipped');continue;}
  if(active.some(j=>j.status!=='completed'||j.conclusion!=='success'||!j.steps?.some(s=>s.name==='Verify exact candidate checkout'&&s.conclusion==='success'))){failures.push(name+': failed job or missing exact checkout verification');continue;}
  evidence[name]={runId:run.id,attempt:run.run_attempt,url:run.html_url,jobs:active.map(j=>({name:j.name,id:j.id,url:j.html_url}))};
 }
 return {sha,pass:failures.length===0,failures,evidence,physicalAcceptanceAuthorized:false,productionReleaseAuthorized:false};
}
async function main(){
 const repo=process.env.GITHUB_REPOSITORY,token=process.env.GITHUB_TOKEN,sha=process.argv[2];
 if(!repo||!token||!sha)throw Error('Set GITHUB_REPOSITORY/GITHUB_TOKEN and supply exact candidate SHA');
 const get=async path=>{
  const r=await fetch('https://api.github.com/repos/'+repo+path,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(15000),redirect:'error'});
  if(!r.ok)throw Error('GitHub evidence request failed: HTTP '+r.status);return r.json();
 };
 const prNumber=process.argv[3];if(!/^[1-9][0-9]*$/.test(prNumber||''))throw Error('Supply active consolidated draft PR number');
 const pr=await get('/pulls/'+prNumber),runs={},jobs={};
 for(const name of WORKFLOWS){
  const data=await get('/actions/workflows/'+encodeURIComponent(name)+'/runs?head_sha='+encodeURIComponent(sha)+'&branch='+encodeURIComponent(BRANCH)+'&event=pull_request&per_page=100');
  if(data.total_count>100)throw Error('Uninspected run history: '+name);
  const run=data.workflow_runs?.filter(r=>r.head_sha===sha&&r.head_branch===BRANCH&&r.event==='pull_request').sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt)[0];
  runs[name]=run;
  if(run?.status==='completed'&&run?.conclusion==='success'){
   const result=await get('/actions/runs/'+run.id+'/attempts/'+run.run_attempt+'/jobs?per_page=100');
   if(result.total_count>100)throw Error('Uninspected job history: '+name);jobs[name]=result.jobs;
  }
 }
 const after=await get('/pulls/'+prNumber);const verdict=evaluate({sha,pr,after,runs,jobs});
 console.log(JSON.stringify(verdict,null,2));if(!verdict.pass)process.exitCode=1;
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={WORKFLOWS,BRANCH,REQUIRED_JOBS,REQUIRED_JOB_NAMES,evaluate};
