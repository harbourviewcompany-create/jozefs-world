\set ON_ERROR_STOP on
-- Run on independently restored upgraded archive, after exact digest comparison.
set role anon;
do $$ begin
 begin perform public.jw_v2_history_list('00000000-0000-4000-8000-000000000101',null,10);raise exception 'anonymous restored history allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000199',false);
do $$ begin
 begin perform public.jw_v2_read('00000000-0000-4000-8000-000000000101');raise exception 'unenrolled restored read allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000110',false);
do $$ declare fam uuid:='00000000-0000-4000-8000-000000000101'; old jsonb; newer jsonb;begin
 old:=public.jw_v2_history_read(fam,1);
 newer:=public.jw_v2_history_read(fam,3);
 if (public.jw_v2_read(fam)->>'revision')::int<>3 or (public.jw_v2_progress(fam)->>'stars')::int<>15 then raise exception 'restored current state incorrect';end if;
 if not public.jw_v2_claim(fam) then raise exception 'restored lease unavailable';end if;
 if public.jw_v2_save(fam,'00000000-0000-4000-8000-000000000126',3,old)<>4 then raise exception 'non-destructive historical restore failed';end if;
 if public.jw_v2_history_read(fam,3) is distinct from newer or public.jw_v2_history_read(fam,4) is distinct from old then raise exception 'later progress lost';end if;
 if (public.jw_v2_progress(fam)->>'stars')::int<>15 then raise exception 'historical restore removed awards';end if;
 if public.jw_v2_award(fam,'football:village-cup:first') then raise exception 'duplicate restored trophy';end if;
 if not public.jw_v2_release(fam) then raise exception 'restored release failed';end if;
end $$;
reset role;
select 'REHEARSAL independent archive restoration and non-destructive rollback PASS' as result;
