-- Isolated candidate only. Deploy together with secure-world-v2.sql in a disposable Supabase environment.
begin;
create function jw_v2_private.can_relay(p_topic text,p_send boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select exists (
  select 1 from jw_v2_private.devices d
  where d.uid=auth.uid() and d.revoked_at is null
    and p_topic in ('jw-v2:'||d.family_id::text||':Daddy','jw-v2:'||d.family_id::text||':Jozef')
    and (not p_send or p_topic='jw-v2:'||d.family_id::text||':'||d.player)
 )
$$;
revoke all on function jw_v2_private.can_relay(text,boolean) from public,anon,authenticated;
grant execute on function jw_v2_private.can_relay(text,boolean) to authenticated;
-- Both enrolled players may subscribe to either topic, but only the server-bound role may publish.
-- Realtime authorization must be configured to reject public channels in the eventual coordinated cutover.
create policy "jw v2 receive" on realtime.messages for select to authenticated
using (extension='broadcast' and jw_v2_private.can_relay((select realtime.topic()),false));
create policy "jw v2 send" on realtime.messages for insert to authenticated
with check (extension='broadcast' and jw_v2_private.can_relay((select realtime.topic()),true));
commit;
