create or replace function public.issue_report(p_inspection uuid,p_revision integer) returns uuid language plpgsql security definer set search_path='' as $$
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
 -- Snapshot the branding the inspector reviewed, not settings changed since approval.
 b=coalesce(i.document#>'{reportDetails,branding}','{}');
 select coalesce(max(revision),0)+1 into report_revision from public.issued_reports where inspection_id=i.id;
 insert into public.issued_reports(organisation_id,inspection_id,source_revision,revision,template_version,source,branding,issued_by)
 values(i.organisation_id,i.id,i.revision,report_revision,'impulse-master/2',i.document,b,auth.uid()) returning id into result;
 return result;
end $$;
