-- Supabase's optional automatic-RLS feature creates an event-trigger helper in
-- public. It is platform plumbing, not an anonymous/authenticated RPC endpoint.
-- Revoking API execution leaves the existing event trigger and automatic RLS intact.
do $$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end $$;
