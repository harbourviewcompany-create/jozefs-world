\set ON_ERROR_STOP on
-- Create only synthetic players, terrain, saves, operation receipts and a canonical award.
create function public.jw_rehearsal_world(upgraded boolean) returns jsonb language plpgsql as $$
declare w jsonb; cell jsonb; r jsonb:='[[0,1],[1,1],[0,1],[1,1],[0,1],[1,1],[0,1],[1,1],[0,1],[1,1]]';
begin
 w:=jsonb_build_object('w',180,'h',72,
 'world',(select jsonb_agg(row_data) from (select (select jsonb_agg(0) from generate_series(1,180)) row_data from generate_series(1,72)) rows),
 'surface',(select jsonb_agg(40) from generate_series(1,180)),
 'players','[{"x":40,"y":40,"inventory":{"7":3}},{"x":80,"y":40,"inventory":{}}]'::jsonb)
 ||'{"creative":false,"adventureSeed":42,"realmIndex":0,"constructionProject":{"id":"cabin","x":30,"y":30,"seed":42,"realm":0},"settlement":{"version":1,"site":{"id":"cabin","x":30,"y":30,"seed":42,"realm":0},"stock":{"7":3},"economy":{"worker":true,"completed":0,"order":{"kind":"saw","remaining":15}}}}'::jsonb;
 for cell in select value from jsonb_array_elements(jw_v2_private.construction_cells('cabin')) loop
  w:=jsonb_set(w,array['world',(30+(cell->>1)::int)::text,(30+(cell->>0)::int)::text],cell->2);
 end loop;
 if upgraded then
  w:=jsonb_set(w,'{settlement,economy}','{"worker":true,"completed":3,"tier":2,"order":{"kind":"charcoal","remaining":20,"batches":2},"auto":true,"gardener":{"enabled":true,"remaining":12,"harvested":0},"logger":{"enabled":true,"x":1,"y":0,"cargo":1,"target":null,"work":0,"delivered":0}}');
  w:=jsonb_set(w,'{settlement,stadium}','{"id":"stadium","x":60,"y":30,"seed":42,"realm":0}');
  for cell in select value from jsonb_array_elements(jw_v2_private.construction_cells('stadium')) loop
   w:=jsonb_set(w,array['world',(30+(cell->>1)::int)::text,(60+(cell->>0)::int)::text],cell->2);
  end loop;
  w:=jsonb_set(w,'{settlement,football}',jsonb_build_object('sequence',1,'rounds',r,'pending','[null,null]'::jsonb,'first',r));
 end if;
 return w;
end $$;
-- Generate fixtures as operator; do not grant app roles access to internal validator helpers.
create table public.jw_rehearsal_fixtures(name text primary key,world jsonb not null);
insert into public.jw_rehearsal_fixtures values('old',public.jw_rehearsal_world(false));
grant select on public.jw_rehearsal_fixtures to authenticated;
insert into jw_v2_private.worlds(family_id) values('00000000-0000-4000-8000-000000000101'),('00000000-0000-4000-8000-000000000102');
insert into jw_v2_private.invites(token_hash,family_id,player,expires_at) values
(sha256(convert_to(repeat('a',64),'UTF8')),'00000000-0000-4000-8000-000000000101','Daddy',now()+interval '1 hour'),
(sha256(convert_to(repeat('b',64),'UTF8')),'00000000-0000-4000-8000-000000000101','Jozef',now()+interval '1 hour');
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000110',false);
do $$ declare fam uuid:='00000000-0000-4000-8000-000000000101'; w jsonb; changed jsonb;
begin
 select world into strict w from public.jw_rehearsal_fixtures where name='old';
 if public.jw_v2_enroll(repeat('a',64))->>'player'<>'Daddy' then raise exception 'enrollment failed';end if;
 if not public.jw_v2_claim(fam) then raise exception 'lease failed';end if;
 if public.jw_v2_save(fam,'00000000-0000-4000-8000-000000000120',0,w)<>1 then raise exception 'baseline save failed';end if;
 if not public.jw_v2_award(fam,'block:build:cabin') then raise exception 'baseline award failed';end if;
 changed:=jsonb_set(w,'{settlement,stock,7}','5');
 if public.jw_v2_save(fam,'00000000-0000-4000-8000-000000000121',1,changed)<>2 then raise exception 'second save failed';end if;
 if not public.jw_v2_release(fam) then raise exception 'release failed';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000111',false);
do $$ begin
 if public.jw_v2_enroll(repeat('b',64))->>'player'<>'Jozef' then raise exception 'guest enrollment failed';end if;
end $$;
reset role;
select 'REHEARSAL baseline seeded through actual RPCs' as result;
