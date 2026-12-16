'use strict';
// Metadata-only SQL contract generated from the final worker and football validators.
const fs=require('node:fs'),path=require('node:path');
const FILES=['secure-world-v2-settlement-logger.sql','secure-world-v2-football.sql'];
const quote=s=>"'"+String(s).replaceAll("'","''")+"'";
function definitions(read){
 const expected=[];
 for(const file of FILES){
  const sql=read(file).replaceAll('\r\n','\n');
  for(const m of sql.matchAll(/\bcreate(?:\s+or\s+replace)?\s+function\s+jw_v2_private\.([a-z0-9_]+)\s*\(([^)]*)\)([\s\S]*?)\bas\s+\$\$([\s\S]*?)\$\$\s*;/gi)){
   const types=m[2].trim()?m[2].split(',').map(x=>{const parts=x.trim().split(/\s+/);if(parts.length!==2||!/^[a-z]+$/.test(parts[1]))throw Error('Unsupported signature');return parts[1]}).join(','):'';
   expected.push({signature:'jw_v2_private.'+m[1]+'('+types+')',body:m[4],definer:/security\s+definer/i.test(m[3])});
  }
 }
 if(expected.length!==7||new Set(expected.map(x=>x.signature)).size!==7)throw Error('Incomplete validator contract');
 return expected;
}
function buildQuery(read){
 const values=definitions(read).map(x=>'('+[quote(x.signature),quote(x.body),String(x.definer)].join(',')+')').join(',\n');
 return "with expected(signature,body,definer) as (values "+values+"), checks as ("+
 "select 'function:'||e.signature as check_id,coalesce(p.prosrc=e.body and p.prosecdef=e.definer and not has_function_privilege('anon',p.oid,'EXECUTE') and has_function_privilege('authenticated',p.oid,'EXECUTE')=e.definer and p.proconfig @> array['search_path=\"\"'],false) as pass,case when p.oid is null then 'missing' when p.prosrc<>e.body then 'body mismatch' else 'inspect privileges/configuration if failed' end as detail from expected e left join pg_proc p on p.oid=to_regprocedure(e.signature) "+
 "union all select 'award:'||a.id,exists(select 1 from jw_v2_private.achievement_catalog c where c.id=a.id and c.stars=5),'required catalog entry' from (values ('block:build:stadium'),('football:village-cup:first')) a(id)"+
 ") select check_id,pass,detail from checks order by check_id;";
}
function assess(rows,read){
 const ids=[...definitions(read).map(x=>'function:'+x.signature),'award:block:build:stadium','award:football:village-cup:first'];
 const failures=ids.filter(id=>{const r=rows.filter(x=>x.check_id===id);return r.length!==1||r[0].pass!==true;});
 if(rows.length!==ids.length)failures.push('unexpected/missing rows');
 return {pass:failures.length===0,expected:ids.length,failures};
}
const readLocal=name=>fs.readFileSync(path.join(__dirname,'..','supabase','recovery',name),'utf8');
if(require.main===module){if(process.argv[2]==='--check'){const verdict=assess(JSON.parse(fs.readFileSync(process.argv[3],'utf8')),readLocal);console.log(JSON.stringify(verdict,null,2));if(!verdict.pass)process.exitCode=1;}else process.stdout.write(buildQuery(readLocal)+'\n');}
module.exports={definitions,buildQuery,assess};
