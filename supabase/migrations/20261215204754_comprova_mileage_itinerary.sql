-- Add ordered stops without rewriting historical routes or replacing the legacy RPC.
alter table comprova.expense_mileage_details
  add column intermediate_stops text[] not null default '{}'::text[],
  add constraint comprova_mileage_stops_count check (cardinality(intermediate_stops) <= 10);

create function comprova.add_mileage_itinerary_expense(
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
  if p_source = 'google_routes' and p_provider_distance_meters >= 5 then
    v_distance := round(p_provider_distance_meters::numeric / 1000, 2);
  elsif p_source is distinct from 'manual' then
    raise exception 'Calcule a distância pelo mapa ou escolha o modo manual.' using errcode = '22023';
  end if;
  if v_distance is null or not (v_distance between 0.01 and 999999999.99) or v_distance <> round(v_distance, 2) then
    raise exception 'Informe uma distância positiva com até duas casas decimais.' using errcode = '22023';
  end if;
  -- The existing RPC locks the report and checks owner, membership, open state, policy and receipt.
  v_expense_id := comprova.add_mileage_report_expense(p_report_id, p_date, p_origin, p_destination,
    v_distance, p_source, case when p_source = 'google_routes' then p_provider_distance_meters end, null, p_receipt_id);
  update comprova.expense_mileage_details
     set intermediate_stops = array(select btrim(label) from unnest(v_stops) with ordinality as stop(label, position) order by position)
   where expense_id = v_expense_id;
  return v_expense_id;
end;
$body$;
revoke all on function comprova.add_mileage_itinerary_expense(uuid,date,text,text,text[],numeric,text,integer,uuid) from public, anon, authenticated;
grant execute on function comprova.add_mileage_itinerary_expense(uuid,date,text,text,text[],numeric,text,integer,uuid) to authenticated;
