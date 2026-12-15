-- Pilot accounting: all requests are server-proxied. Integer units are quarter credits.
create table comprova.geoapify_pilot_usage (
  utc_day date primary key,
  units integer not null check (units between 1 and 6000)
);
alter table comprova.geoapify_pilot_usage enable row level security;
revoke all on comprova.geoapify_pilot_usage from public, anon, authenticated;

create function comprova.reserve_geoapify_pilot_usage(p_units integer)
returns boolean language plpgsql security definer set search_path = '' as $body$
declare
  v_user uuid := (select auth.uid());
  v_day date := (now() at time zone 'UTC')::date;
begin
  if v_user is null or not exists (
    select 1 from comprova.company_members where user_id = v_user and active
  ) then raise exception 'O mapa exige vínculo ativo no INEPAD Reembolso.' using errcode = '42501'; end if;
  if p_units is null or p_units not between 0 and 748 then
    raise exception 'Reserva de mapa inválida.' using errcode = '22023';
  end if;
  if p_units = 0 then return true; end if; -- status check without using quota
  insert into comprova.geoapify_pilot_usage as usage(utc_day, units) values (v_day, p_units)
  on conflict (utc_day) do update set units = usage.units + excluded.units
    where usage.units + excluded.units <= 6000;
  return found;
end;
$body$;
revoke all on function comprova.reserve_geoapify_pilot_usage(integer) from public, anon, authenticated;
grant execute on function comprova.reserve_geoapify_pilot_usage(integer) to authenticated;

-- Preserve history and older clients. Add Geoapify as a separate source.
alter table comprova.expense_mileage_details
  drop constraint expense_mileage_details_calculation_source_check,
  add constraint expense_mileage_details_calculation_source_check
    check (calculation_source in ('manual', 'google_routes', 'saved_route', 'geoapify'));

create or replace function comprova.add_mileage_itinerary_expense(
  p_report_id uuid, p_date date, p_origin text, p_destination text, p_intermediate_stops text[],
  p_distance_km numeric, p_source text, p_provider_distance_meters integer, p_receipt_id uuid
) returns uuid language plpgsql security definer set search_path = '' as $body$
declare
  v_expense_id uuid;
  v_stops text[] := coalesce(p_intermediate_stops, '{}'::text[]);
  v_distance numeric := p_distance_km;
begin
  if (select auth.uid()) is null then
    raise exception 'Sessão inválida.' using errcode = '42501';
  end if;
  if cardinality(v_stops) > 10 or coalesce(array_ndims(v_stops), 1) <> 1 or exists (
    select 1 from unnest(v_stops) as stop(label)
    where label is null or char_length(btrim(label)) not between 2 and 300
  ) then raise exception 'Informe até 10 paradas válidas na ordem do percurso.' using errcode = '22023'; end if;
  if p_source in ('google_routes', 'geoapify') and p_provider_distance_meters >= 5 then
    v_distance := round(p_provider_distance_meters::numeric / 1000, 2);
  elsif p_source is distinct from 'manual' then
    raise exception 'Calcule a distância pelo mapa ou escolha o modo manual.' using errcode = '22023';
  end if;
  if v_distance is null or not (v_distance between 0.01 and 999999999.99) or v_distance <> round(v_distance, 2) then
    raise exception 'Informe uma distância positiva com até duas casas decimais.' using errcode = '22023';
  end if;
  -- A Geoapify estimate does not override the receipt requirement of the manual workflow.
  v_expense_id := comprova.add_mileage_report_expense(p_report_id, p_date, p_origin, p_destination,
    v_distance, case when p_source = 'geoapify' then 'manual' else p_source end,
    case when p_source = 'google_routes' then p_provider_distance_meters end, null, p_receipt_id);
  update comprova.expense_mileage_details
     set intermediate_stops = array(select btrim(label) from unnest(v_stops) with ordinality as stop(label, position) order by position),
         calculation_source = p_source,
         provider_distance_meters = case when p_source in ('google_routes', 'geoapify') then p_provider_distance_meters end
   where expense_id = v_expense_id;
  return v_expense_id;
end;
$body$;
revoke all on function comprova.add_mileage_itinerary_expense(uuid,date,text,text,text[],numeric,text,integer,uuid) from public, anon, authenticated;
grant execute on function comprova.add_mileage_itinerary_expense(uuid,date,text,text,text[],numeric,text,integer,uuid) to authenticated;
