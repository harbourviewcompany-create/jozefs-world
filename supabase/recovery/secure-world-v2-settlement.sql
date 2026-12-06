-- Additive validator upgrade for the settlement production loop.
-- Apply only after exact-version isolated acceptance. No existing data rewritten.
begin;
create function jw_v2_private.valid_camp_economy(p jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare order_data jsonb; max_seconds integer; tier integer;
begin
 if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'worker') is distinct from 'boolean' or jsonb_typeof(p->'completed') is distinct from 'number' or coalesce(p->>'completed','') !~ '^[0-9]{1,9}$' then return false;end if;
 if p ? 'tier' and (jsonb_typeof(p->'tier') is distinct from 'number' or p->>'tier' not in ('1','2')) then return false;end if;
 tier:=coalesce((p->>'tier')::integer,1);
 if tier=2 and (p->>'worker'<>'true' or (p->>'completed')::integer<3) then return false;end if;
 order_data:=p->'order';
 if not(p ? 'order') then return false;end if;
 if jsonb_typeof(order_data)='null' then return true;end if;
 if jsonb_typeof(order_data) is distinct from 'object' or p->>'worker'<>'true' then return false;end if;
 if order_data ? 'batches' and (jsonb_typeof(order_data->'batches') is distinct from 'number' or order_data->>'batches' not in ('1','2','3')) then return false;end if;
 max_seconds:=case order_data->>'kind' when 'saw' then 15 when 'sticks' then 10 when 'charcoal' then case when tier=2 then 20 else null end else null end;
 if max_seconds is null or jsonb_typeof(order_data->'remaining') is distinct from 'number' or coalesce(order_data->>'remaining','') !~ '^[0-9]{1,2}$' then return false;end if;
 return (order_data->>'remaining')::integer between 0 and max_seconds;
end $$;
revoke all on function jw_v2_private.valid_camp_economy(jsonb) from public,anon,authenticated;
create or replace function jw_v2_private.valid_world(p_world jsonb) returns boolean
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
 if p_world->'settlement' ? 'economy' then
  if not jw_v2_private.valid_camp_economy(p_world->'settlement'->'economy') then return false; end if;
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

commit;
