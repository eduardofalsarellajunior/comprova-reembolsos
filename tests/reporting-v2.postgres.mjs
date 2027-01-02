// Disposable PostgreSQL and mocked mail only. Never uses project credentials.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { approvalEmailMessage, authorizedEmailDispatcher, createEmailProvider, dispatchApprovalEmailBatch, dispatchConfiguredApprovalEmails } from "../lib/email-server.ts";
import { equalProjectAllocations, expenseReviewIssues, formatBrlInput, hasExpenseFields, isBrlInputDraft, isReportDate, normalizeProjectAllocations, parsePositiveBrl, settleBrlInput } from "../lib/report-validation.ts";
import { MAX_MILEAGE_STOPS, parseRouteWaypoints, toGoogleWaypoint } from "../lib/mileage-route.ts";
import { geoapifyRouteUrl, geoapifySearchUrl, geoapifyTileUrl, parseGeoapifyRoute, parsePilotPoints, parseSuggestionResults } from "../lib/geoapify-maps.ts";

const { PGlite } = await import(process.env.COMPROVA_PGLITE_MODULE || "@electric-sql/pglite");
const [admin, employee, reviewer, outsider] = [1,2,3,4].map(n => `00000000-0000-4000-8000-00000000000${n}`);
const migrations = [
  "20261104120000_comprova_isolated_schema.sql", "20261106120000_comprova_reimbursement_core.sql",
  "20261106123000_comprova_audit_insert_policy.sql", "20261106124500_comprova_sync_jobs_insert_policy.sql",
  "20261106180000_comprova_sync_jobs_owner_guard.sql", "20261112120000_comprova_company_configuration.sql",
  "20261112123000_comprova_secure_approvals.sql", "20261116181505_comprova_organization_settings.sql",
];

test("expense review lists the blocking fields and clears only the ones corrected", () => {
  const ready = { supplier: "Fornecedor QA", date: "2026-11-17", amount: "1234.50", description: "Despesa fictícia" };
  assert.deepEqual(expenseReviewIssues(ready, true, true), []);
  assert.deepEqual(expenseReviewIssues(ready, false, true), ["category"]);
  assert.deepEqual(expenseReviewIssues({ ...ready, supplier: " ", date: "2026-02-30", amount: "1.234", description: "" }, false, false),
    ["supplier", "date", "amount", "category", "description", "currency"]);
  assert.deepEqual(expenseReviewIssues({ ...ready, amount: 0 }, true, true), ["amount"]);
});

test("reporting V2 validates direct writes/manual/OCR, preserves history, and queues only final approval", async () => {
  const db = await PGlite.create();
  const q = (sql,...params) => db.query(sql,params);
  const val = async (sql,...params) => Object.values((await q(sql,...params)).rows[0])[0];
  async function as(id,role="authenticated") {
    await db.exec("reset role");
    await q("select set_config('request.jwt.claim.sub',$1,false)",id || "");
    await db.exec(`set role ${role}`);
  }
  const migration = async file => db.exec(await readFile(new URL(`../supabase/migrations/${file}`,import.meta.url),"utf8"));
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key,email text not null,email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
      grant usage on schema auth to authenticated,anon;
      create schema storage;
      create table storage.buckets(id text primary key,name text not null,public boolean not null);
      create table storage.objects(bucket_id text not null references storage.buckets(id),name text not null,primary key(bucket_id,name));
      alter table storage.objects enable row level security;
      grant usage on schema storage to authenticated;
      grant select,insert,update,delete on storage.objects to authenticated;
      insert into storage.buckets values('untouched','untouched',false);
      insert into storage.objects values('untouched','sentinel.txt');
    `);
    for (const [id,email] of [[admin,"admin@example.test"],[employee,"owner@example.test"],[reviewer,"reviewer@example.test"],[outsider,"outsider@example.test"]])
      await q("insert into auth.users values($1,$2,now())",id,email);
    for (const file of migrations) await migration(file);
    await as(admin);
    const company = await val("select comprova.create_company('QA reporting')");
    await q("update comprova.companies set require_receipt=false where id=$1",company);
    for (const [id,role,email] of [[employee,"employee","owner@example.test"],[reviewer,"approver","reviewer@example.test"]]) {
      await q("select comprova.invite_company_member($1,$2,$3)",company,email,role);
      await as(id); await q("select comprova.claim_company_invitations()"); await as(admin);
    }
    const legacyCenter = await val("insert into comprova.cost_centers(company_id,name) values($1,'Legacy') returning id",company);
    await as(employee);
    const legacy = await val("insert into comprova.reports(owner_id,company_id,name,currency,cost_center_id) values($1,$2,'USD history','USD',$3) returning id",employee,company,legacyCenter);
    await db.exec("reset role");
    for (const file of ["20261117164803_comprova_policy_catalog_v2.sql","20261117164815_comprova_member_profiles_import.sql","20261117164832_comprova_project_members_and_approvals.sql","20261117165624_comprova_reporting_v2_mail.sql","20261120222156_comprova_all_active_projects_for_reports.sql","20261201233645_report_project_allocations.sql","20261214150023_loose_expenses_and_mileage.sql","20261215204754_comprova_mileage_itinerary.sql","20261215212755_comprova_geoapify_pilot.sql"]) await migration(file);
    await migration("20261217005054_comprova_conta_azul_approval_outbox.sql");
    await migration("20270101180305_comprova_clear_unlinked_receipts.sql");
    await migration("20270101192202_comprova_manage_unlinked_expenses.sql");
    await as(admin);
    const member = await val("select id from comprova.company_members where company_id=$1 and user_id=$2",company,employee);
    const approver = await val("select id from comprova.company_members where company_id=$1 and user_id=$2",company,reviewer);
    const ownerMember = await val("select id from comprova.company_members where company_id=$1 and user_id=$2",company,admin);
    const project = await val("select comprova.save_managed_project($1,null,'Active','','',true,$2::uuid[])",company,[member]);
    const availableProject = await val("select comprova.save_managed_project($1,null,'Not linked','','',true,'{}'::uuid[])",company);
    const thirdProject = await val("select comprova.save_managed_project($1,null,'Third','','',true,'{}'::uuid[])",company);
    const inactiveProject = await val("select comprova.save_managed_project($1,null,'Inactive','','',false,'{}'::uuid[])",company);
    await as(outsider);
    const foreignCompany = await val("select comprova.create_company('QA foreign reporting')");
    const foreignProject = await val("select comprova.save_managed_project($1,null,'Foreign','','',true,'{}'::uuid[])",foreignCompany);
    await as(admin);
    await q("select comprova.set_member_approvers($1,$2,$3::uuid[],null)",company,member,[approver,ownerMember]);
    const payment = await val("insert into comprova.payment_methods(company_id,name) values($1,'Pessoal') returning id",company);
    const corporate = await val("insert into comprova.payment_methods(company_id,name,reimbursable) values($1,'Corporativo QA',false) returning id",company);
    await q("insert into comprova.expense_categories(company_id,name) values($1,'Alimentação')",company);
    await q("insert into comprova.mileage_policies(company_id,name,is_default,rate_per_km,allow_manual_rate,requires_manual_receipt) values($1,'Padrão QA',true,1.5,true,false)",company);
    await as(employee);
    const createReport = (currency="BRL",projectId=availableProject,paymentId=payment) => val("insert into comprova.reports(owner_id,company_id,name,currency,project_id,payment_method_id) values($1,$2,'QA report',$3,$4,$5) returning id",employee,company,currency,projectId,paymentId);
    const manual = (report,amount=25,description="Almoço") => val("select comprova.add_manual_report_expense($1,'Restaurante',current_date,$2,'Alimentação',$3,null)",report,amount,description);
    assert.equal(await val("select currency from comprova.reports where id=$1",legacy),"USD");
    await assert.rejects(manual(legacy),/BRL/);
    assert.equal(await val("select cost_center_id from comprova.reports where id=$1",legacy),legacyCenter);
    await assert.rejects(createReport("USD"),/reais|BRL/);
    assert.ok(await createReport("BRL",project), "projeto vinculado continua disponível");
    await assert.rejects(createReport("BRL",inactiveProject),/projeto ativo/);
    await assert.rejects(createReport("BRL",foreignProject),/projeto ativo/);
    await assert.rejects(createReport("BRL",project,null),/pagamento ativa/);
    const report = await createReport();
    const loose = await val("select comprova.add_loose_manual_expense($1,'Fornecedor avulso',current_date,19.9,'Alimentação','Despesa ainda sem relatório',null)",company);
    assert.equal(await val("select count(*)::int from comprova.report_expenses where expense_id=$1",loose),0,"despesa avulsa permanece sem relatório");
    const mileage = await val("select comprova.add_mileage_report_expense($1,current_date,'Origem QA','Destino QA',10,'manual',null,null,null)",report);
    assert.deepEqual((await q("select e.amount::text,d.distance_km::text,d.rate_per_km::text,d.calculation_source from comprova.expenses e join comprova.expense_mileage_details d on d.expense_id=e.id where e.id=$1",mileage)).rows,[{amount:"15.00",distance_km:"10.00",rate_per_km:"1.5000",calculation_source:"manual"}]);
    assert.equal(await val("select count(*)::int from comprova.report_expenses where report_id=$1 and expense_id=$2",report,mileage),1,"percurso entra no relatório aberto");
    assert.deepEqual(await val("select intermediate_stops from comprova.expense_mileage_details where expense_id=$1",mileage),[]);
    const itinerary = (stops, distance=10, source="manual", meters=null) => val(
      "select comprova.add_mileage_itinerary_expense($1,current_date,'Origem QA','Destino QA',$2::text[],$3,$4,$5,null)",report,stops,distance,source,meters);
    const byHand = await itinerary(["  Parada A ","Parada B"]);
    assert.deepEqual(await val("select intermediate_stops from comprova.expense_mileage_details where expense_id=$1",byHand),["Parada A","Parada B"]);
    const byMap = await itinerary(["Via QA"], 99, "google_routes", 12550);
    assert.equal(await val("select distance_km::text from comprova.expense_mileage_details where expense_id=$1",byMap),"12.55");
    assert.equal(await val("select amount::text from comprova.expenses where id=$1",byMap),"18.83");
    const geo = await itinerary(["Parada Geoapify QA"], 99, "geoapify", 12550);
    assert.deepEqual((await q("select distance_km::text, calculation_source, provider_distance_meters, intermediate_stops from comprova.expense_mileage_details where expense_id=$1",geo)).rows,
      [{distance_km:"12.55",calculation_source:"geoapify",provider_distance_meters:12550,intermediate_stops:["Parada Geoapify QA"]}]);
    assert.equal(await val("select comprova.reserve_geoapify_pilot_usage(0)"),true);
    for (let i = 0; i < 8; i++) assert.equal(await val("select comprova.reserve_geoapify_pilot_usage(748)"),true);
    assert.equal(await val("select comprova.reserve_geoapify_pilot_usage(17)"),false);
    assert.equal(await val("select comprova.reserve_geoapify_pilot_usage(16)"),true);
    assert.equal(await val("select comprova.reserve_geoapify_pilot_usage(1)"),false);
    await assert.rejects(q("select * from comprova.geoapify_pilot_usage"),/permission denied/);
    await as("00000000-0000-4000-8000-000000000049");
    await assert.rejects(q("select comprova.reserve_geoapify_pilot_usage(1)"),/vínculo ativo/);
    await as(null,"anon");
    await assert.rejects(q("select comprova.reserve_geoapify_pilot_usage(1)"),/permission denied/);
    await as(admin);
    await q("update comprova.mileage_policies set requires_manual_receipt=true where company_id=$1",company);
    await as(employee);
    await assert.rejects(itinerary(["Via QA"],99,"geoapify",12550),/exige comprovante/);
    await as(admin);
    await q("update comprova.mileage_policies set requires_manual_receipt=false where company_id=$1",company);
    await as(employee);
    await assert.rejects(itinerary([" "]),/paradas válidas/);
    await assert.rejects(itinerary(Array(11).fill("Via QA")),/paradas válidas/);
    await assert.rejects(itinerary(["Via QA"],10.005),/distância positiva/);
    await assert.rejects(itinerary(["Via QA"],10,"google_routes",null),/modo manual/);
    await assert.rejects(q("update comprova.expense_mileage_details set intermediate_stops='{}' where expense_id=$1",byHand),/permission denied/);
    await as(outsider);
    await assert.rejects(itinerary(["Via QA"]),/não está disponível/);
    assert.equal(await val("select count(*)::int from comprova.expense_mileage_details where expense_id=$1",byHand),0);
    await as(null,"anon");
    await assert.rejects(itinerary(["Via QA"]),/permission denied/);
    await as(employee);
    assert.equal(await val("select allocation_percentage::text from comprova.report_projects where report_id=$1",report),"100.00", "escrita legada recebe rateio integral");
    const splitReport = await createReport();
    const split = JSON.stringify([
      {projectId:project,percentage:33.33},
      {projectId:availableProject,percentage:33.33},
      {projectId:thirdProject,percentage:33.34},
    ]);
    await val("select comprova.save_report_draft($1,$2,'Rateio','',null,null,'',$3,$4::jsonb)",splitReport,company,payment,split);
    assert.equal(await val("select sum(allocation_percentage)::text from comprova.report_projects where report_id=$1",splitReport),"100.00");
    assert.deepEqual((await q("select allocation_percentage::text from comprova.report_projects where report_id=$1 order by position",splitReport)).rows.map(row=>row.allocation_percentage),["33.33","33.33","33.34"]);
    await assert.rejects(
      val("select comprova.save_report_draft($1,$2,'Rateio inválido','',null,null,'',$3,$4::jsonb)",splitReport,company,payment,JSON.stringify([{projectId:project,percentage:60},{projectId:availableProject,percentage:30}])),
      /100/
    );
    await assert.rejects(
      val("select comprova.save_report_draft($1,$2,'Duplicado','',null,null,'',$3,$4::jsonb)",splitReport,company,payment,JSON.stringify([{projectId:project,percentage:50},{projectId:project,percentage:50}])),
      /apenas uma vez/
    );
    await assert.rejects(
      val("select comprova.save_report_draft($1,$2,'Inativo','',null,null,'',$3,$4::jsonb)",splitReport,company,payment,JSON.stringify([{projectId:inactiveProject,percentage:100}])),
      /projetos ativos/
    );
    await assert.rejects(q("delete from comprova.report_projects where report_id=$1",splitReport),/permission denied/);
    await as(outsider);
    assert.equal(await val("select count(*)::int from comprova.report_projects where report_id=$1",splitReport),0,"RLS não expõe rateio de outra empresa");
    await as(admin);
    await assert.rejects(q("select comprova.delete_managed_project($1,$2)",company,thirdProject),/relatórios/);
    await as(employee);
    await assert.rejects(q("update comprova.reports set cost_center_id=$1 where id=$2",legacyCenter,report),/não centro de custo/);
    for (const amount of [0,-1,0.001,"NaN","Infinity",1000000000]) await assert.rejects(manual(report,amount),/positivo/);
    for (const description of ["","   ","a".repeat(1001)]) await assert.rejects(manual(report,25,description),/descrição/);
    const expense = await manual(report);
    await assert.rejects(q("update comprova.expenses set description='' where id=$1",expense),/descrição/);
    await assert.rejects(q("update comprova.expenses set currency='USD' where id=$1",expense),/reais/);
    await assert.rejects(q("update comprova.expenses set category='Unlisted' where id=$1",expense),/tipo de despesa/);
    await q("insert into storage.objects values('comprova-documents',$1)",`${employee}/mock.jpg`);
    const receipt = await val("insert into comprova.receipts(user_id,file_name,storage_path,mime_type,size_bytes) values($1,'mock.jpg',$2,'image/jpeg',10) returning id",employee,`${employee}/mock.jpg`);
    const ocr = await val("insert into comprova.expenses(user_id,receipt_id,amount,description,currency) values($1,$2,null,'','USD') returning id",employee,receipt);
    assert.equal(await val("select count(*)::int from comprova.expenses where id=$1",ocr),1);
    await assert.rejects(q("insert into comprova.report_expenses(report_id,expense_id) values($1,$2)",report,ocr),/Revise/);
    // The failed link did not lose the original receipt or extraction.
    assert.equal(await val("select count(*)::int from comprova.receipts where id=$1",receipt),1);
    await q("update comprova.expenses set amount=10,description='Revisado',currency='BRL',category='Alimentação',expense_date=current_date where id=$1",ocr);
    assert.equal(await val("insert into comprova.report_expenses(report_id,expense_id) values($1,$2) returning expense_id",report,ocr),ocr);
    const makeReceipt = (owner, filename) => val(
      "insert into comprova.receipts(user_id,file_name,storage_path,mime_type,size_bytes,status) values($1,$2,$3,'image/jpeg',10,'completed') returning id",
      owner, filename, `${owner}/${filename}`,
    );
    const makeOcr = (owner, receiptId, state = "not_sent") => val(
      "insert into comprova.expenses(user_id,receipt_id,vexpenses_status) values($1,$2,$3) returning id",owner,receiptId,state,
    );
    const cleanup = (ids) => val("select comprova.clear_unlinked_receipts($1::uuid[])", ids);
    const sharedOcr = await makeOcr(employee, receipt);
    const disposableReceipt = await makeReceipt(employee, "livre.jpg");
    const disposableOcr = await makeOcr(employee, disposableReceipt);
    const protectedReceipt = await makeReceipt(employee, "enviado.jpg");
    const alreadySent = await makeOcr(employee, protectedReceipt, "sent");
    const sending = await makeOcr(employee, protectedReceipt, "sending");
    const manualReceipt = await makeReceipt(employee, "manual.jpg");
    const manualWithReceipt = await val(
      "insert into comprova.expenses(user_id,receipt_id,entry_source,expense_date,amount,description,category) values($1,$2,'manual',current_date,10,'Despesa manual preservada','Alimentação') returning id",
      employee, manualReceipt,
    );
    await as(outsider);
    const foreignReceipt = await makeReceipt(outsider, "outro.jpg");
    const foreignExpense = await makeOcr(outsider, foreignReceipt);
    await as(null, "anon");
    await assert.rejects(cleanup([disposableOcr]), /permission denied/);
    await as(null);
    await assert.rejects(cleanup([disposableOcr]), /Sessão inválida/);
    await as(employee);
    await assert.rejects(cleanup(Array(101).fill(disposableOcr)), /Lista de despesas inválida/);
    const mixedCleanup = await cleanup([ocr, sharedOcr, disposableOcr, alreadySent, sending, manualWithReceipt, foreignExpense]);
    assert.deepEqual(mixedCleanup.deleted_ids.sort(), [sharedOcr, disposableOcr].sort());
    assert.deepEqual(mixedCleanup.storage_paths, [`${employee}/livre.jpg`]);
    assert.equal(await val("select count(*)::int from comprova.report_expenses where expense_id=$1",ocr),1);
    assert.equal(await val("select count(*)::int from comprova.receipts where id=$1",receipt),1);
    assert.equal(await val("select count(*)::int from comprova.receipts where id=$1",disposableReceipt),0);
    assert.equal(await val("select count(*)::int from comprova.expenses where id=any($1::uuid[])",[alreadySent,sending]),2);
    assert.equal(await val("select count(*)::int from comprova.expenses where id=$1",manualWithReceipt),1);
    await as(outsider);
    assert.equal(await val("select count(*)::int from comprova.expenses where id=$1",foreignExpense),1);
    await as(employee);
    assert.deepEqual(await cleanup([disposableOcr,ocr]), { deleted_ids: [], storage_paths: [] });
    const updateLoose = (id, category = "Alimentação") => val(
      "select comprova.update_unlinked_expense($1,$2,'Fornecedor QA',current_date,27.31,$3,'Revisão QA')",company,id,category,
    );
    const deleteLoose = (ids) => val("select comprova.delete_unlinked_expenses($1::uuid[])",ids);
    await assert.rejects(updateLoose(ocr), /não está livre/);
    await assert.rejects(updateLoose(foreignExpense), /não está livre/);
    await assert.rejects(updateLoose(manualWithReceipt,"Categoria externa"), /Confira fornecedor/);
    assert.equal(await updateLoose(manualWithReceipt),manualWithReceipt);
    assert.equal(Number(await val("select amount from comprova.expenses where id=$1",manualWithReceipt)),27.31);
    await as(null,"anon");
    await assert.rejects(deleteLoose([manualWithReceipt]), /permission denied/);
    await assert.rejects(updateLoose(manualWithReceipt), /permission denied/);
    await as(employee);
    const looseWithoutReceipt = await val(
      "select comprova.add_loose_manual_expense($1,'Fornecedor QA',current_date,10,'Alimentação','Despesa avulsa sem arquivo',null)",company,
    );
    const deletion = await deleteLoose([ocr,manualWithReceipt,looseWithoutReceipt,alreadySent,foreignExpense]);
    assert.deepEqual(deletion.deleted_ids.sort(),[manualWithReceipt,looseWithoutReceipt].sort());
    assert.deepEqual(deletion.storage_paths,[`${employee}/manual.jpg`]);
    assert.equal(await val("select count(*)::int from comprova.report_expenses where expense_id=$1",ocr),1);
    const submitted = await val("select comprova.submit_report($1)",report);
    await as(outsider);
    await assert.rejects(q("select comprova.decide_report($1,'approve','',1,1)",submitted.approval_id),/aprovador ativo/);
    await assert.rejects(q("select comprova.claim_approval_emails(5)"),/permission denied/);
    await assert.rejects(q("select * from comprova.approval_email_outbox"),/permission denied/);
    await assert.rejects(q("select * from comprova.conta_azul_payable_outbox"),/permission denied/);
    await as(reviewer);
    assert.equal((await val("select comprova.decide_report($1,'approve','',1,1)",submitted.approval_id)).status,"submitted");
    await db.exec("reset role");
    assert.equal(await val("select count(*)::int from comprova.approval_email_outbox"),0);
    assert.equal(await val("select count(*)::int from comprova.conta_azul_payable_outbox"),0);
    await as(admin);
    assert.equal((await val("select comprova.decide_report($1,'approve','',1,2)",submitted.approval_id)).status,"approved");
    await assert.rejects(q("select comprova.decide_report($1,'approve','',1,2)",submitted.approval_id),/não está em aprovação/);
    await as(employee);
    assert.deepEqual(await cleanup([ocr]), { deleted_ids: [], storage_paths: [] });
    await db.exec("reset role");
    assert.equal(await val("select count(*)::int from comprova.approval_decisions where decision='approve'"),2);
    assert.equal(await val("select count(*)::int from comprova.approval_email_outbox"),1);
    assert.equal(await val("select recipient from comprova.approval_email_outbox"),"owner@example.test");
    const title = (await q(`select o.report_id,o.company_id,o.approval_id,o.beneficiary_user_id,o.external_reference,o.amount::text,
      o.competence_date::text as competence,o.due_date::text as due,(o.due_date-o.competence_date) as days,
      o.approved_at=r.approved_at and o.competence_date=(r.approved_at at time zone 'America/Sao_Paulo')::date as matches_approval
      from comprova.conta_azul_payable_outbox o join comprova.reports r on r.id=o.report_id`)).rows;
    assert.equal(title.length,1);
    const approvedAmount = await val("select total_amount::text from comprova.reports where id=$1",report);
    assert.deepEqual({ ...title[0], competence: undefined, due: undefined }, { report_id:report, company_id:company,
      approval_id:submitted.approval_id, beneficiary_user_id:employee, external_reference:`INEPAD-${report}`,
      amount:approvedAmount, competence:undefined, due:undefined, days:7, matches_approval:true });
    await as(null,"service_role");
    assert.equal(await val("select count(*)::int from comprova.conta_azul_payable_outbox"),1);
    await assert.rejects(q("update comprova.conta_azul_payable_outbox set amount=99"),/permission denied/);
    const first = (await q("select * from comprova.claim_approval_emails(5)")).rows;
    assert.equal(first.length,1);
    assert.equal((await q("select * from comprova.claim_approval_emails(5)")).rows.length,0);
    const job = first[0];
    assert.equal(await val("select comprova.finish_approval_email($1,$2,false,true,null,'provider_unavailable')",job.id,job.lease_token),true);
    assert.equal(await val("select comprova.finish_approval_email($1,$2,true,false,'fake',null)",job.id,job.lease_token),false);
    await db.exec("reset role");
    assert.equal(await val("select status from comprova.approval_email_outbox"),"retry");
    await q("update comprova.approval_email_outbox set available_at=now()-interval '1 minute'");
    await as(null,"service_role");
    const second = (await q("select * from comprova.claim_approval_emails(5)")).rows[0];
    assert.equal(second.id,job.id);
    assert.notEqual(second.lease_token,job.lease_token);
    assert.equal(await val("select comprova.finish_approval_email($1,$2,true,false,'mock-provider-id',null)",second.id,second.lease_token),true);
    assert.equal((await q("select * from comprova.claim_approval_emails(5)")).rows.length,0);
    await db.exec("reset role");
    // Simulate an ambiguous crash after provider acceptance: no retry beyond key TTL.
    await q("update comprova.approval_email_outbox set status='processing',first_attempt_at=now()-interval '24 hours',locked_until=now()-interval '1 minute'");
    await as(null,"service_role");
    assert.equal((await q("select * from comprova.claim_approval_emails(5)")).rows.length,0);
    await db.exec("reset role");
    assert.equal(await val("select status from comprova.approval_email_outbox"),"failed");
    assert.equal(await val("select last_error_code from comprova.approval_email_outbox"),"reconciliation_required");
    await as(employee);
    const rejectedReport = await createReport();
    await manual(rejectedReport);
    const rejectedFlow = await val("select comprova.submit_report($1)",rejectedReport);
    const nonReimbursableReport = await createReport("BRL",availableProject,corporate);
    await manual(nonReimbursableReport);
    const corporateFlow = await val("select comprova.submit_report($1)",nonReimbursableReport);
    await as(reviewer);
    assert.equal((await val("select comprova.decide_report($1,'reject','Teste de rejeição',1,1)",rejectedFlow.approval_id)).status,"rejected");
    assert.equal((await val("select comprova.decide_report($1,'approve','',1,1)",corporateFlow.approval_id)).status,"submitted");
    await as(admin);
    assert.equal((await val("select comprova.decide_report($1,'approve','',1,2)",corporateFlow.approval_id)).status,"approved");
    await db.exec("reset role");
    assert.equal(await val("select count(*)::int from comprova.conta_azul_payable_outbox"),1);
    assert.equal(await val("select count(*)::int from auth.users"),4);
    assert.equal(await val("select count(*)::int from storage.objects where bucket_id='untouched' and name='sentinel.txt'"),1);

    // Activate only the new schema definitions in disposable PostgreSQL. The
    // older reports remain untouched, including those with no ERP cost center.
    for (const file of ["20261216160058_comprova_conta_azul_read_only_pilot.sql","20261222165207_comprova_conta_azul_mappings.sql",
      "20261229195130_comprova_conta_azul_payable_dispatch_guard.sql","20261230142505_comprova_conta_azul_report_routing.sql",
      "20261230203608_comprova_required_reimbursement_approvers.sql"]) await migration(file);
    const newEmail = "new-member@example.test";
    const foreignApprover = await val("select id from comprova.company_members where company_id=$1",foreignCompany);
    await as(employee);
    await assert.rejects(val("select comprova.invite_company_member($1,$2,'employee',$3::uuid[])",company,newEmail,[approver]),/administradores/);
    await as(admin);
    await assert.rejects(val("select comprova.invite_company_member_internal($1,$2,'employee')",company,newEmail),/permission denied/);
    await assert.rejects(val("select comprova.invite_company_member($1,$2,'employee')",company,newEmail),/pelo menos um/);
    await assert.rejects(val("select comprova.invite_company_member($1,$2,'employee',$3::uuid[])",company,newEmail,[foreignApprover]),/aprovadores ativos/);
    await assert.rejects(val("select comprova.invite_company_member($1,$2,'employee',$3::uuid[])",company,newEmail,[member]),/aprovadores ativos/);
    assert.equal(await val("select count(*)::int from comprova.company_members where email=$1",newEmail),0);
    const newMember = await val("select comprova.invite_company_member($1,$2,'employee',$3::uuid[])",company,newEmail,[approver,ownerMember]);
    await assert.rejects(q("select comprova.set_member_approvers($1,$2,'{}')",company,newMember),/pelo menos um/);
    await assert.rejects(q("select comprova.set_member_approvers($1,$2,$3::uuid[])",company,ownerMember,[ownerMember]),/vínculos/);
    const pendingMember = await val("select comprova.invite_company_member($1,'pending@example.test','approver',$2::uuid[])",company,[ownerMember]);
    await assert.rejects(q("select comprova.set_member_approvers($1,$2,$3::uuid[])",company,newMember,[pendingMember]),/já acessaram/);
    assert.deepEqual((await q("select approver_member_id from comprova.member_approvers where requester_member_id=$1 order by position",newMember))
      .rows.map(x=>x.approver_member_id),[approver,ownerMember]);
    const csv = JSON.stringify([{email:"csv-new@example.test",full_name:"Pessoa de Teste",role:"employee"},
      {email:"owner@example.test",full_name:"Solicitante de Teste",role:"employee"}]);
    assert.equal((await val("select comprova.import_company_members($1,$2,false)",company,csv)).newMembers,1);
    await assert.rejects(val("select comprova.import_company_members($1,$2,true)",company,csv),/pelo menos um/);
    assert.equal(await val("select count(*)::int from comprova.company_members where email='csv-new@example.test'"),0);
    assert.equal((await val("select comprova.import_company_members($1,$2,true,false,$3::uuid[])",company,csv,[ownerMember])).newMembers,1);
    assert.equal(await val(`select a.approver_member_id from comprova.member_approvers a join comprova.company_members m
      on m.id=a.requester_member_id and m.company_id=a.company_id where m.email='csv-new@example.test'`),ownerMember);
    assert.deepEqual((await q("select approver_member_id from comprova.member_approvers where requester_member_id=$1 order by position",member))
      .rows.map(x=>x.approver_member_id),[approver,ownerMember],"import does not alter existing assignments");
    await assert.rejects(q("select comprova.set_member_approvers($1,$2,$3::uuid[],'{}')",company,ownerMember,[approver]),/último aprovador/);
    await db.exec("reset role");
    const centers = ["00000000-0000-4000-8000-000000000092","00000000-0000-4000-8000-000000000093"];
    await q(`insert into comprova.conta_azul_company_connections(company_id,status,external_company_id,
      access_token_ciphertext,refresh_token_ciphertext,token_expires_at,catalog,catalog_at)
      values($1,'connected','123','fake','fake',now()+interval '1 hour',$2,now())`,company,
      {projects:centers.map(id=>({id,nome:"Centro QA"}))});
    await as(employee);
    const routed = await createReport();
    await manual(routed);
    await assert.rejects(val("select comprova.submit_report($1)",routed),/centro de custo ativo/);
    const saveRouting = (projects) => val("select comprova.save_report_draft($1,$2,'QA routing','',null,null,'',$3,$4::jsonb)",
      routed,company,payment,JSON.stringify(projects));
    await assert.rejects(saveRouting([{projectId:project,percentage:100,costCenterId:admin}]),/centros de custo ativos/);
    await saveRouting([{projectId:project,percentage:50,costCenterId:centers[0]},
      {projectId:availableProject,percentage:50,costCenterId:centers[1]}]);
    assert.deepEqual((await q("select conta_azul_cost_center_id from comprova.report_projects where report_id=$1 order by position",routed))
      .rows.map(row=>row.conta_azul_cost_center_id),centers);
    await db.exec("reset role");
    await q("update comprova.conta_azul_company_connections set status='reconnect_required' where company_id=$1",company);
    await as(employee);
    await assert.rejects(val("select comprova.submit_report($1)",routed),/conexão da Conta Azul precisa ser refeita/);
    await db.exec("reset role");
    await q("update comprova.conta_azul_company_connections set status='connected' where company_id=$1",company);
    await as(employee);
    const routing = await val("select comprova.submit_report($1)",routed);
    assert.equal(routing.status,"submitted");
    await as(admin);
    // Changes apply to new reports only, not the current approval.
    await q("select comprova.set_member_approvers($1,$2,$3::uuid[])",company,member,[ownerMember]);
    await as(reviewer);
    assert.equal((await val("select comprova.decide_report($1,'approve','',1,1)",routing.approval_id)).status,"submitted");
    await db.exec("reset role");
    assert.equal(await val("select count(*)::int from comprova.conta_azul_payable_outbox where report_id=$1",routed),0);
    await q("insert into comprova.conta_azul_company_mappings(company_id,external_company_id,financial_account_id) values($1,'123',$2)",company,centers[0]);
    await as(admin);
    assert.equal((await val("select comprova.decide_report($1,'approve','',1,2)",routing.approval_id)).status,"approved");
    await as(null,"service_role");
    const targetedJob = async (target, cutoff = "2000-01-01T00:00:00Z") =>
      (await q("select report_id,(due_date-(approved_at at time zone 'America/Sao_Paulo')::date) as days from comprova.conta_azul_payable_work($1,$2,'123',1,$3)",company,cutoff,target)).rows;
    assert.deepEqual(await targetedJob(routed),[{report_id:routed,days:7}]);
    assert.deepEqual(await targetedJob(report),[]);
    assert.deepEqual(await targetedJob(routed,"2999-01-01T00:00:00Z"),[]);

    await db.exec("reset role");
    await migration("20261231180954_comprova_onboarding_approval_and_projects.sql");
    await as(employee);
    await assert.rejects(q("select comprova.set_member_project_access($1,$2,'{}',true)",company,member),/Somente administradores/);
    await assert.rejects(q("select comprova.provision_reimbursement_member($1,'restricted@example.test','admin',$2,true)",company,[ownerMember]),/Somente administradores/);
    assert.ok((await q("select id from comprova.list_report_projects($1)",company)).rows.some(p=>p.id===availableProject),
      "existing collaborators retain the active catalog until restricted");
    assert.deepEqual((await q("select id from comprova.list_report_projects($1)",foreignCompany)).rows,[]);
    await as(admin);
    await q("select comprova.set_member_project_access($1,$2,$3,true)",company,member,[project]);
    await assert.rejects(q("select comprova.set_member_project_access($1,$2,$3,false)",company,member,[foreignProject]),/projetos/);
    const external = await val("select comprova.provision_reimbursement_member($1,'restricted@example.test','employee',$2,true)",company,[ownerMember]);
    assert.equal(await val("select projects_restricted from comprova.company_members where id=$1",external),true);
    await assert.rejects(q("select comprova.set_member_approvers($1,$2,$3::uuid[])",company,ownerMember,[approver]),/outro Administrador/);
    await assert.rejects(q("select comprova.provision_reimbursement_member($1,'new-admin@example.test','admin',$2,true)",company,[approver]),/outro Administrador/);
    assert.equal(await val("select count(*)::int from comprova.company_members where email='new-admin@example.test'"),0);
    const peerAdmin = await val("select comprova.provision_reimbursement_member($1,'outsider@example.test','admin',$2,true)",company,[ownerMember]);
    await as(outsider);
    await q("select comprova.claim_company_invitations()");
    assert.ok((await q("select id from comprova.list_report_projects($1)",company)).rows.some(p=>p.id===availableProject),
      "administrators may use all active projects");
    await as(employee);
    assert.deepEqual((await q("select id from comprova.list_report_projects($1)",company)).rows,[{id:project}]);
    await assert.rejects(createReport("BRL",availableProject),/projeto ativo|projeto disponível/);
    assert.ok(await createReport("BRL",project));
    await as(admin);
    await q("select comprova.set_member_approvers($1,$2,$3::uuid[])",company,ownerMember,[peerAdmin]);
    const adminReport = await val("insert into comprova.reports(owner_id,company_id,name,currency,project_id,payment_method_id) values($1,$2,'Admin QA','BRL',$3,$4) returning id",admin,company,project,corporate);
    await manual(adminReport);
    const adminFlow = await val("select comprova.submit_report($1)",adminReport);
    await q("select comprova.update_company_member_assignment($1,$2,'approver',null,null)",company,peerAdmin);
    await as(outsider);
    await assert.rejects(q("select comprova.decide_report($1,'approve','',1,1)",adminFlow.approval_id),/Somente outro Administrador/);
    await as(admin);
    await q("select comprova.update_company_member_assignment($1,$2,'admin',null,null)",company,peerAdmin);
    await as(outsider);
    assert.equal((await val("select comprova.decide_report($1,'approve','',1,1)",adminFlow.approval_id)).status,"approved");
  } finally { await db.close(); }
});

test("Brazilian amount inputs reject letters or extra decimals and settle to grouped centavos", () => {
  for (const value of ["423423fdf","-1,20","1,234","12.34","1e3","9999999999,99"]) assert.equal(isBrlInputDraft(value), false);
  for (const value of ["", "1234", "1234,", "1234,5", "1.234,56"]) assert.equal(isBrlInputDraft(value), true);
  assert.equal(settleBrlInput("1234,5"), "1.234,50");
  assert.equal(settleBrlInput("0"), "0,00");
  assert.equal(formatBrlInput(1234.56), "1.234,56");
  assert.equal(parsePositiveBrl("1.234,56"), 1234.56);
});

test("Google requests preserve order and strictly validate stops and coordinates", () => {
  const origin = { address: "Origem QA" }, destination = { placeId: "ChIJ-QA" };
  const stops = [{ latitude: 0, longitude: 0 }, { address: "Parada QA" }];
  assert.deepEqual(parseRouteWaypoints({ origin, destination, intermediates: stops }), {
    origin, destination, intermediates: [{ location: { latLng: stops[0] } }, stops[1]],
  });
  assert.deepEqual(parseRouteWaypoints({ origin, destination })?.intermediates, []);
  assert.equal(parseRouteWaypoints({ origin, destination, intermediates: [null] }), null);
  assert.equal(parseRouteWaypoints({ origin, destination, intermediates: Array(MAX_MILEAGE_STOPS + 1).fill(origin) }), null);
  assert.equal(toGoogleWaypoint({ latitude: null, longitude: "" }), null);
  assert.equal(toGoogleWaypoint({ latitude: 91, longitude: 1 }), null);
});

test("Geoapify encodes Brazil search and the ordered itinerary, accepts only bounded map tiles, and returns meters plus usable geometry", () => {
  const points = [{ latitude: -21.17, longitude: -47.8 }, { latitude: -21.18, longitude: -47.81 }, { latitude: -21.19, longitude: -47.82 }];
  assert.deepEqual(parsePilotPoints(points), points);
  assert.equal(parsePilotPoints([points[0], { latitude: 45, longitude: -47.81 }]), null);
  assert.equal(parsePilotPoints(Array(13).fill(points[0])), null);
  assert.equal(geoapifyRouteUrl(points, "fake").searchParams.get("waypoints"), "-21.17,-47.8|-21.18,-47.81|-21.19,-47.82");
  assert.equal(geoapifySearchUrl("Praça QA", "fake").searchParams.get("filter"), "countrycode:br");
  assert.equal(geoapifyTileUrl(new URLSearchParams("z=11&x=2048&y=300"),"fake"), null);
  assert.equal(geoapifyTileUrl(new URLSearchParams("z=11&x=500&y=300"),"fake")?.hostname, "maps.geoapify.com");
  assert.deepEqual(parseSuggestionResults({results:[{formatted:"Origem QA",lat:-21.17,lon:-47.8}]}),[{label:"Origem QA",coordinates:points[0]}]);
  assert.deepEqual(parseGeoapifyRoute({features:[{properties:{distance:12550},
    geometry:{type:"MultiLineString", coordinates:[[[-47.8,-21.17],[-47.81,-21.18]],[[-47.81,-21.18],[-47.82,-21.19]]]}}]}),
    {distanceMeters:12550,distanceKm:12.55,segments:[[[-21.17,-47.8],[-21.18,-47.81]],[[-21.18,-47.81],[-21.19,-47.82]]]});
});

const mockJob = { id:"00000000-0000-4000-8000-000000000099",lease_token:"lease",attempts:1,recipient:"owner@example.test",payload:{reportName:'<img src=x onerror="alert(1)">&',reportCode:"RMB-TEST",totalAmount:35,currency:"BRL",approvedAt:"2026-11-17T12:00:00Z"} };

test("mail configuration fails closed, authorization is required, and HTML is escaped", () => {
  assert.equal(createEmailProvider({}),null);
  assert.equal(createEmailProvider({COMPROVA_EMAIL_PROVIDER:"resend",RESEND_API_KEY:"mock",COMPROVA_EMAIL_FROM:"bad\r\n@example.test"}),null);
  assert.equal(authorizedEmailDispatcher(null,"a".repeat(32)),false);
  assert.equal(authorizedEmailDispatcher(`Bearer ${"a".repeat(32)}`,"a".repeat(32)),true);
  assert.equal(authorizedEmailDispatcher(`Bearer ${"b".repeat(32)}`,"a".repeat(32)),false);
  assert.equal(authorizedEmailDispatcher("Bearer short","short"),false);
  const message = approvalEmailMessage(mockJob);
  assert.ok(message.html.includes("&lt;img"));
  assert.ok(!message.html.includes("<img"));
  assert.ok(message.text.includes("A aprovação não confirma pagamento"));
  assert.equal(approvalEmailMessage({...mockJob,recipient:"attacker@example.test\nBcc: bad@example.test"}),null);
});

test("mail worker retries with the same idempotency key, never exposes provider responses", async () => {
  const requests = [];
  let sequence = 0;
  const provider = createEmailProvider({COMPROVA_EMAIL_PROVIDER:"resend",RESEND_API_KEY:"mock-secret",COMPROVA_EMAIL_FROM:"QA <mail@example.test>"},async (url,options) => {
    requests.push({url,options});
    return ++sequence === 1 ? new Response("sensitive-provider-error",{status:503}) : Response.json({id:"mock-message"});
  });
  const finishes=[];
  const store={claim:async()=>[mockJob],finish:async(job,result)=>{finishes.push(result);return true;}};
  assert.equal((await dispatchApprovalEmailBatch(store,provider)).retry,1);
  assert.equal((await dispatchApprovalEmailBatch(store,provider)).sent,1);
  assert.equal(requests[0].options.headers["Idempotency-Key"],requests[1].options.headers["Idempotency-Key"]);
  assert.equal(JSON.parse(requests[0].options.body).to[0],"owner@example.test");
  assert.deepEqual(finishes[0],{success:false,retryable:true,code:"provider_unavailable"});
  const unconfirmed = await dispatchApprovalEmailBatch({...store,finish:async()=>false},provider);
  assert.equal(unconfirmed.sent,0);
  assert.equal(unconfirmed.unconfirmed,1);
});

test("automatic approval dispatch requires explicit opt-in and leaves the queue untouched when disabled", async () => {
  let claimed=0;
  const store={claim:async()=>{claimed++;return [mockJob];},finish:async()=>true};
  const config={COMPROVA_EMAIL_PROVIDER:"resend",RESEND_API_KEY:"mock-secret",COMPROVA_EMAIL_FROM:"mail@example.test"};
  assert.deepEqual(await dispatchConfiguredApprovalEmails(config,()=>store),{enabled:false});
  assert.deepEqual(await dispatchConfiguredApprovalEmails({COMPROVA_EMAIL_SEND_ENABLED:"true"},()=>store),{enabled:false});
  assert.equal(claimed,0);
  const result=await dispatchConfiguredApprovalEmails({...config,COMPROVA_EMAIL_SEND_ENABLED:"true"},()=>store,1,async()=>Response.json({id:"mock-approved"}));
  assert.equal(claimed,1);
  assert.equal(result.sent,1);
});

test("provider idempotency conflicts retry only concurrent requests with the same immutable key", async () => {
  const config = { COMPROVA_EMAIL_PROVIDER:"resend", RESEND_API_KEY:"mock-secret", COMPROVA_EMAIL_FROM:"mail@example.test" };
  for (const [name, retryable] of [["concurrent_idempotent_requests",true],["invalid_idempotent_request",false],["unknown_conflict",false]]) {
    const provider = createEmailProvider(config, async () => Response.json({name,message:"sensitive body must stay private"},{status:409}));
    assert.deepEqual(await provider.send(approvalEmailMessage(mockJob),"fixed-test-key"), {
      success:false, retryable, code:retryable ? "provider_unavailable" : "provider_rejected",
    });
  }
});

test("strict numeric cents, required description/BRL, report dates and project splits", () => {
  for (const amount of [0,-1,0.001,NaN,Infinity,1000000000]) assert.equal(parsePositiveBrl(amount),null);
  assert.equal(parsePositiveBrl("1.234,56"),1234.56);
  assert.equal(hasExpenseFields({amount:"1.234",description:"ok",currency:"BRL"}),false);
  assert.equal(hasExpenseFields({amount:"12.34",description:"ok",currency:"BRL"}),true);
  assert.equal(hasExpenseFields({amount:1,description:" ",currency:"BRL"}),false);
  assert.equal(isReportDate("2026-02-30"),false);
  assert.equal(isReportDate("2026-11-17"),true);
  const three = equalProjectAllocations([
    "10000000-0000-4000-8000-000000000001",
    "10000000-0000-4000-8000-000000000002",
    "10000000-0000-4000-8000-000000000003",
  ]);
  assert.deepEqual(three.map((item) => item.percentage),["33,33","33,33","33,34"]);
  assert.equal(normalizeProjectAllocations(three)?.reduce((sum,item)=>sum+item.percentage,0),100);
  assert.equal(normalizeProjectAllocations([{projectId:three[0].projectId,percentage:"50,00"},{projectId:three[1].projectId,percentage:"40,00"}]),null);
});
