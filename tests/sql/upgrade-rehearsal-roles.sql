\set ON_ERROR_STOP on
-- Only synthetic application-role metadata; never export password hashes or production roles.
select rolname,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolcanlogin,rolreplication,rolbypassrls,rolconnlimit,coalesce(rolvaliduntil::text,''),coalesce(rolconfig::text,'')
from pg_roles where rolname in ('anon','authenticated') order by rolname;
select 'membership',member.rolname,granted.rolname,m.admin_option,m.inherit_option,m.set_option
from pg_auth_members m join pg_roles member on member.oid=m.member join pg_roles granted on granted.oid=m.roleid
where member.rolname in ('anon','authenticated') or granted.rolname in ('anon','authenticated') order by member.rolname,granted.rolname;
