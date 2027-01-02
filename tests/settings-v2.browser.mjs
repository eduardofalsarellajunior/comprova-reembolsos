// Local, synthetic browser integration test. This does NOT validate production,
// real Supabase/RLS, Microsoft 365, email delivery, or bank information.
// Build a disposable copy without .env, using NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:56443
// and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=offline-test-publishable, then run:
// QA_APP_ROOT=<absolute temporary build directory> node tests/settings-v2.browser.mjs
// Optional: QA_SUPABASE_PORT (must match the build), QA_CHROME_PATH.
// Chrome profile/screenshots stay under the OS temporary directory, never in Git.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { mkdtemp, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

assert.ok(process.env.QA_APP_ROOT && isAbsolute(process.env.QA_APP_ROOT), "QA_APP_ROOT deve ser um diretório absoluto de build descartável.");
const qaRoot = await realpath(resolve(process.env.QA_APP_ROOT));
const temporaryRoot = await realpath(tmpdir());
const temporaryRoots = [temporaryRoot];
// The Codex Windows sandbox redirects os.tmpdir; a parent QA build can live in
// the verified native Windows Temp instead. Neither path is ever deleted here.
if (process.platform === "win32") temporaryRoots.push(await realpath(join(homedir(), "AppData", "Local", "Temp")));
assert.ok(temporaryRoots.some((root) => { const scopedPath = relative(root, qaRoot); return scopedPath && !scopedPath.startsWith("..") && !isAbsolute(scopedPath); }), "Por segurança, QA_APP_ROOT deve estar dentro do Temp do sistema.");
assert.ok(!(await readdir(qaRoot)).some((name) => /^\.env(?:\..*)?$/.test(name) && name !== ".env.example"), "A cópia QA não deve conter arquivos .env.");
const mockPort = Number(process.env.QA_SUPABASE_PORT || 56443);
assert.ok(Number.isInteger(mockPort) && mockPort > 1024 && mockPort < 65536, "Porta local inválida.");
const artifacts = await mkdtemp(join(temporaryRoot, "inepad-settings-v2-browser-"));
const userId = "11111111-1111-4111-8111-111111111111";
const companyId = "22222222-2222-4222-8222-222222222222";
const employeeId = "33333333-3333-4333-8333-333333333333";
const approverId = "44444444-4444-4444-8444-444444444444";
const departmentId = "55555555-5555-4555-8555-555555555555";
const jobId = "66666666-6666-4666-8666-666666666666";
const alternateDepartmentId = "56565656-5656-4565-8565-565656565656";
const alternateJobId = "67676767-6767-4676-8676-676767676767";
const projectId = "77777777-7777-4777-8777-777777777777";
const inactiveProjectId = "88888888-8888-4888-8888-888888888888";
const categoryId = "99999999-9999-4999-8999-999999999999";
const expensePolicyId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const mileagePolicyId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const user = { id: userId, aud: "authenticated", role: "authenticated", email: "admin@example.test", user_metadata: { full_name: "Pessoa fictícia Admin" }, app_metadata: { provider: "email", providers: ["email"] }, identities: [{ provider: "email" }], created_at: "2026-01-01T12:00:00Z", email_confirmed_at: "2026-01-01T12:00:00Z" };
const company = { id: companyId, owner_id: userId, name: "Empresa fictícia QA", legal_name: "Empresa fictícia QA", tax_id: "", brand_color: "#0e5f9c", report_prefix: "QA", default_currency: "BRL", require_cost_center: false, require_receipt: false, allow_self_approval: false, default_approval_flow_id: null };
const baseMember = { company_id: companyId, active: true, department_id: departmentId, job_title_id: jobId };
const personal = (member_id, full_name) => ({ member_id, company_id: companyId, full_name, cpf: null, birth_date: "2000-01-01", phone: null, job_label: "Cargo fictício", bank: "Banco fictício QA", bank_branch: "AG-QA", bank_account: "CONTA-QA", pix_key: "pix@example.test" });
const rest = {
  companies: [company],
  company_members: [
    { ...baseMember, id: userId, user_id: userId, email: user.email, role: "admin" },
    { ...baseMember, id: employeeId, user_id: employeeId, email: "normal@example.test", role: "employee" },
    { ...baseMember, id: approverId, user_id: approverId, email: "intermediario@example.test", role: "approver" },
  ],
  company_member_profiles: [personal(userId, "Pessoa fictícia Admin"), personal(employeeId, "Pessoa fictícia Normal"), personal(approverId, "Pessoa fictícia Intermediária")],
  departments: [{ id: departmentId, company_id: companyId, name: "Departamento fictício" }, { id: alternateDepartmentId, company_id: companyId, name: "Departamento alternativo QA" }],
  job_titles: [{ id: jobId, company_id: companyId, department_id: departmentId, name: "Cargo fictício" }, { id: alternateJobId, company_id: companyId, department_id: alternateDepartmentId, name: "Cargo alternativo QA" }],
  projects: [{ id: projectId, company_id: companyId, name: "Projeto fictício ativo", code: "QA", description: "Somente teste", active: true }, { id: inactiveProjectId, company_id: companyId, name: "Projeto fictício inativo", code: "OLD", description: "Histórico sintético", active: false }],
  project_members: [{ company_id: companyId, project_id: projectId, member_id: employeeId }],
  member_approvers: [{ company_id: companyId, requester_member_id: employeeId, approver_member_id: approverId, position: 1 }],
  expense_categories: [{ id: categoryId, company_id: companyId, name: "Categoria fictícia", active: true }],
  payment_methods: [],
  expense_policy_configs: [{ id: expensePolicyId, company_id: companyId, name: "Política fictícia de despesas", is_default: true, past_days: 30, future_days: 0 }],
  expense_policy_limits: [{ company_id: companyId, policy_id: expensePolicyId, category_id: categoryId, max_amount: 50, amount_period: "expense", max_entries: 2, count_period: "day", allow_exceed: false }],
  expense_policy_members: [],
  policy_rules: [],
  mileage_policies: [{ id: mileagePolicyId, company_id: companyId, name: "Política Padrão da Empresa", is_default: true, rate_per_km: 1.5, active: true, allow_manual_rate: true, requires_manual_receipt: false, vehicle_rates: { car: 1.7 } }],
  mileage_policy_members: [], mileage_routes: [], reports: [], receipts: [], expenses: [], report_expenses: [],
  approval_flows: [], approval_instances: [], approval_steps: [], approval_decisions: [],
};
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const exp = Math.floor(Date.now() / 1000) + 3600;
const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: userId, exp, role: "authenticated", aud: "authenticated" })}.fixture`;
const auth = { access_token: token, refresh_token: "offline-fixture-refresh", expires_in: 3600, expires_at: exp, token_type: "bearer", user };
const routesSeen = new Set();
const accessRequests = [];
const rpcCalls = [];
const mapRequests = [];
let geoQuotaExhausted = false;
const testMapTile = await readFile(join(qaRoot, "public", "inepad-reembolso", "icon-192.png"));
const geoPoints = new Map([["Origem", [-21.17, -47.8]], ["Parada", [-21.18, -47.81]],
  ["Destino", [-21.19, -47.82]], ["Outra Parada", [-21.2, -47.83]]]);
const expenseWrites = [];
const removedReceiptPaths = [];
const insertedReportLinks = [];
let rejectReceiptLink = false;
const selfProfileWrites = [];
let failExpenseWrite = false;
let failSelfProfileWrite = false;
const personalFields = [
  ["full_name", "Nome completo"], ["cpf", "CPF"], ["birth_date", "Data de nascimento"],
  ["phone", "Telefone"], ["job_label", "Cargo informado"], ["bank", "Banco"],
  ["bank_branch", "Agência"], ["bank_account", "Conta"], ["pix_key", "Chave Pix"],
];
async function readJson(request) { const chunks = []; for await (const chunk of request) chunks.push(chunk); return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); }
function filteredRows(table, params) {
  return (rest[table] || []).filter((row) => [...params].every(([key, condition]) => {
    if (key === "select" && table === "expenses" && condition.includes("receipts!inner(")) return Boolean(row.receipts);
    if (["select", "order", "limit", "offset"].includes(key)) return true;
    if (key === "or") return condition.replace(/^\(|\)$/g, "").split(",").some((entry) => { const [field, op, value] = entry.split("."); return op === "eq" && String(row[field]) === value; });
    if (condition.startsWith("eq.")) return String(row[key]) === condition.slice(3);
    if (condition.startsWith("in.(")) return condition.slice(4, -1).split(",").includes(String(row[key]));
    return true;
  }));
}
function simulateRpc(name, args) {
  rpcCalls.push({ name, args });
  if (name === "save_report_draft") return args.p_report_id ?? crypto.randomUUID();
  if (name === "update_unlinked_expense") {
    const row = rest.expenses.find(({ id }) => id === args.p_expense_id);
    assert.ok(row && !rest.report_expenses.some((link) => link.expense_id === row.id));
    Object.assign(row, { supplier: args.p_supplier, expense_date: args.p_date, amount: args.p_amount, category: args.p_category, description: args.p_description, currency: "BRL" });
    return row.id;
  }
  if (name === "clear_unlinked_receipts" || name === "delete_unlinked_expenses") {
    const linked = rest.reports.flatMap((report) => report.report_expenses.map((link) => link.expense_id));
    const deleted = rest.expenses.filter((row) => args.p_expense_ids.includes(row.id) && !linked.includes(row.id));
    rest.expenses = rest.expenses.filter((row) => !deleted.includes(row));
    const unused = rest.receipts.filter((receipt) =>
      deleted.some((row) => row.receipt_id === receipt.id) && !rest.expenses.some((row) => row.receipt_id === receipt.id));
    rest.receipts = rest.receipts.filter((receipt) => !unused.includes(receipt));
    return { deleted_ids: deleted.map((row) => row.id), storage_paths: unused.map((receipt) => receipt.storage_path) };
  }
  if (name === "reserve_geoapify_pilot_usage") return args.p_units === 0 || !geoQuotaExhausted;
  if (name === "add_mileage_itinerary_expense") {
    const report = rest.reports.find((row) => row.id === args.p_report_id);
    assert.ok(report?.status === "draft");
    const id = crypto.randomUUID();
    rest.expenses.push({ id, user_id: userId, expense_date: args.p_date, supplier: "Percurso QA",
      amount: Math.round(args.p_distance_km * 150) / 100, currency: "BRL", category: "Categoria fictícia", description: "Percurso fictício",
      entry_source: "manual", expense_mileage_details: { origin: args.p_origin, destination: args.p_destination, intermediate_stops: args.p_intermediate_stops } });
    report.report_expenses.push({ expense_id: id, position: report.report_expenses.length });
    return id;
  }
  if (name === "is_company_admin") return rest.company_members[0].role === "admin";
  if (name === "update_my_company_member_profile") {
    assert.deepEqual(Object.keys(args).sort(), ["p_company_id", "p_department_id", "p_job_title_id", "p_profile"]);
    assert.equal(args.p_company_id, companyId);
    assert.deepEqual(Object.keys(args.p_profile).sort(), personalFields.map(([key]) => key).sort());
    // The actor comes from the authenticated fixture, never from a target/member
    // argument. SQL authorization and role escalation are tested separately.
    const member = rest.company_members.find((row) => row.company_id === args.p_company_id && row.user_id === userId && row.active);
    assert.ok(member, "O mock pessoal exige vínculo ativo do próprio ator.");
    assert.ok(!args.p_department_id || rest.departments.some((row) => row.company_id === companyId && row.id === args.p_department_id));
    assert.ok(!args.p_job_title_id || rest.job_titles.some((row) => row.company_id === companyId && row.id === args.p_job_title_id && row.department_id === args.p_department_id));
    Object.assign(member, { department_id: args.p_department_id, job_title_id: args.p_job_title_id });
    const profile = rest.company_member_profiles.find((row) => row.member_id === member.id && row.company_id === companyId);
    if (profile) Object.assign(profile, args.p_profile);
    else rest.company_member_profiles.push({ member_id: member.id, company_id: companyId, ...args.p_profile });
    return null;
  }
  if (name === "update_company_member_profile") {
    Object.assign(rest.company_members.find((row) => row.id === args.p_member_id), { role: args.p_role, department_id: args.p_department_id, job_title_id: args.p_job_title_id });
    Object.assign(rest.company_member_profiles.find((row) => row.member_id === args.p_member_id), args.p_profile);
  }
  if (name === "save_managed_project") {
    const id = args.p_project_id || "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
    const row = { id, company_id: companyId, name: args.p_name, code: args.p_code, description: args.p_description, active: args.p_active };
    const current = rest.projects.find((project) => project.id === id);
    if (current) Object.assign(current, row); else rest.projects.push(row);
    rest.project_members = [...rest.project_members.filter((link) => link.project_id !== id), ...args.p_member_ids.map((member_id) => ({ company_id: companyId, project_id: id, member_id }))];
    return id;
  }
  if (name === "delete_managed_project") {
    assert.equal(args.p_company_id, companyId);
    if (rest.reports.some((report) => report.project_id === args.p_project_id)) {
      throw new Error("Projeto com relatórios não pode ser excluído. Inative o projeto para preservar o histórico.");
    }
    assert.ok(rest.projects.some((project) => project.id === args.p_project_id), "O projeto excluído deve existir no mock.");
    rest.projects = rest.projects.filter((project) => project.id !== args.p_project_id);
    rest.project_members = rest.project_members.filter((link) => link.project_id !== args.p_project_id);
    return null;
  }
  // Persist the two administrative link editors independently of React state.
  // This is only the synthetic contract, not a replacement for SQL/RLS tests.
  if (name === "list_report_projects") {
    const member = rest.company_members.find((row) => row.company_id === args.p_company_id && row.user_id === user.id && row.active);
    return member ? rest.projects.filter((p) => p.company_id === args.p_company_id && p.active &&
      (member.role === "admin" || !member.projects_restricted || rest.project_members.some((link) => link.project_id === p.id && link.member_id === member.id))) : [];
  }
  if (name === "set_member_project_access") {
    const ids = [...new Set(args.p_project_ids || [])];
    assert.equal(args.p_company_id, companyId);
    assert.ok(rest.company_members.some((member) => member.id === args.p_member_id));
    assert.ok(ids.every((id) => rest.projects.some((project) => project.id === id && (project.active || rest.project_members.some((link) => link.project_id === id && link.member_id === args.p_member_id)))));
    rest.project_members = [
      ...rest.project_members.filter((link) => link.member_id !== args.p_member_id),
      ...ids.map((project_id) => ({ company_id: companyId, project_id, member_id: args.p_member_id })),
    ];
    const member = rest.company_members.find((row) => row.id === args.p_member_id);
    member.projects_restricted = args.p_restricted && member.role !== "admin";
    return null;
  }
  if (name === "set_member_approvers") {
    const member = rest.company_members.find((row) => row.id === args.p_member_id);
    const approvers = args.p_approver_ids || [];
    const requesters = args.p_requester_ids;
    const eligible = (row) => row?.active && ["admin", "approver"].includes(row.role);
    assert.equal(args.p_company_id, companyId);
    assert.ok(member);
    assert.equal(new Set(approvers).size, approvers.length);
    assert.ok(approvers.every((id) => id !== member.id && eligible(rest.company_members.find((row) => row.id === id))));
    if (requesters != null) {
      assert.ok(!requesters.length || eligible(member));
      assert.ok(requesters.every((id) => id !== member.id && rest.company_members.some((row) => row.id === id && row.active)));
    }
    let links = [
      ...rest.member_approvers.filter((link) => link.requester_member_id !== member.id),
      ...approvers.map((approver_member_id, index) => ({ company_id: companyId, requester_member_id: member.id, approver_member_id, position: index + 1 })),
    ];
    if (requesters != null) {
      links = links.filter((link) => link.approver_member_id !== member.id || requesters.includes(link.requester_member_id));
      for (const requester_member_id of new Set(requesters)) {
        if (links.some((link) => link.requester_member_id === requester_member_id && link.approver_member_id === member.id)) continue;
        const position = Math.max(0, ...links.filter((link) => link.requester_member_id === requester_member_id).map((link) => link.position)) + 1;
        links.push({ company_id: companyId, requester_member_id, approver_member_id: member.id, position });
      }
    }
    rest.member_approvers = links;
    return null;
  }
  if (name === "save_expense_policy_config") {
    Object.assign(rest.expense_policy_configs[0], { name: args.p_name, past_days: args.p_past_days, future_days: args.p_future_days });
    rest.expense_policy_limits = args.p_limits.map((row) => ({ ...row, company_id: companyId, policy_id: expensePolicyId }));
    return expensePolicyId;
  }
  if (name === "save_mileage_policy_config") {
    Object.assign(rest.mileage_policies[0], { name: args.p_name, rate_per_km: args.p_rate, vehicle_rates: args.p_vehicle_rates, allow_manual_rate: args.p_allow_manual, requires_manual_receipt: args.p_requires_receipt });
    return mileagePolicyId;
  }
  return null;
}
const mock = createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const pathname = url.pathname;
  routesSeen.add(`${req.method} ${pathname}`);
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-methods", "GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS");
  res.setHeader("access-control-allow-headers", req.headers["access-control-request-headers"] || "*");
  res.setHeader("access-control-expose-headers", "content-range");
  res.setHeader("content-type", "application/json");
  try {
    if (req.method === "OPTIONS") { res.writeHead(204).end(); return; }
    if (pathname === "/mock-geoapify/v1/geocode/autocomplete") {
      const query = url.searchParams.get("text");
      assert.equal(url.searchParams.get("filter"), "countrycode:br");
      const point = geoPoints.get(query);
      res.end(JSON.stringify({ results: point ? [{ formatted: query + " QA", lat: point[0], lon: point[1] }] : [] })); return;
    }
    if (pathname === "/mock-geoapify/v1/routing") {
      const points = url.searchParams.get("waypoints");
      assert.equal(url.searchParams.get("mode"), "drive");
      mapRequests.push(points);
      res.end(JSON.stringify({ features: [{ properties: { distance: 12550 }, geometry: {
        type: "LineString", coordinates: points.split("|").map((point) => point.split(",").map(Number).reverse()),
      } }] })); return;
    }
    if (pathname.startsWith("/mock-geoapify/v1/tile/osm-bright/")) {
      res.writeHead(200, { "content-type": "image/png" }).end(testMapTile); return;
    }
    if (pathname === "/auth/v1/token") {
      const body = await readJson(req);
      if (url.searchParams.get("grant_type") === "pkce") {
        assert.equal(body.auth_code, "offline-recovery-code");
        assert.ok(body.code_verifier);
      }
      res.end(JSON.stringify(auth)); return;
    }
    if (["/auth/v1/signup", "/auth/v1/recover", "/auth/v1/resend"].includes(pathname)) {
      const body = await readJson(req);
      accessRequests.push({ pathname, email: body.email, type: body.type, redirectTo: url.searchParams.get("redirect_to") });
      res.end(JSON.stringify(pathname.endsWith("/signup") ? { ...user, email: body.email, identities: [] } : {})); return;
    }
    if (pathname === "/auth/v1/logout") { res.writeHead(204).end(); return; }
    if (pathname === "/auth/v1/user") {
      if (req.method === "PUT") {
        const body = await readJson(req);
        assert.equal(body.password, "nova-senha-ficticia-123");
        accessRequests.push({ pathname, changed: true });
      }
      res.end(JSON.stringify(user)); return;
    }
    if (pathname.startsWith("/rest/v1/rpc/")) {
      const name = pathname.split("/").at(-1);
      const args = await readJson(req);
      if (name === "update_my_company_member_profile") {
        selfProfileWrites.push({ args, failed: failSelfProfileWrite });
        if (failSelfProfileWrite) {
          rpcCalls.push({ name, args });
          res.writeHead(403).end(JSON.stringify({ code: "42501", message: "Falha fictícia ao salvar meus dados." })); return;
        }
      }
      res.end(JSON.stringify(simulateRpc(name, args))); return;
    }
    if (pathname === "/storage/v1/object/comprova-documents" && req.method === "DELETE") {
      const { prefixes } = await readJson(req);
      removedReceiptPaths.push(...prefixes);
      res.end(JSON.stringify(prefixes.map((name) => ({ name })))); return;
    }
    if (pathname.startsWith("/storage/v1/object/") && pathname.includes("/comprova-documents/")) {
      if (req.method === "POST") { for await (const chunk of req) void chunk; res.end(JSON.stringify({ Key: pathname })); return; }
      if (req.method === "GET") { res.writeHead(200, { "content-type": "image/png" }).end(testMapTile); return; }
    }
    if (pathname === "/rest/v1/receipts" && ["POST", "PATCH"].includes(req.method)) {
      const body = await readJson(req);
      if (req.method === "POST") {
        const receipt = { id: crypto.randomUUID(), ...body };
        rest.receipts.push(receipt);
        res.end(JSON.stringify(receipt)); return;
      }
      for (const row of filteredRows("receipts", url.searchParams)) Object.assign(row, body);
      res.writeHead(204).end(); return;
    }
    if (pathname === "/rest/v1/expenses" && req.method === "POST") {
      const records = await readJson(req);
      const rows = records.map((record) => ({ id: crypto.randomUUID(), entry_source: "ocr", created_at: new Date().toISOString(),
        ...record, receipts: rest.receipts.find((receipt) => receipt.id === record.receipt_id) }));
      rest.expenses.push(...rows);
      res.end(JSON.stringify(rows)); return;
    }
    if (pathname === "/rest/v1/report_expenses" && req.method === "POST") {
      const links = await readJson(req);
      if (rejectReceiptLink) { res.writeHead(400).end(JSON.stringify({ code: "22023", message: "Regra fictícia." })); return; }
      for (const link of links) {
        const report = rest.reports.find((row) => row.id === link.report_id);
        const expense = rest.expenses.find((row) => row.id === link.expense_id);
        assert.ok(report?.status === "draft" && expense);
        assert.equal(expense.currency, "BRL");
        report.report_expenses.push(link);
        report.total_amount += expense.amount;
        rest.report_expenses.push(link);
        insertedReportLinks.push(link);
      }
      res.end(JSON.stringify(links)); return;
    }
    if (pathname === "/rest/v1/audit_events" && req.method === "POST") { await readJson(req); res.writeHead(204).end(); return; }
    if (pathname === "/rest/v1/expenses" && req.method === "PATCH") {
      const body = await readJson(req);
      expenseWrites.push({ body, failed: failExpenseWrite });
      if (failExpenseWrite) { res.writeHead(403).end(JSON.stringify({ code: "42501", message: "Falha fictícia de persistência." })); return; }
      const rows = filteredRows("expenses", url.searchParams);
      for (const row of rows) Object.assign(row, body);
      res.end(JSON.stringify(rows)); return;
    }
    if (pathname.startsWith("/rest/v1/") && ["GET", "HEAD"].includes(req.method)) {
      const rows = filteredRows(pathname.split("/").at(-1), url.searchParams);
      res.end(JSON.stringify(req.headers.accept?.includes("pgrst.object") ? rows[0] || null : rows)); return;
    }
    res.writeHead(404).end(JSON.stringify({ message: "Rota não simulada." }));
  } catch (error) { res.writeHead(500).end(JSON.stringify({ message: error instanceof Error ? error.message : "Falha no mock local." })); }
});
const bind = async (server, port) => { server.listen(port, "127.0.0.1"); await once(server, "listening"); };
const portReservation = createServer();
await bind(portReservation, 0);
const appPort = portReservation.address().port;
await new Promise((done) => portReservation.close(done));
await bind(mock, mockPort);
const origin = `http://127.0.0.1:${appPort}`;
// Stub the provider at the server, so the browser exercises the real Next API route.
const installProviderMock = (port) => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input, options) => {
    const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
    if (url.origin === "https://api.openai.com") {
      if (url.pathname !== "/v1/responses" || options?.headers?.Authorization !== "Bearer offline-receipt-fixture") {
        return Promise.resolve(new Response(null, { status: 403 }));
      }
      return Promise.resolve(Response.json({ output_text: JSON.stringify({ expenses: [{
        supplier: "Fornecedor OCR QA", date: "2026-11-17", amount: 1234.5, currency: "R$", category: "Transporte",
        description: "Comprovante OCR fictício", confidence: "alta", notes: "",
      }] }) }));
    }
    if (["api.geoapify.com", "maps.geoapify.com"].includes(url.hostname)) {
      if (url.searchParams.get("apiKey") !== "offline-geoapify-fixture") return Promise.resolve(new Response(null, { status: 403 }));
      url.searchParams.delete("apiKey");
      return originalFetch(`http://127.0.0.1:${port}/mock-geoapify${url.pathname}${url.search}`, options);
    }
    return originalFetch(input, options);
  };
};
const preload = Buffer.from(`(${installProviderMock.toString()})(${mockPort});`).toString("base64");
const next = spawn(process.execPath, ["--import", `data:text/javascript;base64,${preload}`, join(qaRoot, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(appPort)], {
  cwd: qaRoot, env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${mockPort}`, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "offline-test-publishable", GEOAPIFY_API_KEY: "offline-geoapify-fixture", GOOGLE_MAPS_ROUTES_API_KEY: "", OPENAI_API_KEY: "offline-receipt-fixture", VEXPENSES_API_TOKEN: "", CONTA_AZUL_CLIENT_ID: "", SUPABASE_SERVICE_ROLE_KEY: "offline-service-fixture", INTEGRATION_ENCRYPTION_KEY: "" },
  stdio: ["ignore", "pipe", "pipe"], windowsHide: true,
});
let appLog = "";
next.stdout.on("data", (data) => { appLog += data; });
next.stderr.on("data", (data) => { appLog += data; });
const chromium = spawn(process.env.QA_CHROME_PATH || "C:/Users/55169/AppData/Local/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-win64/chrome-headless-shell.exe", [
  "--headless", "--no-first-run", "--no-default-browser-check", "--disable-background-networking", "--disable-component-update", "--disable-gpu",
  "--remote-debugging-address=127.0.0.1", "--remote-debugging-port=0", `--user-data-dir=${join(artifacts, "chrome-profile")}`, "about:blank",
], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
let chromeLog = "";
chromium.stderr.on("data", (data) => { chromeLog += data; });
async function waitFor(check, label, timeout = 18000) {
  const until = Date.now() + timeout;
  do { const value = await check().catch(() => false); if (value) return value; await pause(120); } while (Date.now() < until);
  throw new Error(`Tempo esgotado: ${label}`);
}
let ws;
let inspectBrowser;
try {
  const chromePort = await waitFor(async () => chromeLog.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/)?.[1], "porta de depuração Chromium");
  const tabs = await (await fetch(`http://127.0.0.1:${chromePort}/json/list`)).json();
  ws = new WebSocket(tabs.find((tab) => tab.type === "page").webSocketDebuggerUrl);
  await once(ws, "open");
  const pending = new Map();
  const exceptions = [];
  const blockedRequests = [];
  let id = 0;
  const cmd = (method, params = {}) => new Promise((resolveCommand, reject) => { const key = ++id; pending.set(key, { resolveCommand, reject }); ws.send(JSON.stringify({ id: key, method, params })); });
  ws.addEventListener("message", ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Runtime.exceptionThrown") exceptions.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    if (message.method === "Fetch.requestPaused") {
      const { requestId, request } = message.params;
      const url = new URL(request.url);
      if (["http:", "https:"].includes(url.protocol) && !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)) {
        blockedRequests.push(url.origin); void cmd("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
      } else void cmd("Fetch.continueRequest", { requestId }).catch(() => {});
    }
    if (pending.has(message.id)) {
      const action = pending.get(message.id); pending.delete(message.id);
      if (message.error) action.reject(new Error(message.error.message));
      else action.resolveCommand(message.result);
    }
  });
  const evaluate = async (expression) => { const response = await cmd("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text); return response.result.value; };
  inspectBrowser = () => evaluate("({url:location.href,text:document.body.innerText.slice(0,900),email:document.querySelector('input[type=email]')?.value,submitDisabled:document.querySelector('form.authCard button.primary')?.disabled})");
  const present = (css) => evaluate(`Boolean(document.querySelector(${JSON.stringify(css)}))`);
  const click = (css) => evaluate(`document.querySelector(${JSON.stringify(css)}).click()`);
  const bodyIncludes = (value) => evaluate(`document.body.textContent.includes(${JSON.stringify(value)})`);
  const clickText = (selector, text) => evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(selector)})).find((node) => node.textContent.trim() === ${JSON.stringify(text)} && !node.disabled)?.click()`);
  const fill = (css, value) => evaluate(`(${((selector, content) => { const node = document.querySelector(selector); const prototype = node.tagName === "SELECT" ? HTMLSelectElement.prototype : node.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype, "value").set.call(node, content); node.dispatchEvent(new Event(node.tagName === "SELECT" ? "change" : "input", { bubbles: true })); }).toString()})(${JSON.stringify(css)},${JSON.stringify(value)})`);
  const fillLabel = (text, value, scope = "document") => evaluate(`(${((labelText, content, root) => { const label = Array.from(root.querySelectorAll("label")).find((node) => node.textContent.trim().startsWith(labelText)); const node = label.querySelector("input,select,textarea"); const prototype = node.tagName === "SELECT" ? HTMLSelectElement.prototype : node.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype, "value").set.call(node, content); node.dispatchEvent(new Event(node.tagName === "SELECT" ? "change" : "input", { bubbles: true })); }).toString()})(${JSON.stringify(text)},${JSON.stringify(value)},${scope})`);
  const assertTableScroll = async (label, column = 1) => {
    const slider = `input[aria-label="Rolagem horizontal: ${label}"]`;
    const region = `div[data-horizontal-viewport][aria-label="${label}"]`;
    await waitFor(() => present(slider), `controle horizontal de ${label}`);
    const sliderQuery = `document.querySelector(${JSON.stringify(slider)})`;
    const viewQuery = `document.querySelector(${JSON.stringify(region)})`;
    const initial = await evaluate(`({above: ${sliderQuery}.getBoundingClientRect().bottom <= ${viewQuery}.getBoundingClientRect().top,
      max: Number(${sliderQuery}.max)})`);
    assert.ok(initial.above && initial.max > 0, "A rolagem deve estar no topo e controlar um trecho real.");
    await fill(slider, String(initial.max));
    await waitFor(() => evaluate(`${viewQuery}.scrollLeft >= ${initial.max} - 1`), "controle superior move a tabela");
    const measure = await evaluate(`(${((view, n) => {
      const cell = view.querySelector(`tbody tr > :nth-child(${n})`);
      const rect = cell.getBoundingClientRect();
      const viewRect = view.getBoundingClientRect();
      const actions = [...cell.parentElement.lastElementChild.querySelectorAll("button")].map((button) => {
        const area = button.getBoundingClientRect();
        return { left: Math.round(area.left), right: Math.round(area.right) };
      });
      return { visible: rect.left >= view.getBoundingClientRect().left - 1 && rect.right < view.getBoundingClientRect().right,
        fixed: getComputedStyle(cell).position === "sticky",
        actionsVisible: actions.length > 0 && actions.every((area) => area.left >= rect.right - 1 && area.right <= viewRect.right + 2),
        geometry: { nameRight: Math.round(rect.right), viewport: [Math.round(viewRect.left), Math.round(viewRect.right)], actions } };
    }).toString()})(${viewQuery}, ${column})`);
    assert.ok(measure.visible && measure.fixed && measure.actionsVisible,
      `A identificação da linha continua visível ao rolar até as ações: ${JSON.stringify(measure)}`);
    await evaluate(`${viewQuery}.scrollLeft = 0`);
    await waitFor(() => evaluate(`Number(${sliderQuery}.value) === 0`), "a rolagem da tabela também atualiza o controle");
  };
  const assertActionBoxes = async (scope, names) => {
    await cmd("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
    const styles = await evaluate(`(${((selector, labels) => labels.map((name) => {
      const button = [...document.querySelectorAll(selector)].find((node) => node.textContent.trim() === name);
      const css = getComputedStyle(button);
      return { hover: button.matches(":hover"), border: parseFloat(css.borderTopWidth), color: css.color, background: css.backgroundColor };
    })).toString()})(${JSON.stringify(scope)},${JSON.stringify(names)})`);
    for (const item of styles) {
      assert.equal(item.hover, false);
      assert.ok(item.border >= 1 && /^rgb\(/.test(item.background) && item.color !== item.background, "Ação deve ter caixa e texto visíveis sem hover.");
    }
    assert.notEqual(styles[0].background, styles[1].background, "A ação principal tem destaque sobre a secundária.");
  };
  const navigate = async (section) => { await cmd("Page.navigate", { url: origin + (section ? `/configuracoes?secao=${section}` : "/configuracoes") }); await waitFor(() => present('nav[aria-label="Seções de configurações"]'), `seção ${section || "meus-dados"}`); };
  const screenshot = async (name) => { const frame = await cmd("Page.captureScreenshot", { format: "png" }); await writeFile(join(artifacts, name), Buffer.from(frame.data, "base64")); };
  const selfForm = () => evaluate(`(${((fields) => {
    const root = document.querySelector(".settingsAccount");
    if (!root) return null;
    const field = (text) => Array.from(root.querySelectorAll("label")).find((label) => label.textContent.trim().startsWith(text))?.querySelector("input,select,textarea");
    const fact = (text) => Array.from(root.querySelectorAll("dt")).find((node) => node.textContent === text)?.nextElementSibling?.textContent;
    return {
      profile: Object.fromEntries(fields.map(([key, label]) => [key, field(label)?.value])),
      department: field("Departamento")?.value, job: field("Cargo cadastrado")?.value,
      email: fact("E-mail de acesso"), role: fact("Tipo de usuário"),
      inputs: root.querySelectorAll("input").length, selects: root.querySelectorAll("select").length,
      editableIdentity: Array.from(root.querySelectorAll("label")).some((label) => /^(E-mail|Tipo de usuário)/.test(label.textContent.trim())) || Boolean(root.querySelector('input[type="email"]')),
    };
  }).toString()})(${JSON.stringify(personalFields)})`);
  const waitSelfProfile = (profile, label) => waitFor(async () => {
    const form = await selfForm();
    return form && personalFields.every(([key]) => form.profile[key] === (profile[key] || ""));
  }, label);
  const assertSelfSaveStyle = async (disabled) => {
    await cmd("Input.dispatchMouseEvent", { type: "mouseMoved", x: 1, y: 1 });
    const button = await evaluate(`(${(() => {
      const control = document.querySelector('.settingsAccount button[type="submit"]');
      const style = getComputedStyle(control);
      return { disabled: control.disabled, hovered: control.matches(":hover"),
        color: style.color, background: style.backgroundColor, opacity: Number(style.opacity) };
    }).toString()})()`);
    assert.equal(button.disabled, disabled);
    assert.equal(button.hovered, false, "O contraste precisa funcionar sem passar o mouse.");
    assert.equal(button.opacity, 1, "Não reduzir a legibilidade com opacidade.");
    assert.match(button.background, /^rgb\(/, "O botão deve ter um fundo sólido no estado normal.");
    const luminance = (color) => {
      const [r, g, b] = color.match(/\d+/g).slice(0, 3).map((channel) => {
        const v = Number(channel) / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const shades = [luminance(button.color), luminance(button.background)].sort((a, b) => b - a);
    assert.ok((shades[0] + 0.05) / (shades[1] + 0.05) >= 4.5, "Texto do botão deve estar legível sem hover.");
    return button.background;
  };
  const assertSelfIdentity = async (role) => {
    const form = await selfForm();
    assert.equal(form.email, user.email, "O e-mail de acesso deve continuar fixo.");
    assert.equal(form.role, role, "O tipo deve ser exibido sem permitir alteração pessoal.");
    assert.equal(form.editableIdentity, false, "Não deve haver controle de edição para e-mail ou tipo de usuário.");
    assert.equal(form.inputs, personalFields.length, "Os nove campos pessoais/bancários devem estar editáveis.");
    assert.equal(form.selects, 2, "Somente Departamento e Cargo cadastrado devem ter seletores.");
  };
  const exerciseSelfEdit = async ({ profile, department, job, role, label, failFirst = false }) => {
    const member = rest.company_members.find((row) => row.user_id === userId && row.company_id === companyId);
    const savedProfile = rest.company_member_profiles.find((row) => row.member_id === member.id);
    const beforeMember = structuredClone(member);
    const beforeProfile = structuredClone(savedProfile);
    const unrelated = () => ({
      members: rest.company_members.filter((row) => row.user_id !== userId),
      profiles: rest.company_member_profiles.filter((row) => row.member_id !== member.id),
      companies: rest.companies, projects: rest.project_members, approvals: rest.member_approvers,
    });
    const beforeUnrelated = structuredClone(unrelated());
    const adminWrites = rpcCalls.filter((call) => call.name === "update_company_member_profile").length;
    await assertSelfIdentity(role);
    const idleBackground = await assertSelfSaveStyle(true);
    for (const [key, fieldLabel] of personalFields) await fillLabel(fieldLabel, profile[key], "document.querySelector('.settingsAccount')");
    await fillLabel("Departamento", department, "document.querySelector('.settingsAccount')");
    await fillLabel("Cargo cadastrado", job, "document.querySelector('.settingsAccount')");
    assert.notEqual(await assertSelfSaveStyle(false), idleBackground, "Os estados disponível e desabilitado precisam ser visualmente distintos.");
    const writesBefore = selfProfileWrites.length;
    if (failFirst) {
      failSelfProfileWrite = true;
      await clickText(".settingsAccount button", "Salvar meus dados");
      await waitFor(() => bodyIncludes("Não foi possível salvar seus dados."), `erro 403 de ${label}`);
      assert.equal(selfProfileWrites.length, writesBefore + 1);
      assert.equal(selfProfileWrites.at(-1).failed, true);
      assert.ok(await evaluate("document.querySelector('.settingsAccount [role=alert]')?.textContent.includes('Não foi possível salvar seus dados.')"), "A falha pessoal deve ficar legível no formulário.");
      assert.deepEqual(member, beforeMember, "Falha não pode alterar o vínculo salvo.");
      assert.deepEqual(savedProfile, beforeProfile, "Falha não pode alterar os dados pessoais persistidos.");
      assert.deepEqual((await selfForm()).profile, profile, "O rascunho deve permanecer disponível para corrigir/repetir após falha.");
      failSelfProfileWrite = false;
    }
    await clickText(".settingsAccount button", "Salvar meus dados");
    await waitFor(() => bodyIncludes("Seus dados foram salvos e recarregados."), `gravação e recarga de ${label}`);
    assert.equal(selfProfileWrites.length, writesBefore + (failFirst ? 2 : 1));
    assert.equal(selfProfileWrites.at(-1).failed, false);
    assert.deepEqual(selfProfileWrites.at(-1).args, { p_company_id: companyId, p_department_id: department, p_job_title_id: job, p_profile: profile }, "A edição pessoal não pode escolher outro usuário nem enviar tipo/e-mail.");
    assert.deepEqual(Object.fromEntries(personalFields.map(([key]) => [key, savedProfile[key]])), profile);
    assert.equal(member.department_id, department); assert.equal(member.job_title_id, job);
    assert.equal(member.role, beforeMember.role); assert.equal(member.email, beforeMember.email);
    assert.deepEqual(unrelated(), beforeUnrelated, "Salvar Meus dados deve preservar todos os outros cadastros e vínculos.");
    assert.equal(rpcCalls.filter((call) => call.name === "update_company_member_profile").length, adminWrites, "Meus dados não deve usar o RPC administrativo para editar outros membros.");
    // A fresh document forces a GET of the saved fixture, not just React draft
    // state or the success message returned by the local RPC.
    await navigate("");
    await waitSelfProfile(profile, `${label} preservado após navegação completa`);
    assert.equal((await selfForm()).department, department); assert.equal((await selfForm()).job, job);
    await assertSelfIdentity(role);
  };
  await cmd("Runtime.enable"); await cmd("Page.enable");
  await cmd("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
  await cmd("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  await waitFor(async () => (await fetch(origin + "/login")).ok, "Next local pronto");
  const routeEndpoint = (body, authenticated = false) => fetch(origin + "/api/maps/route", {
    method: "POST", headers: { "Content-Type": "application/json", ...(authenticated ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  assert.equal((await routeEndpoint({})).status, 401, "API de rota real nega chamadas sem sessão.");
  const exampleRoute = { origin: { address: "Origem QA" }, destination: { address: "Destino QA" } };
  assert.equal((await routeEndpoint({ ...exampleRoute, intermediates: [null] }, true)).status, 400, "API de rota real rejeita parada inválida.");
  assert.equal((await routeEndpoint({ ...exampleRoute, intermediates: [{ address: "Parada QA" }] }, true)).status, 503, "API de rota real não tenta Google sem chave.");
  const geoEndpoint = (body, authenticated = false) => fetch(origin + "/api/maps/geoapify", {
    method: "POST", headers: { "Content-Type": "application/json", ...(authenticated ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  assert.equal((await geoEndpoint({ action: "status" })).status, 401);
  assert.deepEqual(await (await geoEndpoint({ action: "status" }, true)).json(), { configured: true });
  assert.equal((await geoEndpoint({ action: "search", query: "AB" }, true)).status, 400);
  assert.equal((await fetch(origin + "/api/maps/geoapify?z=18&x=300000&y=0", { headers: { Authorization: `Bearer ${token}` } })).status, 400);
  await cmd("Page.navigate", { url: origin + "/criar-conta" });
  await waitFor(() => present("#access-password-repeat"), "tela de cadastro sem Office 365");
  await waitFor(() => evaluate("Object.keys(document.querySelector('#access-email')).some((key) => key.startsWith('__reactProps$') && typeof document.querySelector('#access-email')[key].onChange === 'function')"), "cadastro carregado");
  await fill("#access-email", "consultor@example.test");
  await fill("#access-password", "senha-ficticia-123");
  await fill("#access-password-repeat", "senha-ficticia-diferente");
  await click(".authAccessForm button[type='submit']");
  await waitFor(() => bodyIncludes("As senhas não coincidem"), "senhas diferentes bloqueadas");
  assert.equal(accessRequests.length, 0);
  await fill("#access-password-repeat", "senha-ficticia-123");
  await click(".authAccessForm button[type='submit']");
  await waitFor(() => bodyIncludes("Próximo passo: verifique seu e-mail"), "orientação neutra após cadastro");
  assert.deepEqual(accessRequests.at(-1), { pathname: "/auth/v1/signup", email: "consultor@example.test", type: undefined, redirectTo: origin });
  await clickText("button", "Reenviar confirmação");
  await waitFor(() => bodyIncludes("Se a confirmação estiver pendente"), "confirmação reenviada pelo mock");
  assert.equal(accessRequests.at(-1).pathname, "/auth/v1/resend");

  await cmd("Page.navigate", { url: origin + "/recuperar-senha" });
  await waitFor(() => evaluate("Object.keys(document.querySelector('#recovery-email')).some((key) => key.startsWith('__reactProps$') && typeof document.querySelector('#recovery-email')[key].onChange === 'function')"), "recuperação carregada");
  await fill("#recovery-email", "consultor@example.test");
  await click(".authAccessForm button[type='submit']");
  await waitFor(() => bodyIncludes("você receberá um link"), "instruções de recuperação");
  assert.equal(accessRequests.at(-1).pathname, "/auth/v1/recover");
  assert.equal(accessRequests.at(-1).redirectTo, origin + "/redefinir-senha");
  await cmd("Page.navigate", { url: origin + "/redefinir-senha" });
  await waitFor(() => bodyIncludes("já expirou"), "redefinição sem link não concede acesso");
  assert.equal(await present("#access-password"), false);
  await cmd("Page.navigate", { url: origin + "/redefinir-senha?code=offline-recovery-code" });
  await waitFor(() => present("#access-password-repeat"), "PKCE de recuperação libera formulário");
  await fill("#access-password", "nova-senha-ficticia-123");
  await fill("#access-password-repeat", "nova-senha-ficticia-123");
  await click(".authAccessForm button[type='submit']");
  await waitFor(() => bodyIncludes("Senha atualizada"), "redefinição confirmada no mock");
  assert.equal(accessRequests.filter((request) => request.changed).length, 1);

  await cmd("Page.navigate", { url: origin + "/login" });
  await waitFor(() => present('input[type="password"]'), "login fictício");
  await waitFor(() => evaluate("Object.keys(document.querySelector('input[type=email]')).some((key) => key.startsWith('__reactProps$') && typeof document.querySelector('input[type=email]')[key].onChange === 'function')"), "hidratação do formulário de login");
  await fill('input[type="email"]', user.email); await fill('input[type="password"]', "offline-fixture-only");
  await click("form.authCard button.primary");
  await waitFor(() => present('nav[aria-label="Menu principal"]'), "sessão local simulada");
  await waitFor(() => evaluate("location.pathname === '/inicio' && document.querySelector('h1')?.textContent === 'Tela Inicial'"), "entrada na Tela Inicial");
  const pendingReport = (name, owner, reportStatus = "submitted", tenant = companyId) => ({
    id: crypto.randomUUID(), name, status: reportStatus, company_id: tenant, owner_id: owner,
    total_amount: 7.50, currency: "BRL", report_expenses: [], updated_at: "2026-11-17T12:00:00Z",
  });
  const assigned = pendingReport("Relatório aguardando esta pessoa", employeeId);
  const later = pendingReport("Relatório aguardando outra etapa", employeeId);
  const otherCompany = pendingReport("Relatório de outra empresa", employeeId, "submitted", crypto.randomUUID());
  const notPending = pendingReport("Relatório com etapa já decidida", employeeId);
  const ownReports = ["submitted", "approved", "paid", "draft", "rejected"].map((status) => pendingReport(`Meu relatório ${status}`, userId, status));
  const flow = crypto.randomUUID();
  rest.reports.push(assigned, later, otherCompany, notPending, ...ownReports, pendingReport("Aprovado de outra pessoa", employeeId, "approved"));
  rest.approval_steps.push({ id: crypto.randomUUID(), flow_id: flow, step_order: 1, approver_user_id: userId });
  rest.approval_instances.push(...[assigned, later, otherCompany, notPending].map(({ id }, index) => ({
    id: crypto.randomUUID(), report_id: id, flow_id: flow, current_step: index === 1 ? 2 : 1, status: index === 3 ? "approved" : "pending",
  })));
  await cmd("Page.reload", {});
  await waitFor(() => bodyIncludes(assigned.name), "aprovação na etapa atual aparece na Tela Inicial");
  assert.equal(await evaluate("document.querySelector('#dashboard-approvals span').textContent"), "1");
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('dl dd')).map(n => n.textContent)"), ["2", "1", "1", "1"]);
  for (const name of [later.name, otherCompany.name, notPending.name, "Aprovado de outra pessoa"]) assert.equal(await bodyIncludes(name), false, name);
  for (const row of ownReports) assert.ok(await present(`a[href="/relatorios/${row.id}"]`), row.name);
  const listBadges = (section) => evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(section + " .reportListItem > span")})).map(row => {
    const badge = row.querySelector(".statusBadge");
    const style = getComputedStyle(badge);
    return { name: row.querySelector("strong").textContent, label: badge.textContent, ink: style.color, fill: style.backgroundColor };
  })`);
  const dashboardSection = 'section[aria-labelledby="dashboard-my-reports"]';
  const personalExpected = [
    ["Meu relatório draft", "Em aberto"], ["Meu relatório rejected", "Em aberto"],
    ["Meu relatório submitted", "Pendente de Aprovação"], ["Meu relatório approved", "Aprovado"], ["Meu relatório paid", "Pago"],
  ];
  const dashboardBadges = await listBadges(dashboardSection);
  assert.deepEqual(dashboardBadges.map(({ name, label }) => [name, label]), personalExpected);
  assert.equal(new Set(dashboardBadges.map(({ fill }) => fill)).size, 4, "Os quatro estados têm fundos distintos.");
  const luminance = (rgb) => rgb.match(/\d+/g).slice(0,3).map(Number).map((x) => {
    const level = x / 255;
    return level <= 0.04045 ? level / 12.92 : ((level + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, value, index) => sum + value * [0.2126,0.7152,0.0722][index], 0);
  for (const { label, ink, fill } of dashboardBadges) {
    const levels = [luminance(ink), luminance(fill)].sort((a,b) => b-a);
    assert.ok((levels[0]+0.05)/(levels[1]+0.05) >= 4.5, `O texto do selo “${label}” precisa de contraste suficiente.`);
  }
  await cmd("Page.navigate", { url: origin + "/relatorios" });
  const reportsSection = 'section[aria-labelledby="my-reports-title"]';
  const filterSelector = 'select[aria-label="Filtrar por status"]';
  await waitFor(() => present(`${reportsSection} .status-paid`), "status coloridos na lista de Relatórios");
  let list = await listBadges(reportsSection);
  assert.deepEqual(list.slice(0,2).map(({ name, label }) => [name, label]), personalExpected.slice(0,2));
  assert.deepEqual(list.filter(({ name }) => name.startsWith("Meu relatório")), dashboardBadges);
  await fill('input[aria-label="Buscar relatório"]', "Meu relatório");
  await waitFor(async () => (await listBadges(reportsSection)).length === ownReports.length, "busca mantém a prioridade dos abertos");
  assert.deepEqual(await listBadges(reportsSection), dashboardBadges);
  await fill(filterSelector, "draft");
  await waitFor(async () => (await listBadges(reportsSection)).length === 2, "filtro Em aberto mostra aberto e devolvido");
  assert.deepEqual(await listBadges(reportsSection), dashboardBadges.slice(0,2));
  await fill(filterSelector, "paid");
  await waitFor(async () => (await listBadges(reportsSection))[0]?.label === "Pago", "filtro Pago não exibe relatórios em aberto");
  assert.deepEqual(await listBadges(reportsSection), dashboardBadges.slice(-1));
  await click(`${reportsSection} a.reportListItem`);
  await waitFor(() => present(".reportDetailHeader .status-paid"), "mesma identificação no detalhe do relatório");
  await cmd("Page.navigate", { url: origin + "/inicio" });
  await waitFor(() => bodyIncludes(assigned.name), "retorno à Tela Inicial");
  await click(`a[href*="relatorio=${assigned.id}"]`);
  await waitFor(() => evaluate(`location.pathname === '/aprovacoes' && document.querySelector('.reportGrid section:nth-child(2) h3')?.textContent === ${JSON.stringify(assigned.name)}`), "aviso abre o relatório na conferência");
  rest.reports = []; rest.approval_steps = []; rest.approval_instances = [];

  await navigate("");
  await waitSelfProfile(rest.company_member_profiles[0], "perfil pessoal próprio editável");
  const menuSelector = 'nav[aria-label="Seções de configurações"]';
  const menuItems = await evaluate(`Array.from(document.querySelector(${JSON.stringify(menuSelector)}).querySelectorAll('a')).map((node) => node.textContent.trim())`);
  assert.equal(menuItems.length, 15, "Administrador deve ver as 15 configurações atuais.");
  assert.ok(menuItems.includes("Responsáveis por aprovação"));
  assert.ok(!menuItems.some((item) => ["Centros de custo", "Fluxos de aprovação", "Cartões", "Adiantamentos", "Viagens"].includes(item)), "Itens removidos não devem voltar ao menu.");
  const adminName = "Pessoa fictícia Admin QA";
  const adminSelfProfile = { full_name: adminName, cpf: "000.000.000-00", birth_date: "2001-02-03", phone: "+55 00 00000-0000", job_label: "Função pessoal Admin QA", bank: "Banco próprio Admin QA", bank_branch: "AG-ADMIN-QA", bank_account: "CONTA-ADMIN-QA", pix_key: "admin-pix@example.test" };
  await exerciseSelfEdit({ profile: adminSelfProfile, department: alternateDepartmentId, job: alternateJobId, role: "Administrador", label: "Meus dados/Admin", failFirst: true });
  await fillLabel("Chave Pix", "rascunho-descartado@example.test", "document.querySelector('.settingsAccount')");
  await clickText(".settingsAccount button", "Cancelar alterações");
  assert.deepEqual((await selfForm()).profile, adminSelfProfile, "Cancelar deve restaurar os dados persistidos sem uma nova gravação.");
  await fillLabel("Banco", "Rascunho não salvo", "document.querySelector('.settingsAccount')");
  await evaluate("window.__qaConfirmations = []; window.confirm = (message) => { window.__qaConfirmations.push(message); return true; }");
  await clickText(".settingsAccount button", "Recarregar cadastro");
  await waitSelfProfile(adminSelfProfile, "recarregar cadastro pessoal descarta rascunho não salvo");
  assert.equal((await evaluate("window.__qaConfirmations"))[0], "Descartar as alterações não salvas e recarregar seu cadastro?");
  await screenshot("meus-dados-admin-editavel.png");

  await navigate("responsaveis-aprovacao");
  await waitFor(() => evaluate(`Array.from(document.querySelectorAll('select option')).some((option) => option.value === '${employeeId}')`), "equipe na aba de responsáveis");
  await fillLabel("Colaborador", employeeId);
  await waitFor(() => bodyIncludes("Pessoa fictícia Intermediária"), "responsável atual na aba de aprovação");
  assert.equal(await bodyIncludes("De quem este membro pode aprovar relatórios"), false);
  await clickText("main button", "Remover");
  assert.equal(await evaluate("Array.from(document.querySelectorAll('main button')).find((button) => button.textContent.includes('Salvar permissões de aprovação')).disabled"), true);

  await navigate("membros-equipe");
  await waitFor(() => bodyIncludes("Pessoa fictícia Normal"), "equipe administrativa");
  await click(`${menuSelector} a[href="/configuracoes?secao=meus-dados"]`);
  await waitFor(() => evaluate("location.search === '?secao=meus-dados' && document.querySelector('#settings-title')?.textContent === 'Meus dados'"), "Meus dados abre da aba Membros de equipe");
  await cmd("Page.reload", {});
  await waitSelfProfile(adminSelfProfile, "Meus dados permanece selecionado ao recarregar");
  await navigate("membros-equipe");
  await waitFor(() => bodyIncludes("Pessoa fictícia Normal"), "retorno à equipe administrativa");
  await clickText("main button", "+ Novo membro");
  await fillLabel("E-mail de acesso", "novo@example.test", "document.querySelector('main form')");
  await fillLabel("Tipo de usuário", "employee", "document.querySelector('main form')");
  assert.equal(await evaluate("Array.from(document.querySelectorAll('main button')).find((button) => button.textContent === 'Cadastrar acesso').disabled"), true);
  await fillLabel("Adicionar responsável", approverId, "document.querySelector('main form')");
  assert.equal(await evaluate("Array.from(document.querySelectorAll('main button')).find((button) => button.textContent === 'Cadastrar acesso').disabled"), false);
  await clickText("main button", "Cancelar cadastro");
  await evaluate("Array.from(document.querySelectorAll('tbody tr')).find((row) => row.textContent.includes('normal@example.test')).querySelector('button').click()");
  await waitFor(() => present("dialog[open]"), "modal de perfil");
  await assertActionBoxes("dialog button", ["Fechar", "Salvar cadastro"]);
  assert.deepEqual(await evaluate("Array.from(Array.from(document.querySelector('dialog').querySelectorAll('label')).find((node) => node.textContent.startsWith('Tipo de usuário')).querySelector('select').options).map((option) => option.value)"), ["employee", "approver", "admin"]);
  assert.ok(await bodyIncludes("Dados bancários para reembolso"));
  assert.ok(await evaluate("Array.from(document.querySelector('dialog').querySelectorAll('input')).some((node) => node.value === 'CONTA-QA')"));
  await fillLabel("Banco", "Banco QA atualizado", "document.querySelector('dialog')");
  await clickText("dialog button", "Salvar cadastro");
  await waitFor(async () => rpcCalls.some((call) => call.name === "update_company_member_profile"), "gravação fictícia do perfil por RPC");
  await waitFor(() => bodyIncludes("Cadastro salvo."), "confirmação visual do perfil salvo");
  assert.equal(rest.company_member_profiles.find((row) => row.member_id === employeeId).bank, "Banco QA atualizado");
  await waitFor(() => bodyIncludes("Quem aprova os relatórios deste membro"), "permissões de aprovação");
  assert.equal(await evaluate("Array.from(document.querySelectorAll('dialog select option')).filter((node) => node.parentElement.parentElement.textContent.startsWith('Adicionar aprovador')).some((node) => node.textContent.includes('Pessoa fictícia Normal'))"), false, "Sem autoaprovação no seletor.");
  await screenshot("equipe-modal-desktop.png");

  const projectLinks = "Array.from(document.querySelectorAll('dialog section')).find((node) => node.querySelector('h3')?.textContent === 'Projetos vinculados')";
  const approvalLinks = "Array.from(document.querySelectorAll('dialog section')).find((node) => node.querySelector('h3')?.textContent === 'Permissões de aprovação')";
  const requesterLinks = `Array.from((${approvalLinks}).querySelectorAll('h4')).find((node) => node.textContent === 'De quem este membro pode aprovar relatórios').parentElement`;
  const reopenMember = async (email) => {
    await click('button[aria-label="Fechar cadastro"]');
    await navigate("membros-equipe");
    await waitFor(() => bodyIncludes(email), `equipe recarregada para ${email}`);
    await evaluate(`Array.from(document.querySelectorAll('tbody tr')).find((row) => row.textContent.includes(${JSON.stringify(email)})).querySelector('button').click()`);
    await waitFor(() => present("dialog[open]"), "cadastro reaberto após navegação");
    await waitFor(() => evaluate(`Boolean((${projectLinks})?.querySelector('input')) && Boolean((${approvalLinks})?.querySelector('select')) && !(${approvalLinks}).textContent.includes('Carregando aprovadores')`), "vínculos recarregados do mock");
  };
  const checkedProjects = () => evaluate(`Array.from((${projectLinks}).querySelectorAll('label')).filter((label) => label.querySelector('input')?.checked).map((label) => label.textContent.trim())`);
  const orderedApprovers = () => evaluate(`Array.from((${approvalLinks}).querySelectorAll('ol li > span')).map((node) => node.textContent.trim())`);
  const checkedRequesters = () => evaluate(`Array.from((${requesterLinks}).querySelectorAll('label')).filter((label) => label.querySelector('input')?.checked).map((label) => label.textContent.trim())`);
  const persistedApprovers = (memberId) => rest.member_approvers.filter((link) => link.requester_member_id === memberId).sort((a, b) => a.position - b.position).map((link) => [link.approver_member_id, link.position]);

  // Removing and restoring a project must survive a full page navigation, not
  // merely the success notice or an optimistic checkbox update in the modal.
  assert.deepEqual(await checkedProjects(), ["Projeto fictício ativo"]);
  assert.equal(await evaluate(`(${projectLinks}).textContent.includes('Projeto fictício inativo')`), false);
  await evaluate(`(${projectLinks}).querySelector('input').click()`);
  await clickText("dialog button", "Salvar projetos vinculados");
  await waitFor(() => bodyIncludes("Projetos vinculados."), "remoção de projeto persistida");
  assert.deepEqual(rpcCalls.filter((call) => call.name === "set_member_project_access").at(-1).args.p_project_ids, []);
  assert.equal(rest.project_members.some((link) => link.member_id === employeeId), false);
  await reopenMember("normal@example.test");
  assert.deepEqual(await checkedProjects(), []);
  await evaluate(`(${projectLinks}).querySelector('input').click()`);
  await clickText("dialog button", "Salvar projetos vinculados");
  await waitFor(() => bodyIncludes("Projetos vinculados."), "restauração de projeto persistida");
  assert.deepEqual(rpcCalls.filter((call) => call.name === "set_member_project_access").at(-1).args.p_project_ids, [projectId]);
  await reopenMember("normal@example.test");
  assert.deepEqual(await checkedProjects(), ["Projeto fictício ativo"]);

  // A Normal member cannot acquire requesters; only active Admin/Intermediário
  // options may approve, never the same member. Order is stored as positions.
  assert.equal(await evaluate(`(${requesterLinks}).querySelectorAll('input').length`), 0);
  await fillLabel("Adicionar aprovador", userId, "document.querySelector('dialog')");
  await click('dialog button[aria-label="Subir etapa 2"]');
  assert.deepEqual(await orderedApprovers(), [adminName, "Pessoa fictícia Intermediária"]);
  await clickText("dialog button", "Salvar permissões de aprovação");
  await waitFor(() => bodyIncludes("Vínculos de aprovação salvos."), "ordem de aprovação persistida");
  const forwardCall = rpcCalls.filter((call) => call.name === "set_member_approvers").at(-1).args;
  assert.deepEqual(forwardCall, { p_company_id: companyId, p_member_id: employeeId, p_approver_ids: [userId, approverId], p_requester_ids: [] });
  assert.deepEqual(persistedApprovers(employeeId), [[userId, 1], [approverId, 2]]);
  await reopenMember("normal@example.test");
  assert.deepEqual(await orderedApprovers(), [adminName, "Pessoa fictícia Intermediária"]);

  // An intermediary may manage the inverse Normal link, but cannot become
  // the approver of an administrator. The unrelated Normal -> Admin link remains.
  await reopenMember("intermediario@example.test");
  assert.deepEqual(await checkedRequesters(), ["Pessoa fictícia Normal"]);
  assert.deepEqual(await evaluate(`Array.from((${approvalLinks}).querySelector('select').options).map((option) => option.value).filter(Boolean)`), [userId], "Normal e o próprio Intermediário não aparecem como aprovadores elegíveis.");
  await fillLabel("Adicionar aprovador", userId, "document.querySelector('dialog')");
  assert.equal(await evaluate(`Array.from((${requesterLinks}).querySelectorAll('label')).some((label) => label.textContent.includes('Pessoa fictícia Intermediária'))`), false, "Sem autoaprovação também na direção dos solicitantes.");
  await evaluate(`Array.from((${requesterLinks}).querySelectorAll('label')).find((label) => label.textContent.includes('Pessoa fictícia Normal')).querySelector('input').click()`);
  assert.equal(await evaluate(`Array.from((${requesterLinks}).querySelectorAll('label')).some((label) => label.textContent.includes('Pessoa fictícia Admin'))`), false);
  await clickText("dialog button", "Salvar permissões de aprovação");
  await waitFor(() => bodyIncludes("Vínculos de aprovação salvos."), "solicitantes persistidos");
  assert.deepEqual(rpcCalls.filter((call) => call.name === "set_member_approvers").at(-1).args.p_requester_ids, []);
  assert.deepEqual(persistedApprovers(employeeId), [[userId, 1]]);
  assert.deepEqual(persistedApprovers(userId), []);
  await reopenMember("intermediario@example.test");
  assert.deepEqual(await checkedRequesters(), []);
  await reopenMember("normal@example.test");
  assert.deepEqual(await orderedApprovers(), [adminName], "Remover solicitante na tela inversa deve refletir na tela dele após recarga.");

  // Restore the original requester via the inverse editor; append after the
  // existing Admin instead of resetting another approver's stored position.
  await reopenMember("intermediario@example.test");
  await evaluate(`Array.from((${requesterLinks}).querySelectorAll('label')).find((label) => label.textContent.includes('Pessoa fictícia Normal')).querySelector('input').click()`);
  await clickText("dialog button", "Salvar permissões de aprovação");
  await waitFor(() => bodyIncludes("Vínculos de aprovação salvos."), "solicitante restaurado");
  assert.deepEqual(persistedApprovers(employeeId), [[userId, 1], [approverId, 2]]);
  assert.deepEqual(persistedApprovers(userId), [], "Um Intermediário não pode aprovar o Administrador.");
  assert.equal(rest.member_approvers.some((link) => link.requester_member_id === link.approver_member_id), false);
  await reopenMember("normal@example.test");
  assert.deepEqual(await orderedApprovers(), [adminName, "Pessoa fictícia Intermediária"]);
  await click('button[aria-label="Fechar cadastro"]');

  await navigate("projetos");
  await waitFor(() => bodyIncludes("Projeto fictício ativo"), "projetos ativos");
  await clickText("button", "+ Novo projeto");
  await waitFor(() => present("dialog[open]"), "wizard do projeto");
  assert.deepEqual(await evaluate("Array.from(document.querySelector('dialog ol[aria-label=\"Etapas do cadastro\"]').children).map((node) => node.textContent.replace(/^[✓0-9]+/, ''))"), ["Informações", "Membros", "Resumo"]);
  await fillLabel("Nome do projeto", "Projeto novo fictício", "document.querySelector('dialog')");
  await clickText("dialog button", "Próximo");
  await waitFor(() => bodyIncludes("Selecione os membros que poderão usar"), "etapa membros");
  await evaluate("Array.from(document.querySelectorAll('dialog label')).find((node) => node.textContent.includes('normal@example.test')).querySelector('input').click()");
  await clickText("dialog button", "Próximo");
  await waitFor(() => present('dialog li[aria-current="step"]'), "etapa resumo");
  assert.ok(await evaluate("document.querySelector('dialog li[aria-current=step]').textContent.includes('Resumo')"));
  await clickText("dialog button", "Salvar projeto");
  await waitFor(() => evaluate("!document.querySelector('dialog[open]') && document.body.textContent.includes('Projeto novo fictício')"), "projeto criado no mock e wizard fechado");
  assert.equal(rpcCalls.find((call) => call.name === "save_managed_project").args.p_member_ids.length, 1);
  await evaluate("window.__qaConfirmations = []; window.confirm = (message) => { window.__qaConfirmations.push(message); return false; }");
  await click('button[aria-label="Excluir Projeto novo fictício"]');
  assert.equal(rpcCalls.some((call) => call.name === "delete_managed_project"), false, "cancelar não chama a exclusão");
  assert.ok((await evaluate("window.__qaConfirmations[0]")).includes("ação é irreversível"));
  await evaluate("window.confirm = () => true");
  await click('button[aria-label="Excluir Projeto novo fictício"]');
  await waitFor(() => bodyIncludes("Projeto excluído."), "confirmação de exclusão do projeto sem relatório");
  await waitFor(() => evaluate("!document.body.textContent.includes('Projeto novo fictício')"), "projeto excluído sai da lista");
  assert.equal(rest.projects.some((project) => project.name === "Projeto novo fictício"), false);
  assert.equal(rest.project_members.some((link) => link.project_id === "cccccccc-cccc-4ccc-8ccc-cccccccccccc"), false);
  rest.reports.push({ id: "abababab-abab-4bab-8bab-abababababab", company_id: companyId, project_id: projectId });
  await click('button[aria-label="Excluir Projeto fictício ativo"]');
  await waitFor(() => bodyIncludes("Inative o projeto para preservar o histórico."), "bloqueio visual de exclusão com relatório");
  assert.ok(rest.projects.some((project) => project.id === projectId), "projeto com relatório permanece");
  rest.reports = rest.reports.filter((report) => report.id !== "abababab-abab-4bab-8bab-abababababab");
  await evaluate("Array.from(document.querySelectorAll('button')).find((node) => node.textContent.includes('Projetos inativos')).click()");
  await waitFor(() => bodyIncludes("Projeto fictício inativo"), "aba projetos inativos");
  assert.equal(await bodyIncludes("Projeto fictício ativo"), false);

  await navigate("despesas");
  await waitFor(() => present('input[aria-label="Valor máximo: Categoria fictícia"]'), "limites de despesas");
  await fill('input[aria-label="Valor máximo: Categoria fictícia"]', "45,50");
  await fill('select[aria-label="Período do valor: Categoria fictícia"]', "month");
  await clickText("button", "Salvar todos");
  await waitFor(() => bodyIncludes("Política de despesas salva."), "política de despesas no mock");
  assert.equal(rpcCalls.find((call) => call.name === "save_expense_policy_config").args.p_limits[0].max_amount, 45.5);
  assert.equal(rest.expense_policy_limits[0].amount_period, "month");
  await navigate("quilometragem");
  await waitFor(() => present('input[aria-label="Valor por km para Carro"]'), "política de km");
  await fillLabel("Valor pago por km", "1,6500");
  await clickText("button", "Salvar");
  await waitFor(() => bodyIncludes("Política de quilometragem salva."), "política de km no mock");
  assert.equal(rest.mileage_policies[0].rate_per_km, 1.65);
  await clickText("button", "Trechos pré-cadastrados");
  await waitFor(() => bodyIncludes("Trechos cadastrados"), "aba de trechos");

  const expand = 'button[aria-label="Expandir menu principal"]';
  const collapse = 'button[aria-label="Recolher menu principal"]';
  if (await present(collapse)) await click(collapse);
  await click(expand); assert.ok(await present(collapse));
  await screenshot("configuracoes-menu-desktop.png");
  await click(collapse);
  await cmd("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await pause(300);
  assert.ok(await evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "Configurações sem overflow horizontal no celular.");
  await click(expand); assert.ok(await present(".inepadFrame[inert]"), "Menu móvel isola o conteúdo.");
  await evaluate("window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))");
  assert.ok(await present(expand), "Escape fecha o menu móvel.");
  await screenshot("configuracoes-mobile.png");
  await navigate("membros-equipe");
  await waitFor(() => bodyIncludes("Pessoa fictícia Normal"), "equipe no celular");
  assert.ok(await evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"), "Tabela da equipe não amplia a página no celular.");
  await assertTableScroll("Membros de equipe");
  await evaluate("Array.from(document.querySelectorAll('tbody tr')).find((row) => row.textContent.includes('normal@example.test')).querySelector('button').click()");
  await waitFor(() => present("dialog[open]"), "perfil no celular");
  assert.ok(await evaluate("document.querySelector('dialog').getBoundingClientRect().left >= 0 && document.querySelector('dialog').getBoundingClientRect().right <= innerWidth + 1"), "Modal de cadastro cabe na tela móvel.");
  await screenshot("equipe-modal-mobile.png");
  await click('button[aria-label="Fechar cadastro"]');

  // Historical receipt amounts must remain editable through intermediate strings
  // (especially a trailing comma), and failed saves must not launch external apps.
  const receiptId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const expenseId = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";
  const reportId = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  const paymentId = "12121212-1212-4121-8121-121212121212";
  const splitProjectId = "34343434-3434-4434-8434-343434343434";
  const primaryCenterId = "01010101-0101-4101-8101-010101010101";
  const splitCenterId = "02020202-0202-4202-8202-020202020202";
  const externalCompanyId = "qa-synthetic-erp";
  rest.conta_azul_company_connections = [{ company_id: companyId, external_company_id: externalCompanyId, status: "connected",
    catalog: { projects: [{ id: primaryCenterId, nome: "Centro fictício 1" }, { id: splitCenterId, nome: "Centro fictício 2" }] } }];
  rest.conta_azul_company_mappings = [{ company_id: companyId, external_company_id: externalCompanyId,
    projects: { [projectId]: primaryCenterId, [splitProjectId]: splitCenterId } }];
  const receipt = { id: receiptId, user_id: userId, file_name: "comprovante-ficticio.jpg", storage_path: `${userId}/comprovante-ficticio.jpg` };
  rest.receipts.push(receipt);
  rest.expenses.push({ id: expenseId, receipt_id: receiptId, user_id: userId, supplier: "Fornecedor fictício QA", expense_date: "2026-11-17", amount: 13, currency: "BRL", category: "Categoria fictícia", description: "Despesa fictícia do histórico", notes: "", confidence: "alta", entry_source: "ocr", created_at: "2026-11-17T12:00:00Z", receipts: receipt });
  rest.payment_methods.push({ id: paymentId, company_id: companyId, name: "Cartão Pessoal QA", active: true });
  rest.projects.push({ id: splitProjectId, company_id: companyId, name: "Segundo projeto fictício", code: "QA2", description: "Rateio sintético", active: true });
  rest.reports.push({ id: reportId, company_id: companyId, owner_id: userId, name: "Relatório fictício de regressão", description: "", notes: "", status: "draft", total_amount: 0, currency: "BRL", period_start: null, period_end: null, cost_center_id: null, project_id: projectId, payment_method_id: paymentId, approval_flow_id: null, rejection_reason: null, created_at: "2026-11-17T12:00:00Z", updated_at: "2026-11-17T12:00:00Z", report_code: "QA-REGRESSAO", submitted_at: null, report_expenses: [], projects: { name: "Projeto fictício ativo" }, report_projects: [{ project_id: projectId, allocation_percentage: 100, position: 0, projects: { name: "Projeto fictício ativo" } }], payment_methods: { name: "Cartão Pessoal QA" } });
  await cmd("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  await cmd("Page.navigate", { url: origin + "/relatorios" });
  await waitFor(() => bodyIncludes("Relatório fictício de regressão"), "relatório fictício em rascunho");
  assert.ok(await present('a[href="/despesas-avulsas"]'), "O menu deve oferecer Despesas Avulsas logo após Relatórios.");
  const reportProjects = await evaluate("Array.from(document.querySelectorAll('.reportProjectOptions label')).map((label) => label.textContent.trim())");
  assert.ok(reportProjects.includes("Projeto fictício ativo"), "Relatórios deve listar projeto ativo mesmo sem vínculo individual.");
  assert.ok(reportProjects.includes("Segundo projeto fictício"), "Relatórios deve permitir selecionar mais de um projeto ativo.");
  assert.equal(reportProjects.includes("Projeto fictício inativo"), false, "Relatórios não deve listar projeto inativo.");
  await fillLabel("Nome do relatório", "Rateio fictício", "document.querySelector('.reportGrid .reportCard')");
  await fillLabel("Forma de pagamento", paymentId, "document.querySelector('.reportGrid .reportCard')");
  await evaluate("Array.from(document.querySelectorAll('.reportProjectOptions label')).find((label) => label.textContent.trim() === 'Projeto fictício ativo').querySelector('input').click()");
  await evaluate("Array.from(document.querySelectorAll('.reportProjectOptions label')).find((label) => label.textContent.trim() === 'Segundo projeto fictício').querySelector('input').click()");
  await waitFor(async () => (await evaluate("Array.from(document.querySelectorAll('.reportAllocationRow input')).map((input) => input.value).join('|')")) === "50,00|50,00", "sugestão igual para dois projetos");
  const readCenters = () => evaluate("Array.from(document.querySelectorAll('.reportAllocationRow select')).map((select) => select.value).join('|')");
  await waitFor(async () => (await readCenters()) === `${primaryCenterId}|${splitCenterId}`, "centro padrão de cada projeto do rateio");
  assert.equal(await evaluate("document.querySelector('.allocationTotal').textContent.includes('100,00%')"), true);
  assert.equal(await evaluate("Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === 'Criar relatório').disabled"), false, "Rateio 50/50 válido deve liberar a criação.");
  await fill(".reportAllocationRow:nth-child(2) input", "30,00");
  assert.equal(await evaluate("document.querySelector('.allocationTotal').textContent.includes('80,00%')"), true);
  assert.equal(await evaluate("Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === 'Criar relatório').disabled"), true, "Rateio que não soma 100% deve bloquear a criação.");
  await fill(".reportAllocationRow:nth-child(1) input", "60,00");
  await fill(".reportAllocationRow:nth-child(2) input", "40,00");
  assert.equal(await evaluate("document.querySelector('.allocationTotal').textContent.includes('100,00%')"), true);
  assert.equal(await evaluate("Array.from(document.querySelectorAll('button')).find((button) => button.textContent.trim() === 'Criar relatório').disabled"), false, "O usuário pode editar o rateio quando a soma continua em 100%.");
  assert.equal(await readCenters(), `${primaryCenterId}|${splitCenterId}`, "Editar percentuais não remove os centros automáticos.");
  const reportHeaders = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const createWithDefaults = await fetch(`${origin}/api/reports`, { method: "POST", headers: reportHeaders,
    body: JSON.stringify({ companyId, name: "Rateio fictício via API", paymentMethodId: paymentId,
      projects: [{ projectId, percentage: 60 }, { projectId: splitProjectId, percentage: 40 }] }) });
  assert.equal(createWithDefaults.status, 201, await createWithDefaults.text());
  const savedRates = rpcCalls.findLast((call) => call.name === "save_report_draft").args.p_allocations;
  assert.deepEqual(savedRates.map((item) => [item.projectId, item.percentage, item.costCenterId]),
    [[projectId, 60, primaryCenterId], [splitProjectId, 40, splitCenterId]]);
  const updateWithDefaults = await fetch(`${origin}/api/reports/${reportId}`, { method: "PATCH", headers: reportHeaders, body: "{}" });
  assert.equal(updateWithDefaults.status, 200, await updateWithDefaults.text());
  const savedDraft = rpcCalls.findLast((call) => call.name === "save_report_draft");
  assert.equal(savedDraft.args.p_report_id, reportId);
  assert.equal(savedDraft.args.p_allocations[0].costCenterId, primaryCenterId);
  assert.equal(await bodyIncludes("Início do período"), false);
  assert.equal(await bodyIncludes("Fim do período"), false);
  assert.equal(await evaluate(`document.querySelector('a.reportListItem')?.getAttribute('href')`), `/relatorios/${reportId}`, "O cartão deve apontar para a tela própria do relatório.");
  await click(`a.reportListItem[href="/relatorios/${reportId}"]`);
  await waitFor(() => bodyIncludes("Relatório de reembolso"), "tela própria do relatório");
  assert.equal(await evaluate("location.pathname"), `/relatorios/${reportId}`);
  assert.ok(await present('a[href="/relatorios"]'), "A tela de edição deve permitir voltar à lista.");
  assert.ok(await bodyIncludes("Em aberto"), "O status do relatório editável deve ser Em aberto.");
  assert.equal(await bodyIncludes("Marcar como pago"), false, "A marcação manual fica desativada.");
  assert.ok(await bodyIncludes("Editar Detalhes"), "Os detalhes devem iniciar em modo compacto.");
  assert.equal(await bodyIncludes("Adicionar despesas da sua caixa de entrada"), false, "A caixa de entrada não deve poluir o relatório.");
  await clickText("button", "Adicionar Despesa");
  await waitFor(() => present('section[aria-labelledby="add-expense-title"]'), "menu de adição de despesa");
  assert.ok(await bodyIncludes("Lançar Percurso"), "O menu deve oferecer lançamento de percurso.");
  assert.ok(await bodyIncludes("Atribuir despesas avulsas"), "O menu deve oferecer atribuição de despesas avulsas.");
  await evaluate("Array.from(document.querySelectorAll('.addExpenseOptions button')).find((button) => button.querySelector('strong')?.textContent.trim() === 'Lançar Percurso').click()");
  await waitFor(() => present('section[aria-labelledby="mileage-title"]'), "janela de lançamento de percurso");
  assert.ok(await bodyIncludes("Informar manualmente"));
  assert.ok(await bodyIncludes("Selecionar no mapa"));
  const mileageScope = 'document.querySelector(\'section[aria-labelledby="mileage-title"]\')';
  await fillLabel("Data", "2026-11-17", mileageScope);
  await clickText(".mileageMode ~ fieldset button", "+ Adicionar parada");
  await fillLabel("Origem", "Origem Manual QA", mileageScope);
  await fillLabel("Parada 1", "Parada Manual QA", mileageScope);
  await fillLabel("Destino final", "Destino Manual QA", mileageScope);
  await fillLabel("Distância total", "10,00", mileageScope);
  await clickText(".mileageModal button", "Adicionar percurso");
  await waitFor(() => bodyIncludes("Origem Manual QA → Parada Manual QA → Destino Manual QA"), "trajeto manual completo no relatório");
  assert.deepEqual(rpcCalls.filter(({name}) => name === "add_mileage_itinerary_expense").at(-1)?.args.p_intermediate_stops, ["Parada Manual QA"]);
  await clickText("button", "Adicionar Despesa");
  await clickText(".addExpenseOptions button strong", "Lançar Percurso");
  await clickText(".mileageMode button", "Selecionar no mapa");
  await waitFor(() => present(".leaflet-container"), "mapa Leaflet abre");
  await waitFor(() => evaluate("Array.from(document.querySelectorAll('.leaflet-tile')).some(tile => tile.naturalWidth > 0)"), "camada do mapa via API local");
  await fillLabel("Data", "2026-11-17", mileageScope);
  await clickText(".mileageItinerary button", "+ Adicionar parada");
  const chooseAddress = async (index, query) => {
    const selector = `.mileagePoint:nth-of-type(${index}) input[role=combobox]`;
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
    await fill(selector, query);
    await waitFor(() => bodyIncludes(query + " QA"), `autocomplete ${query}`);
    await clickText(".routeSuggestions li", query + " QA");
  };
  await chooseAddress(1, "Origem");
  await chooseAddress(2, "Parada");
  await chooseAddress(3, "Destino");
  await clickText(".mileageItinerary button", "Calcular distância");
  await waitFor(() => bodyIncludes("12,55 km"), "distância Geoapify calculada com parada");
  assert.equal(mapRequests.at(-1), ["Origem", "Parada", "Destino"].map((point) => geoPoints.get(point).join(",")).join("|"));
  await click('button[aria-label="Remover parada 1"]');
  assert.ok(await evaluate("document.querySelector('.mileageModal button[type=submit]').disabled"), "Alterar o trajeto deve invalidar o cálculo anterior.");
  await clickText(".mileageItinerary button", "+ Adicionar parada");
  await chooseAddress(2, "Outra Parada");
  geoQuotaExhausted = true;
  const routesBeforeLimit = mapRequests.length;
  await clickText(".mileageItinerary button", "Calcular distância");
  await waitFor(() => bodyIncludes("A cota diária do piloto foi alcançada"), "mensagem de cota esgotada");
  assert.equal(mapRequests.length, routesBeforeLimit, "A cota deve barrar a chamada antes do provedor.");
  assert.ok(await evaluate("!Array.from(document.querySelectorAll('.mileageMode button')).find(x => x.textContent.includes('Informar manualmente')).disabled"));
  geoQuotaExhausted = false;
  await clickText(".mileageItinerary button", "Calcular distância");
  await waitFor(() => bodyIncludes("12,55 km"), "recálculo do trajeto alterado");
  await cmd("Emulation.setDeviceMetricsOverride", { width: 390, height: 820, deviceScaleFactor: 1, mobile: true });
  await waitFor(() => evaluate("innerWidth === 390"), "viewport móvel");
  const mobileMileage = await evaluate("(() => { const m = document.querySelector('.mileageModal'); return { width:m.clientWidth, scroll:m.scrollWidth, mapHeight:document.querySelector('.googleMapCanvas').clientHeight }; })()");
  assert.ok(mobileMileage.scroll <= mobileMileage.width + 1 && mobileMileage.mapHeight >= 200, `Janela do percurso deve caber no celular: ${JSON.stringify(mobileMileage)}`);
  await screenshot("percurso-geoapify-paradas-mobile.png");
  await clickText(".mileageModal button", "Adicionar percurso");
  await waitFor(() => bodyIncludes("Origem QA → Outra Parada QA → Destino QA"), "trajeto calculado completo no relatório");
  const mappedExpense = rpcCalls.filter(({ name }) => name === "add_mileage_itinerary_expense").at(-1)?.args;
  assert.equal(mappedExpense.p_provider_distance_meters, 12550);
  assert.equal(mappedExpense.p_source, "geoapify");
  await cmd("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  await clickText("button", "Adicionar Despesa");
  await evaluate("Array.from(document.querySelectorAll('.addExpenseOptions button')).find((button) => button.querySelector('strong')?.textContent.trim() === 'Manualmente').click()");
  await waitFor(() => present('section[aria-labelledby="manual-expense-title"]'), "janela de despesa manual");
  const manualAmount = '.reportExpenseModal input[placeholder="0,00"]';
  await evaluate(`document.querySelector(${JSON.stringify(manualAmount)}).focus()`);
  await cmd("Input.insertText", { text: "423423fdf" });
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(manualAmount)}).value`), "");
  await cmd("Input.insertText", { text: "1234,5" });
  await evaluate(`document.querySelector(${JSON.stringify(manualAmount)}).blur()`);
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(manualAmount)}).value`), "1.234,50");
  await click('button[aria-label="Fechar despesa manual"]');
  await clickText("button", "Adicionar Despesa");
  await evaluate("Array.from(document.querySelectorAll('.addExpenseOptions button')).find((button) => button.querySelector('strong')?.textContent.trim() === 'Por IA').click()");
  await waitFor(() => present('section[aria-labelledby="ai-expense-title"]'), "janela de despesas por IA");
  assert.ok(await present('details[open]'), "A janela de IA deve abrir diretamente a área de envio e revisão.");
  await clickText("button", "Abrir histórico e exportação");
  const history = 'section[aria-label="Histórico de comprovantes"]';
  const historyAmount = `${history} .moneyInput input`;
  await waitFor(() => present(historyAmount), "valor do histórico fictício");
  await assertTableScroll("Histórico de comprovantes", 2);
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(historyAmount)}).value`), "13,00", "Valores existentes devem ser exibidos com vírgula decimal.");
  await evaluate("window.__qaClipboard = []; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (text) => { window.__qaClipboard.push(text); } } });");
  await fill(historyAmount, "");
  await evaluate(`document.querySelector(${JSON.stringify(historyAmount)}).focus()`);
  let typedAmount = "";
  for (const character of "51,80") {
    typedAmount += character;
    await cmd("Input.insertText", { text: character });
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(historyAmount)}).value`), typedAmount, "O campo deve preservar cada caractere do valor brasileiro, inclusive a vírgula intermediária.");
  }
  await clickText(`${history} button`, "Salvar");
  await waitFor(() => bodyIncludes("Alteração salva no histórico."), "gravação de 51,80");
  assert.equal(expenseWrites.at(-1).body.amount, 51.8);
  assert.equal(rest.expenses[0].amount, 51.8);
  await clickText(`${history} button`, "Copiar tabela");
  assert.ok((await evaluate("window.__qaClipboard.at(-1)")).includes("51,80"), "A exportação deve usar o mesmo valor revisado.");
  const writesBeforeInvalid = expenseWrites.length;
  await fill(historyAmount, "51,800");
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(historyAmount)}).value`), "51,80", "Entrada com três decimais rejeitada.");
  await fill(historyAmount, "0");
  await clickText(`${history} button`, "Salvar");
  await waitFor(() => bodyIncludes("valor positivo em reais"), "bloqueio de centavos inválidos");
  assert.equal(expenseWrites.length, writesBeforeInvalid, "Um valor inválido não pode gerar PATCH.");
  assert.equal(rest.expenses[0].amount, 51.8);
  await fill(historyAmount, "52,30");
  failExpenseWrite = true;
  await clickText(`${history} button`, "Salvar");
  await waitFor(() => bodyIncludes("Esta despesa está bloqueada"), "erro de persistência da revisão");
  assert.equal(rest.expenses[0].amount, 51.8, "O mock deve preservar o valor salvo antes da falha.");
  failExpenseWrite = false;
  await clickText(`${history} button`, "Salvar");
  await waitFor(() => bodyIncludes("Alteração salva no histórico."), "retomada da revisão após gravação confirmada");
  assert.equal(expenseWrites.at(-1).body.amount, 52.3);
  assert.equal(await bodyIncludes("VExpenses"), false, "O histórico não oferece a integração removida.");
  assert.equal(rest.reports[0].status, "draft");
  assert.equal(rpcCalls.some((call) => call.name === "submit_report"), false);
  await screenshot("historico-valor-revisado.png");

  const linkedReceipt = { id: crypto.randomUUID(), user_id: userId, file_name: "em-relatorio-ficticio.jpg", storage_path: `${userId}/em-relatorio-ficticio.jpg` };
  const linkedExpense = { ...rest.expenses[0], id: crypto.randomUUID(), receipt_id: linkedReceipt.id, receipts: linkedReceipt };
  rest.receipts.push(linkedReceipt);
  rest.expenses.push(linkedExpense);
  await clickText("button", "Fechar histórico e exportação");
  await clickText("button", "Abrir histórico e exportação");
  await waitFor(() => bodyIncludes(linkedReceipt.file_name), "dois comprovantes fictícios no histórico");
  // Simulate linking from another tab after loading the history.
  rest.reports[0].report_expenses.push({ expense_id: linkedExpense.id, position: rest.reports[0].report_expenses.length });
  await evaluate("window.confirm = () => false");
  await clickText(`${history} button`, "Limpar comprovantes");
  assert.equal(rpcCalls.some(({ name }) => name === "clear_unlinked_receipts"), false, "Cancelar não exclui nada.");
  assert.deepEqual(removedReceiptPaths, []);
  await evaluate("window.confirm = () => true");
  await clickText(`${history} button`, "Limpar comprovantes");
  await waitFor(() => bodyIncludes("1 despesa excluída do histórico. As demais despesas foram preservadas."), "resultado da limpeza parcial segura");
  assert.ok(await present(`${history} td[title="${linkedReceipt.file_name}"]`), "A leitura já anexada permanece na lista.");
  assert.equal(await present(`${history} td[title="${receipt.file_name}"]`), false, "A leitura livre sai do histórico.");
  assert.deepEqual(removedReceiptPaths, [receipt.storage_path]);
  assert.ok(rest.reports[0].report_expenses.some(({ expense_id }) => expense_id === linkedExpense.id));

  const aiModal = 'section[aria-labelledby="ai-expense-title"]';
  const review = 'section[aria-label="Revisão das despesas lidas"]';
  const addReadExpense = async () => {
    await waitFor(() => present(`${review} button.primary:not(:disabled)`), "botão de inclusão após finalizar a leitura");
    await clickText(`${review} button`, "Adicionar 1 despesa ao relatório");
  };
  await evaluate(`(() => {
    const input = document.querySelector(${JSON.stringify(`${aiModal} input[type="file"]`)});
    const data = new DataTransfer();
    data.items.add(new File(["offline"], "leitura-teste.png", { type: "image/png" }));
    input.files = data.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  })()`);
  await evaluate(`Array.from(document.querySelectorAll(${JSON.stringify(`${aiModal} button`)})).find((b) => b.textContent.includes("Ler arquivos do lote")).click()`);
  await waitFor(() => present(`${review} select`), "leitura fictícia via rota real");
  const flaggedRead = `${review} [data-review-required="true"]`;
  assert.ok(await present(`${flaggedRead} .expenseReviewNotice`), "Um tipo ausente deve ser sinalizado antes da confirmação.");
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(`${flaggedRead} .expenseReviewMark`)}).textContent`), "?");
  assert.equal(await evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(flaggedRead)})).backgroundColor`), "rgb(255, 240, 239)");
  assert.ok(await present(`${flaggedRead} select[aria-invalid="true"]`));
  assert.ok(await bodyIncludes("Conferência obrigatória"));
  assert.ok(await evaluate(`document.querySelector(${JSON.stringify(`${review} input[type="checkbox"]`)}).checked`), "R$ deve ser aceito como BRL.");
  await addReadExpense();
  await waitFor(() => bodyIncludes("Revise tipo de despesa cadastrado"), "aviso visível junto ao botão");
  assert.equal(insertedReportLinks.length, 0);
  await fill(`${review} select`, "Categoria fictícia");
  await waitFor(async () => !(await present(flaggedRead)), "destaque sai ao corrigir o tipo de despesa");
  await addReadExpense();
  await waitFor(() => bodyIncludes("1 despesa adicionada ao relatório. O relatório continua aberto."), "confirmação persistente no relatório");
  assert.equal(await present(aiModal), false);
  assert.equal(insertedReportLinks.length, 1);
  assert.equal(rest.expenses.find(({ id }) => id === insertedReportLinks[0].expense_id).amount, 1234.5);

  const destination = { ...rest.reports[0], id: crypto.randomUUID(), name: "Outro relatório QA", report_code: "QA-DESTINO", report_expenses: [], total_amount: 0 };
  rest.reports.push(destination,
    { ...destination, id: crypto.randomUUID(), name: "Relatório aprovado QA", status: "approved" },
    { ...destination, id: crypto.randomUUID(), name: "Relatório de outro usuário QA", owner_id: crypto.randomUUID() },
    { ...destination, id: crypto.randomUUID(), name: "Relatório de outra empresa QA", company_id: crypto.randomUUID() });
  const qaReceipts = ["livre-1.png", "livre-2.png"].map((file_name) => ({ id: crypto.randomUUID(), user_id: userId, file_name, storage_path: `${userId}/${file_name}` }));
  for (const availableReceipt of qaReceipts) {
    rest.receipts.push(availableReceipt);
    rest.expenses.push({ ...rest.expenses.find(({ id }) => id === insertedReportLinks[0].expense_id),
      id: crypto.randomUUID(), receipt_id: availableReceipt.id, receipts: availableReceipt, amount: 25.5 });
  }
  await clickText("button", "Adicionar Despesa");
  await evaluate("Array.from(document.querySelectorAll('.addExpenseOptions button')).find((button) => button.querySelector('strong')?.textContent.trim() === 'Por IA').click()");
  await clickText("button", "Abrir histórico e exportação");
  const targetSelect = `${history} select:has(option[value="${destination.id}"])`;
  await waitFor(() => present(targetSelect), "relatórios de destino da mesma empresa");
  const targetOptions = await evaluate(`document.querySelector(${JSON.stringify(targetSelect)}).textContent`);
  assert.ok(!/Relatório aprovado QA|Relatório de outro usuário QA|Relatório de outra empresa QA/.test(targetOptions));
  assert.ok(await present(`${history} tr:has(td[title="leitura-teste.png"]) input[type=checkbox]:disabled`));
  for (const receipt of qaReceipts) await click(`${history} tr:has(td[title="${receipt.file_name}"]) input[type=checkbox]`);
  await fill(targetSelect, destination.id);
  await clickText(`${history} button`, "Revisar alocação (2)");
  await waitFor(() => bodyIncludes("Revise a alocação para “Outro relatório QA”"), "revisão das leituras sem novo upload");
  assert.equal(insertedReportLinks.length, 1, "Revisão ainda não aloca despesas.");
  rejectReceiptLink = true;
  await clickText(`${review} button`, "Confirmar alocação (2)");
  await waitFor(() => bodyIncludes("Confira projeto autorizado"), "erro real da rota exibido junto ao botão");
  assert.equal(insertedReportLinks.length, 1);
  rejectReceiptLink = false;
  await waitFor(() => present(`${review} button.primary:not(:disabled)`), "retentativa após erro de vínculo");
  await clickText(`${review} button`, "Confirmar alocação (2)");
  await waitFor(() => bodyIncludes("2 despesas alocadas a “Outro relatório QA”."), "confirmação do lote no histórico");
  assert.equal(insertedReportLinks.length, 3);
  assert.equal(destination.total_amount, 51);
  assert.ok(destination.report_expenses.every((link) => link.report_id === destination.id));
  assert.equal(destination.status, "draft");
  assert.equal(rest.reports[0].status, "draft");
  const retry = await fetch(`${origin}/api/reports/${reportId}/expenses`, { method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ expenseIds: [insertedReportLinks[0].expense_id] }) });
  assert.deepEqual(await retry.json(), { ok: true, count: 1 });
  assert.equal(insertedReportLinks.length, 3, "Repetir a confirmação não cria outro vínculo.");
  const retired = await fetch(`${origin}/api/vexpenses/context`);
  assert.equal(retired.status, 404, "A rota da integração removida não pode ser usada.");
  await navigate("integracoes");
  await waitFor(() => bodyIncludes("Serviços conectados"), "Configurações de integrações sem o serviço antigo");
  assert.equal(await bodyIncludes("VExpenses"), false, "Configurações não lista a integração removida.");
  assert.ok(await bodyIncludes("Conta Azul"), "A Conta Azul continua visível.");

  const looseQaRows = ["Avulsa A QA", "Avulsa B QA", "Avulsa C QA"].map((supplier, index) => ({
    id: crypto.randomUUID(), user_id: userId, supplier, amount: 21.4, currency: "BRL", entry_source: "manual",
    expense_date: "2026-11-17", description: "Avulsa fictícia", category: index === 0 ? "Tipo fora do catálogo" : "Categoria fictícia", receipts: null,
  }));
  rest.expenses.push(...looseQaRows);
  await cmd("Page.navigate", { url: origin + "/despesas-avulsas" });
  const loose = 'section[aria-label="Despesas ainda não atribuídas"]';
  const looseRow = (supplier) => `${loose} .looseExpenseRow:has(input[aria-label="Selecionar despesa de ${supplier}"])`;
  await waitFor(() => present(looseRow("Avulsa A QA")), "lista de avulsas com caixas de seleção");
  assert.ok(await present(`${looseRow("Avulsa A QA")}[data-review-required="true"] .expenseReviewMark`));
  assert.equal(await present(`${looseRow("Avulsa B QA")}[data-review-required="true"]`), false);
  await clickText(`${looseRow("Avulsa A QA")} button`, "Editar");
  await waitFor(() => present('section[aria-labelledby="loose-manual-title"]'), "edição avulsa sem alterar o comprovante");
  await fillLabel("Fornecedor", "Avulsa A editada QA", "document.querySelector('.reportExpenseModal')");
  await fillLabel("Valor", "25,40", "document.querySelector('.reportExpenseModal')");
  await fillLabel("Tipo de despesa", "Categoria fictícia", "document.querySelector('.reportExpenseModal')");
  await clickText(".reportExpenseModal button", "Salvar alterações");
  await waitFor(() => present(looseRow("Avulsa A editada QA")), "edição salva na lista");
  assert.equal(await present(`${looseRow("Avulsa A editada QA")}[data-review-required="true"]`), false);
  assert.equal(looseQaRows[0].amount, 25.4);

  await evaluate("window.confirm = () => true");
  await click(`${looseRow("Avulsa B QA")} input[type=checkbox]`);
  await clickText(`${loose} button`, "Excluir selecionadas");
  await waitFor(async () => !(await present(looseRow("Avulsa B QA"))), "despesa avulsa excluída");
  assert.equal(rest.expenses.some(({ id }) => id === looseQaRows[1].id), false);

  await click(`${looseRow("Avulsa A editada QA")} input[type=checkbox]`);
  await click(`${looseRow("Avulsa C QA")} input[type=checkbox]`);
  await fill(`${loose} select`, destination.id);
  await clickText(`${loose} button`, "Atribuir selecionadas (2)");
  await waitFor(() => bodyIncludes("2 despesas atribuídas a “Outro relatório QA”"), "atribuição direta pelo painel de avulsas");
  await clickText(".reportNotice a", "Abrir relatório");
  await waitFor(() => present(".reportDetailHeader"), "abrir o relatório a partir da confirmação");
  assert.ok(await bodyIncludes("Avulsa A editada QA"));
  assert.ok(await bodyIncludes("Avulsa C QA"));
  assert.equal(destination.status, "draft");

  rest.company_members[0].role = "employee";
  await cmd("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  await navigate("");
  await waitSelfProfile(adminSelfProfile, "Meus dados editável como usuário comum");
  assert.equal(await evaluate(`document.querySelector(${JSON.stringify(menuSelector)}).querySelectorAll('a').length`), 5, "Usuário comum só vê cinco itens pessoais/política.");
  assert.equal(await present('a[href="/configuracoes?secao=membros-equipe"]'), false);
  const normalSelfProfile = { full_name: "Pessoa titular Normal QA", cpf: "000.000.000-00", birth_date: "2002-03-04", phone: "+55 00 00000-0001", job_label: "Função pessoal Normal QA", bank: "Banco próprio Normal QA", bank_branch: "AG-NORMAL-QA", bank_account: "CONTA-NORMAL-QA", pix_key: "normal-pix@example.test" };
  await exerciseSelfEdit({ profile: normalSelfProfile, department: departmentId, job: jobId, role: "Normal", label: "Meus dados/Normal" });
  await screenshot("meus-dados-normal-editavel.png");
  await navigate("membros-equipe");
  await waitFor(() => bodyIncludes("Disponível apenas a administradores."), "bloqueio da rota administrativa para usuário comum");
  assert.equal(await present('button[aria-label="Fechar cadastro"]'), false);
  await clickText(".settingsContent a", "Voltar a Meus dados");
  await waitSelfProfile(normalSelfProfile, "retorno do acesso restrito abre o próprio perfil");
  await click('a[aria-label="Tela Inicial"]');
  await waitFor(() => bodyIncludes("Você não tem aprovações pendentes nesta empresa."), "Tela Inicial disponível para usuário comum");

  rest.company_members[0].role = "approver";
  await navigate("");
  await waitSelfProfile(normalSelfProfile, "Meus dados editável como Intermediário");
  const intermediarySelfProfile = { ...normalSelfProfile, full_name: "Pessoa titular Intermediária QA", bank: "Banco próprio Intermediário QA", pix_key: "intermediario-pix@example.test" };
  await exerciseSelfEdit({ profile: intermediarySelfProfile, department: alternateDepartmentId, job: alternateJobId, role: "Intermediário", label: "Meus dados/Intermediário" });
  assert.equal(await present('a[href="/configuracoes?secao=membros-equipe"]'), false);
  assert.equal(exceptions.length, 0, `Exceções JavaScript: ${exceptions.join(", ")}`);
  assert.equal(blockedRequests.length, 0, "A aplicação tentou rede externa durante o teste local.");
  assert.ok(routesSeen.has("POST /auth/v1/token"));
  assert.ok(routesSeen.has("GET /rest/v1/company_member_profiles"));
  assert.ok(routesSeen.has("POST /rest/v1/rpc/update_my_company_member_profile"));
  console.log("OK — Configurações V2: 15 itens/admin e 5/comum, com responsáveis obrigatórios no cadastro; Meus dados, projetos, aprovações nas duas direções, relatórios, valores em reais, despesas/km e navegação desktop/mobile. Auth/REST/RPC simulados, sem rede externa.");
  console.log(`Capturas locais fictícias: ${artifacts}`);
} catch (error) {
  console.error(error.message);
  if (inspectBrowser) console.error("Estado fictício do browser:", await inspectBrowser().catch(() => "indisponível"));
  console.error(`Rotas locais simuladas: ${[...routesSeen].join(", ")}`);
  console.error(`Servidor local: ${appLog.slice(-1600)}`);
  console.error(`Chromium: ${chromeLog.slice(0, 400)}`);
  process.exitCode = 1;
} finally {
  ws?.close(); chromium.kill(); next.kill(); mock.close();
}
