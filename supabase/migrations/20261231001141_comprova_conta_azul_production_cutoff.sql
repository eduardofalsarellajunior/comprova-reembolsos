-- Production activation is opt-in for one company, and the cutoff is set by
-- PostgreSQL after the released application is serving the production URL.
create table comprova.conta_azul_automation_activation (
  company_id uuid primary key references comprova.companies(id) on delete restrict,
  starts_at timestamptz not null default clock_timestamp(),
  enabled boolean not null default true
);
alter table comprova.conta_azul_automation_activation enable row level security;
revoke all on comprova.conta_azul_automation_activation from public,anon,authenticated,service_role;
grant select on comprova.conta_azul_automation_activation to service_role;

create function comprova.check_conta_azul_automation_cutoff()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from comprova.conta_azul_automation_activation a
    join comprova.reports r on r.id=new.report_id and r.company_id=a.company_id
    where a.company_id=new.company_id and a.enabled and a.starts_at<=statement_timestamp()
      and new.approved_at>=a.starts_at and r.created_at>=a.starts_at
  ) then return null; end if;
  return new;
end;
$$;
revoke all on function comprova.check_conta_azul_automation_cutoff() from public,anon,authenticated,service_role;
create trigger comprova_conta_azul_automation_cutoff before insert on comprova.conta_azul_payable_outbox
  for each row execute function comprova.check_conta_azul_automation_cutoff();

-- Do not make the old interface require a field it does not render while the
-- new deployment is being verified, or require the field for excluded reports.
create or replace function comprova.check_report_conta_azul_centers()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_erp text; v_catalog jsonb; v_connection_status text;
begin
  if not exists (
    select 1 from comprova.conta_azul_automation_activation a
    where a.company_id=new.company_id and a.enabled and a.starts_at<=statement_timestamp()
      and new.created_at>=a.starts_at
  ) or not exists (
    select 1 from comprova.payment_methods m
    where m.id=new.payment_method_id and m.company_id=new.company_id and m.reimbursable
  ) then return new; end if;
  select c.external_company_id, c.catalog, c.status into v_erp,v_catalog,v_connection_status
  from comprova.conta_azul_company_connections c where c.company_id=new.company_id;
  if v_erp is null or v_connection_status is distinct from 'connected' then
    raise exception 'A conexão da Conta Azul precisa ser refeita antes de enviar este reembolso.' using errcode='22023';
  end if;
  if jsonb_typeof(v_catalog->'projects') is distinct from 'array' or
    not exists (select 1 from comprova.report_projects rp where rp.report_id=new.id) or exists (
      select 1 from comprova.report_projects rp where rp.report_id=new.id and (
        rp.conta_azul_cost_center_id is null or rp.conta_azul_erp_company is distinct from v_erp
        or not exists (select 1 from jsonb_array_elements(v_catalog->'projects') center
            where center->>'id'=rp.conta_azul_cost_center_id::text)
      )
    ) then
    raise exception 'Indique um centro de custo ativo da Conta Azul para cada projeto deste reembolso.' using errcode='22023';
  end if;
  return new;
end;
$$;
