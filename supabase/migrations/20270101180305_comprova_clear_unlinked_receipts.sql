-- The AI workspace may clear only the caller's unlinked OCR expenses.
create or replace function comprova.clear_unlinked_receipts(p_expense_ids uuid[])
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
  if p_expense_ids is null or cardinality(p_expense_ids) > 100 then
    raise exception 'Lista de despesas inválida.' using errcode = '22023';
  end if;

  -- The report-link trigger takes the same expense lock before attaching.
  -- Check all links in a separate statement after taking these locks.
  select coalesce(array_agg(candidate.id), '{}') into v_locked_ids
  from (
    select e.id
    from comprova.expenses e
    join comprova.receipts r on r.id = e.receipt_id
    where e.id = any(p_expense_ids)
      and e.user_id = v_actor
      and r.user_id = v_actor
      and r.storage_bucket = 'comprova-documents'
      and e.entry_source = 'ocr'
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
  select coalesce(array_agg(id), '{}'), coalesce(array_agg(distinct receipt_id), '{}')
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

revoke all on function comprova.clear_unlinked_receipts(uuid[]) from public, anon, authenticated, service_role;
grant execute on function comprova.clear_unlinked_receipts(uuid[]) to authenticated;
