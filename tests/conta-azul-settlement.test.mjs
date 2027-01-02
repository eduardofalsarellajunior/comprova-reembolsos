import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { proveContaAzulSettlement } from "../lib/conta-azul-settlement.ts";
import { reportStatusLabels, reportStatusLabel } from "../lib/report-status.ts";

const report = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const installment = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const event = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const work = { report_id: report, external_reference: "INEPAD-" + report, report_code: "QA-A1",
  due_date: "2027-01-08", competence: "2027-01-01", amount_cents: 1606, erp_installment_id: installment };
const paid = { id: installment, evento: { id: event, tipo: "DESPESA", data_competencia: work.competence },
  data_vencimento: work.due_date, status: "QUITADO", valor_pago: 16.06, nao_pago: 0,
  valor_total_liquido: 16.06, perda: null, baixa_agendada: false };
const asRead = (detail = paid, all = [detail], items = []) => ({
  search: async () => ({ itens_totais: items.length, itens: items }),
  installment: async (id) => { assert.equal(id, installment); return detail; },
  eventInstallments: async (id) => { assert.equal(id, event); return all; },
});

test("somente os quatro status são exibidos; devolvido fica em aberto", () => {
  assert.deepEqual(Object.values(reportStatusLabels), ["Em aberto", "Pendente de Aprovação", "Aprovado", "Pago"]);
  assert.equal(reportStatusLabel("rejected"), "Em aberto");
  assert.equal(reportStatusLabel("in_review"), "Pendente de Aprovação");
  assert.equal(reportStatusLabel("cancelled"), null);
});

test("confirma apenas o título de despesa vinculado, pago integralmente e com saldo zero", async () => {
  const read = asRead();
  read.search = () => { throw new Error("Não se busca por nome quando há vínculo."); };
  assert.deepEqual(await proveContaAzulSettlement(work, read),
    { installmentId: installment, eventId: event, totalCents: 1606, paidCents: 1606, balanceCents: 0 });
});

test("parcial, saldo, agendamento, cancelamento, perda, falta de valores e divergência não confirmam", async () => {
  const states = [{ status: "PENDENTE" }, { status: "RECEBIDO_PARCIAL", valor_pago: 6.06, nao_pago: 10 },
    { status: "CANCELADO" }, { valor_pago: 16.05 }, { nao_pago: 0.01 }, { baixa_agendada: true },
    { perda: { valor: 16.06 } }, { valor_total_liquido: undefined }, { valor_total_liquido: 17.06 },
    { evento: { ...paid.evento, tipo: "RECEITA" } }, { data_vencimento: "2027-01-09" }];
  for (const v of states) assert.equal(await proveContaAzulSettlement(work, asRead({ ...paid, ...v })), null, JSON.stringify(v));
  assert.equal(await proveContaAzulSettlement(work, asRead(paid, [{ ...paid, nao_pago: 1 }])), null);
  assert.equal(await proveContaAzulSettlement(work, asRead(paid, [paid, { ...paid, status: "PENDENTE" }])), null);
  assert.equal(await proveContaAzulSettlement(work, asRead(null)), null);
});

test("título legado exige referência explícita e não pode ser ambíguo", async () => {
  const legacy = { ...work, erp_installment_id: null };
  const summary = { id: installment, descricao: "QA-A1/Relatório fictício/", data_competencia: work.competence,
    data_vencimento: work.due_date, total: 16.06 };
  assert.equal(await proveContaAzulSettlement(legacy, asRead(paid, [paid], [summary])), null);
  const explicit = { ...paid, evento: { ...paid.evento, codigo_referencia: work.external_reference } };
  assert.ok(await proveContaAzulSettlement(legacy, asRead(explicit, [explicit], [summary])));
  assert.ok(await proveContaAzulSettlement(legacy, asRead(paid, [paid], [{ ...summary, referencia_externa: work.external_reference }])));
  assert.equal(await proveContaAzulSettlement(legacy, asRead(explicit, [explicit], [summary, { ...summary, id: event }])), null);
  const unavailable = asRead();
  unavailable.installment = () => { throw new Error("ERP indisponível"); };
  await assert.rejects(proveContaAzulSettlement(work, unavailable), /indisponível/);
});

test("o agendamento não chama envio; endpoint antigo recusa marcação", async () => {
  const source = (path) => readFile(new URL(path, import.meta.url), "utf8");
  const [worker, schedule, manual, connector] = await Promise.all([
    source("../lib/conta-azul-settlement-worker.ts"), source("../vercel.json"),
    source("../app/api/reports/[id]/paid/route.ts"), source("../app/api/internal/conta-azul-pagamentos/route.ts"),
  ]);
  assert.match(worker, /method: "GET"/);
  assert.doesNotMatch(worker, /reimbursement-worker|createOpenTitle|method: "POST"/);
  assert.match(manual, /status: 410/);
  assert.doesNotMatch(manual, /mark_report_paid/);
  assert.match(connector, /VERCEL_ENV !== "production"/);
  assert.deepEqual(JSON.parse(schedule).crons, [{ path: "/api/internal/conta-azul-pagamentos", schedule: "0 10 * * *" }]);
});
