\set ON_ERROR_STOP on
\ir ../../supabase/recovery/secure-world-v2-progression.sql
-- Previous test revoked Daddy, so restore the synthetic fixture for concurrent authors.
update jw_v2_private.devices set revoked_at=null where uid='00000000-0000-4000-8000-000000000010';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000010',false);
do $$ begin
 if not public.jw_v2_award('00000000-0000-4000-8000-000000000001','block:build:cabin') then raise exception 'first award failed';end if;
end $$;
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
select 'immutable shared progression ledger PASS' as result;
