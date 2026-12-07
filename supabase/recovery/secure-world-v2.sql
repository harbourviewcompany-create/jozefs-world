-- Isolated v2 candidate. NOT a production migration. No changes to legacy tables.
begin;
create schema jw_v2_private;
revoke all on schema jw_v2_private from public, anon, authenticated;
grant usage on schema jw_v2_private to authenticated;
create table jw_v2_private.worlds(
 family_id uuid primary key,
 world jsonb,
 revision bigint not null default 0 check(revision>=0),
 relay_epoch integer not null default 0 check(relay_epoch>=0),
 lease_uid uuid,
 lease_until timestamptz not null default '-infinity'
);
create table jw_v2_private.devices(
 uid uuid primary key,
 family_id uuid not null references jw_v2_private.worlds(family_id),
 player text not null check(player in ('Daddy','Jozef')),
 revoked_at timestamptz
);
create unique index jw_v2_active_slot on jw_v2_private.devices(family_id,player) where revoked_at is null;
create table jw_v2_private.invites(
 token_hash bytea primary key check(octet_length(token_hash)=32),
 family_id uuid not null references jw_v2_private.worlds(family_id),
 player text not null check(player in ('Daddy','Jozef')),
 expires_at timestamptz not null,
 redeemed_by uuid,
 redeemed_at timestamptz
);
create table jw_v2_private.history(
 family_id uuid not null references jw_v2_private.worlds(family_id),
 revision bigint not null,
 world jsonb not null,
 saved_by uuid not null,
 created_at timestamptz not null default now(),
 primary key(family_id,revision)
);
create table jw_v2_private.operations(
 family_id uuid not null references jw_v2_private.worlds(family_id),
 operation_id uuid not null,
 actor uuid not null,
 base_revision bigint not null,
 payload_hash bytea not null,
 result_revision bigint not null,
 primary key(family_id,operation_id)
);
alter table jw_v2_private.worlds enable row level security;
alter table jw_v2_private.devices enable row level security;
alter table jw_v2_private.invites enable row level security;
alter table jw_v2_private.history enable row level security;
alter table jw_v2_private.operations enable row level security;
revoke all on all tables in schema jw_v2_private from public,anon,authenticated;

create function jw_v2_private.enroll(p_token text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); i jw_v2_private.invites%rowtype;
begin
 if actor is null or p_token is null or p_token !~ '^[a-f0-9]{64}$' then raise exception 'Enrollment denied' using errcode='42501'; end if;
 select * into i from jw_v2_private.invites where token_hash=pg_catalog.sha256(pg_catalog.convert_to(p_token,'UTF8')) for update;
 if not found or i.redeemed_at is not null or i.expires_at<=now() then raise exception 'Enrollment denied' using errcode='42501'; end if;
 if exists(select 1 from jw_v2_private.devices where uid=actor) then raise exception 'Enrollment denied' using errcode='42501'; end if;
 insert into jw_v2_private.devices(uid,family_id,player) values(actor,i.family_id,i.player);
 update jw_v2_private.invites set redeemed_by=actor,redeemed_at=now() where token_hash=i.token_hash;
 return jsonb_build_object('family_id',i.family_id,'player',i.player);
end $$;

create function jw_v2_private.identity() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare d jw_v2_private.devices%rowtype;
begin
 select * into d from jw_v2_private.devices where uid=auth.uid() and revoked_at is null;
 if not found then raise exception 'Device enrollment required' using errcode='42501'; end if;
 return jsonb_build_object('family_id',d.family_id,'player',d.player,'relay_epoch',(select relay_epoch from jw_v2_private.worlds where family_id=d.family_id));
end $$;

-- Operator-only replacement: explicit old UID, fresh hash, and limited expiry.
-- Not exposed via public RPC and never executable by application roles.
create function jw_v2_private.replace_device(p_family uuid,p_old_uid uuid,p_hash bytea,p_expires timestamptz) returns integer
language plpgsql security invoker set search_path='' as $$
declare old_device jw_v2_private.devices%rowtype; epoch integer;
begin
 if p_hash is null or octet_length(p_hash)<>32 or p_expires is null or p_expires<=clock_timestamp() or p_expires>clock_timestamp()+interval '1 hour' then raise exception 'Invalid replacement invitation' using errcode='22023';end if;
 select * into old_device from jw_v2_private.devices where uid=p_old_uid and family_id=p_family and revoked_at is null for update;
 if not found then raise exception 'Active device mismatch' using errcode='22023';end if;
 update jw_v2_private.devices set revoked_at=clock_timestamp() where uid=p_old_uid;
 update jw_v2_private.worlds set relay_epoch=relay_epoch+1,lease_until=case when lease_uid=p_old_uid then '-infinity'::timestamptz else lease_until end,lease_uid=case when lease_uid=p_old_uid then null else lease_uid end where family_id=p_family returning relay_epoch into epoch;
 update jw_v2_private.invites set expires_at=clock_timestamp() where family_id=p_family and player=old_device.player and redeemed_at is null;
 insert into jw_v2_private.invites(token_hash,family_id,player,expires_at) values(p_hash,p_family,old_device.player,p_expires);
 return epoch;
end $$;
revoke all on function jw_v2_private.replace_device(uuid,uuid,bytea,timestamptz) from public,anon,authenticated;
create function jw_v2_private.read_world(p_family uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); d jw_v2_private.devices%rowtype; w jw_v2_private.worlds%rowtype;
begin
 select * into d from jw_v2_private.devices where uid=actor and family_id=p_family and revoked_at is null;
 if not found then raise exception 'World access denied' using errcode='42501'; end if;
 select * into strict w from jw_v2_private.worlds where family_id=p_family;
 return jsonb_build_object('world',w.world,'revision',w.revision,'player',d.player,'relay_epoch',w.relay_epoch,'owns_lease',coalesce(w.lease_uid=actor and w.lease_until>now(),false));
end $$;

create function jw_v2_private.claim(p_family uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 perform 1 from jw_v2_private.devices where uid=actor and family_id=p_family and revoked_at is null for share;
 if not found then raise exception 'World access denied' using errcode='42501'; end if;
 update jw_v2_private.worlds set lease_uid=actor,lease_until=now()+interval '35 seconds'
 where family_id=p_family and (lease_uid=actor or lease_uid is null or lease_until<=now());
 return found;
end $$;

create function jw_v2_private.release(p_family uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 perform 1 from jw_v2_private.devices where uid=actor and family_id=p_family and revoked_at is null for share;
 if not found then raise exception 'World access denied' using errcode='42501'; end if;
 update jw_v2_private.worlds set lease_uid=null,lease_until='-infinity' where family_id=p_family and lease_uid=actor;
 return found;
end $$;

create function jw_v2_private.valid_world(p_world jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare w integer; h integer; row_value jsonb; player_value jsonb; archive jsonb; realm record; realm_player jsonb;
begin
 if p_world is null or jsonb_typeof(p_world)<>'object' or octet_length(p_world::text)>1500000 then return false; end if;
 if coalesce(p_world->>'w','') not in ('180','280') or coalesce(p_world->>'h','') not in ('72','110') then return false; end if;
 w:=(p_world->>'w')::integer;h:=(p_world->>'h')::integer;
 if (w,h) not in ((180,72),(280,110)) then return false; end if;
 if jsonb_typeof(p_world->'world') is distinct from 'array' or jsonb_typeof(p_world->'surface') is distinct from 'array' or jsonb_typeof(p_world->'players') is distinct from 'array' then return false; end if;
 if jsonb_array_length(p_world->'world')<>h or jsonb_array_length(p_world->'surface')<>w or jsonb_array_length(p_world->'players')<>2 then return false; end if;
 if exists(select 1 from jsonb_array_elements(p_world->'surface') as t(v) where jsonb_typeof(v)<>'number' or v::text !~ '^[0-9]{1,3}$' or case when v::text ~ '^[0-9]{1,3}$' then (v::text)::integer>=h else true end) then return false; end if;
 for row_value in select value from jsonb_array_elements(p_world->'world') loop
  if jsonb_typeof(row_value)<>'array' then return false; end if;
  if jsonb_array_length(row_value)<>w then return false; end if;
  if exists(select 1 from jsonb_array_elements(row_value) as t(v) where jsonb_typeof(v)<>'number' or v::text !~ '^([0-9]|[1-5][0-9]|6[0-2])$') then return false; end if;
 end loop;
 for player_value in select value from jsonb_array_elements(p_world->'players') loop
  if jsonb_typeof(player_value) is distinct from 'object' or jsonb_typeof(player_value->'x') is distinct from 'number' or jsonb_typeof(player_value->'y') is distinct from 'number' or jsonb_typeof(player_value->'inventory') is distinct from 'object' then return false; end if;
  if (player_value->>'x')::numeric<0 or (player_value->>'x')::numeric>=w*40 or (player_value->>'y')::numeric<0 or (player_value->>'y')::numeric>=h*40 then return false; end if;
  if exists(select 1 from jsonb_each(player_value->'inventory') as t(k,v) where k !~ '^([1-9]|[1-5][0-9]|6[0-2])$' or jsonb_typeof(v)<>'number' or v::text !~ '^[0-9]{1,9}$') then return false; end if;
  if player_value ? 'health' and (jsonb_typeof(player_value->'health') is distinct from 'number' or case when jsonb_typeof(player_value->'health')='number' then (player_value->>'health')::numeric not between 0 and 100 else true end) then return false; end if;
 end loop;
 if p_world ? 'settlement' and jsonb_typeof(p_world->'settlement') is distinct from 'null' then
  if jsonb_typeof(p_world->'settlement') is distinct from 'object' or p_world->'settlement'->>'version' is distinct from '1' or jsonb_typeof(p_world->'settlement'->'site') is distinct from 'object' or p_world->'settlement'->'site'->>'id' is distinct from 'cabin' or jsonb_typeof(p_world->'settlement'->'stock') is distinct from 'object' then return false;end if;
  if coalesce(p_world->'settlement'->'site'->>'x','') !~ '^[0-9]{1,3}$' or coalesce(p_world->'settlement'->'site'->>'y','') !~ '^[0-9]{1,3}$' or coalesce(p_world->'settlement'->'site'->>'seed','') !~ '^[1-9][0-9]{0,5}$' or coalesce(p_world->'settlement'->'site'->>'realm','') not in ('0','1','2','3') then return false;end if;
  if (p_world->'settlement'->'site'->>'x')::int not between 1 and w-8 or (p_world->'settlement'->'site'->>'y')::int not between 5 and h-2 then return false;end if;
  if exists(select 1 from jsonb_each(p_world->'settlement'->'stock') as t(k,v) where k not in ('4','7','8','19','25','26','12','59') or jsonb_typeof(v)<>'number' or v::text !~ '^[0-9]{1,9}$') then return false;end if;
 end if;
 if p_world ? 'realmArchive' then
  archive:=p_world->'realmArchive';
  if jsonb_typeof(archive) is distinct from 'object' or archive->>'version' is distinct from '1' or coalesce(archive->>'baseSeed','') !~ '^[1-9][0-9]{0,5}$' or jsonb_typeof(archive->'realms') is distinct from 'object' or coalesce(p_world->>'realmIndex','') not in ('0','1','2','3') then return false; end if;
  for realm in select key,value from jsonb_each(archive->'realms') loop
   if realm.key not in ('0','1','2','3') or realm.key=p_world->>'realmIndex' or jsonb_typeof(realm.value) is distinct from 'object' or coalesce(realm.value->>'seed','') !~ '^[1-9][0-9]{0,5}$' then return false; end if;
   if jsonb_typeof(realm.value->'players') is distinct from 'array' then return false; end if;
   if jsonb_array_length(realm.value->'players')<>2 then return false; end if;
   for realm_player in select value from jsonb_array_elements(realm.value->'players') loop
    if jsonb_typeof(realm_player->'x') is distinct from 'number' or jsonb_typeof(realm_player->'y') is distinct from 'number' then return false; end if;
   end loop;
   -- Reuse the exact bounded world validator with the archive's terrain and position-only players.
   if not jw_v2_private.valid_world(jsonb_build_object('w',w,'h',h,'world',realm.value->'world','surface',realm.value->'surface','players',
      (select jsonb_agg(jsonb_build_object('x',v->'x','y',v->'y','inventory','{}'::jsonb)) from jsonb_array_elements(realm.value->'players') as t(v)))) then return false; end if;
  end loop;
 end if;
 return true;
end $$;

create function jw_v2_private.save_world(p_family uuid,p_operation uuid,p_revision bigint,p_world jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); w jw_v2_private.worlds%rowtype; op jw_v2_private.operations%rowtype; h bytea; rev bigint;
begin
 perform 1 from jw_v2_private.devices where uid=actor and family_id=p_family and revoked_at is null for share;
 if not found then raise exception 'World access denied' using errcode='42501'; end if;
 if p_operation is null or p_revision is null or p_revision<0 or not jw_v2_private.valid_world(p_world) then raise exception 'Invalid world save' using errcode='22023'; end if;
 h:=pg_catalog.sha256(pg_catalog.convert_to(p_world::text,'UTF8'));
 select * into strict w from jw_v2_private.worlds where family_id=p_family for update;
 select * into op from jw_v2_private.operations where family_id=p_family and operation_id=p_operation;
 if found then
  if op.actor=actor and op.base_revision=p_revision and op.payload_hash=h then return op.result_revision; end if;
  raise exception 'Operation identity conflict' using errcode='23505';
 end if;
 if w.lease_uid is distinct from actor or w.lease_until<=now() then raise exception 'No active lease' using errcode='42501'; end if;
 if w.revision<>p_revision then raise exception 'Revision conflict' using errcode='40001'; end if;
 update jw_v2_private.worlds set world=p_world,revision=revision+1 where family_id=p_family returning revision into rev;
 insert into jw_v2_private.history(family_id,revision,world,saved_by) values(p_family,rev,p_world,actor);
 insert into jw_v2_private.operations values(p_family,p_operation,actor,p_revision,h,rev);
 return rev;
end $$;

-- API wrappers are invoker-only. Definer helpers live outside exposed schemas.
create function public.jw_v2_enroll(p_token text) returns jsonb language sql security invoker set search_path='' as $$ select jw_v2_private.enroll(p_token) $$;
create function public.jw_v2_identity() returns jsonb language sql stable security invoker set search_path='' as $$ select jw_v2_private.identity() $$;
create function public.jw_v2_read(p_family uuid) returns jsonb language sql security invoker set search_path='' as $$ select jw_v2_private.read_world(p_family) $$;
create function public.jw_v2_release(p_family uuid) returns boolean language sql security invoker set search_path='' as $$ select jw_v2_private.release(p_family) $$;
create function public.jw_v2_claim(p_family uuid) returns boolean language sql security invoker set search_path='' as $$ select jw_v2_private.claim(p_family) $$;
create function public.jw_v2_save(p_family uuid,p_operation uuid,p_revision bigint,p_world jsonb) returns bigint language sql security invoker set search_path='' as $$ select jw_v2_private.save_world(p_family,p_operation,p_revision,p_world) $$;
revoke all on all functions in schema jw_v2_private from public,anon,authenticated;
revoke all on function public.jw_v2_identity(),public.jw_v2_release(uuid) from public,anon,authenticated;
grant execute on function jw_v2_private.release(uuid),public.jw_v2_release(uuid) to authenticated;
grant execute on function jw_v2_private.identity(),public.jw_v2_identity() to authenticated;
revoke all on function public.jw_v2_enroll(text),public.jw_v2_read(uuid),public.jw_v2_claim(uuid),public.jw_v2_save(uuid,uuid,bigint,jsonb) from public,anon,authenticated;
grant execute on function jw_v2_private.enroll(text),jw_v2_private.read_world(uuid),jw_v2_private.claim(uuid),jw_v2_private.save_world(uuid,uuid,bigint,jsonb) to authenticated;
grant execute on function public.jw_v2_enroll(text),public.jw_v2_read(uuid),public.jw_v2_claim(uuid),public.jw_v2_save(uuid,uuid,bigint,jsonb) to authenticated;
commit;
