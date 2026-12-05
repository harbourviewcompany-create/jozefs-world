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
create function jw_v2_private.award(p_family uuid,p_achievement text) returns boolean
language plpgsql security definer set search_path='' as $$
declare actor uuid:=auth.uid();
begin
 perform 1 from jw_v2_private.devices where uid=actor and family_id=p_family and revoked_at is null for share;
 if not found then raise exception 'Progress access denied' using errcode='42501'; end if;
 if p_achievement is null or not exists(select 1 from jw_v2_private.achievement_catalog where id=p_achievement) then raise exception 'Unknown achievement' using errcode='22023'; end if;
 insert into jw_v2_private.achievements(family_id,achievement_id,awarded_by,title,stars)
 select p_family,id,actor,title,stars from jw_v2_private.achievement_catalog where id=p_achievement
 on conflict(family_id,achievement_id) do nothing;
 return found;
end $$;
create function public.jw_v2_progress(p_family uuid) returns jsonb language sql stable security invoker set search_path='' as $$ select jw_v2_private.progress(p_family) $$;
create function public.jw_v2_award(p_family uuid,p_achievement text) returns boolean language sql security invoker set search_path='' as $$ select jw_v2_private.award(p_family,p_achievement) $$;
revoke all on function jw_v2_private.progress(uuid),jw_v2_private.award(uuid,text),public.jw_v2_progress(uuid),public.jw_v2_award(uuid,text) from public,anon,authenticated;
grant execute on function jw_v2_private.progress(uuid),jw_v2_private.award(uuid,text),public.jw_v2_progress(uuid),public.jw_v2_award(uuid,text) to authenticated;
commit;
