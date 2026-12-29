-- Pending local migration. Records attempts, never calls the ERP and schedules nothing.
create table comprova.conta_azul_payable_attempts (
  report_id uuid primary key references comprova.conta_azul_payable_outbox(report_id) on delete restrict,
  company_id uuid not null references comprova.companies(id) on delete restrict,
  erp_company text not null,
  competence date not null,
  state text not null default 'reserved' check (state in ('reserved','confirmed','needs_reconciliation')),
  reserved_at timestamptz not null default clock_timestamp(),
  checked_at timestamptz
);
alter table comprova.conta_azul_payable_attempts enable row level security;
revoke all on comprova.conta_azul_payable_attempts from public, anon, authenticated, service_role;
grant select, insert on comprova.conta_azul_payable_attempts to service_role;
grant update (state, checked_at) on comprova.conta_azul_payable_attempts to service_role;
grant select (id, company_id, owner_id, status, approved_at, report_code, name, total_amount, currency) on comprova.reports to service_role;
grant select (report_id, project_id, allocation_percentage, position) on comprova.report_projects to service_role;
grant select (id, company_id, name, active) on comprova.projects to service_role;

create function comprova.conta_azul_payable_work(p_company uuid, p_after timestamptz, p_erp text, p_limit integer)
returns table (
  report_id uuid, approval_id uuid, approved_at timestamptz, due_date date,
  report_code text, report_name text, requester_id uuid, amount_cents bigint,
  external_reference text, projects jsonb, reserved_competence date
) language sql stable security invoker set search_path = '' as $$
  select o.report_id,o.approval_id,o.approved_at,o.due_date,r.report_code,r.name,
    o.beneficiary_user_id,(o.amount * 100)::bigint,o.external_reference,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'basisPoints', (rp.allocation_percentage * 100)::integer
      ) order by rp.position)
      from comprova.report_projects rp join comprova.projects p
        on p.id=rp.project_id and p.company_id=o.company_id and p.active
      where rp.report_id=o.report_id
    ),'[]'::jsonb),a.competence
  from comprova.conta_azul_payable_outbox o
  join comprova.reports r on r.id=o.report_id and r.company_id=o.company_id
  left join comprova.conta_azul_payable_attempts a on a.report_id=o.report_id
  left join comprova.conta_azul_company_mappings m on m.company_id=o.company_id and m.external_company_id=p_erp
  where o.company_id=p_company and o.approved_at >= p_after and o.approved_at <= statement_timestamp()
    and ((
      a.report_id is null and r.status='approved' and r.approved_at=o.approved_at
      and r.owner_id=o.beneficiary_user_id and r.total_amount=o.amount and r.currency='BRL'
      and m.financial_account_id is not null and (m.suppliers ->> o.beneficiary_user_id::text) is not null
      and exists (select 1 from comprova.report_projects rp where rp.report_id=o.report_id)
      and not exists (
        select 1 from comprova.report_projects rp left join comprova.projects p
          on p.id=rp.project_id and p.company_id=o.company_id and p.active
        where rp.report_id=o.report_id and (p.id is null or (m.projects ->> rp.project_id::text) is null)
      )
    ) or (
      a.company_id=o.company_id and a.erp_company=p_erp and a.state<>'confirmed'
      and greatest(a.reserved_at,coalesce(a.checked_at,a.reserved_at)) < statement_timestamp() - interval '5 minutes'
    ))
  order by (a.report_id is null),o.approved_at,o.report_id
  limit greatest(0,least(coalesce(p_limit,0),10));
$$;

create function comprova.reserve_conta_azul_payable(
  p_report uuid, p_company uuid, p_erp text, p_approval uuid, p_approved_at timestamptz,
  p_after timestamptz, p_competence date, p_catalog_at timestamptz, p_mapped_at timestamptz
)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_after is null or p_competence is distinct from
    date_trunc('month', clock_timestamp() at time zone 'America/Sao_Paulo')::date then return false; end if;
  if not exists (
    select 1 from comprova.conta_azul_company_connections c
    join comprova.conta_azul_company_mappings m on m.company_id=c.company_id and m.external_company_id=c.external_company_id
    where c.company_id=p_company and c.status='connected' and c.external_company_id=p_erp
      and c.catalog_at=p_catalog_at and m.updated_at=p_mapped_at
  ) then return false; end if;
  insert into comprova.conta_azul_payable_attempts(report_id,company_id,erp_company,competence)
    select o.report_id,o.company_id,p_erp,p_competence from comprova.conta_azul_payable_outbox o
    join comprova.reports r on r.id=o.report_id and r.company_id=o.company_id
    where o.report_id=p_report and o.company_id=p_company and o.approval_id=p_approval and o.approved_at=p_approved_at
      and o.approved_at>=p_after and o.approved_at<=clock_timestamp()
      and r.status='approved' and r.approved_at=o.approved_at and r.owner_id=o.beneficiary_user_id
      and r.total_amount=o.amount and r.currency='BRL'
    on conflict (report_id) do nothing;
  return found;
end;
$$;

revoke all on function comprova.conta_azul_payable_work(uuid,timestamptz,text,integer) from public, anon, authenticated, service_role;
revoke all on function comprova.reserve_conta_azul_payable(uuid,uuid,text,uuid,timestamptz,timestamptz,date,timestamptz,timestamptz) from public, anon, authenticated, service_role;
grant execute on function comprova.conta_azul_payable_work(uuid,timestamptz,text,integer) to service_role;
grant execute on function comprova.reserve_conta_azul_payable(uuid,uuid,text,uuid,timestamptz,timestamptz,date,timestamptz,timestamptz) to service_role;
