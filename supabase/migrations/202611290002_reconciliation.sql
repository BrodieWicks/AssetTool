create table public.ai_reconciliations (
  id uuid primary key default gen_random_uuid(), job_key text not null references public.ai_jobs(key),
  previous_state text not null, previous_usage jsonb not null, usage jsonb not null, note text not null,
  reconciled_at timestamptz not null default now()
);
alter table public.ai_reconciliations enable row level security;
create policy reconciliation_read on public.ai_reconciliations for select to authenticated using (
  exists(select 1 from public.ai_jobs j where j.key=job_key and public.member_role(j.organisation_id)='admin')
);
grant select on public.ai_reconciliations to authenticated;
create function public.reconcile_ai_job(p_key text,p_usage jsonb,p_note text) returns void
language plpgsql security definer set search_path='' as $$
declare j public.ai_jobs;
begin
  if length(trim(p_note))<8 or (p_usage->>'estimatedUsd')::numeric<0 then raise exception 'Billing evidence and valid usage required'; end if;
  select * into j from public.ai_jobs where key=p_key for update;
  if not found or j.state not in ('running','uncertain') then raise exception 'Job is not awaiting reconciliation'; end if;
  insert into public.ai_reconciliations(job_key,previous_state,previous_usage,usage,note) values(p_key,j.state,j.usage,p_usage,p_note);
  update public.ai_jobs set state='failed',usage=p_usage,result=null,error='Reconciled by backend operator. New explicit generation required.',updated_at=now() where key=p_key;
end $$;
revoke all on function public.reconcile_ai_job(text,jsonb,text) from public,anon,authenticated;
grant execute on function public.reconcile_ai_job(text,jsonb,text) to service_role;
