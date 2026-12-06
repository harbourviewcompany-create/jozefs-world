\set ON_ERROR_STOP on
-- Runs after secure-world-v2-test.sql in the same synthetic PostgreSQL instance.
create schema realtime;
create table realtime.messages(id bigint generated always as identity,extension text not null,payload text);
alter table realtime.messages enable row level security;
grant usage on schema realtime to authenticated,anon;
grant select,insert on realtime.messages to authenticated,anon;
create function realtime.topic() returns text language sql stable as $$ select current_setting('test.topic',true) $$;
grant execute on function realtime.topic() to authenticated,anon;
\ir ../../supabase/recovery/secure-world-v2-realtime.sql
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
select set_config('test.topic','jw-v2:00000000-0000-4000-8000-000000000001:Jozef',false);
insert into realtime.messages(extension,payload) values('broadcast','synthetic');
do $$ begin if (select count(*) from realtime.messages)<>1 then raise exception 'enrolled receive denied';end if;end $$;
select set_config('test.topic','jw-v2:00000000-0000-4000-8000-000000000001:Daddy',false);
do $$ begin
 begin insert into realtime.messages(extension,payload) values('broadcast','spoofed');raise exception 'role impersonation allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('test.topic','jw-v2:00000000-0000-4000-8000-000000000002:Jozef',false);
do $$ begin
 if (select count(*) from realtime.messages)<>0 then raise exception 'cross-family subscription allowed';end if;
 begin insert into realtime.messages(extension,payload) values('broadcast','cross-family');raise exception 'cross-family publish allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000010',false);
select set_config('test.topic','jw-v2:00000000-0000-4000-8000-000000000001:Daddy',false);
do $$ begin
 if (select count(*) from realtime.messages)<>0 then raise exception 'revoked receive allowed';end if;
 begin insert into realtime.messages(extension,payload) values('broadcast','revoked');raise exception 'revoked publish allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role anon;
do $$ begin
 if (select count(*) from realtime.messages)<>0 then raise exception 'anonymous receive allowed';end if;
 begin insert into realtime.messages(extension,payload) values('broadcast','anonymous');raise exception 'anonymous publish allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
select 'synthetic Realtime policy authorization PASS' as result;

-- Private operator replacement is tested separately in real-service integration.
do $$ begin
 if has_function_privilege('authenticated','jw_v2_private.replace_device(uuid,uuid,bytea,timestamptz)','EXECUTE') or has_function_privilege('anon','jw_v2_private.replace_device(uuid,uuid,bytea,timestamptz)','EXECUTE') then raise exception 'application role can replace device';end if;
end $$;
