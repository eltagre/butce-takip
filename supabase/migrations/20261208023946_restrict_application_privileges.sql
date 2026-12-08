begin;

-- Keep the Data API's DML grants and RLS policies. Table-wide SQL privileges
-- such as TRUNCATE are outside RLS.
revoke truncate, references, trigger, maintain on table
  public.butcem_finance_state,
  public.butcem_intelligence_state,
  public.butcem_market_cache,
  public.butcem_market_rate_limits,
  public.butcem_settings,
  public.butcem_transactions,
  public.butcem_transaction_tombstones,
  public.butcem_wealth_state
from public, anon, authenticated;

-- Supabase's application migrations run as postgres.
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables
  from public, anon, authenticated;

-- Event triggers invoke this routine through PostgreSQL's event machinery.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
    if has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')
       or has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE') then
      raise exception 'Unintended effective EXECUTE on public.rls_auto_enable()';
    end if;
  end if;
end;
$$;

-- Abort on privilege drift, including grants inherited from another role.
do $$
declare
  relation record;
  client_role text;
  privilege text;
begin
  for relation in
    select c.oid, c.relname, c.relrowsecurity
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and left(c.relname, 7) = 'butcem_'
  loop
    if not relation.relrowsecurity then
      raise exception 'RLS is disabled on public.%', relation.relname;
    end if;
    foreach client_role in array array['anon', 'authenticated'] loop
      foreach privilege in array array['TRUNCATE', 'REFERENCES', 'TRIGGER', 'MAINTAIN'] loop
        if pg_catalog.has_table_privilege(client_role, relation.oid, privilege)
           or (privilege = 'REFERENCES'
               and pg_catalog.has_any_column_privilege(client_role, relation.oid, 'REFERENCES')) then
          raise exception 'Unexpected effective % on public.% for %', privilege, relation.relname, client_role;
        end if;
      end loop;
    end loop;
  end loop;
end;
$$;

commit;
