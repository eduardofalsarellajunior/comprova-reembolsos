import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import test from "node:test";
const { PGlite } = await import(process.env.COMPROVA_PGLITE_MODULE || "@electric-sql/pglite");
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [company,report,approval,owner,approver,payment,project] = Array.from({length:7}, (_,i)=>id(i+1));
const load = (name) => readFile(new URL("../supabase/migrations/"+name,import.meta.url),"utf8");
const [bank, supplier, cost, category] = [8,9,10,11].map(id);

async function seed(db) {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create schema comprova; grant usage on schema comprova to service_role, authenticated;
      create function auth.uid() returns uuid language sql as 'select ''${approver}''::uuid';
      create table comprova.companies(id uuid primary key);
      create table comprova.company_members(id uuid primary key,company_id uuid,user_id uuid,email text,active boolean,role text,unique(company_id,id));
      create table comprova.company_member_profiles(company_id uuid,member_id uuid,full_name text);
      create table comprova.payment_methods(id uuid primary key,company_id uuid,reimbursable boolean);
      create table comprova.projects(id uuid primary key,company_id uuid,name text,active boolean);
      create table comprova.reports(id uuid primary key,company_id uuid,owner_id uuid,currency text,
        payment_method_id uuid,status text,approved_at timestamptz,total_amount numeric,report_code text,name text,
        created_at timestamptz not null default now());
      create table comprova.report_projects(report_id uuid, project_id uuid, allocation_percentage numeric, position smallint);
      create table comprova.approval_instances(id uuid primary key, report_id uuid,status text,decided_by uuid,attempt int,current_step int);
      create table comprova.approval_decisions(instance_id uuid,attempt int,step_order int,approver_user_id uuid,decision text);
      create table comprova.conta_azul_company_connections(company_id uuid, status text, external_company_id text,catalog_at timestamptz,catalog jsonb);
      create table comprova.conta_azul_company_mappings(company_id uuid,external_company_id text,
        financial_account_id text,suppliers jsonb,projects jsonb,updated_at timestamptz);
      grant select on comprova.conta_azul_company_mappings,comprova.conta_azul_company_connections,comprova.company_members,comprova.company_member_profiles to service_role;
      insert into comprova.companies values ('${company}');
      insert into comprova.company_members values ('${id(13)}','${company}','${owner}','owner@example.test',true,'employee'),
        ('${id(15)}','${company}','${id(16)}','controller@example.test',true,'admin'),
        ('${id(17)}','${company}','${approver}','other@example.test',true,'admin');
      insert into comprova.company_member_profiles values ('${company}','${id(13)}','Solicitante QA');
      insert into comprova.payment_methods values ('${payment}','${company}',true);
      insert into comprova.projects values ('${project}','${company}','Projeto QA',true);
      insert into comprova.reports(id,company_id,owner_id,currency,payment_method_id,status,approved_at,total_amount,report_code,name) values
        ('${report}','${company}','${owner}','BRL','${payment}','submitted',null,16.07,'INP-7','QA');
      insert into comprova.report_projects values ('${report}','${project}',100,0);
      insert into comprova.approval_instances values ('${approval}','${report}','pending','${approver}',1,2);
      insert into comprova.approval_decisions values ('${approval}',1,2,'${approver}','approve');
      insert into comprova.conta_azul_company_connections values ('${company}','connected','123',date_trunc('second',now()),'{"projects":[{"id":"${cost}"}]}');
      insert into comprova.conta_azul_company_mappings values ('${company}','123','${bank}',
        '{}','{}',date_trunc('second',now()));
    `);
    await db.exec(await load("20261217005054_comprova_conta_azul_approval_outbox.sql"));
    await db.exec(await load("20261229195130_comprova_conta_azul_payable_dispatch_guard.sql"));
    await db.exec(await load("20261230142505_comprova_conta_azul_report_routing.sql"));
    await db.exec(await load("20261231001141_comprova_conta_azul_production_cutoff.sql"));
    await db.query("insert into comprova.conta_azul_automation_activation(company_id,starts_at) values ($1,now()-interval '2 hours')",[company]);
    await db.query("update comprova.report_projects set conta_azul_cost_center_id=$1,conta_azul_erp_company='123'",[cost]);
}

const approve = db => db.exec("update comprova.approval_instances set status='approved'; update comprova.reports set status='approved', approved_at=date_trunc('second',now());");

test("a ativação só enfileira relatórios criados e aprovados depois do corte, sem retroagir", async () => {
  for (const scenario of ["absent","old_report","old_approval","new_report"]) {
    const db = new PGlite();
    try {
      await seed(db);
      if (scenario === "absent") await db.exec("delete from comprova.conta_azul_automation_activation");
      if (scenario === "old_report") await db.exec("update comprova.reports set created_at=now()-interval '1 day'");
      if (scenario === "old_approval") {
        await db.exec("update comprova.approval_instances set status='approved'; update comprova.reports set status='approved',approved_at=now()-interval '1 day'");
      } else await approve(db);
      const { rows } = await db.query("select count(*)::int as count from comprova.conta_azul_payable_outbox");
      assert.equal(rows[0].count,scenario === "new_report" ? 1 : 0,scenario);
    } finally { await db.close(); }
  }
});

test("final approval creates one eligible item; private durable attempt cannot be reused or deleted", async () => {
  const db = new PGlite();
  const value = async (sql,params=[]) => Object.values((await db.query(sql,params)).rows[0])[0];
  try {
    await seed(db);
    await assert.rejects(db.exec("update comprova.reports set status='approved', approved_at=date_trunc('second',now())"),
      /sem aprovação final/);
    assert.equal(await value("select count(*)::int from comprova.conta_azul_payable_outbox"),0);
    await approve(db);
    await db.exec("set role authenticated");
    await assert.rejects(db.query("select * from comprova.conta_azul_payable_attempts"), /permission denied/);
    await db.exec("reset role; set role service_role");
    const jobs=await db.query("select * from comprova.conta_azul_payable_work($1,now()-interval '1 day','123',1)",[company]);
    assert.equal(jobs.rows.length,1);
    assert.equal(jobs.rows[0].requester_id,owner);
    assert.equal(Number(jobs.rows[0].amount_cents),1607);
    assert.equal(jobs.rows[0].projects[0].costCenterId,cost);
    const oldJobs=await db.query("select * from comprova.conta_azul_payable_work($1,$2::timestamptz+interval '1 millisecond','123',1)",
      [company,jobs.rows[0].approved_at]);
    assert.equal(oldJobs.rows.length,0, "a aprovação anterior ao corte nunca entra no processamento");
    const reserve=`select comprova.reserve_conta_azul_payable($1,$2,'123',$3,$4,now()-interval '1 day',
      date_trunc('month',now() at time zone 'America/Sao_Paulo')::date,date_trunc('second',now()),date_trunc('second',now()))`;
    // Allow independent statement times but pin the exact source revisions.
    const ct=await value("select catalog_at from comprova.conta_azul_company_connections");
    const sql=reserve.replace("date_trunc('second',now()),date_trunc('second',now())","$5,$5");
    const args=[report,company,approval,jobs.rows[0].approved_at,ct];
    assert.equal(await value(sql.replace("now()-interval '1 day'","$4::timestamptz+interval '1 millisecond'"),args),false,
      "a reserva também recusa a aprovação anterior ao corte");
    assert.equal(await value(sql,args),true);
    assert.equal(await value(sql,args),false);
    assert.equal(await value("select count(*)::int from comprova.conta_azul_payable_attempts"),1);
    await assert.rejects(db.query("delete from comprova.conta_azul_payable_attempts"), /permission denied/);
    assert.equal((await db.query("select * from comprova.conta_azul_payable_work($1,now()-interval '1 day','123',1)",[company])).rows.length,0);
  } finally { await db.close(); }
});

test("internal route uses the real SQL queue and one simulated ERP write; an interrupted response only gets reconciled", async (t) => {
  const db = new PGlite();
  const origin = "https://comprova-reembolsos.vercel.app";
  const erp = "123", cnpj = "11222333000144";
  const clock = new Intl.DateTimeFormat("sv-SE", { year:"numeric", month:"2-digit", timeZone:"America/Sao_Paulo" });
  const month = () => clock.format(new Date()) + "-01";
  const secret = "fixture-only-server-secret-000000000000";
  const cfg = {
    CONTA_AZUL_AUTO_SEND_ENABLED:"false", CONTA_AZUL_AUTO_SEND_COMPANY_ID:company,
    CONTA_AZUL_AUTO_SEND_AFTER:new Date(Date.now()-60_000).toISOString(),
    CONTA_AZUL_SYNC_CRON_SECRET:secret, CONTA_AZUL_REDIRECT_URI:origin+"/api/integrations/conta-azul/callback", VERCEL_ENV:"production",
    CONTA_AZUL_CONTROLLER_MEMBER_ID:id(15), CONTA_AZUL_SUPPLIER_NOTICE_ENABLED:"true",
    COMPROVA_EMAIL_PROVIDER:"resend", COMPROVA_EMAIL_FROM:"test@example.test", RESEND_API_KEY:"fixture-mail-key",
  };
  const saved = Object.fromEntries(Object.keys(cfg).map(k=>[k,process.env[k]]));
  Object.assign(process.env,cfg);
  t.after(()=>{ for(const [k,v] of Object.entries(saved)) {
    if (v===undefined) delete process.env[k];
    else process.env[k]=v;
  }});
  const mocks = {
    // Thin service adapter: route and worker are the real modules. SQL and role
    // permissions execute against disposable Postgres; only transport is mocked.
    admin: {
      async rpc(name,arg) {
        if(name==="conta_azul_payable_work") {
          const rows=(await db.query("select to_jsonb(w) as item from comprova.conta_azul_payable_work($1,$2,$3,$4) w",
            [arg.p_company,arg.p_after,arg.p_erp,arg.p_limit])).rows;
          return {data:rows.map(x=>x.item),error:null};
        }
        if(name==="defer_conta_azul_supplier") {
          const {rows}=await db.query("select comprova.defer_conta_azul_supplier($1,$2,$3,$4,$5) as claimed",
            [arg.p_report,arg.p_company,arg.p_erp,arg.p_after,arg.p_notice]);
          return {data:rows[0].claimed,error:null};
        }
        if(name==="record_conta_azul_exact_supplier_issue") {
          const {rows}=await db.query("select comprova.record_conta_azul_exact_supplier_issue($1,$2,$3,$4,$5,$6) as saved",
            [arg.p_report,arg.p_company,arg.p_erp,arg.p_after,arg.p_issue,arg.p_name]);
          return {data:rows[0].saved,error:null};
        }
        assert.equal(name,"reserve_conta_azul_payable");
        const {rows}=await db.query("select comprova.reserve_conta_azul_payable($1,$2,$3,$4,$5,$6,$7,$8,$9) as reserved",
          [arg.p_report,arg.p_company,arg.p_erp,arg.p_approval,arg.p_approved_at,arg.p_after,arg.p_competence,arg.p_catalog_at,arg.p_mapped_at]);
        return {data:rows[0].reserved,error:null};
      },
      from(tableName) {
        let update, filters={};
        const chain={
          select(columns) {
            const expected={company_members:["email","id,email"],company_member_profiles:["full_name"],
              conta_azul_supplier_expectations:["supplier_id"],conta_azul_automation_activation:["starts_at"],
              conta_azul_company_mappings:["financial_account_id,updated_at"]};
            assert.ok(expected[tableName]?.includes(columns), `${tableName}: ${columns}`);
            return chain;
          },
          update(values){ update=values; return chain; },
          eq(k,v) {
            filters[k]=v;
            if (tableName==="conta_azul_supplier_checks" && k==="notice_state") {
              return db.query("update comprova.conta_azul_supplier_checks set notice_state=$1 where report_id=$2 and erp_company=$3 and notice_state=$4",
                [update.notice_state,filters.report_id,filters.erp_company,v]).then(()=>({error:null}));
            }
            return chain;
          },
          async maybeSingle() {
            if (tableName==="conta_azul_automation_activation") {
              const {rows}=await db.query("select starts_at from comprova.conta_azul_automation_activation where company_id=$1 and enabled=$2",
                [filters.company_id,filters.enabled]);
              return {data:rows[0]??null,error:null};
            }
            if (tableName==="company_members") {
              const {rows}=filters.id
                ? await db.query("select email from comprova.company_members where company_id=$1 and id=$2 and active and role=$3",
                    [filters.company_id,filters.id,filters.role])
                : await db.query("select id,email from comprova.company_members where company_id=$1 and user_id=$2 and active",
                    [filters.company_id,filters.user_id]);
              return {data:rows[0]??null,error:null};
            }
            if (tableName==="company_member_profiles" || tableName==="conta_azul_supplier_expectations") {
              const {rows}=tableName==="company_member_profiles"
                ? await db.query("select full_name from comprova.company_member_profiles where company_id=$1 and member_id=$2",[filters.company_id,filters.member_id])
                : await db.query("select supplier_id from comprova.conta_azul_supplier_expectations where company_id=$1 and member_id=$2 and erp_company=$3",
                    [filters.company_id,filters.member_id,filters.erp_company]);
              return {data:rows[0]??null,error:null};
            }
            assert.equal(tableName,"conta_azul_company_mappings");
            const {rows}=await db.query(`select to_jsonb(m) as row from comprova.conta_azul_company_mappings m
              where company_id=$1 and external_company_id=$2`,[filters.company_id,filters.external_company_id]);
            return {data:rows[0]?.row??null,error:null};
          },
          async neq(k,v) {
            assert.equal(tableName,"conta_azul_payable_attempts");
            assert.deepEqual([k,v],["state","confirmed"]);
            await db.query(`update comprova.conta_azul_payable_attempts set state=$1,checked_at=$2
              where report_id=$3 and company_id=$4 and erp_company=$5 and state<>'confirmed'`,
              [update.state,update.checked_at,filters.report_id,filters.company_id,filters.erp_company]);
            return {error:null};
          },
        };
        return chain;
      },
    },
    async claim(_admin,companyId) {
      assert.equal(companyId,company);
      const { rows }=await db.query("select to_jsonb(c) as row from comprova.conta_azul_company_connections c where company_id=$1",[company]);
      return {id:"fixture-lease",connection:{...rows[0].row,catalog:{
        financialAccounts:[{id:bank,nome:"Itaú - conta corrente"}],
        projects:[{id:cost,nome:"Centro QA"}], suppliers:[{id:supplier,nome:"Solicitante QA"}],
        categories:[{id:category,nome:"Reembolso de projetos"}],
      }}};
    },
  };
  globalThis.__inepadContaAzulQa = mocks;
  t.after(()=>{delete globalThis.__inepadContaAzulQa;});
  const moduleUrl = text => "data:text/javascript,"+encodeURIComponent(text);
  const aliases = {
    "@/lib/supabase/admin":moduleUrl("export const createAdminSupabase=()=>globalThis.__inepadContaAzulQa.admin"),
    "@/lib/conta-azul-server":moduleUrl(`export const claimCatalog=(...args)=>globalThis.__inepadContaAzulQa.claim(...args);
      export const expectedCnpj=async()=>"${cnpj}"; export const lockedAccessToken=async()=>"fixture-erp-token";
      export const saveWithLock=async(_a,_b,_c,d)=>{if(d.lock_id!==null) throw Error("unexpected lease write")};`),
  };
  const hook=registerHooks({resolve(specifier,ctx,next){
    if(Object.hasOwn(aliases,specifier)) return {url:aliases[specifier],shortCircuit:true};
    if(specifier.startsWith("@/lib/")) return next(new URL("../"+specifier.slice(2)+".ts",import.meta.url).href,ctx);
    if(specifier==="./conta-azul-payable-draft") return next(specifier+".ts",ctx);
    return next(specifier,ctx);
  }});
  t.after(()=>hook.deregister());
  const { POST }=await import("../app/api/internal/conta-azul-reembolsos/route.ts");
  const call = async (key=secret) => {
    const response=await POST(new Request(origin+"/api/internal/conta-azul-reembolsos",{
      method:"POST",headers:{authorization:"Bearer "+key},
    }));
    return [response.status,await response.json()];
  };
  let written=null, sendCalls=0, visible=false, expectedDue=null, wrongTenant=false, supplierMissing=false;
  const notices=new Set();
  t.mock.method(globalThis,"fetch",async (url,init)=>{
    const target=new URL(url);
    if(target.href==="https://api.resend.com/emails"){
      assert.equal(init.method,"POST");
      const mail=JSON.parse(init.body);
      assert.equal(mail.to.length,1);
      const recipient=mail.to[0];
      assert.ok(["controller@example.test","owner@example.test"].includes(recipient));
      assert.equal(notices.has(recipient),false,"não repete mensagens para o mesmo relatório");
      notices.add(recipient);
      assert.equal(init.headers["Idempotency-Key"],"inepad-conta-azul-supplier-exact/"+report+"/"+(recipient.startsWith("controller")?"controller":"requester"));
      assert.match(mail.text,/INP-7/);
      assert.match(mail.text,/Solicitante QA.*nome completo exato/);
      assert.doesNotMatch(mail.text,/owner@|cpf|pix/i);
      return Response.json({id:"mail-fixture"});
    }
    assert.equal(target.origin,"https://api-v2.contaazul.com");
    assert.equal(init.headers.Authorization,"Bearer fixture-erp-token");
    if(target.pathname==="/v1/pessoas/conta-conectada"){
      assert.equal(init.method,"GET");
      return Response.json({id_empresa:wrongTenant?"124":erp,documento:cnpj});
    }
    if(target.pathname==="/v1/pessoas"){
      assert.equal(init.method,"GET");
      assert.equal(target.searchParams.get("nomes"),"Solicitante QA");
      assert.equal(target.searchParams.has("emails"),false);
      assert.equal(target.searchParams.get("tipo_perfil"),"Fornecedor");
      return Response.json(supplierMissing ? {items:null,totalItems:0} :
        {items:[{id:supplier,nome:"Solicitante QA",email:"erp@example.test",ativo:true}],totalItems:1});
    }
    if(target.pathname==="/v1/financeiro/contas-a-pagar"){
      assert.equal(init.method,"POST");
      sendCalls++;
      assert.equal(sendCalls,1);
      const draft=JSON.parse(init.body);
      assert.equal(draft.id_fornecedor,supplier);
      assert.equal(draft.conta_financeira,bank);
      assert.equal(draft.data_competencia,month());
      assert.equal(draft.descricao,"INP-7/QA/Centro QA/");
      assert.equal(draft.rateio.length,1);
      assert.equal(draft.rateio[0].id_categoria,category);
      assert.equal(draft.condicao_pagamento.parcelas.length,1);
      assert.equal(draft.condicao_pagamento.parcelas[0].data_vencimento,expectedDue);
      assert.doesNotMatch(init.body,/baixa|valor_pago|agendado|metodo_pagamento/);
      written={id:id(21),referencia_externa:draft.referencia_externa,data_vencimento:expectedDue,
        data_competencia:draft.data_competencia,status_traduzido:"EM_ABERTO",status:"PENDING",
        pago:0,total:draft.valor,nao_pago:draft.valor};
      throw new Error("Simulação de conexão perdida após o ERP receber");
    }
    assert.equal(target.pathname,"/v1/financeiro/eventos-financeiros/contas-a-pagar/buscar");
    assert.equal(init.method,"GET");
    assert.equal(target.searchParams.get("descricao"),"INP-7");
    const itens=written&&visible?[written]:[];
    return Response.json({itens,itens_totais:itens.length});
  });
  try {
    await seed(db);
    await db.exec(await load("20270102180550_comprova_conta_azul_exact_supplier.sql"));
    await db.query("insert into comprova.conta_azul_supplier_expectations(company_id,member_id,erp_company,supplier_id) values($1,$2,$3,$4)",[company,id(13),erp,supplier]);
    assert.deepEqual(await call(),[503,{outcome:"disabled"}]);
    assert.equal((await call("incorrect"))[0],401);
    process.env.CONTA_AZUL_AUTO_SEND_ENABLED="true";
    await db.exec("set role service_role");
    assert.deepEqual(await call(),[200,{outcome:"no_eligible_report"}]);
    await db.exec("reset role");
    await approve(db);
    expectedDue=(await db.query("select due_date::text as due from comprova.conta_azul_payable_outbox")).rows[0].due;
    await db.exec("set role service_role");
    wrongTenant=true;
    assert.deepEqual(await call(),[200,{outcome:"company_not_confirmed"}]);
    wrongTenant=false;
    supplierMissing=true;
    assert.deepEqual(await call(),[200,{outcome:"supplier_notice_sent"}]);
    assert.equal(sendCalls,0);
    const alerts = (user) => db.query("select issue,searched_name from comprova.list_conta_azul_exact_supplier_alerts($1,$2,$3,$4)",
      [company,user,id(15),report]);
    assert.deepEqual((await alerts(owner)).rows,[{issue:"missing",searched_name:"Solicitante QA"}]);
    assert.deepEqual((await alerts(id(16))).rows,(await alerts(owner)).rows);
    assert.deepEqual((await alerts(approver)).rows,[],"outro administrador não recebe o aviso");
    assert.deepEqual(await call(),[200,{outcome:"no_eligible_report"}]);
    await db.exec("update comprova.conta_azul_supplier_checks set retry_at=now()-interval '1 hour'");
    assert.deepEqual(await call(),[200,{outcome:"supplier_missing"}]);
    assert.equal(notices.size,2);
    assert.equal(sendCalls,0);
    await db.exec("update comprova.conta_azul_supplier_checks set retry_at=now()-interval '1 hour'");
    supplierMissing=false;
    assert.deepEqual(await call(),[200,{outcome:"needs_reconciliation"}]);
    assert.equal(sendCalls,1);
    assert.deepEqual(await call(),[200,{outcome:"no_eligible_report"}]);
    assert.equal((await db.query("select state from comprova.conta_azul_payable_attempts")).rows[0].state,"needs_reconciliation");
    await db.exec("reset role; update comprova.conta_azul_payable_attempts set reserved_at=now()-interval '6 minutes',checked_at=null; set role service_role");
    visible=true;
    assert.deepEqual(await call(),[200,{outcome:"confirmed"}]);
    assert.deepEqual(await call(),[200,{outcome:"no_eligible_report"}]);
    assert.equal(sendCalls,1);
    assert.equal((await db.query("select state from comprova.conta_azul_payable_attempts")).rows[0].state,"confirmed");
    assert.equal((await db.query("select status from comprova.reports where id=$1",[report])).rows[0].status,"approved");
  } finally { await db.close(); }
});
