create table public.organisations (
  id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz not null default now()
);
create table public.organisation_members (
  organisation_id uuid not null references public.organisations(id), user_id uuid not null references auth.users(id),
  role text not null check (role in ('admin','inspector','viewer')), primary key(organisation_id,user_id)
);
create function public.member_role(p_org uuid) returns text language sql stable security definer set search_path = '' as $$
  select role from public.organisation_members where organisation_id=p_org and user_id=auth.uid()
$$;
revoke all on function public.member_role(uuid) from public;
grant execute on function public.member_role(uuid) to authenticated;

create table public.inspection_templates (
  id text primary key, organisation_id uuid references public.organisations(id), name text not null,
  schema_version integer not null default 1, configuration jsonb not null, unique(organisation_id,id)
);
create table public.inspections (
  id uuid primary key, organisation_id uuid not null references public.organisations(id),
  created_by uuid not null default auth.uid() references auth.users(id),
  document jsonb not null, revision integer not null default 1, updated_at timestamptz not null default now(),
  unique(organisation_id,id),
  check (document->>'id' = id::text), check(document->>'organisationId'=organisation_id::text),
  check (jsonb_typeof(document->'observations')='array'), check(octet_length(document::text) <= 1048576)
);
create table public.evidence (
  id uuid primary key, organisation_id uuid not null, inspection_id uuid not null, observation_id uuid not null,
  kind text not null check(kind in ('photo','audio')), original_path text not null unique, ai_path text unique,
  sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'), mime_type text not null,
  captured_at timestamptz not null, location jsonb, duration_seconds numeric not null default 0 check(duration_seconds>=0),
  unique(organisation_id,id),
  foreign key(organisation_id,inspection_id) references public.inspections(organisation_id,id),
  check(original_path like organisation_id::text||'/'||inspection_id::text||'/'||id::text||'/%'),
  check(ai_path is null or ai_path like organisation_id::text||'/'||inspection_id::text||'/'||id::text||'/%')
);
-- Future spatial data is referenced without introducing scanning in V1.
create table public.spatial_assets (
  id uuid primary key default gen_random_uuid(), organisation_id uuid not null, inspection_id uuid not null,
  kind text not null check(kind in ('model','point_cloud','camera_pose','sensor_sample')),
  storage_path text, coordinate_reference_system text, transform jsonb, metadata jsonb not null default '{}',
  evidence_id uuid, foreign key(organisation_id,evidence_id) references public.evidence(organisation_id,id), foreign key(organisation_id,inspection_id) references public.inspections(organisation_id,id)
);
create table public.ai_settings (
  organisation_id uuid primary key references public.organisations(id), settings jsonb not null
);
create table public.ai_jobs (
  key text primary key, organisation_id uuid not null, inspection_id uuid not null,
  state text not null check(state in ('running','succeeded','failed','uncertain')), reserved_usd numeric not null check(reserved_usd>=0),
  result jsonb, usage jsonb not null default '{"inputTokens":0,"outputTokens":0,"audioSeconds":0,"estimatedUsd":0}', error text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(organisation_id,inspection_id) references public.inspections(organisation_id,id)
);
create index ai_jobs_organisation_inspection on public.ai_jobs(organisation_id,inspection_id);
create index inspections_organisation on public.inspections(organisation_id,updated_at);
create index evidence_inspection on public.evidence(organisation_id,inspection_id);

alter table public.organisations enable row level security;
alter table public.organisation_members enable row level security;
alter table public.inspection_templates enable row level security;
alter table public.inspections enable row level security;
alter table public.evidence enable row level security;
alter table public.spatial_assets enable row level security;
alter table public.ai_settings enable row level security;
alter table public.ai_jobs enable row level security;
create policy org_read on public.organisations for select to authenticated using (public.member_role(id) is not null);
create policy member_read on public.organisation_members for select to authenticated using (user_id=auth.uid());
create policy template_read on public.inspection_templates for select to authenticated using (organisation_id is null or public.member_role(organisation_id) is not null);
create policy template_write on public.inspection_templates for all to authenticated using (public.member_role(organisation_id)='admin') with check(public.member_role(organisation_id)='admin');
create policy inspection_read on public.inspections for select to authenticated using (public.member_role(organisation_id) is not null);
-- Document writes use save_inspection only, to enforce optimistic concurrency.
create policy evidence_read on public.evidence for select to authenticated using (public.member_role(organisation_id) is not null);
create policy evidence_insert on public.evidence for insert to authenticated with check(public.member_role(organisation_id) in ('admin','inspector'));
create policy spatial_read on public.spatial_assets for select to authenticated using (public.member_role(organisation_id) is not null);
create policy settings_read on public.ai_settings for select to authenticated using (public.member_role(organisation_id)='admin');
create policy job_read on public.ai_jobs for select to authenticated using (public.member_role(organisation_id)='admin');
-- No client write policies for membership, billing, settings, jobs, or existing evidence.
grant select on public.organisations,public.organisation_members,public.inspections,public.evidence,public.spatial_assets,public.ai_settings,public.ai_jobs to authenticated;
grant select,insert,update,delete on public.inspection_templates to authenticated;
grant insert on public.evidence to authenticated;

create function public.save_inspection(p_document jsonb, p_expected_revision integer) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_org uuid := (p_document->>'organisationId')::uuid; v_id uuid := (p_document->>'id')::uuid; v_revision integer;
begin
  if public.member_role(v_org) not in ('admin','inspector') or public.member_role(v_org) is null then raise exception 'Organisation access denied'; end if;
  if p_expected_revision=0 then
    insert into public.inspections(id,organisation_id,created_by,document) values(v_id,v_org,auth.uid(),p_document) on conflict do nothing returning revision into v_revision;
  else
    update public.inspections set document=p_document, revision=revision+1,updated_at=now() where id=v_id and organisation_id=v_org and revision=p_expected_revision returning revision into v_revision;
  end if;
  if v_revision is null then raise exception 'Sync conflict: preserve local changes and resolve remote revision'; end if;
  return v_revision;
end $$;
revoke all on function public.save_inspection(jsonb,integer) from public;
grant execute on function public.save_inspection(jsonb,integer) to authenticated;

create function public.job_document(j public.ai_jobs) returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('key',j.key,'organisationId',j.organisation_id,'inspectionId',j.inspection_id,'state',j.state,'reservedUsd',j.reserved_usd,'result',j.result,'usage',j.usage,'error',j.error)
$$;
create function public.reserve_ai_job(p_key text,p_org uuid,p_inspection uuid,p_upper numeric) returns jsonb
language plpgsql security definer set search_path='' as $$
declare s jsonb; j public.ai_jobs; org_liability numeric; inspection_liability numeric; operations integer;
begin
  if p_upper<0 or p_upper is null then raise exception 'Invalid reservation'; end if;
  -- The organisation row is the serialisation point for ALL inspections in the org.
  select settings into s from public.ai_settings where organisation_id=p_org for update;
  if s is null then raise exception 'AI settings not provisioned'; end if;
  select * into j from public.ai_jobs where key=p_key;
  if found then
    if j.organisation_id<>p_org or j.inspection_id<>p_inspection then raise exception 'Invalid job scope'; end if;
    return jsonb_build_object('cached',true,'job',public.job_document(j));
  end if;
  if exists(select 1 from public.ai_jobs where inspection_id=p_inspection and state in ('running','uncertain')) then raise exception 'Reconciliation required'; end if;
  select coalesce(sum(case when state in ('running','uncertain') then greatest(reserved_usd,(usage->>'estimatedUsd')::numeric) else (usage->>'estimatedUsd')::numeric end),0) into org_liability from public.ai_jobs where organisation_id=p_org;
  select coalesce(sum(case when state in ('running','uncertain') then greatest(reserved_usd,(usage->>'estimatedUsd')::numeric) else (usage->>'estimatedUsd')::numeric end),0),count(*) into inspection_liability,operations from public.ai_jobs where organisation_id=p_org and inspection_id=p_inspection;
  if operations >= (s->>'maxOperationsPerInspection')::integer then raise exception 'Inspection processing allowance exceeded'; end if;
  if org_liability+p_upper > (s->>'organisationBudgetUsd')::numeric or inspection_liability+p_upper > (s->>'inspectionBudgetUsd')::numeric then raise exception 'Spending limit exceeded'; end if;
  insert into public.ai_jobs(key,organisation_id,inspection_id,state,reserved_usd) values(p_key,p_org,p_inspection,'running',p_upper) returning * into j;
  return jsonb_build_object('cached',false,'job',public.job_document(j));
end $$;
create function public.settle_ai_job(p_key text,p_state text,p_result jsonb,p_usage jsonb,p_error text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if p_state not in ('succeeded','failed','uncertain') then raise exception 'Invalid job state'; end if;
  if (p_usage->>'estimatedUsd')::numeric < 0 then raise exception 'Invalid cost'; end if;
  update public.ai_jobs set state=p_state,result=p_result,usage=p_usage,error=p_error,updated_at=now() where key=p_key and state='running';
end $$;
revoke all on function public.job_document(public.ai_jobs),public.reserve_ai_job(text,uuid,uuid,numeric),public.settle_ai_job(text,text,jsonb,jsonb,text) from public,anon,authenticated;
grant execute on function public.job_document(public.ai_jobs),public.reserve_ai_job(text,uuid,uuid,numeric),public.settle_ai_job(text,text,jsonb,jsonb,text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('inspection-evidence','inspection-evidence',false,26214400,array['image/jpeg','audio/mp4','audio/m4a','audio/webm','video/mp4']);
create policy private_evidence_read on storage.objects for select to authenticated using (
  bucket_id='inspection-evidence' and exists(select 1 from public.inspections i where i.id::text=(storage.foldername(name))[2] and i.organisation_id::text=(storage.foldername(name))[1] and public.member_role(i.organisation_id) is not null)
);
create policy private_evidence_insert on storage.objects for insert to authenticated with check (
  bucket_id='inspection-evidence' and array_length(storage.foldername(name),1)=3 and exists(select 1 from public.inspections i where i.id::text=(storage.foldername(name))[2] and i.organisation_id::text=(storage.foldername(name))[1] and public.member_role(i.organisation_id) in ('admin','inspector'))
);
-- Originals and AI derivatives are immutable: no client UPDATE or DELETE policy.
