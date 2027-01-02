-- The payment state belongs to Conta Azul. This migration never calls the ERP.
revoke execute on function comprova.mark_report_paid(uuid) from public, anon, authenticated, service_role;

alter table comprova.conta_azul_payable_attempts
  add column erp_installment_id uuid,
  add column erp_payment_event_id uuid,
  add column settlement_checked_at timestamptz,
  add column settlement_confirmed_at timestamptz;
create unique index comprova_payable_erp_installment_unique
  on comprova.conta_azul_payable_attempts(erp_company, erp_installment_id)
  where erp_installment_id is not null;
grant update (erp_installment_id, erp_payment_event_id, settlement_checked_at, settlement_confirmed_at)
  on comprova.conta_azul_payable_attempts to service_role;
grant update (status, paid_at, updated_at) on comprova.reports to service_role;

create function comprova.conta_azul_settlement_work(p_company uuid, p_erp text, p_limit integer)
returns table (report_id uuid, external_reference text, report_code text, due_date date,
  competence date, amount_cents bigint, erp_installment_id uuid)
language sql security invoker set search_path = '' as $$
  select r.id, o.external_reference, r.report_code, o.due_date, a.competence,
    (o.amount*100)::bigint, a.erp_installment_id
  from comprova.conta_azul_payable_attempts a
  join comprova.conta_azul_payable_outbox o on o.report_id = a.report_id and o.company_id = a.company_id
  join comprova.reports r on r.id = o.report_id and r.company_id = o.company_id
  where a.company_id = p_company and a.erp_company = p_erp and a.state = 'confirmed'
    and r.status = 'approved' and r.currency = 'BRL' and r.approved_at = o.approved_at
    and r.total_amount = o.amount and a.settlement_confirmed_at is null
  order by a.settlement_checked_at nulls first, a.report_id
  limit least(greatest(coalesce(p_limit, 0), 0), 25);
$$;
revoke all on function comprova.conta_azul_settlement_work(uuid,text,integer) from public, anon, authenticated;
grant execute on function comprova.conta_azul_settlement_work(uuid,text,integer) to service_role;

create function comprova.confirm_conta_azul_report_paid(p_company uuid, p_erp text,
  p_lock uuid, p_report uuid, p_installment uuid, p_event uuid, p_total_cents bigint,
  p_paid_cents bigint, p_balance_cents bigint)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_now timestamptz := clock_timestamp();
begin
  if p_installment is null or p_event is null or p_total_cents is null or p_total_cents <= 0
    or p_total_cents is distinct from p_paid_cents or p_balance_cents is distinct from 0::bigint
  then return false; end if;

  perform 1 from comprova.conta_azul_company_connections c where c.company_id=p_company
    and c.external_company_id=p_erp and c.status='connected' and c.lock_id=p_lock and c.lock_until>v_now
    for share;
  if not found then return false; end if;

  perform 1 from comprova.conta_azul_payable_attempts a where a.report_id=p_report
    and a.company_id=p_company and a.erp_company=p_erp and a.state='confirmed'
    and a.settlement_confirmed_at is null
    and (a.erp_installment_id is null or a.erp_installment_id=p_installment) for update;
  if not found then return false; end if;

  update comprova.reports r set status='paid', paid_at=v_now, updated_at=v_now
    from comprova.conta_azul_payable_outbox o
    where r.id=p_report and r.company_id=p_company and r.status='approved' and r.currency='BRL'
      and o.report_id=r.id and o.company_id=r.company_id and r.approved_at=o.approved_at
      and r.total_amount=o.amount and o.amount*100=p_total_cents;
  if not found then return false; end if;

  update comprova.conta_azul_payable_attempts set erp_installment_id=p_installment,
    erp_payment_event_id=p_event, settlement_checked_at=v_now, settlement_confirmed_at=v_now where report_id=p_report;
  return true;
end;
$$;
revoke all on function comprova.confirm_conta_azul_report_paid(uuid,text,uuid,uuid,uuid,uuid,bigint,bigint,bigint)
  from public, anon, authenticated;
grant execute on function comprova.confirm_conta_azul_report_paid(uuid,text,uuid,uuid,uuid,uuid,bigint,bigint,bigint)
  to service_role;
