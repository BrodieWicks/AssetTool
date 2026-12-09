-- New Supabase projects can disable automatic Data API grants. Declare both
-- server and client access explicitly; BYPASSRLS does not grant table access.
-- Also remove excess legacy default privileges (including TRUNCATE) on app tables.
revoke all on table
  public.organisations, public.organisation_members, public.inspection_templates,
  public.inspections, public.evidence, public.spatial_assets,
  public.ai_settings, public.ai_jobs, public.ai_reconciliations
from anon, authenticated, service_role;

grant usage on schema public to authenticated, service_role;
grant select on table
  public.organisations, public.organisation_members, public.inspections,
  public.evidence, public.spatial_assets, public.ai_settings,
  public.ai_jobs, public.ai_reconciliations
to authenticated;
grant select, insert, update, delete on public.inspection_templates to authenticated;
grant insert on public.evidence to authenticated;

-- Trusted backend/provisioning and scoped synthetic test cleanup only.
-- Existing service-only reservation/settlement/reconciliation RPC grants stay intact.
grant select, insert, update, delete on table
  public.organisations, public.organisation_members, public.inspection_templates,
  public.inspections, public.evidence, public.spatial_assets,
  public.ai_settings, public.ai_jobs, public.ai_reconciliations
to service_role;
