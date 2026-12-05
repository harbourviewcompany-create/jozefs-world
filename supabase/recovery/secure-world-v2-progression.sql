-- Isolated candidate: immutable, family-scoped achievement ledger.
-- Catalog amounts are controlled by trusted deployment, never client input.
begin;
create table jw_v2_private.achievement_catalog(
 id text primary key check(id ~ '^[a-z0-9:_-]{1,80}$'),
 title text not null,
 stars integer not null check(stars between 1 and 100)
);
insert into jw_v2_private.achievement_catalog values
 ('block:build:cabin','Forest Cabin',5),
 ('block:build:bridge','River Bridge',5),
 ('block:build:tower','Lookout Tower',5);
create table jw_v2_private.achievements(
 family_id uuid not null references jw_v2_private.worlds(family_id),
 achievement_id text not null references jw_v2_private.achievement_catalog(id),
 awarded_by uuid not null,
 title text not null,
 stars integer not null check(stars between 1 and 100),
 evidence_revision bigint not null check(evidence_revision>=0),
 awarded_at timestamptz not null default now(),
 primary key(family_id,achievement_id)
);
alter table jw_v2_private.achievement_catalog enable row level security;
alter table jw_v2_private.achievements enable row level security;
revoke all on jw_v2_private.achievement_catalog,jw_v2_private.achievements from public,anon,authenticated;
create function jw_v2_private.progress(p_family uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform 1 from jw_v2_private.devices where uid=auth.uid() and family_id=p_family and revoked_at is null;
 if not found then raise exception 'Progress access denied' using errcode='42501'; end if;
 select jsonb_build_object('xp',coalesce(sum(stars*10),0),'stars',coalesce(sum(stars),0),'completed',
 coalesce(jsonb_object_agg(achievement_id,jsonb_build_object('kind',title,'stars',stars,'xp',stars*10,'at',awarded_at)),'{}'::jsonb))
 into result from jw_v2_private.achievements where family_id=p_family;
 return result;
end $$;
-- Mirrors block-world-construction.js; local integration uses the real client plans.
create function jw_v2_private.construction_cells(p_id text) returns jsonb language sql immutable set search_path='' as $$
 select case p_id when 'cabin' then '[[0,0,7],[0,-4,7],[1,0,7],[1,-4,7],[2,0,7],[2,-4,7],[3,0,7],[3,-4,7],[4,0,7],[4,-4,7],[5,0,7],[5,-4,7],[6,0,7],[6,-4,7],[6,-3,4],[0,-3,4],[6,-2,4],[6,-1,4],[2,-2,12],[4,-2,12]]'::jsonb
 when 'bridge' then '[[0,0,7],[0,-1,4],[1,0,7],[2,0,7],[3,0,7],[4,0,7],[4,-1,4],[5,0,7],[6,0,7],[7,0,7],[8,0,7],[8,-1,4]]'::jsonb
 when 'tower' then '[[0,0,8],[0,-6,7],[1,0,8],[1,-6,7],[2,0,8],[2,-6,7],[3,0,8],[3,-6,7],[4,0,8],[4,-6,7],[4,-5,3],[0,-5,3],[2,-5,48],[4,-4,3],[0,-4,3],[2,-4,48],[4,-3,3],[0,-3,3],[2,-3,48],[4,-2,3],[2,-2,48],[4,-1,3],[2,-1,48],[1,-3,12],[3,-3,12]]'::jsonb else null end
$$;
create function jw_v2_private.construction_complete(p_world jsonb,p_id text) returns boolean
language plpgsql immutable set search_path='' as $$
declare p jsonb:=p_world->'constructionProject'; cells jsonb:=jw_v2_private.construction_cells(p_id); cell jsonb; x integer; y integer; xx integer; yy integer;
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
create function jw_v2_private.award(p_family uuid,p_achievement text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid(); snapshot jw_v2_private.worlds%rowtype;
begin
 perform 1 from jw_v2_private.devices where uid=actor and family_id=p_family and revoked_at is null for share;
 if not found then raise exception 'Progress access denied' using errcode='42501'; end if;
 if p_achievement is null or not exists(select 1 from jw_v2_private.achievement_catalog where id=p_achievement) then raise exception 'Unknown achievement' using errcode='22023'; end if;
 select * into strict snapshot from jw_v2_private.worlds where family_id=p_family for share;
 if exists(select 1 from jw_v2_private.achievements where family_id=p_family and achievement_id=p_achievement) then return false; end if;
 if not jw_v2_private.construction_complete(snapshot.world,substring(p_achievement from 13)) then raise exception 'Saved construction evidence required' using errcode='22023'; end if;
 insert into jw_v2_private.achievements(family_id,achievement_id,awarded_by,title,stars,evidence_revision)
 select p_family,id,actor,title,stars,snapshot.revision from jw_v2_private.achievement_catalog where id=p_achievement
 on conflict(family_id,achievement_id) do nothing;
 return found;
end $$;
create function public.jw_v2_progress(p_family uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select jw_v2_private.progress(p_family) $$;
create function public.jw_v2_award(p_family uuid,p_achievement text) returns boolean language sql security invoker set search_path='' as $$ select jw_v2_private.award(p_family,p_achievement) $$;
revoke all on function jw_v2_private.progress(uuid),jw_v2_private.award(uuid,text),public.jw_v2_progress(uuid),public.jw_v2_award(uuid,text) from public,anon,authenticated;
grant execute on function jw_v2_private.progress(uuid),jw_v2_private.award(uuid,text),public.jw_v2_progress(uuid),public.jw_v2_award(uuid,text) to authenticated;
commit;
