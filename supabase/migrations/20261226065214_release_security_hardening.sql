-- Supabase-managed event trigger is not a client RPC. Preserve the trigger
-- and owner privileges; only remove default public/client EXECUTE.
-- Local PostgreSQL fixtures may not contain the platform event trigger.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke execute on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end
$$;
