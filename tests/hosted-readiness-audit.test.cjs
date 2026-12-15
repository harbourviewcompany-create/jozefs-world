'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path');
const A=require('../scripts/audit-hosted-readiness.cjs'),sha='a'.repeat(40),project='a'.repeat(20);
const rows=c=>['constraint','function','index','policy','table'].map(k=>'schema:'+k+'|2|'+c.repeat(64)).join('\n')+'\n';
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function fixture(){const f={'candidate-sha.txt':sha+'\n','baseline.txt':rows('a'),'upgraded-saved.txt':rows('b'),'upgrade.sql':'synthetic reference only\n'};f['archive-sha256.txt']=Object.entries(f).map(([k,v])=>hash(v)+'  artifacts/database-rehearsal/'+k).join('\n');return f;}
test('trusted archive distinguishes baseline, parity and unknown drift; rejects tampering',()=>{
 const f=fixture(),r=A.verifyReference(n=>Buffer.from(f[n]),sha);
 for(const [x,s] of [['a','matches-rehearsed-baseline'],['b','matches-rehearsed-upgraded-catalog'],['c','unreviewed-drift']])assert.equal(A.compareCatalog(r,A.parseSchema(rows(x))).status,s);
 assert.throws(()=>A.verifyReference(n=>Buffer.from(f[n]),'b'.repeat(40)));
 f['upgrade.sql']+='changed';assert.throws(()=>A.verifyReference(n=>Buffer.from(f[n]),sha));
});
test('metadata query excludes data and incomplete evidence fails',()=>{
 assert.throws(()=>A.parseSchema('schema:table|2|'+'a'.repeat(64)));assert.throws(()=>A.parseSchema(rows('a')+rows('a')));
 const sql=A.schemaQuery(fs.readFileSync(path.join(__dirname,'../tests/sql/upgrade-rehearsal-fingerprint.sql'),'utf8'));
 assert.match(sql,/^begin read only;/);assert.match(sql,/rollback;\n$/);assert.doesNotMatch(sql,/select 'worlds'|from jw_v2_private\.worlds/);
});
const config=()=>({data:{type:'project_config',id:project,attributes:{realtime:{private_only:true},api:{db_schema:'public,storage'},auth:{secret:'do not emit'}}}});
test('private-only, exposure, backup inventory and actual restore are distinct',()=>{
 const c=config(),b={pitr_enabled:false,backups:[{status:'COMPLETED',inserted_at:'2026-12-15T00:00:00Z'},{status:'FAILED',inserted_at:'2026-12-15T01:00:00Z'}]};
 const r=A.summarizeManagement(c,b,project);assert.equal(r.privateOnly,true);assert.equal(r.privateSchemaNotExposed,true);assert.equal(r.completedBackupCount,1);assert.equal(r.backupRestorationVerified,false);assert.doesNotMatch(JSON.stringify(r),/secret|do not emit/);
 c.data.attributes.api.db_schema='public, jw_v2_private';c.data.attributes.realtime.private_only=false;
 const bad=A.summarizeManagement(c,b,project);assert.equal(bad.privateOnly,false);assert.equal(bad.privateSchemaNotExposed,false);
 assert.throws(()=>A.summarizeManagement(c,b,'b'.repeat(20)));assert.throws(()=>A.summarizeManagement({},b,project));
});
test('management calls use only fixed-origin GETs; denial fails closed',async()=>{
 const calls=[],b={pitr_enabled:false,backups:[]};
 const r=await A.management(project,'synthetic-token',async(url,o)=>{calls.push([url,o.method,o.redirect]);return {ok:true,json:async()=>calls.length===1?config():b};});
 assert.deepEqual(calls,[['https://api.supabase.com/v2/projects/'+project+'/config','GET','error'],['https://api.supabase.com/v1/projects/'+project+'/database/backups','GET','error']]);
 assert.equal(r.completedBackupCount,0);assert.equal(r.backupRestorationVerified,false);
 await assert.rejects(A.management(project,'synthetic-token',async()=>({ok:false,status:403})),/HTTP 403/);
});
