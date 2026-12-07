\set ON_ERROR_STOP on
\ir ../../supabase/recovery/secure-world-v2-progression.sql
-- Previous test revoked Daddy, so restore the synthetic fixture for concurrent authors.
update jw_v2_private.devices set revoked_at=null where uid='00000000-0000-4000-8000-000000000010';
create function jw_v2_private.fixture_build(p_id text) returns jsonb language plpgsql as $$
declare w jsonb:=public.test_world();cell jsonb;
begin
 w:=w||jsonb_build_object('adventureSeed',42,'realmIndex',0,'constructionProject',jsonb_build_object('id',p_id,'x',30,'y',30,'seed',42,'realm',0));
 for cell in select value from jsonb_array_elements(jw_v2_private.construction_cells(p_id)) loop
  w:=jsonb_set(w,array['world',(30+(cell->>1)::int)::text,(30+(cell->>0)::int)::text],cell->2);
 end loop;
 return w;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000010',false);
do $$ begin
 begin perform public.jw_v2_award('00000000-0000-4000-8000-000000000001','block:build:cabin');raise exception 'reward without saved structure';exception when invalid_parameter_value then null;end;
end $$;
reset role;
update jw_v2_private.worlds set world=jw_v2_private.fixture_build('cabin') where family_id='00000000-0000-4000-8000-000000000001';
set role authenticated;
do $$ begin
 if not public.jw_v2_award('00000000-0000-4000-8000-000000000001','block:build:cabin') then raise exception 'first award failed';end if;
end $$;
reset role;
update jw_v2_private.worlds set world=jw_v2_private.fixture_build('bridge') where family_id='00000000-0000-4000-8000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
do $$ declare p jsonb;begin
 if public.jw_v2_award('00000000-0000-4000-8000-000000000001','block:build:cabin') then raise exception 'duplicate reward';end if;
 if not public.jw_v2_award('00000000-0000-4000-8000-000000000001','block:build:bridge') then raise exception 'second award failed';end if;
 p:=public.jw_v2_progress('00000000-0000-4000-8000-000000000001');
 if (p->>'xp')::integer<>100 or (p->>'stars')::integer<>10 or (select count(*) from jsonb_object_keys(p->'completed'))<>2 then raise exception 'progress aggregation failed';end if;
 begin perform public.jw_v2_award('00000000-0000-4000-8000-000000000001','not-in-catalog');raise exception 'unlisted reward allowed';exception when invalid_parameter_value then null;end;
 begin perform public.jw_v2_progress('00000000-0000-4000-8000-000000000002');raise exception 'cross-family read';exception when insufficient_privilege then null;end;
 begin perform public.jw_v2_award('00000000-0000-4000-8000-000000000002','block:build:tower');raise exception 'cross-family award';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role anon;
do $$ begin
 begin perform public.jw_v2_progress('00000000-0000-4000-8000-000000000001');raise exception 'anonymous read';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin if (select count(*) from jw_v2_private.achievements where evidence_revision=2)<>2 then raise exception 'missing award evidence revision';end if;end $$;
select 'immutable shared progression ledger with saved construction evidence PASS' as result;
