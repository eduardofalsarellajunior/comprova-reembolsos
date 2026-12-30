import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// Node's direct TypeScript runner needs the extension Next resolves itself.
registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier === "./conta-azul-payable-draft" && context.parentURL?.endsWith("/conta-azul-reimbursement.ts")
    ? specifier + ".ts" : specifier, context);
} });
const { contaAzulAutoSendGate, planContaAzulReimbursement, processApprovedReimbursement,
  verifyReimbursementInContaAzul } = await import("../lib/conta-azul-reimbursement.ts");
const { classifyContaAzulSupplier, missingSupplierNotice } = await import("../lib/conta-azul-supplier.ts");

const id = n => "00000000-0000-4000-8000-" + String(n).padStart(12,"0");
const now = new Date("2027-01-02T12:00:00Z");
const companyId = id(10);
const work = {
  report_id:id(1), approval_id:id(2), approved_at:"2026-12-29T23:55:00-03:00",
  due_date:"2027-01-05", report_code:"INP-777", report_name:"Visita", requester_id:id(3),
  amount_cents:1607, external_reference:"INEPAD-" + id(1), reserved_competence:null,
  projects:[{id:id(4),name:"Projeto A",basisPoints:5000,costCenterId:id(13)},{id:id(5),name:"Projeto B",basisPoints:5000,costCenterId:id(14)}],
};
const catalog = {
  financialAccounts:[{id:id(6),nome:"Itaú - conta corrente"},{id:id(12),nome:"Outra conta"}],
  categories:[{id:id(7),nome:"Reembolso de projetos"}],
  suppliers:[],
  projects:[{id:id(13),nome:"Centro A"},{id:id(14),nome:"Centro B"}],
};
const mappings = { financial_account_id:id(6) };
const draft = planContaAzulReimbursement(work,catalog,mappings,id(8),now);

test("reembolso usa solicitante e Itaú, categoria fixa e rateio exato, sem baixa", () => {
  assert.equal(draft.id_fornecedor,id(8));
  assert.equal(draft.conta_financeira,id(6));
  assert.equal(draft.descricao,"INP-777/Visita/Centro A, Centro B/");
  assert.equal(draft.data_competencia,"2027-01-01");
  assert.equal(draft.condicao_pagamento.parcelas[0].data_vencimento,"2027-01-05");
  assert.equal(draft.condicao_pagamento.parcelas.length,1);
  assert.deepEqual(draft.rateio,[{id_categoria:id(7),valor:16.07,rateio_centro_custo:[
    {id_centro_custo:id(13),valor:8.04},{id_centro_custo:id(14),valor:8.03},
  ]}]);
  assert.doesNotMatch(JSON.stringify(draft), /baixa|agendado|valor_pago|metodo_pagamento/);
  const sameCenter = {...work, projects:[work.projects[0],{...work.projects[1],costCenterId:id(13)}]};
  assert.deepEqual(planContaAzulReimbursement(sameCenter,catalog,mappings,id(8),now).rateio[0].rateio_centro_custo,
    [{id_centro_custo:id(13),valor:16.07}]);
});

test("sem fornecedor confirmado, conta fixa ou centro preenchido no relatório não monta lançamento", () => {
  assert.throws(() => planContaAzulReimbursement(work,catalog,mappings,"",now),/solicitante/);
  assert.throws(() => planContaAzulReimbursement(work,catalog,{financial_account_id:id(12)},id(8),now),/Conta padrão/);
  assert.throws(() => planContaAzulReimbursement({...work,projects:[{...work.projects[0],costCenterId:null}, work.projects[1]]},
    catalog,mappings,id(8),now),/centro de custo/);
});

test("consulta do solicitante distingue falta real de fornecedor, homônimo, cadastro inativo e resultado incerto", () => {
  const email="owner@example.test";
  const row={id:id(8),email:"Owner@Example.Test",ativo:true};
  const result=(items,totalItems=items.length)=>classifyContaAzulSupplier({items,totalItems},email);
  assert.deepEqual(result([]),{kind:"missing"});
  assert.deepEqual(result(null,0),{kind:"missing"});
  assert.equal(result(null,1).kind,"unconfirmed");
  assert.equal(classifyContaAzulSupplier({totalItems:0},email).kind,"unconfirmed");
  assert.deepEqual(result([row]),{kind:"found",id:id(8)});
  for (const items of [[row,{...row,id:id(9)}],[{...row,email:"outro@example.test"}],[{...row,ativo:false}]]) {
    assert.equal(result(items).kind,"unconfirmed");
  }
  assert.equal(result([],1).kind,"unconfirmed");
  assert.equal(missingSupplierNotice("finance@example.test",work.report_code).to,"finance@example.test");
  assert.equal(missingSupplierNotice("bad@example.test,injected@example.test",work.report_code),null);
  assert.doesNotMatch(JSON.stringify(missingSupplierNotice("finance@example.test",work.report_code)),/cpf|pix|owner@/i);
});

test("configuração não liga envio sem ativação, ambiente, empresa e corte válidos", () => {
  const origin="https://comprova-reembolsos.vercel.app";
  const active={CONTA_AZUL_AUTO_SEND_ENABLED:"true",VERCEL_ENV:"production",CONTA_AZUL_AUTO_SEND_COMPANY_ID:companyId,
    CONTA_AZUL_AUTO_SEND_AFTER:"2026-12-20T00:00:00Z",CONTA_AZUL_REDIRECT_URI:origin+"/api/integrations/conta-azul/callback"};
  for(const change of [{CONTA_AZUL_AUTO_SEND_ENABLED:"false"},{VERCEL_ENV:"preview"},
    {CONTA_AZUL_AUTO_SEND_COMPANY_ID:""},{CONTA_AZUL_AUTO_SEND_AFTER:""}]) {
    assert.equal(contaAzulAutoSendGate({...active,...change},origin,+now),null);
  }
  assert.equal(contaAzulAutoSendGate(active,"https://fixture.invalid",+now),null);
  assert.deepEqual(contaAzulAutoSendGate(active,origin,+now),{companyId,after:"2026-12-20T00:00:00Z"});
});

const open={id:id(25),referencia_externa:work.external_reference,data_vencimento:work.due_date,
  data_competencia:"2027-01-01",status_traduzido:"EM_ABERTO",status:"PENDING",pago:0,total:16.07,nao_pago:16.07};
test("consulta distingue ausência, conta única em aberto e resultados incertos", async () => {
  const lookup = (itens, total=itens.length) => verifyReimbursementInContaAzul(async query => {
    assert.equal(query.get("descricao"),work.report_code);
    assert.equal(query.has("status"),false);
    return {itens,itens_totais:total};
  },work,"2027-01-01");
  assert.equal(await lookup([]),"absent");
  assert.equal(await lookup([open]),"confirmed");
  assert.equal(await lookup([open,{...open,id:id(26)}]),"uncertain");
  assert.equal(await lookup([{...open,pago:0.01}]),"uncertain");
  assert.equal(await lookup([],3),"uncertain");
});

test("dois processadores e falha após o POST geram apenas uma tentativa; recuperação é consulta", async () => {
  let claimed=false, sends=0, remote=false, visible=false;
  const io = {
    lookup:async () => remote && visible ? "confirmed" : "absent",
    reserve:async () => {if(claimed) return false; claimed=true; return true;},
    create:async () => {sends++;remote=true;throw Error("resposta caiu");},
    record:async () => {},
  };
  const results=await Promise.all([processApprovedReimbursement(work,draft,io),processApprovedReimbursement(work,draft,io)]);
  assert.deepEqual(results.sort(),["needs_reconciliation","not_reserved"]);
  visible=true;
  assert.equal(await processApprovedReimbursement({...work,reserved_competence:"2027-01-01"},null,io),"confirmed");
  assert.equal(sends,1);
});
