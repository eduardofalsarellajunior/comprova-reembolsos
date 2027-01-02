-- Only approved identities; an entry is not an active-supplier confirmation.
create table comprova.conta_azul_supplier_expectations (
  company_id uuid not null,
  member_id uuid not null,
  erp_company text not null,
  supplier_id uuid not null,
  primary key (company_id, member_id, erp_company),
  unique (company_id, erp_company, supplier_id),
  foreign key (company_id, member_id) references comprova.company_members(company_id,id) on delete restrict
);
alter table comprova.conta_azul_supplier_expectations enable row level security;
revoke all on comprova.conta_azul_supplier_expectations from public,anon,authenticated,service_role;
grant select on comprova.conta_azul_supplier_expectations to service_role;

alter table comprova.conta_azul_supplier_checks
  add column exact_issue text check (exact_issue in ('missing','ambiguous','identity_mismatch','name_missing')),
  add column exact_name text check (length(exact_name) between 1 and 160);

create function comprova.record_conta_azul_exact_supplier_issue(
  p_report uuid, p_company uuid, p_erp text, p_after timestamptz, p_issue text, p_name text
) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_issue is null or p_issue not in ('missing','ambiguous','identity_mismatch','name_missing') then return false; end if;
  update comprova.conta_azul_supplier_checks a
    set exact_issue=p_issue,exact_name=p_name
    from comprova.conta_azul_payable_outbox o
    join comprova.reports r on r.id=o.report_id and r.company_id=o.company_id
    join comprova.conta_azul_company_connections c on c.company_id=o.company_id and c.external_company_id=p_erp
    where a.report_id=p_report and a.erp_company=p_erp and o.report_id=a.report_id and o.company_id=p_company
      and c.status='connected' and o.approved_at>=p_after and r.status='approved' and r.approved_at=o.approved_at;
  return found;
end;
$$;
revoke all on function comprova.record_conta_azul_exact_supplier_issue(uuid,uuid,text,timestamptz,text,text) from public,anon,authenticated;
grant execute on function comprova.record_conta_azul_exact_supplier_issue(uuid,uuid,text,timestamptz,text,text) to service_role;

create function comprova.list_conta_azul_exact_supplier_alerts(p_company uuid,p_viewer uuid,p_controller uuid,p_report uuid)
returns table(report_id uuid,report_code text,issue text,searched_name text)
language sql security invoker set search_path = '' as $$
  select r.id,r.report_code,coalesce(a.exact_issue,'previous_check'),a.exact_name
  from comprova.conta_azul_supplier_checks a
  join comprova.conta_azul_payable_outbox o on o.report_id=a.report_id and o.company_id=p_company
  join comprova.reports r on r.id=o.report_id and r.company_id=o.company_id
  join comprova.conta_azul_company_connections c on c.company_id=o.company_id and c.external_company_id=a.erp_company
  join comprova.company_members m on m.company_id=o.company_id and m.user_id=p_viewer and m.active
  where r.status='approved' and (p_report is null or p_report=r.id)
    and (r.owner_id=p_viewer or (m.id=p_controller and m.role='admin'))
    and not exists (select 1 from comprova.conta_azul_payable_attempts t
      where t.report_id=o.report_id and t.company_id=o.company_id and t.erp_company=a.erp_company)
  order by o.approved_at desc
  limit 50;
$$;
revoke all on function comprova.list_conta_azul_exact_supplier_alerts(uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function comprova.list_conta_azul_exact_supplier_alerts(uuid,uuid,uuid,uuid) to service_role;
