-- A report may be allocated to multiple active projects. The legacy
-- reports.project_id remains the first/primary project for compatibility.

create table comprova.report_projects (
  report_id uuid not null references comprova.reports(id) on delete cascade,
  project_id uuid not null references comprova.projects(id) on delete restrict,
  allocation_percentage numeric(5,2) not null
    check (allocation_percentage > 0 and allocation_percentage <= 100),
  position smallint not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  primary key (report_id, project_id),
  unique (report_id, position)
);

create index comprova_report_projects_project_idx
  on comprova.report_projects(project_id, report_id);

insert into comprova.report_projects(report_id, project_id, allocation_percentage, position)
select r.id, r.project_id, 100.00, 0
from comprova.reports r
where r.project_id is not null
on conflict (report_id, project_id) do nothing;

alter table comprova.report_projects enable row level security;
revoke all on comprova.report_projects from public, anon, authenticated;
grant select on comprova.report_projects to authenticated;

create policy comprova_report_projects_select
on comprova.report_projects for select to authenticated
using (
  exists (
    select 1 from comprova.reports r
    where r.id = report_projects.report_id
  )
);

create function comprova.sync_legacy_report_project()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.project_id is null then
    return new;
  end if;

  if tg_op = 'INSERT' or old.project_id is distinct from new.project_id then
    delete from comprova.report_projects where report_id = new.id;
    insert into comprova.report_projects(report_id, project_id, allocation_percentage, position)
    values (new.id, new.project_id, 100.00, 0);
  end if;
  return new;
end;
$$;
revoke all on function comprova.sync_legacy_report_project() from public, anon, authenticated;

create trigger comprova_sync_legacy_report_project
after insert or update of project_id on comprova.reports
for each row execute function comprova.sync_legacy_report_project();

create function comprova.save_report_draft(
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
  insert into comprova.report_projects(report_id, project_id, allocation_percentage, position)
  select v_report_id, (item->>'projectId')::uuid, (item->>'percentage')::numeric, position - 1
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

create function comprova.validate_report_project_allocations_on_submit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_total numeric(7,2);
begin
  if new.status = 'submitted' and old.status is distinct from new.status then
    if exists (
      select 1
      from comprova.report_projects rp
      left join comprova.projects p on p.id = rp.project_id
      where rp.report_id = new.id
        and (p.id is null or p.company_id <> new.company_id or not p.active)
    ) then
      raise exception 'A divisão entre projetos deve usar somente projetos ativos da empresa.' using errcode = '22023';
    end if;
    select count(*), sum(rp.allocation_percentage)
      into v_count, v_total
    from comprova.report_projects rp
    join comprova.projects p on p.id = rp.project_id
    where rp.report_id = new.id
      and p.company_id = new.company_id
      and p.active;
    if v_count < 1 or v_total is distinct from 100.00 then
      raise exception 'A divisão entre projetos deve usar projetos ativos e somar exatamente 100%%.' using errcode = '22023';
    end if;
    if not exists (
      select 1 from comprova.report_projects rp
      where rp.report_id = new.id and rp.project_id = new.project_id
    ) then
      raise exception 'O projeto principal deve fazer parte da divisão do relatório.' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function comprova.validate_report_project_allocations_on_submit()
  from public, anon, authenticated;

create trigger comprova_validate_report_project_allocations_on_submit
before update of status on comprova.reports
for each row execute function comprova.validate_report_project_allocations_on_submit();

create or replace function comprova.delete_managed_project(p_company_id uuid,p_project_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_name text;
begin
  if (select auth.uid()) is null or not comprova.is_company_admin(p_company_id) then
    raise exception 'Somente administradores podem excluir projetos.' using errcode='42501';
  end if;

  perform 1 from comprova.companies where id=p_company_id for update;
  if not found then
    raise exception 'Empresa não encontrada.' using errcode='22023';
  end if;

  select p.name into v_project_name
    from comprova.projects p
   where p.company_id=p_company_id and p.id=p_project_id
   for update;
  if not found then
    raise exception 'Projeto não encontrado.' using errcode='22023';
  end if;

  if exists (
    select 1 from comprova.report_projects rp
    join comprova.reports r on r.id=rp.report_id
    where r.company_id=p_company_id and rp.project_id=p_project_id
  ) or exists (
    select 1 from comprova.reports r
    where r.company_id=p_company_id and r.project_id=p_project_id
  ) then
    raise exception 'Projeto com relatórios não pode ser excluído. Inative o projeto para preservar o histórico.' using errcode='23503';
  end if;

  delete from comprova.projects where company_id=p_company_id and id=p_project_id;
end;
$$;
revoke all on function comprova.delete_managed_project(uuid,uuid) from public,anon,authenticated;
grant execute on function comprova.delete_managed_project(uuid,uuid) to authenticated;
