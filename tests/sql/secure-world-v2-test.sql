\set ON_ERROR_STOP on
create role anon nologin;
create role authenticated nologin;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth to authenticated,anon;
grant execute on function auth.uid() to authenticated,anon;
\ir ../../supabase/recovery/secure-world-v2.sql
insert into jw_v2_private.worlds(family_id) values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into jw_v2_private.invites(token_hash,family_id,player,expires_at) values
(sha256(convert_to(repeat('a',64),'UTF8')),'00000000-0000-4000-8000-000000000001','Daddy',now()+interval '1 hour'),
(sha256(convert_to(repeat('b',64),'UTF8')),'00000000-0000-4000-8000-000000000001','Jozef',now()+interval '1 hour'),
(sha256(convert_to(repeat('c',64),'UTF8')),'00000000-0000-4000-8000-000000000001','Daddy',now()-interval '1 hour');
create function public.test_world() returns jsonb language sql as $$
 select jsonb_build_object('w',180,'h',72,
 'world',(select jsonb_agg(row_data) from (select (select jsonb_agg(0) from generate_series(1,180)) row_data from generate_series(1,72)) rows),
 'surface',(select jsonb_agg(40) from generate_series(1,180)),
 'players',jsonb_build_array(jsonb_build_object('x',40,'y',40,'inventory','{}'::jsonb),jsonb_build_object('x',80,'y',40,'inventory','{}'::jsonb)))
$$;
set role anon;
do $$ begin
 begin perform public.jw_v2_read('00000000-0000-4000-8000-000000000001');raise exception 'anonymous read allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000010',false);
do $$ begin
 begin perform public.jw_v2_read('00000000-0000-4000-8000-000000000001');raise exception 'unenrolled read allowed';exception when insufficient_privilege then null;end;
 begin perform public.jw_v2_enroll(repeat('c',64));raise exception 'expired enrollment allowed';exception when insufficient_privilege then null;end;
 if public.jw_v2_enroll(repeat('a',64))->>'player'<>'Daddy' then raise exception 'wrong player';end if;
 if public.jw_v2_identity()->>'player'<>'Daddy' then raise exception 'identity recovery failed';end if;
 if not public.jw_v2_claim('00000000-0000-4000-8000-000000000001') then raise exception 'claim failed';end if;
 if public.jw_v2_save('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020',0,public.test_world())<>1 then raise exception 'save failed';end if;
 if public.jw_v2_save('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020',0,public.test_world())<>1 then raise exception 'retry duplicated save';end if;
 begin perform public.jw_v2_save('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000020',0,jsonb_set(public.test_world(),'{world,0,0}','7'));raise exception 'operation ID reused with different payload';exception when unique_violation then null;end;
 begin perform public.jw_v2_save('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000025',1,jsonb_set(public.test_world(),'{surface,0}','900'));raise exception 'out-of-bounds surface accepted';exception when invalid_parameter_value then null;end;
 begin perform public.jw_v2_save('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000026',1,jsonb_set(public.test_world(),'{players,0,inventory}','{"7":-5}'));raise exception 'negative inventory accepted';exception when invalid_parameter_value then null;end;
 begin perform public.jw_v2_save('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000021',0,public.test_world());raise exception 'stale revision accepted';exception when serialization_failure then null;end;
 begin perform public.jw_v2_save('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000022',1,'{}');raise exception 'bad payload accepted';exception when invalid_parameter_value then null;end;
 begin perform public.jw_v2_read('00000000-0000-4000-8000-000000000002');raise exception 'cross-family read allowed';exception when insufficient_privilege then null;end;
 begin perform world from jw_v2_private.worlds;raise exception 'direct table read allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
do $$ begin
 begin perform public.jw_v2_enroll(repeat('a',64));raise exception 'invite replay accepted';exception when insufficient_privilege then null;end;
 if public.jw_v2_enroll(repeat('b',64))->>'player'<>'Jozef' then raise exception 'wrong player';end if;
 if public.jw_v2_claim('00000000-0000-4000-8000-000000000001') then raise exception 'second device stole lease';end if;
 if public.jw_v2_release('00000000-0000-4000-8000-000000000001') then raise exception 'second device released other owner';end if;
 if (public.jw_v2_read('00000000-0000-4000-8000-000000000001')->>'revision')::bigint<>1 then raise exception 'shared revision mismatch';end if;
 begin perform public.jw_v2_save('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000023',1,public.test_world());raise exception 'nonowner save allowed';exception when insufficient_privilege then null;end;
end $$;
reset role;
update jw_v2_private.devices set revoked_at=now() where uid='00000000-0000-4000-8000-000000000010';
update jw_v2_private.worlds set lease_until=now()-interval '1 second' where family_id='00000000-0000-4000-8000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000010',false);
do $$ begin
 begin perform public.jw_v2_read('00000000-0000-4000-8000-000000000001');raise exception 'revoked device read allowed';exception when insufficient_privilege then null;end;
 begin perform public.jw_v2_identity();raise exception 'revoked identity allowed';exception when insufficient_privilege then null;end;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
do $$ begin
 if not public.jw_v2_claim('00000000-0000-4000-8000-000000000001') then raise exception 'expired lease cannot transfer';end if;
 if public.jw_v2_save('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000024',1,public.test_world())<>2 then raise exception 'handoff save failed';end if;
 if not public.jw_v2_release('00000000-0000-4000-8000-000000000001') then raise exception 'owner release failed';end if;
end $$;
reset role;
do $$ begin
 if (select count(*) from jw_v2_private.history)<>2 then raise exception 'history mismatch';end if;
 if (select count(*) from jw_v2_private.operations)<>2 then raise exception 'operation mismatch';end if;
end $$;
select 'secure world authorization, revision, replay, handoff and history PASS' as result;

-- Full archive validation, independent of existing revision fixture.
do $$ declare w jsonb:=public.test_world(); a jsonb;begin
 a:=jsonb_build_object('seed',42,'world',w->'world','surface',w->'surface','players','[{"x":40,"y":40},{"x":80,"y":40}]'::jsonb);
 w:=w||jsonb_build_object('realmIndex',1,'realmArchive',jsonb_build_object('version',1,'baseSeed',42,'realms',jsonb_build_object('0',a)));
 if not jw_v2_private.valid_world(w) then raise exception 'valid realm archive rejected';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{realmArchive,realms,0,world,0,0}','99')) then raise exception 'invalid archived tile accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{realmIndex}','0')) then raise exception 'active realm duplicated';end if;
end $$;

-- Settlement shape and quantities must be valid before a cloud snapshot is accepted.
do $$ declare w jsonb:=public.test_world();begin
 w:=w||'{"settlement":{"version":1,"site":{"id":"cabin","x":30,"y":30,"seed":42,"realm":0},"stock":{"7":3}}}'::jsonb;
 if not jw_v2_private.valid_world(w) then raise exception 'valid camp rejected';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,stock,7}','-1')) then raise exception 'negative camp supplies accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,stock,999}','1')) then raise exception 'unsupported camp item accepted';end if;
 if jw_v2_private.valid_world(jsonb_set(w,'{settlement,site,x}','179')) then raise exception 'out-of-bounds camp accepted';end if;
end $$;
