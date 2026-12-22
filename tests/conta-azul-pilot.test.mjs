import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
import { buildContaAzulAuthorizationUrl, catalogPage, contaAzulConfigured, contaAzulRead, hasCompleteContaAzulCatalog,
  exchangeContaAzulCode, inDashboardSyncWindow, refreshContaAzulToken, retryAfterSeconds, validateContaAzulCompany } from "../lib/conta-azul.ts";
import { allocateContaAzulCents, contaAzulApprovalDates, prepareContaAzulPayableDraft } from "../lib/conta-azul-payable-draft.ts";

test("OAuth uses exact callback and scopes, rotates to the returned token, and never forwards provider secrets in errors", async (t) => {
  const uri = "https://qa.example.invalid/api/integrations/conta-azul/callback";
  const configuration = {
    CONTA_AZUL_CLIENT_ID: "fixture-client", CONTA_AZUL_CLIENT_SECRET: "fixture-secret",
    CONTA_AZUL_REDIRECT_URI: uri, INTEGRATION_ENCRYPTION_KEY: Buffer.alloc(32).toString("base64"),
    SUPABASE_SERVICE_ROLE_KEY: "fixture-role",
  };
  const previous = Object.fromEntries(Object.keys(configuration).map((name) => [name, process.env[name]]));
  for (const [name, value] of Object.entries(configuration)) process.env[name] = value;
  t.after(() => { for (const [name, value] of Object.entries(previous)) {
    if (value === undefined) delete process.env[name]; else process.env[name] = value;
  } });
  assert.equal(contaAzulConfigured(), true);
  const authorize = new URL(buildContaAzulAuthorizationUrl("fixture-state"));
  const params = new URLSearchParams(authorize.hash.split("?")[1]);
  assert.equal(authorize.origin, "https://login.contaazul.com");
  assert.equal(params.get("redirect_uri"), uri);
  assert.equal(params.get("scope"), "openid profile aws.cognito.signin.user.admin");
  assert.equal(params.get("state"), "fixture-state");
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    calls.push({ url: url.href, init });
    if (url.pathname === "/oauth/token") {
      if (init.body.get("refresh_token") === "unsafe-provider-fixture") return Response.json({ message: "unsafe-provider-fixture" }, { status: 400 });
      return Response.json({ access_token: "fixture-access-next", refresh_token: "fixture-refresh-next", expires_in: 3600 });
    }
    return Response.json({ itens: [], itens_totais: 0 });
  });
  assert.equal((await exchangeContaAzulCode("fixture-code")).refresh_token, "fixture-refresh-next");
  assert.equal(calls[0].init.body.get("redirect_uri"), uri);
  assert.equal(calls[0].init.body.get("grant_type"), "authorization_code");
  assert.match(calls[0].init.headers.Authorization, /^Basic /);
  assert.equal((await refreshContaAzulToken("fixture-refresh-prev")).refresh_token, "fixture-refresh-next");
  assert.equal(calls[1].init.body.get("refresh_token"), "fixture-refresh-prev");
  await assert.rejects(refreshContaAzulToken("unsafe-provider-fixture"), (error) =>
    error.status === 400 && !error.message.includes("unsafe-provider-fixture"));
  await contaAzulRead("fixture-access", "/v1/financeiro/categorias", new URLSearchParams({ pagina: "1" }));
  assert.equal(calls.at(-1).init.method, "GET");
  assert.equal(calls.at(-1).url, "https://api-v2.contaazul.com/v1/financeiro/categorias?pagina=1");
  await contaAzulRead("fixture-access", "/v1/pessoas", new URLSearchParams({ tipo_perfil: "Fornecedor" }));
  assert.equal(calls.at(-1).init.method, "GET");
  assert.equal(calls.at(-1).url, "https://api-v2.contaazul.com/v1/pessoas?tipo_perfil=Fornecedor");
  await assert.rejects(contaAzulRead("fixture-access", "/v1/financeiro/contas-a-pagar"), /fora do modo leitura/);
  await assert.rejects(contaAzulRead("fixture-access", "//example.invalid/v1/financeiro/categorias"), /fora do modo leitura/);
  assert.equal(calls.length, 5);
});

test("verifies the connected company and strips extra financial fields from lists", () => {
  const a = { id_empresa: "101", documento: "00.000.001/0001-11", razao_social: "Empresa fictícia" };
  assert.deepEqual(validateContaAzulCompany(a, "00000001000111"), { id: "101", label: "Empresa fictícia" });
  assert.equal(validateContaAzulCompany(a, "00000001000211"), null);
  assert.equal(validateContaAzulCompany({ ...a, id_empresa: null }, a.documento), null);
  const categories = catalogPage({ itens_totais: 3, itens: [
    { id: "e1", nome: "Despesa", tipo: "DESPESA", entrada_dre: "DESPESAS_ADMINISTRATIVAS" },
    { id: "r1", nome: "Receita", tipo: "RECEITA", entrada_dre: "RECEITAS" },
    { id: "e2", nome: "Inativa", tipo: "DESPESA", ativo: false },
  ] }, "categories");
  assert.deepEqual(categories, { items: [{ id: "e1", nome: "Despesa", dre: true }], readCount: 3, total: 3 });
  const bank = catalogPage({ itens: [{ id: "c1", nome: "Conta QA", agencia: "teste-oculto", saldo: 10 }] }, "financialAccounts");
  assert.deepEqual(bank.items, [{ id: "c1", nome: "Conta QA" }]);
  assert.throws(() => catalogPage({ data: [] }, "categories"), /lista inválida/);
});

test("suppliers use the People API contract, omit private fields, and invalidate old cached catalogs", () => {
  assert.deepEqual(catalogPage({ items: [
    { id: "f1", nome: "Fornecedor QA", documento: "oculto", email: "oculto", telefone: "oculto", ativo: true },
    { id: "f2", nome: "Inativo", ativo: false },
  ], totalItems: 2 }, "suppliers"), { items: [{ id: "f1", nome: "Fornecedor QA" }], readCount: 2, total: 2 });
  const previous = { categories: [], projects: [], financialAccounts: [] };
  assert.equal(hasCompleteContaAzulCatalog(previous), false);
  assert.equal(hasCompleteContaAzulCatalog({ ...previous, suppliers: [] }), true);
});

test("protects the panel's Brasília window and handles Retry-After priority", () => {
  assert.equal(inDashboardSyncWindow(new Date("2026-12-16T08:59:59Z")), false);
  assert.equal(inDashboardSyncWindow(new Date("2026-12-16T09:00:00Z")), true);
  assert.equal(inDashboardSyncWindow(new Date("2026-12-16T09:14:59Z")), true);
  assert.equal(inDashboardSyncWindow(new Date("2026-12-16T09:15:00Z")), false);
  assert.equal(retryAfterSeconds("60"), 60);
  assert.equal(retryAfterSeconds("Wed, 16 Dec 2026 09:15:00 GMT", Date.parse("2026-12-16T09:14:30Z")), 30);
  assert.equal(retryAfterSeconds("bad"), 15);
});

test("production queue cannot write titles during the read-only pilot", async () => {
  const queue = await readFile(new URL("../app/api/integrations/conta-azul/queue/route.ts", import.meta.url), "utf8");
  assert.match(queue, /exportação e a baixa financeira estão desativadas/);
  assert.doesNotMatch(queue, /fetch\(|contas-a-pagar|\/v1\/financeiro\/baixas|createAdminSupabase/);
});

test("approval dates use Brasília, add seven calendar days, and roll over the year", () => {
  assert.deepEqual(contaAzulApprovalDates("2026-12-05T01:10:00Z"), { competence: "2026-12-04", dueDate: "2026-12-11" });
  assert.deepEqual(contaAzulApprovalDates("2026-12-29T23:55:00.123456-03:00"), { competence: "2026-12-29", dueDate: "2027-01-05" });
  assert.throws(() => contaAzulApprovalDates("2026-12-29T23:55:00"), /fuso/);
  assert.throws(() => contaAzulApprovalDates("2026-02-30T23:55:00Z"), /válidos/);
});

test("one open payable per final approval uses the reimbursed employee and reconciles categories and cents", () => {
  const uuid = (index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
  const projects = [{ costCenterId: uuid(1), basisPoints: 3334 }, { costCenterId: uuid(2), basisPoints: 3333 }, { costCenterId: uuid(3), basisPoints: 3333 }];
  assert.deepEqual(allocateContaAzulCents(5, projects).map((e) => e.valor), [0.02, 0.02, 0.01]);
  assert.deepEqual(allocateContaAzulCents(1, projects).map((e) => e.valor), [0.01]);
  assert.throws(() => allocateContaAzulCents(1, [{ ...projects[0], basisPoints: 9999 }]), /100%/);
  const sample = { reportId: uuid(4), reportCode: "QA-4", reportName: "Relatório Projeto QA", departmentName: "Operações QA",
    appOrigin: "https://example.invalid", reimbursedSupplierId: uuid(5),
    financialAccountId: uuid(6), approvedAt: "2026-12-16T18:30:00Z", paymentMethod: "PIX_PAGAMENTO_INSTANTANEO", approved: true, projects,
    expenses: [
      { id: uuid(7), date: "2026-12-08", categoryId: uuid(11), cents: 4001, reimbursable: true, expenseType: "Percurso" },
      { id: uuid(8), date: "2026-12-08", categoryId: uuid(12), cents: 3999, reimbursable: true },
      { id: uuid(9), date: "2026-12-10", categoryId: uuid(11), cents: 620, reimbursable: true },
      { id: uuid(10), date: "2026-12-10", categoryId: uuid(11), cents: 9900, reimbursable: false },
    ] };
  const first = prepareContaAzulPayableDraft(sample);
  assert.equal(first.data_competencia, "2026-12-16");
  assert.equal(first.valor, 86.2);
  assert.equal(first.id_fornecedor, sample.reimbursedSupplierId);
  assert.equal(first.rateio.length, 2);
  assert.ok(first.rateio.every((item) => item.rateio_centro_custo.reduce((sum, p) => sum + Math.round(p.valor * 100), 0) === Math.round(item.valor * 100)));
  assert.equal(first.condicao_pagamento.parcelas.length, 1);
  assert.equal(first.condicao_pagamento.parcelas[0].data_vencimento, "2026-12-23");
  assert.equal(first.condicao_pagamento.parcelas[0].detalhe_valor.valor_bruto, 86.2);
  assert.equal(first.condicao_pagamento.parcelas[0].data_pagamento, undefined);
  assert.equal(first.referencia_externa, `INEPAD-${sample.reportId}`);
  assert.equal(first.referencia_externa, prepareContaAzulPayableDraft({ ...sample, expenses: [...sample.expenses].reverse() }).referencia_externa);
  assert.match(first.descricao, /QA-4 \/ Relatório Projeto QA \/ Percurso \/ Operações QA \/ Reembolsável \/ INEPAD Reembolso/);
  assert.match(first.observacao, /example\.invalid\/relatorios\//);
  assert.throws(() => prepareContaAzulPayableDraft({ ...sample, approved: false }), /aprovado/);
  assert.throws(() => prepareContaAzulPayableDraft({ ...sample, expenses: [sample.expenses[0], sample.expenses[0]] }), /duplicidade/);
});
