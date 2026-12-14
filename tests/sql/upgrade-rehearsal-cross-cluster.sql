\set ON_ERROR_STOP on
-- Independent-cluster restore checks before any new writes.
-- Verify real stored operation identity, both roles, and restored RLS policies.
do $$ begin
 if (select count(*) from jw_v2_private.history)<>3 or (select count(*) from jw_v2_private.operations)<>3 or (select count(*) from jw_v2_private.achievements)<>3 then raise exception 'recovered durable counts differ';end if;
 if exists(select 1 from pg_roles where rolname in ('anon','authenticated') and (rolsuper or rolcreaterole or rolcreatedb or rolcanlogin or rolreplication or rolbypassrls)) then raise exception 'unsafe recovered application roles';end if;
 if exists(select 1 from pg_auth_members where member in (select oid from pg_roles where rolname in ('anon','authenticated'))) then raise exception 'unexpected recovered role membership';end if;
 if has_function_privilege('authenticated','jw_v2_private.replace_device(uuid,uuid,bytea,timestamptz)','EXECUTE') or has_function_privilege('anon','jw_v2_private.replace_device(uuid,uuid,bytea,timestamptz)','EXECUTE') then raise exception 'unsafe restored replacement grant';end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000111',false);
do $$ declare fam uuid:='00000000-0000-4000-8000-000000000101'; op uuid:='00000000-0000-4000-8000-000000000122'; w jsonb; begin
 w:=public.jw_v2_history_read(fam,3);
 if public.jw_v2_identity()->>'player'<>'Jozef' then raise exception 'recovered identity mismatch';end if;
 if public.jw_v2_save(fam,op,2,w)<>3 then raise exception 'recovered idempotent receipt failed';end if;
 begin perform public.jw_v2_save(fam,op,2,jsonb_set(w,'{settlement,stock,7}','9'));raise exception 'changed replay accepted';exception when unique_violation then null;end;
 begin perform public.jw_v2_read('00000000-0000-4000-8000-000000000102');raise exception 'cross-family access after disaster';exception when insufficient_privilege then null;end;
 begin perform world from jw_v2_private.worlds;raise exception 'direct table access after disaster';exception when insufficient_privilege then null;end;
 if not jw_v2_private.can_relay('jw-v2:'||fam::text||':Jozef',true) or jw_v2_private.can_relay('jw-v2:'||fam::text||':Daddy',true) or not jw_v2_private.can_relay('jw-v2:'||fam::text||':Daddy',false) then raise exception 'recovered role relay policy wrong';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000199',false);
do $$ begin
 if jw_v2_private.can_relay('jw-v2:00000000-0000-4000-8000-000000000101:Jozef',false) then raise exception 'outsider relay allowed';end if;
 begin perform public.jw_v2_history_read('00000000-0000-4000-8000-000000000101',1);raise exception 'outsider history allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role anon;
do $$ begin
 begin perform public.jw_v2_identity();raise exception 'anonymous identity allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
select 'CROSS-CLUSTER restored identity, replay, role relay and outsider denial PASS' as result;
