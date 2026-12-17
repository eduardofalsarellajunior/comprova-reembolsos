-- Local transactional outbox only. This migration does not enable or call the ERP.
create table comprova.conta_azul_payable_outbox (
  report_id uuid primary key references comprova.reports(id) on delete restrict,
  company_id uuid not null references comprova.companies(id) on delete restrict,
  approval_id uuid not null references comprova.approval_instances(id) on delete restrict,
  approved_at timestamptz not null,
  competence_date date generated always as ((approved_at at time zone 'America/Sao_Paulo')::date) stored,
  due_date date generated always as ((approved_at at time zone 'America/Sao_Paulo')::date + 7) stored,
  external_reference text generated always as ('INEPAD-' || report_id::text) stored unique,
  beneficiary_user_id uuid not null,
  amount numeric(14,2) not null check (amount > 0),
  created_at timestamptz not null default now()
);
create index comprova_conta_azul_outbox_company_idx on comprova.conta_azul_payable_outbox(company_id, created_at);
alter table comprova.conta_azul_payable_outbox enable row level security;
revoke all on comprova.conta_azul_payable_outbox from public, anon, authenticated, service_role;
grant select on comprova.conta_azul_payable_outbox to service_role;

-- Invoker: the established decide_report RPC owns the approval transition. There is
-- no client RPC for this trigger; both the final decision and enqueue commit together.
create function comprova.enqueue_approved_report_payable()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare v_approval_id uuid;
begin
  if new.company_id is null or new.currency is distinct from 'BRL'
     or new.approved_at is null or coalesce(new.total_amount, 0) <= 0
     or not exists (
       select 1 from comprova.payment_methods m
       where m.id = new.payment_method_id and m.company_id = new.company_id and m.reimbursable
     ) then return new;
  end if;
  select a.id into v_approval_id from comprova.approval_instances a
   where a.report_id = new.id and a.status = 'approved'
     and a.decided_by = (select auth.uid())
     and exists (
       select 1 from comprova.approval_decisions d
        where d.instance_id = a.id and d.attempt = a.attempt and d.step_order = a.current_step
          and d.approver_user_id = a.decided_by and d.decision = 'approve'
     );
  if v_approval_id is null then
    raise exception 'Título sem aprovação final autorizada.' using errcode = '42501';
  end if;
  insert into comprova.conta_azul_payable_outbox(report_id,company_id,approval_id,approved_at,beneficiary_user_id,amount)
    values(new.id,new.company_id,v_approval_id,new.approved_at,new.owner_id,new.total_amount)
    on conflict(report_id) do nothing;
  return new;
end;
$$;
revoke all on function comprova.enqueue_approved_report_payable() from public, anon, authenticated, service_role;
create trigger comprova_approved_report_payable after update of status on comprova.reports
  for each row when (old.status = 'submitted' and new.status = 'approved')
  execute function comprova.enqueue_approved_report_payable();
