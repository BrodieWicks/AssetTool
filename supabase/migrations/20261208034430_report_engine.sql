create table public.report_branding (
 organisation_id uuid primary key references public.organisations(id),
 configuration jsonb not null, version integer not null default 1,
 updated_at timestamptz not null default now()
);
alter table public.report_branding enable row level security;
grant select,insert,update on public.report_branding to authenticated;
create policy branding_read on public.report_branding for select to authenticated using (public.member_role(organisation_id) is not null);
create policy branding_insert on public.report_branding for insert to authenticated with check (public.member_role(organisation_id)='admin');
create policy branding_update on public.report_branding for update to authenticated using (public.member_role(organisation_id)='admin') with check (public.member_role(organisation_id)='admin');
create function public.version_report_branding() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then new.version=old.version+1; else new.version=1; end if;
 new.configuration=jsonb_set(new.configuration,'{version}',to_jsonb(new.version));new.updated_at=now();return new;
end $$;
create trigger version_branding before insert or update on public.report_branding for each row execute function public.version_report_branding();
create table public.issued_reports (
 id uuid primary key default gen_random_uuid(), organisation_id uuid not null references public.organisations(id),
 inspection_id uuid not null references public.inspections(id), source_revision integer not null,
 revision integer not null, template_version text not null, source jsonb not null,
 branding jsonb not null, issued_by uuid not null references auth.users(id), issued_at timestamptz not null default now(),
 unique(inspection_id,revision),unique(inspection_id,source_revision)
);
create index issued_reports_org on public.issued_reports(organisation_id);
alter table public.issued_reports enable row level security;
grant select on public.issued_reports to authenticated;
create policy issued_read on public.issued_reports for select to authenticated using(public.member_role(organisation_id) is not null);
create function public.issue_report(p_inspection uuid,p_revision integer) returns uuid language plpgsql security definer set search_path='' as $$
declare i public.inspections; b jsonb; result uuid; report_revision integer;
begin
 select * into i from public.inspections where id=p_inspection for update;
 if not found or coalesce(public.member_role(i.organisation_id),'') not in ('admin','inspector') then raise exception 'forbidden';end if;
 if i.revision<>p_revision then raise exception 'conflict';end if;
 if i.document->>'status'<>'approved' or nullif(i.document#>>'{reportDetails,reviewedAt}','') is null
 or nullif(i.document#>>'{reportDetails,reference}','') is null or nullif(i.document#>>'{reportDetails,inspector}','') is null
 or exists(select 1 from jsonb_array_elements(i.document->'observations') o where o->>'review'='pending') then raise exception 'review required';end if;
 select id into result from public.issued_reports where inspection_id=i.id and source_revision=i.revision;
 if result is not null then return result;end if;
 select configuration into b from public.report_branding where organisation_id=i.organisation_id;
 b=coalesce(b,i.document#>'{reportDetails,branding}','{}');
 select coalesce(max(revision),0)+1 into report_revision from public.issued_reports where inspection_id=i.id;
 insert into public.issued_reports(organisation_id,inspection_id,source_revision,revision,template_version,source,branding,issued_by)
 values(i.organisation_id,i.id,i.revision,report_revision,'impulse-master/1',i.document,b,auth.uid()) returning id into result;
 return result;
end $$;
revoke all on function public.issue_report(uuid,integer) from public;
grant execute on function public.issue_report(uuid,integer) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('report-branding','report-branding',false,4000000,array['image/jpeg','image/png']);
create policy branding_asset_read on storage.objects for select to authenticated using(bucket_id='report-branding' and public.member_role((storage.foldername(name))[1]::uuid) is not null);
create policy branding_asset_create on storage.objects for insert to authenticated with check(bucket_id='report-branding' and public.member_role((storage.foldername(name))[1]::uuid)='admin');
-- No asset overwrite/delete or report mutation grants: historical references stay immutable.
