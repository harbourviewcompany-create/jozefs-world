\set ON_ERROR_STOP on
\ir ../../supabase/recovery/secure-world-v2-settlement.sql
\ir ../../supabase/recovery/secure-world-v2-settlement-batches.sql
\ir ../../supabase/recovery/secure-world-v2-settlement-batches.sql
\ir ../../supabase/recovery/secure-world-v2-settlement-auto.sql
\ir ../../supabase/recovery/secure-world-v2-settlement-auto.sql
\ir ../../supabase/recovery/secure-world-v2-settlement-garden.sql
\ir ../../supabase/recovery/secure-world-v2-settlement-garden.sql
\ir ../../supabase/recovery/secure-world-v2-settlement-logger.sql
\ir ../../supabase/recovery/secure-world-v2-settlement-logger.sql
do $$ declare w jsonb:=public.test_world();begin
 w:=w||'{"settlement":{"version":1,"site":{"id":"cabin","x":30,"y":30,"seed":42,"realm":0},"stock":{"7":3},"economy":{"worker":true,"completed":0,"order":{"kind":"saw","remaining":15}}}}'::jsonb;
 if not jw_v2_private.valid_world(w) then raise exception 'valid production snapshot rejected';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy,order,remaining}','16')) then raise exception 'invalid time accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy,worker}','false')) then raise exception 'unassigned production accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy,order,kind}','"unknown"')) then raise exception 'unknown recipe accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy,completed}','-1')) then raise exception 'negative completion accepted';end if;
 if not jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy,order,batches}','3')) then raise exception 'valid repeat order rejected';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy,order,batches}','4')) then raise exception 'oversized repeat order accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy,order,batches}','null')) then raise exception 'null repeat order accepted';end if;
 if not jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy}','{"worker":true,"completed":3,"tier":2,"order":{"kind":"charcoal","remaining":20,"batches":2}}')) then raise exception 'valid village charcoal repeat rejected';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy}','{"worker":true,"completed":2,"tier":2,"order":null}')) then raise exception 'unearned village accepted';end if;
 if not jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy}','{"worker":true,"completed":3,"tier":2,"order":null,"auto":true}')) then raise exception 'valid auto village rejected';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy}','{"worker":true,"completed":3,"tier":1,"order":null,"auto":true}')) then raise exception 'camp auto accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy}','{"worker":true,"completed":3,"tier":2,"order":null,"auto":"true"}')) then raise exception 'invalid auto flag accepted';end if;
 if not jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy}','{"worker":true,"completed":3,"tier":2,"order":null,"gardener":{"enabled":true,"remaining":12,"harvested":0}}')) then raise exception 'valid gardener rejected';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy}','{"worker":true,"completed":3,"tier":2,"order":null,"gardener":{"enabled":true,"remaining":0,"harvested":0}}')) then raise exception 'invalid garden time accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy}','{"worker":true,"completed":3,"tier":1,"order":null,"gardener":{"enabled":true,"remaining":12,"harvested":0}}')) then raise exception 'camp gardener accepted';end if;
 if not jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy}','{"worker":true,"completed":3,"tier":2,"order":null,"logger":{"enabled":true,"x":1,"y":0,"cargo":1,"target":null,"work":0,"delivered":0}}')) then raise exception 'valid logger rejected';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy}','{"worker":true,"completed":3,"tier":2,"order":null,"logger":{"enabled":true,"x":1,"y":0,"cargo":2,"target":null,"work":0,"delivered":0}}')) then raise exception 'invalid logger cargo accepted';end if;
 if not jw_v2_private.valid_world(w#-'{settlement,economy}') then raise exception 'old camp rejected';end if;
 if has_function_privilege('anon','jw_v2_private.valid_camp_economy(jsonb)','EXECUTE') then raise exception 'unexpected anonymous grant';end if;
end $$;
select 'camp production snapshot validation PASS' as result;
\ir ../../supabase/recovery/secure-world-v2-football.sql
\ir ../../supabase/recovery/secure-world-v2-football.sql
do $$ declare w jsonb:=public.test_world(); cell jsonb;begin
 w:=w||'{"creative":false,"adventureSeed":42,"realmIndex":0,"settlement":{"version":1,"site":{"id":"cabin","x":30,"y":30,"seed":42,"realm":0},"stock":{},"economy":{"worker":true,"completed":3,"tier":2,"order":null},"stadium":{"id":"stadium","x":60,"y":30,"seed":42,"realm":0}}}'::jsonb;
 if not jw_v2_private.valid_world(w) then raise exception 'valid stadium rejected';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,stadium,x}','30')) then raise exception 'overlapping stadium accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy,tier}','1')) then raise exception 'camp stadium accepted';end if;
 if jw_v2_private.construction_complete(w,'stadium') then raise exception 'unbuilt pitch complete';end if;
 for cell in select value from jsonb_array_elements(jw_v2_private.construction_cells('stadium')) loop
  w:=jsonb_set(w,array['world',(30+(cell->>1)::int)::text,(60+(cell->>0)::int)::text],cell->2);
 end loop;
 if not jw_v2_private.construction_complete(w,'stadium') then raise exception 'built pitch rejected';end if;
 update jw_v2_private.worlds set world=w where family_id='00000000-0000-4000-8000-000000000001';
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
do $$ begin
 if not public.jw_v2_award('00000000-0000-4000-8000-000000000001','block:build:stadium') then raise exception 'stadium trophy rejected';end if;
 begin perform public.jw_v2_award('00000000-0000-4000-8000-000000000001','football:village-cup:first');raise exception 'unplayed match awarded';exception when invalid_parameter_value then null;end;
end $$;
reset role;
do $$ declare w jsonb; r jsonb:='[[0,1],[1,1],[0,1],[1,1],[0,1],[1,1],[0,1],[1,1],[0,1],[1,1]]';begin
 select world into w from jw_v2_private.worlds where family_id='00000000-0000-4000-8000-000000000001';
 w:=jsonb_set(w,'{settlement,football}',jsonb_build_object('sequence',1,'rounds',r,'pending','[null,null]'::jsonb,'first',r));
 if not jw_v2_private.valid_world(w) then raise exception 'valid completed match rejected';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,football,rounds,0,0}','3')) then raise exception 'invalid shot accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,football,pending}','[0,1]')) then raise exception 'invalid pending accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,football,first}','[]')) then raise exception 'invalid first match accepted';end if;
 update jw_v2_private.worlds set world=w where family_id='00000000-0000-4000-8000-000000000001';
end $$;
set role authenticated;
do $$ begin
 if not public.jw_v2_award('00000000-0000-4000-8000-000000000001','football:village-cup:first') then raise exception 'completed cup rejected';end if;
 if public.jw_v2_award('00000000-0000-4000-8000-000000000001','football:village-cup:first') then raise exception 'duplicate cup granted';end if;
 begin perform public.jw_v2_award('00000000-0000-4000-8000-000000000002','football:village-cup:first');raise exception 'cross-family cup awarded';exception when insufficient_privilege then null;end;
end $$;
reset role;
select 'physical stadium and canonical football trophy validation PASS' as result;
