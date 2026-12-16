\set ON_ERROR_STOP on
\ir ../../supabase/recovery/secure-world-v2-history.sql
-- Existing test family has revisions 1 and 2. Preserve both; stage a new synthetic edit.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
do $$ declare h jsonb; restored jsonb; changed jsonb;begin
 h:=public.jw_v2_history_list('00000000-0000-4000-8000-000000000001',null,1);
 if jsonb_array_length(h)<>1 or (h->0->>'revision')::int<>2 then raise exception 'history list failed';end if;
 h:=public.jw_v2_history_list('00000000-0000-4000-8000-000000000001',2,50);
 if jsonb_array_length(h)<>1 or (h->0->>'revision')::int<>1 then raise exception 'history pagination failed';end if;
 begin perform public.jw_v2_history_read('00000000-0000-4000-8000-000000000002',1);raise exception 'cross-family history read';exception when insufficient_privilege then null;end;
 begin perform public.jw_v2_history_list('00000000-0000-4000-8000-000000000001',null,5000);raise exception 'unbounded history list';exception when invalid_parameter_value then null;end;
 restored:=public.jw_v2_history_read('00000000-0000-4000-8000-000000000001',1);
 changed:=jsonb_set(restored,'{world,0,0}','7');
 if not public.jw_v2_claim('00000000-0000-4000-8000-000000000001') then raise exception 'lease unavailable';end if;
 if public.jw_v2_save('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000030',2,changed)<>3 then raise exception 'new save failed';end if;
 if public.jw_v2_save('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000031',3,restored)<>4 then raise exception 'historical restore failed';end if;
 if public.jw_v2_history_read('00000000-0000-4000-8000-000000000001',3) is distinct from changed then raise exception 'restore deleted newer history';end if;
 if public.jw_v2_history_read('00000000-0000-4000-8000-000000000001',4) is distinct from restored then raise exception 'restore mismatch';end if;
end $$;
reset role;
set role anon;
do $$ begin
 begin perform public.jw_v2_history_list('00000000-0000-4000-8000-000000000001',null,10);raise exception 'anonymous history access';exception when insufficient_privilege then null;end;
end $$;
reset role;
select 'private history pagination and non-destructive rollback PASS' as result;
