\set ON_ERROR_STOP on
-- Canonical digest of all secure-world rows, including timestamps and operation hashes.
-- Only digests leave the synthetic database, not player snapshots.
with rows as (
 select 'worlds' as name,to_jsonb(t) as v from jw_v2_private.worlds t
 union all select 'devices',to_jsonb(t) from jw_v2_private.devices t
 union all select 'invites',to_jsonb(t) from jw_v2_private.invites t
 union all select 'history',to_jsonb(t) from jw_v2_private.history t
 union all select 'operations',to_jsonb(t) from jw_v2_private.operations t
 union all select 'achievements',to_jsonb(t) from jw_v2_private.achievements t
 union all select 'achievement_catalog',to_jsonb(t) from jw_v2_private.achievement_catalog t
 union all select 'legacy_sentinel',to_jsonb(t) from public.jw_rehearsal_legacy_sentinel t
), names(name) as (values ('worlds'),('devices'),('invites'),('history'),('operations'),('achievements'),('achievement_catalog'),('legacy_sentinel'))
select 'data:'||n.name,count(r.v),encode(sha256(convert_to(coalesce(jsonb_agg(r.v order by r.v::text) filter(where r.v is not null),'[]'::jsonb)::text,'UTF8')),'hex')
from names n left join rows r using(name) group by n.name order by n.name;
-- Include function bodies, effective privileges and security attributes, table RLS,
-- policy expressions and index/constraint definitions; not unstable database OIDs.
with catalog as (
 select 'function' as kind,n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')' as id,
 jsonb_build_array(pg_get_functiondef(p.oid),p.proconfig,p.prosecdef,has_function_privilege('anon',p.oid,'EXECUTE'),has_function_privilege('authenticated',p.oid,'EXECUTE')) as v
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='jw_v2_private' or (n.nspname='public' and p.proname like 'jw_v2_%')
 union all select 'table',n.nspname||'.'||c.relname,jsonb_build_array(c.relrowsecurity,c.relforcerowsecurity,has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE'),has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE')) from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind='r' and (n.nspname='jw_v2_private' or (n.nspname='realtime' and c.relname='messages'))
 union all select 'policy',schemaname||'.'||tablename||'.'||policyname,to_jsonb(p) from pg_policies p where schemaname in ('jw_v2_private','realtime')
 union all select 'index',schemaname||'.'||indexname,to_jsonb(indexdef) from pg_indexes where schemaname='jw_v2_private'
 union all select 'constraint',n.nspname||'.'||c.relname||'.'||k.conname,to_jsonb(pg_get_constraintdef(k.oid)) from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='jw_v2_private'
) select 'schema:'||kind,count(*),encode(sha256(convert_to(jsonb_agg(jsonb_build_array(id,v) order by id)::text,'UTF8')),'hex') from catalog group by kind order by kind;
