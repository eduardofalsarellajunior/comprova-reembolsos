-- Every active member may use every active project in the same company when
-- preparing a report. Project memberships remain available for administrative
-- organization, but are no longer an authorization requirement for reports.

create or replace function comprova.reporting_project_available(
  p_company uuid, p_owner uuid, p_project uuid
) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from comprova.company_members m
    where m.company_id = p_company
      and m.user_id = p_owner
      and m.active
  ) and exists (
    select 1
    from comprova.projects p
    where p.company_id = p_company
      and p.id = p_project
      and p.active
  );
$$;
revoke all on function comprova.reporting_project_available(uuid,uuid,uuid) from public,anon,authenticated;

create or replace function comprova.assert_reporting_dimensions(
  p_company uuid,p_owner uuid,p_project uuid,p_payment uuid,p_currency text
) returns void language plpgsql security definer set search_path='' as $$
begin
  if p_currency is distinct from 'BRL' then
    raise exception 'Novos lançamentos exigem reais (BRL); históricos não são convertidos.' using errcode='22023';
  end if;
  if not comprova.reporting_project_available(p_company,p_owner,p_project)
  then raise exception 'Selecione um projeto ativo da empresa.' using errcode='22023'; end if;
  if not exists (select 1 from comprova.payment_methods p
    where p.company_id=p_company and p.id=p_payment and p.active)
  then raise exception 'Selecione uma forma de pagamento ativa.' using errcode='22023'; end if;
end;
$$;
revoke all on function comprova.assert_reporting_dimensions(uuid,uuid,uuid,uuid,text) from public,anon,authenticated;

create or replace function comprova.validate_managed_report_dimensions()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op='UPDATE' and old.company_id is not distinct from new.company_id
    and old.owner_id is not distinct from new.owner_id and old.currency is not distinct from new.currency
    and old.project_id is not distinct from new.project_id and old.payment_method_id is not distinct from new.payment_method_id
  then return new; end if;
  if new.currency is distinct from 'BRL' then raise exception 'Use reais (BRL) nos novos relatórios.' using errcode='22023'; end if;
  if new.project_id is null or not comprova.reporting_project_available(new.company_id,new.owner_id,new.project_id)
  then raise exception 'Selecione um projeto ativo da empresa.' using errcode='22023'; end if;
  if new.payment_method_id is null or not exists (
    select 1 from comprova.payment_methods pm where pm.company_id=new.company_id and pm.id=new.payment_method_id and pm.active
  ) then raise exception 'Selecione uma forma de pagamento ativa.' using errcode='22023'; end if;
  return new;
end;
$$;
revoke all on function comprova.validate_managed_report_dimensions() from public,anon,authenticated;

create or replace function comprova.submit_report(p_report_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := (select auth.uid());
  v_report comprova.reports%rowtype;
  v_company comprova.companies%rowtype;
  v_member_id uuid;
  v_flow_id uuid;
  v_instance uuid;
  v_ids uuid[];
begin
  if v_actor is null then raise exception 'Sessão inválida.'; end if;
  select * into v_report from comprova.reports where id=p_report_id for update;
  if not found or v_report.owner_id <> v_actor then raise exception 'Relatório não encontrado.'; end if;
  if v_report.status not in ('draft','rejected') then raise exception 'Este relatório não está aberto para envio.'; end if;
  select * into v_company from comprova.companies where id=v_report.company_id for share;
  if not found then raise exception 'Empresa inválida.'; end if;
  select id into v_member_id from comprova.company_members where company_id=v_company.id and user_id=v_actor and active;
  if not found then raise exception 'Membro ativo da empresa não encontrado.'; end if;
  if v_report.currency is distinct from 'BRL' then raise exception 'Use reais (BRL) no relatório.'; end if;
  if not comprova.reporting_project_available(v_company.id,v_actor,v_report.project_id)
  then raise exception 'Selecione um projeto ativo da empresa.'; end if;
  if not exists (
    select 1 from comprova.payment_methods pm where pm.company_id=v_company.id and pm.id=v_report.payment_method_id and pm.active
  ) then raise exception 'Selecione uma forma de pagamento ativa.'; end if;
  if not exists (select 1 from comprova.report_expenses where report_id=p_report_id)
    then raise exception 'Adicione pelo menos uma despesa.'; end if;
  if exists (
    select 1 from comprova.report_expenses re join comprova.expenses e on e.id=re.expense_id
    where re.report_id=p_report_id and (e.amount is null or e.amount<=0 or e.amount='NaN'::numeric
      or nullif(btrim(e.description),'') is null or e.expense_date is null or e.currency is distinct from 'BRL'
      or (v_company.require_receipt and e.receipt_id is null) or (e.receipt_id is not null and not exists (
        select 1 from comprova.receipts rec join storage.objects o on o.bucket_id=rec.storage_bucket and o.name=rec.storage_path
        where rec.id=e.receipt_id and rec.user_id=e.user_id and rec.storage_bucket='comprova-documents'
      )))
  ) then raise exception 'Confira valor positivo, descrição, data, moeda e comprovante de todas as despesas.'; end if;
  if exists (
    select 1 from comprova.report_expenses re join comprova.expenses e on e.id=re.expense_id
    join comprova.policy_rules p on p.company_id=v_company.id and p.active and (p.category is null or p.category=e.category)
    where re.report_id=p_report_id and (
      (p.max_amount is not null and e.amount>p.max_amount) or (p.requires_receipt and e.receipt_id is null)
      or (p.max_days_after_expense is not null and current_date-e.expense_date>p.max_days_after_expense)
    )
  ) then raise exception 'Há despesas fora do limite, prazo ou exigência de comprovante da política da empresa.'; end if;
  if exists (
    select 1 from comprova.report_expenses re join comprova.expenses e on e.id=re.expense_id
    where re.report_id=p_report_id and e.vexpenses_status='sending'
  ) then raise exception 'Há uma despesa em envio externo. Aguarde a conclusão antes de enviar o relatório.'; end if;

  select array_agg(case when m.active and m.role in ('admin','approver') and m.user_id<>v_actor
    then m.user_id end order by ma.position) into v_ids
  from comprova.member_approvers ma join comprova.company_members m on m.company_id=ma.company_id and m.id=ma.approver_member_id
  where ma.company_id=v_company.id and ma.requester_member_id=v_member_id;
  if coalesce(cardinality(v_ids),0)=0 then
    raise exception 'Peça ao administrador para vincular quem aprova seus relatórios em Membros de equipe.';
  end if;
  if array_position(v_ids,null::uuid) is not null then
    raise exception 'Há um aprovador sem acesso ativo. Peça ao administrador para revisar os vínculos.';
  end if;
  insert into comprova.approval_flows(owner_id,company_id,name,active,member_snapshot)
    values (v_actor,v_company.id,'Aprovação por membros',true,true) returning id into v_flow_id;
  insert into comprova.approval_steps(flow_id,step_order,approver_user_id)
    select v_flow_id,ord::integer,id from unnest(v_ids) with ordinality as uid(id,ord);
  update comprova.reports set status='submitted',submitted_at=now(),rejection_reason=null,updated_at=now(),approval_flow_id=v_flow_id,
    total_amount=(select sum(e.amount) from comprova.report_expenses re join comprova.expenses e on e.id=re.expense_id where re.report_id=p_report_id)
    where id=p_report_id;
  insert into comprova.approval_instances(report_id,flow_id,current_step,status,decided_by,decided_at,rejection_reason,updated_at)
    values(p_report_id,v_flow_id,1,'pending',null,null,null,now())
    on conflict(report_id) do update set flow_id=excluded.flow_id,current_step=excluded.current_step,
      attempt=comprova.approval_instances.attempt+1,status='pending',decided_by=null,decided_at=null,rejection_reason=null,updated_at=now()
    returning id into v_instance;
  insert into comprova.audit_events(actor_user_id,entity_type,entity_id,action,metadata)
    values(v_actor,'report',p_report_id,'submitted',jsonb_build_object('flow_id',v_flow_id,'routing','member_approvers'));
  return jsonb_build_object('report_id',p_report_id,'approval_id',v_instance,'status','submitted');
end;
$$;
revoke all on function comprova.submit_report(uuid) from public,anon;
grant execute on function comprova.submit_report(uuid) to authenticated;
