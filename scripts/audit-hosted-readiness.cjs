'use strict';
// Operator-side, read-only. Never applies migrations or emits credentials or world data.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const ROOT=path.resolve(__dirname,'..'),KINDS=['constraint','function','index','policy','table'];
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function parseSchema(text){
 const result={};for(const line of text.trim().split(/\r?\n/).filter(x=>x.startsWith('schema:'))){
  const m=/^schema:([a-z]+)\|([1-9]\d*)\|([0-9a-f]{64})$/.exec(line);
  if(!m||!KINDS.includes(m[1])||Object.hasOwn(result,m[1]))throw Error('Invalid or duplicate schema fingerprint');
  result[m[1]]={count:Number(m[2]),sha256:m[3]};
 }
 if(KINDS.some(k=>!result[k]))throw Error('Incomplete schema fingerprint');
 return result;
}
function schemaQuery(source){
 const start=source.indexOf('with catalog as (');
 if(start<0)throw Error('Missing reviewed metadata query');
 const sql=source.slice(start).trim();
 if(!sql.endsWith(';')||/\\(?:!|copy)|\b(?:insert|update|delete|alter|drop|truncate|create|grant|revoke|call)\s+(?:into|from|table|schema|function|role|policy)\b/i.test(sql))throw Error('Unexpected metadata query');
 return "begin read only;\nset local statement_timeout = '15s';\n"+sql+'\nrollback;\n';
}
function verifyReference(read,sha){
 if(!/^[0-9a-f]{40}$/.test(sha))throw Error('Invalid candidate SHA');
 const manifest=read('archive-sha256.txt').toString('utf8'),values={};
 for(const name of ['candidate-sha.txt','baseline.txt','upgraded-saved.txt','upgrade.sql']){
  const matches=manifest.split(/\r?\n/).filter(x=>x.endsWith('artifacts/database-rehearsal/'+name));
  const m=matches.length===1&&/^([0-9a-f]{64})  artifacts\/database-rehearsal\/([^/\r\n]+)$/.exec(matches[0]);
  if(!m||m[2]!==name)throw Error('Missing/invalid archive digest: '+name);
  const bytes=read(name);if(hash(bytes)!==m[1])throw Error('Archive integrity failure: '+name);
  values[name]=bytes;
 }
 if(values['candidate-sha.txt'].toString('utf8').trim()!==sha)throw Error('Different candidate');
 return {sha,baseline:parseSchema(values['baseline.txt'].toString()),upgraded:parseSchema(values['upgraded-saved.txt'].toString()),upgradeSha256:hash(values['upgrade.sql'])};
}
function compareCatalog(ref,observed){
 const diff=a=>KINDS.filter(k=>a[k].count!==observed[k].count||a[k].sha256!==observed[k].sha256);
 const baselineDifferences=diff(ref.baseline),upgradedDifferences=diff(ref.upgraded);
 return {baselineDifferences,upgradedDifferences,status:!upgradedDifferences.length?'matches-rehearsed-upgraded-catalog':!baselineDifferences.length?'matches-rehearsed-baseline':'unreviewed-drift',upgradeSha256:ref.upgradeSha256};
}
function summarizeManagement(config,backups,project){
 const a=config?.data?.attributes;
 if(config?.data?.type!=='project_config'||config?.data?.id!==project||typeof a?.realtime?.private_only!=='boolean'||typeof a?.api?.db_schema!=='string')throw Error('Unrecognized or wrong-project configuration');
 if(!Array.isArray(backups?.backups)||typeof backups.pitr_enabled!=='boolean')throw Error('Unrecognized backup inventory');
 const schemas=a.api.db_schema.split(',').map(x=>x.trim());
 const completed=backups.backups.filter(x=>x.status==='COMPLETED'&&Number.isFinite(Date.parse(x.inserted_at)));
 return {privateOnly:a.realtime.private_only,privateSchemaNotExposed:!schemas.includes('jw_v2_private'),publicSchemaExposed:schemas.includes('public'),completedBackupCount:completed.length,latestCompletedBackupUtc:completed.map(x=>new Date(x.inserted_at).toISOString()).sort().at(-1)||null,pitrEnabled:backups.pitr_enabled,backupRestorationVerified:false};
}
async function management(project,token,fetcher=fetch){
 if(!/^[a-z0-9]{20}$/.test(project)||typeof token!=='string'||!token.trim())throw Error('Valid project and read-only management token required');
 const get=async suffix=>{
  let response;try{response=await fetcher('https://api.supabase.com'+suffix,{method:'GET',headers:{Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(15000),redirect:'error'});}catch{throw Error('Management GET unavailable');}
  if(!response.ok)throw Error('Management GET denied/unavailable: HTTP '+response.status);
  try{return await response.json();}catch{throw Error('Invalid management response');}
 };
 return summarizeManagement(await get('/v2/projects/'+project+'/config'),await get('/v1/projects/'+project+'/database/backups'),project);
}
async function main(){
 const [mode,a,b,c]=process.argv.slice(2);
 if(mode==='--schema-sql'){process.stdout.write(schemaQuery(fs.readFileSync(path.join(ROOT,'tests/sql/upgrade-rehearsal-fingerprint.sql'),'utf8')));return;}
 if(mode==='--compare'){
  if(!a||!b||!c)throw Error('Supply trusted artifact directory, candidate SHA and hosted metadata output');
  const ref=verifyReference(n=>fs.readFileSync(path.join(a,n)),b),verdict=compareCatalog(ref,parseSchema(fs.readFileSync(c,'utf8')));
  console.log(JSON.stringify({candidateSha:ref.sha,...verdict,productionAuthorized:false,physicalAuthorized:false},null,2));
  if(verdict.status!=='matches-rehearsed-upgraded-catalog')process.exitCode=1;return;
 }
 if(mode==='--management'){
  const source=fs.readFileSync(path.join(ROOT,'family-cloud-config.js'),'utf8'),project=source.match(/url:'https:\/\/([a-z0-9]{20})\.supabase\.co'/)?.[1];
  if(!project||a!==project)throw Error('Explicit project must match repository hosted configuration');
  const result=await management(project,process.env.JW_READONLY_MANAGEMENT_TOKEN);
  console.log(JSON.stringify({project,observedAt:new Date().toISOString(),...result,productionAuthorized:false,physicalAuthorized:false},null,2));
  if(!result.privateOnly||!result.privateSchemaNotExposed||!result.publicSchemaExposed||!result.completedBackupCount)process.exitCode=1;return;
 }
 throw Error('Use --schema-sql, --compare <artifact directory> <SHA> <hosted output>, or --management <project ref>');
}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={parseSchema,schemaQuery,verifyReference,compareCatalog,summarizeManagement,management};
