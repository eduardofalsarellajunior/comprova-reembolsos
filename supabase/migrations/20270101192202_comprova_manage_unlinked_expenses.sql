-- Safely manage the caller's loose expenses without changing existing reports.
create or replace function comprova.delete_unlinked_expenses(p_expense_ids uuid[], p_ocr_only boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_locked_ids uuid[];
  v_deleted_ids uuid[];
  v_receipt_ids uuid[];
  v_paths text[];
begin
  if v_actor is null then
    raise exception 'Sessão inválida.' using errcode = '42501';
  end if;
  if p_expense_ids is null or p_ocr_only is null or cardinality(p_expense_ids) > 100 then
    raise exception 'Lista de despesas inválida.' using errcode = '22023';
  end if;

  -- The report-link trigger takes the same expense lock before attaching.
  -- Check all links in a separate statement after taking these locks.
  select coalesce(array_agg(candidate.id), '{}') into v_locked_ids
  from (
    select e.id
    from comprova.expenses e
    left join comprova.receipts r on r.id = e.receipt_id
    where e.id = any(p_expense_ids)
      and e.user_id = v_actor
      and (not p_ocr_only or (e.entry_source = 'ocr' and e.receipt_id is not null))
      and (e.receipt_id is null or (r.user_id = v_actor and r.storage_bucket = 'comprova-documents'))
      and e.vexpenses_status not in ('sending', 'sent')
      and e.vexpenses_expense_id is null
    order by e.id
    for update of e
  ) candidate;

  with removed as (
    delete from comprova.expenses e
    where e.id = any(v_locked_ids)
      and not exists (
        select 1 from comprova.report_expenses link where link.expense_id = e.id
      )
    returning e.id, e.receipt_id
  )
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(distinct receipt_id) filter (where receipt_id is not null), '{}')
    into v_deleted_ids, v_receipt_ids
  from removed;

  -- A receipt can hold several expenses. Serialize against other deletes
  -- and new references before deciding which files are actually unused.
  perform r.id
    from comprova.receipts r
    where r.id = any(v_receipt_ids)
    order by r.id
    for update;

  with unused as (
    delete from comprova.receipts r
    where r.id = any(v_receipt_ids)
      and r.user_id = v_actor
      and r.storage_bucket = 'comprova-documents'
      and split_part(r.storage_path, '/', 1) = v_actor::text
      and r.status <> 'processing'
      and not exists (select 1 from comprova.expenses e where e.receipt_id = r.id)
    returning r.storage_path
  )
  select coalesce(array_agg(storage_path), '{}') into v_paths from unused;

  -- The caller removes only these paths via the Storage API after commit.
  return jsonb_build_object('deleted_ids', v_deleted_ids, 'storage_paths', v_paths);
end;
$$;

revoke all on function comprova.delete_unlinked_expenses(uuid[],boolean) from public, anon, authenticated, service_role;
grant execute on function comprova.delete_unlinked_expenses(uuid[],boolean) to authenticated;

-- Preserve the existing history button and its OCR-only scope.
create or replace function comprova.clear_unlinked_receipts(p_expense_ids uuid[])
returns jsonb language sql security invoker set search_path = '' as $$
  select comprova.delete_unlinked_expenses(p_expense_ids, true);
$$;
revoke all on function comprova.clear_unlinked_receipts(uuid[]) from public, anon, authenticated, service_role;
grant execute on function comprova.clear_unlinked_receipts(uuid[]) to authenticated;

create function comprova.update_unlinked_expense(
  p_company_id uuid, p_expense_id uuid, p_supplier text, p_date date,
  p_amount numeric, p_category text, p_description text
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not comprova.is_company_member(p_company_id) then
    raise exception 'Despesa não disponível para edição.' using errcode = '42501';
  end if;
  if p_date is null or not isfinite(p_date)
    or char_length(btrim(coalesce(p_supplier,''))) not between 1 and 160
    or not comprova.reporting_expense_fields_valid(p_amount,'BRL',p_description)
    or not exists (select 1 from comprova.expense_categories c
      where c.company_id = p_company_id and c.active and c.name = p_category)
  then raise exception 'Confira fornecedor, data, tipo de despesa, descrição e valor positivo em reais.' using errcode = '22023'; end if;

  -- The attach trigger takes the same lock; recheck the link after waiting.
  perform 1 from comprova.expenses e
  where e.id = p_expense_id and e.user_id = v_actor
    and upper(btrim(e.currency)) in ('BRL', 'R$', 'REAL', 'REAIS')
    and e.vexpenses_status not in ('sending','sent') and e.vexpenses_expense_id is null
  for update;
  if not found or exists (select 1 from comprova.report_expenses re where re.expense_id = p_expense_id)
    or exists (select 1 from comprova.expense_mileage_details m where m.expense_id = p_expense_id)
  then raise exception 'A despesa não está livre para edição.' using errcode = '42501'; end if;

  update comprova.expenses
    set supplier = btrim(p_supplier), expense_date = p_date, amount = p_amount, currency = 'BRL',
        category = p_category, description = btrim(p_description), updated_at = now()
    where id = p_expense_id and user_id = v_actor;
  return p_expense_id;
end;
$$;
revoke all on function comprova.update_unlinked_expense(uuid,uuid,text,date,numeric,text,text) from public, anon, authenticated, service_role;
grant execute on function comprova.update_unlinked_expense(uuid,uuid,text,date,numeric,text,text) to authenticated;
