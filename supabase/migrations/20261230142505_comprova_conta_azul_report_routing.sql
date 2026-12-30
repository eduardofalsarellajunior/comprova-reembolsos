-- The destination is scoped to a report allocation, never a company-wide project mapping.
alter table comprova.report_projects
  add column conta_azul_cost_center_id uuid,
  add column conta_azul_erp_company text,
  add constraint report_projects_conta_azul_pair check (
    (conta_azul_cost_center_id is null) = (conta_azul_erp_company is null)
  );
grant select (conta_azul_cost_center_id, conta_azul_erp_company) on comprova.report_projects to service_role;
grant select (id, user_id, company_id, active, email) on comprova.company_members to service_role;

-- Keep drafts editable. Enforce the ERP allocation on submission of reimbursements
-- for connected companies, including calls made directly to the existing RPC.
create function comprova.check_report_conta_azul_centers()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_erp text; v_catalog jsonb; v_connection_status text;
begin
  if not exists (
    select 1 from comprova.payment_methods m
    where m.id=new.payment_method_id and m.company_id=new.company_id and m.reimbursable
  ) then return new; end if;
  select c.external_company_id, c.catalog, c.status into v_erp,v_catalog,v_connection_status
  from comprova.conta_azul_company_connections c
  where c.company_id=new.company_id;
  if v_erp is null then return new; end if;
  if v_connection_status is distinct from 'connected' then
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
revoke execute on function comprova.check_report_conta_azul_centers() from public,anon,authenticated,service_role;
create trigger comprova_check_report_conta_azul_centers before update of status on comprova.reports
  for each row when (old.status in ('draft','rejected') and new.status='submitted')
  execute function comprova.check_report_conta_azul_centers();

create table comprova.conta_azul_supplier_checks (
  report_id uuid primary key references comprova.conta_azul_payable_outbox(report_id) on delete restrict,
  erp_company text not null,
  retry_at timestamptz not null default now(),
  notice_first_at timestamptz,
  notice_count smallint not null default 0 check (notice_count between 0 and 5),
  notice_state text check (notice_state in ('pending','sent','failed'))
);
alter table comprova.conta_azul_supplier_checks enable row level security;
revoke all on comprova.conta_azul_supplier_checks from public,anon,authenticated,service_role;
grant select, insert, update on comprova.conta_azul_supplier_checks to service_role;

-- Lease attempts under the same single-row upsert as the retry delay. A missing
-- supplier stays pending; subsequent scans can handle other reports in the meantime.
create function comprova.defer_conta_azul_supplier(
  p_report uuid,p_company uuid,p_erp text,p_after timestamptz,p_notice boolean
) returns boolean language plpgsql security invoker set search_path='' as $$
declare v_claim boolean := false;
begin
  if not exists (
    select 1 from comprova.conta_azul_payable_outbox o
    join comprova.reports r on r.id=o.report_id and r.company_id=o.company_id
    join comprova.conta_azul_company_connections c on c.company_id=o.company_id and c.external_company_id=p_erp
    where o.report_id=p_report and o.company_id=p_company and o.approved_at>=p_after and o.approved_at<=clock_timestamp()
      and r.status='approved' and r.approved_at=o.approved_at and c.status='connected'
  ) then return false; end if;
  insert into comprova.conta_azul_supplier_checks (report_id,erp_company,retry_at) values
    (p_report,p_erp,clock_timestamp()+interval '1 hour')
  on conflict(report_id) do update set retry_at=excluded.retry_at
    where conta_azul_supplier_checks.erp_company=excluded.erp_company
      and conta_azul_supplier_checks.retry_at<=clock_timestamp();
  if not found or p_notice is not true then return false; end if;
  update comprova.conta_azul_supplier_checks
    set notice_first_at=coalesce(notice_first_at,clock_timestamp()), notice_count=notice_count+1, notice_state='pending'
    where report_id=p_report and erp_company=p_erp and notice_count<5
      and (notice_state is null or notice_state='pending')
      and (notice_first_at is null or notice_first_at>clock_timestamp()-interval '23 hours')
    returning true into v_claim;
  return coalesce(v_claim,false);
end;
$$;
revoke all on function comprova.defer_conta_azul_supplier(uuid,uuid,text,timestamptz,boolean) from public,anon,authenticated,service_role;
grant execute on function comprova.defer_conta_azul_supplier(uuid,uuid,text,timestamptz,boolean) to service_role;

create or replace function comprova.save_report_draft(
  p_report_id uuid,
  p_company_id uuid,
  p_name text,
  p_description text,
  p_period_start date,
  p_period_end date,
  p_notes text,
  p_payment_method_id uuid,
  p_allocations jsonb
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_report comprova.reports%rowtype;
  v_report_id uuid;
  v_primary_project uuid;
  v_count integer;
  v_total numeric(7,2);
  v_action text;
  v_erp text;
  v_catalog jsonb;
  v_name text := btrim(coalesce(p_name, ''));
begin
  if v_actor is null then
    raise exception 'Sessão inválida.' using errcode = '42501';
  end if;
  if char_length(v_name) = 0 or char_length(v_name) > 160 then
    raise exception 'Informe o nome do relatório (até 160 caracteres).' using errcode = '22023';
  end if;
  if p_period_start is not null and p_period_end is not null and p_period_start > p_period_end then
    raise exception 'A data inicial deve ser anterior à data final.' using errcode = '22023';
  end if;
  if p_company_id is null or not exists (
    select 1 from comprova.company_members m
    where m.company_id = p_company_id and m.user_id = v_actor and m.active
  ) then
    raise exception 'Empresa inválida.' using errcode = '42501';
  end if;
  if p_payment_method_id is null or not exists (
    select 1 from comprova.payment_methods pm
    where pm.company_id = p_company_id and pm.id = p_payment_method_id and pm.active
  ) then
    raise exception 'Selecione uma forma de pagamento ativa.' using errcode = '22023';
  end if;
  if p_allocations is null or jsonb_typeof(p_allocations) <> 'array'
    or jsonb_array_length(p_allocations) < 1 or jsonb_array_length(p_allocations) > 100
  then
    raise exception 'Selecione de um a cem projetos.' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_allocations) item
    where jsonb_typeof(item) <> 'object'
      or coalesce(item->>'projectId', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(item->>'percentage', '') !~ '^(?:100(?:[.]0{1,2})?|[0-9]{1,2}(?:[.][0-9]{1,2})?)$'
      or (item->>'percentage')::numeric <= 0
  ) then
    raise exception 'Informe projetos e percentuais positivos com até duas casas decimais.' using errcode = '22023';
  end if;

  select count(*), sum((item->>'percentage')::numeric)
    into v_count, v_total
  from jsonb_array_elements(p_allocations) item;
  if v_total is distinct from 100.00 then
    raise exception 'A divisão entre projetos deve somar exatamente 100%%.' using errcode = '22023';
  end if;
  if v_count <> (
    select count(distinct (item->>'projectId')::uuid)
    from jsonb_array_elements(p_allocations) item
  ) then
    raise exception 'Cada projeto pode aparecer apenas uma vez.' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_allocations) item
    where not comprova.reporting_project_available(
      p_company_id, v_actor, (item->>'projectId')::uuid
    )
  ) then
    raise exception 'Selecione somente projetos ativos da empresa.' using errcode = '22023';
  end if;

  if exists (select 1 from jsonb_array_elements(p_allocations) item where item->>'costCenterId' is not null) then
    select c.external_company_id,c.catalog into v_erp,v_catalog
    from comprova.conta_azul_company_connections c
    where c.company_id=p_company_id and c.status='connected';
    if v_erp is null or jsonb_typeof(v_catalog->'projects') is distinct from 'array' or exists (
      select 1 from jsonb_array_elements(p_allocations) item
      where item->>'costCenterId' is not null and (
        item->>'costCenterId' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or not exists (select 1 from jsonb_array_elements(v_catalog->'projects') center
          where center->>'id'=lower(item->>'costCenterId'))
      )
    ) then
      raise exception 'Selecione centros de custo ativos da Conta Azul desta empresa.' using errcode='22023';
    end if;
  end if;

  select (item->>'projectId')::uuid into v_primary_project
  from jsonb_array_elements(p_allocations) with ordinality allocation(item, position)
  order by position
  limit 1;

  if p_report_id is null then
    insert into comprova.reports(
      owner_id, company_id, name, description, period_start, period_end, currency, project_id,
      payment_method_id, notes
    ) values (
      v_actor, p_company_id, v_name, btrim(coalesce(p_description, '')), p_period_start, p_period_end, 'BRL',
      v_primary_project, p_payment_method_id, btrim(coalesce(p_notes, ''))
    ) returning * into v_report;
    v_report_id := v_report.id;
    v_action := 'created';
  else
    select * into v_report
    from comprova.reports
    where id = p_report_id
    for update;
    if not found or v_report.owner_id <> v_actor or v_report.company_id <> p_company_id then
      raise exception 'Relatório não encontrado.' using errcode = '42501';
    end if;
    if v_report.status not in ('draft', 'rejected') then
      raise exception 'O relatório não está aberto para edição.' using errcode = '55000';
    end if;
    if v_report.currency is distinct from 'BRL' then
      raise exception 'Relatórios históricos em outra moeda não são convertidos automaticamente.' using errcode = '55000';
    end if;
    update comprova.reports
       set name = v_name,
           description = btrim(coalesce(p_description, '')),
           period_start = p_period_start,
           period_end = p_period_end,
           notes = btrim(coalesce(p_notes, '')),
           project_id = v_primary_project,
           payment_method_id = p_payment_method_id,
           updated_at = now()
     where id = p_report_id
     returning * into v_report;
    v_report_id := p_report_id;
    v_action := 'updated';
  end if;

  delete from comprova.report_projects where report_id = v_report_id;
  insert into comprova.report_projects(report_id, project_id, allocation_percentage, position, conta_azul_cost_center_id, conta_azul_erp_company)
  select v_report_id, (item->>'projectId')::uuid, (item->>'percentage')::numeric, position - 1,
    (item->>'costCenterId')::uuid, case when item->>'costCenterId' is not null then v_erp end
  from jsonb_array_elements(p_allocations) with ordinality allocation(item, position)
  order by position;

  insert into comprova.audit_events(actor_user_id, entity_type, entity_id, action, metadata)
  values (
    v_actor, 'report', v_report_id, v_action,
    jsonb_build_object('project_allocations', p_allocations)
  );

  return to_jsonb(v_report);
end;
$$;
revoke all on function comprova.save_report_draft(uuid,uuid,text,text,date,date,text,uuid,jsonb)
  from public, anon, authenticated;
grant execute on function comprova.save_report_draft(uuid,uuid,text,text,date,date,text,uuid,jsonb)
  to authenticated;

create or replace function comprova.conta_azul_payable_work(p_company uuid, p_after timestamptz, p_erp text, p_limit integer)
returns table (
  report_id uuid, approval_id uuid, approved_at timestamptz, due_date date,
  report_code text, report_name text, requester_id uuid, amount_cents bigint,
  external_reference text, projects jsonb, reserved_competence date
) language sql stable security invoker set search_path = '' as $$
  select o.report_id,o.approval_id,o.approved_at,o.due_date,r.report_code,r.name,
    o.beneficiary_user_id,(o.amount * 100)::bigint,o.external_reference,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'costCenterId', rp.conta_azul_cost_center_id, 'basisPoints', (rp.allocation_percentage * 100)::integer
      ) order by rp.position)
      from comprova.report_projects rp join comprova.projects p
        on p.id=rp.project_id and p.company_id=o.company_id and p.active
      where rp.report_id=o.report_id
    ),'[]'::jsonb),a.competence
  from comprova.conta_azul_payable_outbox o
  join comprova.reports r on r.id=o.report_id and r.company_id=o.company_id
  left join comprova.conta_azul_payable_attempts a on a.report_id=o.report_id
  left join comprova.conta_azul_company_mappings m on m.company_id=o.company_id and m.external_company_id=p_erp
  left join comprova.conta_azul_supplier_checks sc on sc.report_id=o.report_id and sc.erp_company=p_erp
  where o.company_id=p_company and o.approved_at >= p_after and o.approved_at <= statement_timestamp()
    and ((
      a.report_id is null and r.status='approved' and r.approved_at=o.approved_at
      and r.owner_id=o.beneficiary_user_id and r.total_amount=o.amount and r.currency='BRL'
      and m.financial_account_id is not null and (sc.retry_at is null or sc.retry_at <= statement_timestamp())
      and exists (select 1 from comprova.report_projects rp where rp.report_id=o.report_id)
      and not exists (
        select 1 from comprova.report_projects rp left join comprova.projects p
          on p.id=rp.project_id and p.company_id=o.company_id and p.active
        where rp.report_id=o.report_id and (p.id is null or rp.conta_azul_cost_center_id is null or rp.conta_azul_erp_company is distinct from p_erp)
      )
    ) or (
      a.company_id=o.company_id and a.erp_company=p_erp and a.state<>'confirmed'
      and greatest(a.reserved_at,coalesce(a.checked_at,a.reserved_at)) < statement_timestamp() - interval '5 minutes'
    ))
  order by (a.report_id is null),o.approved_at,o.report_id
  limit greatest(0,least(coalesce(p_limit,0),10));
$$;

create or replace function comprova.reserve_conta_azul_payable(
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
      and exists (select 1 from comprova.report_projects rp where rp.report_id=o.report_id)
      and not exists (
        select 1 from comprova.report_projects rp
        left join comprova.projects p on p.id=rp.project_id and p.company_id=o.company_id and p.active
        where rp.report_id=o.report_id and (p.id is null or rp.conta_azul_cost_center_id is null or rp.conta_azul_erp_company is distinct from p_erp)
      )
    on conflict (report_id) do nothing;
  return found;
end;
$$;

revoke all on function comprova.conta_azul_payable_work(uuid,timestamptz,text,integer) from public, anon, authenticated, service_role;
revoke all on function comprova.reserve_conta_azul_payable(uuid,uuid,text,uuid,timestamptz,timestamptz,date,timestamptz,timestamptz) from public, anon, authenticated, service_role;
grant execute on function comprova.conta_azul_payable_work(uuid,timestamptz,text,integer) to service_role;
grant execute on function comprova.reserve_conta_azul_payable(uuid,uuid,text,uuid,timestamptz,timestamptz,date,timestamptz,timestamptz) to service_role;
