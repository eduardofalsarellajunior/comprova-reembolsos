-- Keep identities in Supabase Auth and company approval/project rules in comprova.
alter table comprova.company_members add column projects_restricted boolean not null default false;

create or replace function comprova.reporting_project_available(p_company uuid,p_owner uuid,p_project uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from comprova.company_members m join comprova.projects p on p.company_id=m.company_id
    where m.company_id=p_company and m.user_id=p_owner and m.active and p.id=p_project and p.active
      and (m.role='admin' or not m.projects_restricted or exists (
        select 1 from comprova.project_members pm where pm.company_id=m.company_id and pm.member_id=m.id and pm.project_id=p.id
      ))
  );
$$;

create function comprova.list_report_projects(p_company_id uuid)
returns table (id uuid,name text,active boolean)
language sql stable security invoker set search_path = '' as $$
  select p.id,p.name,p.active
  from comprova.projects p join comprova.company_members m on m.company_id=p.company_id
  where p.company_id=p_company_id and p.active and m.active and m.user_id=(select auth.uid())
    and (m.role='admin' or not m.projects_restricted or exists (
      select 1 from comprova.project_members pm where pm.company_id=m.company_id and pm.member_id=m.id and pm.project_id=p.id
    ))
  order by p.name,p.id;
$$;
revoke all on function comprova.list_report_projects(uuid) from public,anon,authenticated,service_role;
grant execute on function comprova.list_report_projects(uuid) to authenticated;

create function comprova.set_member_project_access(
  p_company_id uuid,p_member_id uuid,p_project_ids uuid[],p_restricted boolean
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not comprova.is_company_admin(p_company_id) then
    raise exception 'Somente administradores podem liberar projetos.' using errcode='42501';
  end if;
  if p_restricted is null then raise exception 'Selecione o acesso a projetos.' using errcode='22023'; end if;
  perform comprova.set_member_projects(p_company_id,p_member_id,p_project_ids);
  update comprova.company_members set projects_restricted=(p_restricted and role<>'admin')
    where company_id=p_company_id and id=p_member_id;
end;
$$;

create function comprova.provision_reimbursement_member(
  p_company_id uuid,p_email text,p_role text,p_approver_ids uuid[],p_restrict_projects boolean
) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_member uuid;
begin
  if p_role is null or p_role not in ('admin','approver','employee') then
    raise exception 'Selecione um perfil válido.' using errcode='22023';
  end if;
  if p_restrict_projects is null then raise exception 'Selecione o acesso a projetos.' using errcode='22023'; end if;
  v_member:=comprova.invite_company_member(p_company_id,p_email,p_role,p_approver_ids);
  if p_restrict_projects and p_role<>'admin' then
    perform comprova.set_member_project_access(p_company_id,v_member,'{}'::uuid[],true);
  end if;
  return v_member;
end;
$$;
revoke all on function comprova.set_member_project_access(uuid,uuid,uuid[],boolean),
  comprova.provision_reimbursement_member(uuid,text,text,uuid[],boolean) from public,anon,authenticated,service_role;
grant execute on function comprova.set_member_project_access(uuid,uuid,uuid[],boolean),
  comprova.provision_reimbursement_member(uuid,text,text,uuid[],boolean) to authenticated;

-- Apply the administrator rule to both directions of assignment, including
-- individual/CSV onboarding and calls made without the application UI.
create function comprova.enforce_admin_approval_assignment() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if exists (
    select 1 from comprova.company_members requester
    where requester.company_id=new.company_id and requester.id=new.requester_member_id and requester.role='admin'
  ) and not exists (
    select 1 from comprova.company_members approver
    where approver.company_id=new.company_id and approver.id=new.approver_member_id
      and approver.role='admin' and approver.active and approver.user_id is not null
      and approver.id<>new.requester_member_id
  ) then
    raise exception 'Reembolsos de Administradores exigem outro Administrador ativo como aprovador.' using errcode='22023';
  end if;
  return new;
end;
$$;
revoke all on function comprova.enforce_admin_approval_assignment() from public,anon,authenticated,service_role;
create trigger comprova_admin_approval_assignment before insert or update on comprova.member_approvers
  for each row execute function comprova.enforce_admin_approval_assignment();

create function comprova.enforce_admin_reimbursement_approval() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare v_company uuid; v_owner uuid;
begin
  if tg_table_name='approval_steps' then
    -- Submission creates immutable member snapshots. Omit legacy flow editors.
    select f.company_id,f.owner_id into v_company,v_owner from comprova.approval_flows f
      where f.id=new.flow_id and f.member_snapshot;
  else
    select r.company_id,r.owner_id into v_company,v_owner from comprova.reports r where r.id=new.report_id;
  end if;
  if not exists (
    select 1 from comprova.company_members m where m.company_id=v_company and m.user_id=v_owner and m.role='admin'
  ) then return new; end if;
  if new.approver_user_id=v_owner or not exists (
    select 1 from comprova.company_members m where m.company_id=v_company and m.user_id=new.approver_user_id and m.active and m.role='admin'
  ) then
    raise exception 'Somente outro Administrador ativo pode aprovar ou rejeitar este reembolso.' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function comprova.enforce_admin_reimbursement_approval() from public,anon,authenticated,service_role;
create trigger comprova_admin_reimbursement_step before insert on comprova.approval_steps
  for each row execute function comprova.enforce_admin_reimbursement_approval();
create trigger comprova_admin_reimbursement_decision before insert on comprova.approval_decisions
  for each row execute function comprova.enforce_admin_reimbursement_approval();
