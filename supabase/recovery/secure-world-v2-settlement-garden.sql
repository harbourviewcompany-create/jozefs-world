-- Additive village automation validator upgrade for an existing staged secure-world database. Do not apply to hosted until release authorization and exact candidate checks are satisfied.
-- Replaces only the camp economy validator; no data writes or new privileges.
begin;
create or replace function jw_v2_private.valid_camp_economy(p jsonb) returns boolean
language plpgsql immutable set search_path='' as $$
declare order_data jsonb; max_seconds integer; tier integer;
begin
 if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'worker') is distinct from 'boolean' or jsonb_typeof(p->'completed') is distinct from 'number' or coalesce(p->>'completed','') !~ '^[0-9]{1,9}$' then return false;end if;
 if p ? 'tier' and (jsonb_typeof(p->'tier') is distinct from 'number' or p->>'tier' not in ('1','2')) then return false;end if;
 tier:=coalesce((p->>'tier')::integer,1);
 if tier=2 and (p->>'worker'<>'true' or (p->>'completed')::integer<3) then return false;end if;
 if p ? 'auto' and (jsonb_typeof(p->'auto') is distinct from 'boolean' or (p->>'auto'='true' and tier<>2)) then return false;end if;
 if p ? 'gardener' then
  if tier<>2 or jsonb_typeof(p->'gardener') is distinct from 'object' or jsonb_typeof(p#>'{gardener,enabled}') is distinct from 'boolean' or jsonb_typeof(p#>'{gardener,remaining}') is distinct from 'number' or coalesce(p#>>'{gardener,remaining}','') !~ '^([1-9]|1[012])
 if not(p ? 'order') then return false;end if;
 if jsonb_typeof(order_data)='null' then return true;end if;
 if jsonb_typeof(order_data) is distinct from 'object' or p->>'worker'<>'true' then return false;end if;
 if order_data ? 'batches' and (jsonb_typeof(order_data->'batches') is distinct from 'number' or order_data->>'batches' not in ('1','2','3')) then return false;end if;
 max_seconds:=case order_data->>'kind' when 'saw' then 15 when 'sticks' then 10 when 'charcoal' then case when tier=2 then 20 else null end else null end;
 if max_seconds is null or jsonb_typeof(order_data->'remaining') is distinct from 'number' or coalesce(order_data->>'remaining','') !~ '^[0-9]{1,2}$' then return false;end if;
 return (order_data->>'remaining')::integer between 0 and max_seconds;
end $$;
revoke all on function jw_v2_private.valid_camp_economy(jsonb) from public,anon,authenticated;
commit;
 or jsonb_typeof(p#>'{gardener,harvested}') is distinct from 'number' or coalesce(p#>>'{gardener,harvested}','') !~ '^[0-9]{1,9}
 if not(p ? 'order') then return false;end if;
 if jsonb_typeof(order_data)='null' then return true;end if;
 if jsonb_typeof(order_data) is distinct from 'object' or p->>'worker'<>'true' then return false;end if;
 if order_data ? 'batches' and (jsonb_typeof(order_data->'batches') is distinct from 'number' or order_data->>'batches' not in ('1','2','3')) then return false;end if;
 max_seconds:=case order_data->>'kind' when 'saw' then 15 when 'sticks' then 10 when 'charcoal' then case when tier=2 then 20 else null end else null end;
 if max_seconds is null or jsonb_typeof(order_data->'remaining') is distinct from 'number' or coalesce(order_data->>'remaining','') !~ '^[0-9]{1,2}$' then return false;end if;
 return (order_data->>'remaining')::integer between 0 and max_seconds;
end $$;
revoke all on function jw_v2_private.valid_camp_economy(jsonb) from public,anon,authenticated;
commit;
 then return false;end if;
 end if;
 order_data:=p->'order';
 if not(p ? 'order') then return false;end if;
 if jsonb_typeof(order_data)='null' then return true;end if;
 if jsonb_typeof(order_data) is distinct from 'object' or p->>'worker'<>'true' then return false;end if;
 if order_data ? 'batches' and (jsonb_typeof(order_data->'batches') is distinct from 'number' or order_data->>'batches' not in ('1','2','3')) then return false;end if;
 max_seconds:=case order_data->>'kind' when 'saw' then 15 when 'sticks' then 10 when 'charcoal' then case when tier=2 then 20 else null end else null end;
 if max_seconds is null or jsonb_typeof(order_data->'remaining') is distinct from 'number' or coalesce(order_data->>'remaining','') !~ '^[0-9]{1,2}$' then return false;end if;
 return (order_data->>'remaining')::integer between 0 and max_seconds;
end $$;
revoke all on function jw_v2_private.valid_camp_economy(jsonb) from public,anon,authenticated;
commit;
