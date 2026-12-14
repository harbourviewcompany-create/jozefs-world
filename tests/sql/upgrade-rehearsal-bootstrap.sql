\set ON_ERROR_STOP on
-- Isolated synthetic fixtures. Cluster roles already created by the existing SQL suite.
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
create schema realtime;
create table realtime.messages(id bigint generated always as identity,extension text not null,payload text);
alter table realtime.messages enable row level security;
grant usage on schema realtime to authenticated,anon;
grant select,insert on realtime.messages to authenticated,anon;
create function realtime.topic() returns text language sql stable as $$ select current_setting('test.topic',true) $$;
grant execute on function realtime.topic() to authenticated,anon;
-- Represents unrelated legacy data, deliberately never touched by v2 migrations.
create table public.jw_rehearsal_legacy_sentinel(id integer primary key, payload text not null);
insert into public.jw_rehearsal_legacy_sentinel values(1,'synthetic legacy record must survive');
