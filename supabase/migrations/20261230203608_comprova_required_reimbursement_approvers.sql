-- Existing members and approval snapshots are left intact. New memberships
-- and their ordered approvals must be saved in the same transaction.
alter function comprova.invite_company_member(uuid,text,text) rename to invite_company_member_internal;
alter function comprova.import_company_members(uuid,jsonb,boolean,boolean) rename to import_company_members_internal;
alter function comprova.set_member_approvers(uuid,uuid,uuid[],uuid[]) rename to set_member_approvers_internal;
revoke all on function comprova.invite_company_member_internal(uuid,text,text),
  comprova.import_company_members_internal(uuid,jsonb,boolean,boolean),
  comprova.set_member_approvers_internal(uuid,uuid,uuid[],uuid[]) from public,anon,authenticated,service_role;

create function comprova.set_member_approvers(
  p_company_id uuid,p_member_id uuid,p_approver_ids uuid[],p_requester_ids uuid[] default null
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not comprova.is_company_admin(p_company_id) then
    raise exception 'Somente administradores podem atribuir aprovadores.' using errcode='42501';
  end if;
  perform 1 from comprova.companies where id=p_company_id for update;
  if coalesce(cardinality(p_approver_ids),0)=0 then
    raise exception 'Selecione pelo menos um responsável por aprovação.' using errcode='22023';
  end if;
  if exists (
    select 1 from unnest(p_approver_ids) as ids(id) where not exists (
      select 1 from comprova.company_members m where m.company_id=p_company_id and m.id=ids.id
        and m.active and m.role in ('admin','approver') and m.user_id is not null
    )
  ) then raise exception 'Selecione somente aprovadores ativos que já acessaram o sistema.' using errcode='22023'; end if;
  if p_requester_ids is not null and exists (
    select 1 from comprova.member_approvers a
    join comprova.company_members requester on requester.company_id=a.company_id and requester.id=a.requester_member_id
    where a.company_id=p_company_id and a.approver_member_id=p_member_id and requester.active
      and not (a.requester_member_id=any(p_requester_ids))
      and not exists (
        select 1 from comprova.member_approvers other
        join comprova.company_members m on m.company_id=other.company_id and m.id=other.approver_member_id
        where other.company_id=a.company_id and other.requester_member_id=a.requester_member_id
          and other.approver_member_id<>p_member_id and m.active and m.role in ('admin','approver') and m.user_id is not null
      )
  ) then
    raise exception 'Atribua outro responsável ao solicitante antes de remover seu último aprovador.' using errcode='22023';
  end if;
  perform comprova.set_member_approvers_internal(p_company_id,p_member_id,p_approver_ids,p_requester_ids);
end;
$$;

create function comprova.invite_company_member(
  p_company_id uuid,p_email text,p_role text,p_approver_ids uuid[] default null
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_member uuid;
begin
  if (select auth.uid()) is null or not comprova.is_company_admin(p_company_id) then
    raise exception 'Somente administradores podem cadastrar membros.' using errcode='42501';
  end if;
  perform 1 from comprova.companies where id=p_company_id for update;
  v_member := comprova.invite_company_member_internal(p_company_id,p_email,p_role);
  perform comprova.set_member_approvers(p_company_id,v_member,p_approver_ids);
  return v_member;
end;
$$;

create function comprova.import_company_members(
  p_company_id uuid,p_rows jsonb,p_commit boolean,p_confirm_admins boolean default false,p_approver_ids uuid[] default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_new_emails text[];
  v_member uuid;
begin
  -- Reuse the existing dry run to enforce permissions, shape and limits.
  v_result := comprova.import_company_members_internal(p_company_id,p_rows,false,p_confirm_admins);
  if p_commit is null then raise exception 'Importação inválida.' using errcode='22023'; end if;
  if not p_commit then return v_result; end if;
  perform 1 from comprova.companies where id=p_company_id for update;
  select array_agg(lower(btrim(row->>'email'))) into v_new_emails from jsonb_array_elements(p_rows) as j(row)
    where not exists (select 1 from comprova.company_members m
      where m.company_id=p_company_id and m.email=lower(btrim(row->>'email')));
  if coalesce(cardinality(v_new_emails),0)>0 and coalesce(cardinality(p_approver_ids),0)=0 then
    raise exception 'Selecione pelo menos um responsável por aprovação para os novos membros.' using errcode='22023';
  end if;
  v_result := comprova.import_company_members_internal(p_company_id,p_rows,true,p_confirm_admins);
  for v_member in select id from comprova.company_members where company_id=p_company_id and email=any(v_new_emails)
  loop
    perform comprova.set_member_approvers(p_company_id,v_member,p_approver_ids);
  end loop;
  return v_result;
end;
$$;

revoke all on function comprova.set_member_approvers(uuid,uuid,uuid[],uuid[]),
  comprova.invite_company_member(uuid,text,text,uuid[]),
  comprova.import_company_members(uuid,jsonb,boolean,boolean,uuid[]) from public,anon,authenticated,service_role;
grant execute on function comprova.set_member_approvers(uuid,uuid,uuid[],uuid[]),
  comprova.invite_company_member(uuid,text,text,uuid[]),
  comprova.import_company_members(uuid,jsonb,boolean,boolean,uuid[]) to authenticated;

-- The on-approval call must target only the report just committed. The
-- recovery endpoint still scans the same queue when no report is specified.
drop function comprova.conta_azul_payable_work(uuid,timestamptz,text,integer);
create function comprova.conta_azul_payable_work(
  p_company uuid,p_after timestamptz,p_erp text,p_limit integer,p_report uuid default null
)
returns table (
  report_id uuid, approval_id uuid, approved_at timestamptz, due_date date,
  report_code text, report_name text, requester_id uuid, amount_cents bigint,
  external_reference text, projects jsonb, reserved_competence date
) language sql stable security invoker set search_path = '' as $$
  select o.report_id,o.approval_id,o.approved_at,o.due_date,r.report_code,r.name,
    o.beneficiary_user_id,(o.amount * 100)::bigint,o.external_reference,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',p.id,'name',p.name,'costCenterId',rp.conta_azul_cost_center_id,'basisPoints',(rp.allocation_percentage * 100)::integer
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
  where o.company_id=p_company and (p_report is null or o.report_id=p_report)
    and o.approved_at >= p_after and o.approved_at <= statement_timestamp()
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
revoke all on function comprova.conta_azul_payable_work(uuid,timestamptz,text,integer,uuid) from public,anon,authenticated,service_role;
grant execute on function comprova.conta_azul_payable_work(uuid,timestamptz,text,integer,uuid) to service_role;
