-- Loose expenses and mileage entries for INEPAD Reembolso.
-- No existing rows are rewritten. All writes remain owner/company scoped.

create table comprova.expense_mileage_details (
  expense_id uuid primary key references comprova.expenses(id) on delete cascade,
  company_id uuid not null references comprova.companies(id) on delete restrict,
  route_id uuid references comprova.mileage_routes(id) on delete set null,
  origin text not null check (char_length(btrim(origin)) between 2 and 300),
  destination text not null check (char_length(btrim(destination)) between 2 and 300),
  distance_km numeric(12,2) not null check (distance_km > 0 and distance_km <> 'NaN'::numeric),
  rate_per_km numeric(12,4) not null check (rate_per_km > 0 and rate_per_km <> 'NaN'::numeric),
  calculation_source text not null check (calculation_source in ('manual','google_routes','saved_route')),
  provider_distance_meters integer check (provider_distance_meters is null or provider_distance_meters > 0),
  created_at timestamptz not null default now()
);

create index comprova_expense_mileage_company_idx
  on comprova.expense_mileage_details(company_id, created_at desc);

alter table comprova.expense_mileage_details enable row level security;
create policy comprova_expense_mileage_read on comprova.expense_mileage_details for select to authenticated
  using (
    comprova.is_company_admin(company_id)
    or exists (
      select 1 from comprova.expenses e
      where e.id=expense_mileage_details.expense_id and e.user_id=(select auth.uid())
    )
  );
revoke all on comprova.expense_mileage_details from public, anon, authenticated;
grant select on comprova.expense_mileage_details to authenticated;

create function comprova.add_loose_manual_expense(
  p_company_id uuid,p_supplier text,p_date date,p_amount numeric,p_category text,p_description text,p_receipt_id uuid
) returns uuid language plpgsql security definer set search_path='' as $body$
declare v_expense uuid; v_category text:=btrim(coalesce(p_category,''));
begin
  if (select auth.uid()) is null or not comprova.is_company_member(p_company_id) then
    raise exception 'Vínculo ativo com a empresa não encontrado.' using errcode='42501';
  end if;
  if not comprova.reporting_expense_fields_valid(p_amount,'BRL',p_description)
    or p_date is null or p_date>current_date
    or char_length(btrim(coalesce(p_supplier,''))) not between 1 and 160
    or char_length(v_category) not between 1 and 80
  then raise exception 'Confira fornecedor, categoria, data, descrição e valor positivo em reais.' using errcode='22023'; end if;
  if not exists (select 1 from comprova.expense_categories where company_id=p_company_id and active and name=v_category) then
    raise exception 'Escolha um tipo de despesa ativo da empresa.' using errcode='22023';
  end if;
  if p_receipt_id is not null and not exists (
    select 1 from comprova.receipts where id=p_receipt_id and user_id=(select auth.uid()) and storage_bucket='comprova-documents'
  ) then raise exception 'Comprovante não encontrado.' using errcode='22023'; end if;
  if p_receipt_id is null and exists (select 1 from comprova.companies where id=p_company_id and require_receipt) then
    raise exception 'A empresa exige comprovante para esta despesa.' using errcode='22023';
  end if;
  insert into comprova.expenses(receipt_id,user_id,supplier,expense_date,amount,currency,category,description,confidence,entry_source)
    values(p_receipt_id,(select auth.uid()),btrim(p_supplier),p_date,round(p_amount,2),'BRL',v_category,btrim(p_description),'alta','manual')
    returning id into v_expense;
  return v_expense;
end;
$body$;
revoke all on function comprova.add_loose_manual_expense(uuid,text,date,numeric,text,text,uuid) from public,anon,authenticated;
grant execute on function comprova.add_loose_manual_expense(uuid,text,date,numeric,text,text,uuid) to authenticated;

create function comprova.add_mileage_report_expense(
  p_report_id uuid,p_date date,p_origin text,p_destination text,p_distance_km numeric,
  p_source text,p_provider_distance_meters integer default null,p_route_id uuid default null,p_receipt_id uuid default null
) returns uuid language plpgsql security definer set search_path='' as $body$
declare
  v_report comprova.reports%rowtype; v_member uuid; v_specific comprova.mileage_policies%rowtype;
  v_default comprova.mileage_policies%rowtype; v_rate numeric; v_max_km numeric; v_requires_receipt boolean;
  v_expense uuid; v_category text; v_origin text:=btrim(coalesce(p_origin,''));
  v_destination text:=btrim(coalesce(p_destination,'')); v_amount numeric;
begin
  select * into v_report from comprova.reports where id=p_report_id for update;
  if not found or v_report.owner_id is distinct from (select auth.uid())
    or not comprova.is_company_member(v_report.company_id) or v_report.status not in ('draft','rejected')
  then raise exception 'O relatório não está disponível para incluir percursos.' using errcode='42501'; end if;

  select id into v_member from comprova.company_members
    where company_id=v_report.company_id and user_id=(select auth.uid()) and active;
  select p.* into v_default from comprova.mileage_policies p
    where p.company_id=v_report.company_id and p.is_default and p.active;
  select p.* into v_specific from comprova.mileage_policies p
    join comprova.mileage_policy_members link on link.company_id=p.company_id and link.policy_id=p.id
    where link.member_id=v_member and p.company_id=v_report.company_id and p.active;
  v_rate:=coalesce(v_specific.rate_per_km,v_default.rate_per_km);
  v_max_km:=coalesce(v_specific.max_km,v_default.max_km);
  v_requires_receipt:=coalesce(v_specific.requires_manual_receipt,v_default.requires_manual_receipt,false);

  if v_rate is null or v_rate<=0 then raise exception 'A política de quilometragem não possui valor por km.' using errcode='22023'; end if;
  if p_date is null or p_date>current_date or char_length(v_origin) not between 2 and 300
    or char_length(v_destination) not between 2 and 300 or p_distance_km is null or p_distance_km<=0
    or p_distance_km>9999999999.99 or (v_max_km is not null and p_distance_km>v_max_km)
    or p_source not in ('manual','google_routes','saved_route')
    or (p_source='google_routes' and (p_provider_distance_meters is null or p_provider_distance_meters<=0))
  then raise exception 'Confira data, origem, destino e distância do percurso.' using errcode='22023'; end if;
  if p_route_id is not null and not exists (
    select 1 from comprova.mileage_routes where id=p_route_id and company_id=v_report.company_id and active
  ) then raise exception 'Trecho pré-cadastrado indisponível.' using errcode='22023'; end if;
  if p_receipt_id is not null and not exists (
    select 1 from comprova.receipts where id=p_receipt_id and user_id=(select auth.uid()) and storage_bucket='comprova-documents'
  ) then raise exception 'Comprovante não encontrado.' using errcode='22023'; end if;
  if v_requires_receipt and p_source='manual' and p_receipt_id is null then
    raise exception 'A política exige comprovante para percurso manual.' using errcode='22023';
  end if;

  select name into v_category from comprova.expense_categories
    where company_id=v_report.company_id and active
    order by case when lower(name) like '%quilometr%' then 0 when lower(name)='outros' then 1 else 2 end,name limit 1;
  if v_category is null then raise exception 'Cadastre ao menos um tipo de despesa ativo.' using errcode='22023'; end if;
  v_amount:=round(p_distance_km*v_rate,2);
  if not comprova.reporting_expense_fields_valid(v_amount,'BRL','Percurso') then
    raise exception 'O valor calculado do percurso é inválido.' using errcode='22023';
  end if;

  insert into comprova.expenses(receipt_id,user_id,supplier,expense_date,amount,currency,category,description,confidence,entry_source)
    values(p_receipt_id,(select auth.uid()),left('Percurso: '||v_origin||' → '||v_destination,160),p_date,v_amount,'BRL',v_category,
      left('Reembolso de '||trim(to_char(p_distance_km,'FM9999999990D00'))||' km a R$ '||trim(to_char(v_rate,'FM9999999990D0000'))||'/km.',1000),'alta','manual')
    returning id into v_expense;
  insert into comprova.expense_mileage_details(expense_id,company_id,route_id,origin,destination,distance_km,rate_per_km,calculation_source,provider_distance_meters)
    values(v_expense,v_report.company_id,p_route_id,v_origin,v_destination,round(p_distance_km,2),v_rate,p_source,p_provider_distance_meters);
  insert into comprova.report_expenses(report_id,expense_id,position)
    values(p_report_id,v_expense,coalesce((select max(position)+1 from comprova.report_expenses where report_id=p_report_id),0));
  return v_expense;
end;
$body$;
revoke all on function comprova.add_mileage_report_expense(uuid,date,text,text,numeric,text,integer,uuid,uuid) from public,anon,authenticated;
grant execute on function comprova.add_mileage_report_expense(uuid,date,text,text,numeric,text,integer,uuid,uuid) to authenticated;
