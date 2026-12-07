-- Isolated candidate, not a production migration. Historical recovery creates a NEW revision.
begin;
create function jw_v2_private.history_list(p_family uuid,p_before bigint,p_limit integer) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform 1 from jw_v2_private.devices where uid=auth.uid() and family_id=p_family and revoked_at is null;
 if not found then raise exception 'History access denied' using errcode='42501'; end if;
 if p_limit is null or p_limit<1 or p_limit>50 or (p_before is not null and p_before<0) then raise exception 'Invalid history cursor' using errcode='22023';end if;
 select coalesce(jsonb_agg(jsonb_build_object('revision',revision,'created_at',created_at) order by revision desc),'[]'::jsonb)
 into result from (select revision,created_at from jw_v2_private.history where family_id=p_family and (p_before is null or revision<p_before) order by revision desc limit p_limit) q;
 return result;
end $$;
create function jw_v2_private.history_read(p_family uuid,p_revision bigint) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 perform 1 from jw_v2_private.devices where uid=auth.uid() and family_id=p_family and revoked_at is null;
 if not found then raise exception 'History access denied' using errcode='42501'; end if;
 if p_revision is null or p_revision<1 then raise exception 'Invalid history revision' using errcode='22023'; end if;
 select world into result from jw_v2_private.history where family_id=p_family and revision=p_revision;
 if not found then raise exception 'History revision unavailable' using errcode='22023';end if;
 if not jw_v2_private.valid_world(result) then raise exception 'Historical snapshot requires migration' using errcode='22023';end if;
 return result;
end $$;
create function public.jw_v2_history_list(p_family uuid,p_before bigint,p_limit integer) returns jsonb language sql stable security invoker set search_path='' as $$ select jw_v2_private.history_list(p_family,p_before,p_limit) $$;
create function public.jw_v2_history_read(p_family uuid,p_revision bigint) returns jsonb language sql stable security invoker set search_path='' as $$ select jw_v2_private.history_read(p_family,p_revision) $$;
revoke all on function jw_v2_private.history_list(uuid,bigint,integer),jw_v2_private.history_read(uuid,bigint),public.jw_v2_history_list(uuid,bigint,integer),public.jw_v2_history_read(uuid,bigint) from public,anon,authenticated;
grant execute on function jw_v2_private.history_list(uuid,bigint,integer),jw_v2_private.history_read(uuid,bigint),public.jw_v2_history_list(uuid,bigint,integer),public.jw_v2_history_read(uuid,bigint) to authenticated;
commit;
