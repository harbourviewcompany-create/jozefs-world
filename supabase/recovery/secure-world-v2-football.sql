-- Additive, idempotent football evidence and validation. Isolated candidate only.
begin;
create or replace function jw_v2_private.valid_penalty_rounds(r jsonb,min_count integer,max_count integer) returns boolean
language plpgsql immutable set search_path='' as $$
declare v jsonb; n jsonb;
begin
 if jsonb_typeof(r) is distinct from 'array' then return false;end if;
 if jsonb_array_length(r) not between min_count and max_count then return false;end if;
 for v in select value from jsonb_array_elements(r) loop
  if jsonb_typeof(v) is distinct from 'array' then return false;end if;
  if jsonb_array_length(v)<>2 then return false;end if;
  for n in select value from jsonb_array_elements(v) loop
   if jsonb_typeof(n) is distinct from 'number' or n::text not in ('0','1','2') then return false;end if;
  end loop;
 end loop;
 return true;
end $$;
create or replace function jw_v2_private.valid_football_site(s jsonb,w integer,h integer) returns boolean
language plpgsql immutable set search_path='' as $$
declare t jsonb:=s->'stadium'; f jsonb:=s->'football'; x integer; y integer; cx integer; seq integer; n integer; v jsonb; choices integer:=0;
begin
 if s#>>'{economy,tier}' is distinct from '2' or jsonb_typeof(t) is distinct from 'object' or t->>'id' is distinct from 'stadium' or t->'seed' is distinct from s#>'{site,seed}' or t->'realm' is distinct from s#>'{site,realm}' then return false;end if;
 if jsonb_typeof(t->'x') is distinct from 'number' or jsonb_typeof(t->'y') is distinct from 'number' or coalesce(t->>'x','') !~ '^[0-9]{1,3}$' or coalesce(t->>'y','') !~ '^[0-9]{1,3}$' then return false;end if;
 x:=(t->>'x')::integer;y:=(t->>'y')::integer;cx:=(s#>>'{site,x}')::integer;
 if x<1 or x+19>w-1 or y<5 or y>=h-1 or (x<cx+7 and x+19>cx) then return false;end if;
 if not(s ? 'football') then return true;end if;
 if jsonb_typeof(f) is distinct from 'object' or jsonb_typeof(f->'sequence') is distinct from 'number' or coalesce(f->>'sequence','') !~ '^[1-9][0-9]{0,6}$' or not jw_v2_private.valid_penalty_rounds(f->'rounds',0,10) then return false;end if;
 seq:=(f->>'sequence')::integer;n:=jsonb_array_length(f->'rounds');
 if seq>1000000 or jsonb_typeof(f->'pending') is distinct from 'array' then return false;end if;
 if jsonb_array_length(f->'pending')<>2 then return false;end if;
 for v in select value from jsonb_array_elements(f->'pending') loop
  if jsonb_typeof(v)='null' then continue;end if;
  if jsonb_typeof(v) is distinct from 'number' or v::text not in ('0','1','2') then return false;end if;
  choices:=choices+1;
 end loop;
 if choices>1 or (n=10 and choices<>0) then return false;end if;
 if seq>1 or n=10 then
  if not jw_v2_private.valid_penalty_rounds(f->'first',10,10) then return false;end if;
  if seq=1 and f->'first' is distinct from f->'rounds' then return false;end if;
 elsif f->'first' is distinct from 'null'::jsonb then return false;end if;
 return true;
end $$;
revoke all on function jw_v2_private.valid_penalty_rounds(jsonb,integer,integer),jw_v2_private.valid_football_site(jsonb,integer,integer) from public,anon,authenticated;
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
 if (p_world->'settlement' ? 'stadium' or p_world->'settlement' ? 'football') and not jw_v2_private.valid_football_site(p_world->'settlement',w,h) then return false;end if;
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
create or replace function jw_v2_private.construction_cells(p_id text) returns jsonb language sql immutable set search_path='' as $$
 select case p_id when 'cabin' then '[[0,0,7],[0,-4,7],[1,0,7],[1,-4,7],[2,0,7],[2,-4,7],[3,0,7],[3,-4,7],[4,0,7],[4,-4,7],[5,0,7],[5,-4,7],[6,0,7],[6,-4,7],[6,-3,4],[0,-3,4],[6,-2,4],[6,-1,4],[2,-2,12],[4,-2,12]]'::jsonb
 when 'bridge' then '[[0,0,7],[0,-1,4],[1,0,7],[2,0,7],[3,0,7],[4,0,7],[4,-1,4],[5,0,7],[6,0,7],[7,0,7],[8,0,7],[8,-1,4]]'::jsonb
 when 'tower' then '[[0,0,8],[0,-6,7],[1,0,8],[1,-6,7],[2,0,8],[2,-6,7],[3,0,8],[3,-6,7],[4,0,8],[4,-6,7],[4,-5,3],[0,-5,3],[2,-5,48],[4,-4,3],[0,-4,3],[2,-4,48],[4,-3,3],[0,-3,3],[2,-3,48],[4,-2,3],[2,-2,48],[4,-1,3],[2,-1,48],[1,-3,12],[3,-3,12]]'::jsonb when 'stadium' then '[[0,0,8],[1,0,8],[2,0,8],[3,0,8],[4,0,8],[5,0,8],[6,0,8],[7,0,8],[8,0,8],[9,0,8],[10,0,8],[11,0,8],[12,0,8],[13,0,8],[14,0,8],[15,0,8],[16,0,8],[17,0,8],[18,0,8],[1,-3,4],[1,-2,4],[1,-1,4],[2,-3,4],[17,-3,4],[17,-2,4],[17,-1,4],[16,-3,4],[3,-4,7],[4,-4,7],[14,-4,7],[15,-4,7],[9,-4,12]]'::jsonb else null end
$$;
create or replace function jw_v2_private.construction_complete(p_world jsonb,p_id text) returns boolean
language plpgsql immutable set search_path='' as $$
declare p jsonb:=case when p_id='stadium' then p_world#>'{settlement,stadium}' else p_world->'constructionProject' end; cells jsonb:=jw_v2_private.construction_cells(p_id); cell jsonb; x integer; y integer; xx integer; yy integer;
begin
 if cells is null or jsonb_typeof(p) is distinct from 'object' or p->>'id' is distinct from p_id then return false; end if;
 if not jw_v2_private.valid_world(p_world) or coalesce(p->>'x','') !~ '^[0-9]{1,3}$' or coalesce(p->>'y','') !~ '^[0-9]{1,3}$' then return false; end if;
 if jsonb_typeof(p->'seed') is distinct from 'number' or p->'seed' is distinct from p_world->'adventureSeed' or jsonb_typeof(p->'realm') is distinct from 'number' or p->'realm' is distinct from p_world->'realmIndex' then return false; end if;
 x:=(p->>'x')::integer;y:=(p->>'y')::integer;
 for cell in select value from jsonb_array_elements(cells) loop
  xx:=x+(cell->>0)::integer;yy:=y+(cell->>1)::integer;
  if xx<1 or xx>=(p_world->>'w')::integer-1 or yy<1 or yy>=(p_world->>'h')::integer-1 or p_world->'world'->yy->xx is distinct from cell->2 then return false; end if;
 end loop;
 return true;
end $$;
revoke all on function jw_v2_private.construction_cells(text),jw_v2_private.construction_complete(jsonb,text) from public,anon,authenticated;

insert into jw_v2_private.achievement_catalog(id,title,stars) values ('block:build:stadium','Forest Football Ground',5),('football:village-cup:first','Village Cup',5) on conflict(id) do nothing;
create or replace function jw_v2_private.award(p_family uuid,p_achievement text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); snapshot jw_v2_private.worlds%rowtype;
begin
 perform 1 from jw_v2_private.devices where uid=actor and family_id=p_family and revoked_at is null for share;
 if not found then raise exception 'Progress access denied' using errcode='42501'; end if;
 if p_achievement is null or not exists(select 1 from jw_v2_private.achievement_catalog where id=p_achievement) then raise exception 'Unknown achievement' using errcode='22023'; end if;
 select * into strict snapshot from jw_v2_private.worlds where family_id=p_family for share;
 if exists(select 1 from jw_v2_private.achievements where family_id=p_family and achievement_id=p_achievement) then return false; end if;
 if p_achievement='football:village-cup:first' then
  if not jw_v2_private.construction_complete(snapshot.world,'stadium') or snapshot.world->'creative' is distinct from 'false'::jsonb or not jw_v2_private.valid_penalty_rounds(snapshot.world#>'{settlement,football,first}',10,10) then raise exception 'Saved completed football evidence required' using errcode='22023';end if;
 elsif not jw_v2_private.construction_complete(snapshot.world,substring(p_achievement from 13)) then raise exception 'Saved construction evidence required' using errcode='22023';end if;
 insert into jw_v2_private.achievements(family_id,achievement_id,awarded_by,title,stars,evidence_revision)
 select p_family,id,actor,title,stars,snapshot.revision from jw_v2_private.achievement_catalog where id=p_achievement
 on conflict(family_id,achievement_id) do nothing;
 return found;
end $$;

commit;
