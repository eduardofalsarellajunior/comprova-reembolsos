-- Company admins reach this registry only through the authenticated server route.
-- Keying by both companies prevents reusing a mapping after switching ERP accounts.
create table comprova.conta_azul_company_mappings (
  company_id uuid not null references comprova.conta_azul_company_connections(company_id) on delete cascade,
  external_company_id text not null,
  financial_account_id text,
  expense_categories jsonb not null default '{}'::jsonb check (jsonb_typeof(expense_categories) = 'object'),
  projects jsonb not null default '{}'::jsonb check (jsonb_typeof(projects) = 'object'),
  suppliers jsonb not null default '{}'::jsonb check (jsonb_typeof(suppliers) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (company_id, external_company_id)
);

alter table comprova.conta_azul_company_mappings enable row level security;
revoke all on comprova.conta_azul_company_mappings from public, anon, authenticated, service_role;
grant select, insert, update on comprova.conta_azul_company_mappings to service_role;
-- Read only the fields needed to validate local sources and show their labels.
grant select (id, company_id, user_id, active, role) on comprova.company_members to service_role;
grant select (id, company_id, name, active) on comprova.expense_categories, comprova.projects to service_role;
grant select (member_id, company_id, full_name) on comprova.company_member_profiles to service_role;

create function comprova.save_conta_azul_mappings(
  p_company_id uuid, p_actor_id uuid, p_external_company_id text, p_catalog_at timestamptz,
  p_financial_account_id text, p_expense_categories jsonb, p_projects jsonb, p_suppliers jsonb
) returns void language plpgsql security invoker set search_path = '' as $$
declare v_catalog jsonb;
begin
  -- Recheck the actor and catalog inside the same transaction as the write.
  perform 1 from comprova.company_members m
    where m.company_id = p_company_id and m.user_id = p_actor_id and m.active and m.role = 'admin';
  if not found then raise exception using errcode = '42501', message = 'Somente administradores podem editar vínculos.'; end if;

  select c.catalog into v_catalog from comprova.conta_azul_company_connections c
    where c.company_id = p_company_id and c.status = 'connected'
      and c.external_company_id = p_external_company_id and c.catalog_at = p_catalog_at for share;
  if not found or jsonb_typeof(v_catalog->'categories') is distinct from 'array'
    or jsonb_typeof(v_catalog->'projects') is distinct from 'array'
    or jsonb_typeof(v_catalog->'financialAccounts') is distinct from 'array'
    or jsonb_typeof(v_catalog->'suppliers') is distinct from 'array'
  then raise exception using errcode = '55000', message = 'O catálogo mudou ou ainda não foi atualizado.'; end if;

  if jsonb_typeof(p_expense_categories) is distinct from 'object'
    or jsonb_typeof(p_projects) is distinct from 'object'
    or jsonb_typeof(p_suppliers) is distinct from 'object'
  then raise exception using errcode = '22023', message = 'Formato de vínculos inválido.'; end if;

  if p_financial_account_id is not null and not exists (
    select 1 from jsonb_array_elements(v_catalog->'financialAccounts') a where a->>'id' = p_financial_account_id
  ) then raise exception using errcode = '22023', message = 'Conta financeira indisponível no catálogo.'; end if;

  if exists (
    select 1 from jsonb_each(p_expense_categories) e
    where not exists (select 1 from comprova.expense_categories c
      where c.company_id = p_company_id and c.active and c.id::text = e.key)
      or not exists (select 1 from jsonb_array_elements(v_catalog->'categories') a where a->'id' = e.value)
  ) then raise exception using errcode = '22023', message = 'Um tipo de despesa ou categoria não está disponível.'; end if;

  if exists (
    select 1 from jsonb_each(p_projects) e
    where not exists (select 1 from comprova.projects p where p.company_id = p_company_id and p.active and p.id::text = e.key)
      or not exists (select 1 from jsonb_array_elements(v_catalog->'projects') a where a->'id' = e.value)
  ) then raise exception using errcode = '22023', message = 'Um projeto ou centro de custo não está disponível.'; end if;

  if exists (
    select 1 from jsonb_each(p_suppliers) e
    where not exists (select 1 from comprova.company_members m where m.company_id = p_company_id and m.active and m.user_id::text = e.key)
      or not exists (select 1 from jsonb_array_elements(v_catalog->'suppliers') a where a->'id' = e.value)
  ) then raise exception using errcode = '22023', message = 'Um colaborador ou fornecedor não está disponível.'; end if;

  insert into comprova.conta_azul_company_mappings (
    company_id, external_company_id, financial_account_id, expense_categories, projects, suppliers
  ) values (p_company_id, p_external_company_id, p_financial_account_id, p_expense_categories, p_projects, p_suppliers)
  on conflict (company_id, external_company_id) do update
    set financial_account_id = excluded.financial_account_id, expense_categories = excluded.expense_categories,
      projects = excluded.projects, suppliers = excluded.suppliers, updated_at = now();
end;
$$;

revoke all on function comprova.save_conta_azul_mappings(uuid,uuid,text,timestamptz,text,jsonb,jsonb,jsonb)
  from public, anon, authenticated, service_role;
grant execute on function comprova.save_conta_azul_mappings(uuid,uuid,text,timestamptz,text,jsonb,jsonb,jsonb)
  to service_role;
