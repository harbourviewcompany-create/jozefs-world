\set ON_ERROR_STOP on
-- Run after byte-for-byte core-data preservation checks; only now create upgraded saves.
do $$ declare w jsonb:=public.jw_rehearsal_world(true); begin
 if exists(select 1 from jw_v2_private.history where not jw_v2_private.valid_world(world)) then raise exception 'old history became incompatible';end if;
 if not jw_v2_private.valid_world(w) or not jw_v2_private.construction_complete(w,'stadium') then raise exception 'upgraded world rejected';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy,logger,cargo}','2')) then raise exception 'invalid logger accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,football,rounds,0,0}','3')) then raise exception 'invalid football accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,economy,gardener,remaining}','0')) then raise exception 'invalid gardener accepted';end if;
 insert into public.jw_rehearsal_fixtures values('new',w);
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000111',false);
do $$ declare fam uuid:='00000000-0000-4000-8000-000000000101'; w jsonb; op uuid:='00000000-0000-4000-8000-000000000122';
begin
 select world into strict w from public.jw_rehearsal_fixtures where name='new';
 if not public.jw_v2_claim(fam) then raise exception 'guest cannot claim preserved world';end if;
 if public.jw_v2_save(fam,op,2,w)<>3 or public.jw_v2_save(fam,op,2,w)<>3 then raise exception 'upgrade save or exactly-once retry failed';end if;
 begin perform public.jw_v2_save(fam,'00000000-0000-4000-8000-000000000123',2,w);raise exception 'stale save accepted';exception when serialization_failure then null;end;
 begin perform public.jw_v2_save(fam,'00000000-0000-4000-8000-000000000124',3,jsonb_set(w,'{settlement,economy,logger,cargo}','2'));raise exception 'invalid save accepted';exception when invalid_parameter_value then null;end;
 if not public.jw_v2_award(fam,'block:build:stadium') or not public.jw_v2_award(fam,'football:village-cup:first') then raise exception 'new awards failed';end if;
 if public.jw_v2_award(fam,'football:village-cup:first') then raise exception 'duplicate award accepted';end if;
 if (public.jw_v2_progress(fam)->>'stars')::int<>15 then raise exception 'incorrect total rewards';end if;
 if not public.jw_v2_release(fam) then raise exception 'release failed';end if;
end $$;
reset role;
-- Simulate a disconnected writer / aborted save transaction. No new receipt can survive.
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000110',true);
do $$ declare fam uuid:='00000000-0000-4000-8000-000000000101'; w jsonb;begin
 select world into strict w from public.jw_rehearsal_fixtures where name='new';
 if not public.jw_v2_claim(fam) then raise exception 'cannot claim for rollback test';end if;
 if public.jw_v2_save(fam,'00000000-0000-4000-8000-000000000125',3,w)<>4 then raise exception 'transactional test save failed';end if;
end $$;
rollback;
do $$ begin
 if (select count(*) from jw_v2_private.history)<>3 or (select count(*) from jw_v2_private.operations)<>3 or (select count(*) from jw_v2_private.achievements)<>3 then raise exception 'interrupted save changed durable state';end if;
 if exists(select 1 from jw_v2_private.operations where operation_id='00000000-0000-4000-8000-000000000125') then raise exception 'aborted receipt retained';end if;
end $$;
select 'REHEARSAL upgraded compatibility, save atomicity and awards PASS' as result;
