\set ON_ERROR_STOP on
do $$ begin
 if to_regprocedure('jw_v2_private.valid_football_site(jsonb,integer,integer)') is not null then raise exception 'not an older baseline';end if;
 if exists(select 1 from jw_v2_private.achievement_catalog where id in ('block:build:stadium','football:village-cup:first')) then raise exception 'unexpected future award';end if;
 if jw_v2_private.valid_camp_economy('{"worker":true,"completed":3,"tier":2,"order":{"kind":"charcoal","remaining":20}}') then raise exception 'baseline unexpectedly accepts new recipe';end if;
 if (select count(*) from jw_v2_private.history)<>2 or (select count(*) from jw_v2_private.operations)<>2 or (select count(*) from jw_v2_private.achievements)<>1 then raise exception 'baseline missing durable records';end if;
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000111',false);
do $$ declare fam uuid:='00000000-0000-4000-8000-000000000101';begin
 if (public.jw_v2_read(fam)->>'revision')::int<>2 or (public.jw_v2_history_read(fam,1)#>>'{settlement,stock,7}')::int<>3 then raise exception 'restored old state unavailable';end if;
 if (public.jw_v2_progress(fam)->>'stars')::int<>5 then raise exception 'old reward missing';end if;
 begin perform public.jw_v2_read('00000000-0000-4000-8000-000000000102');raise exception 'cross-family read allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
select 'REHEARSAL baseline and authorized read PASS' as result;
