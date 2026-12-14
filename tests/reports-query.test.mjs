import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const listRoute = new URL("../app/api/reports/route.ts", import.meta.url);
const detailRoute = new URL("../app/api/reports/[id]/route.ts", import.meta.url);
const workspace = new URL("../app/relatorios/reports-workspace.tsx", import.meta.url);

test("consultas de relatório qualificam as relações após o rateio multiprojeto", async () => {
  const [listSource, detailSource] = await Promise.all([
    readFile(listRoute, "utf8"),
    readFile(detailRoute, "utf8"),
  ]);

  assert.match(listSource, /projects!reports_project_id_fkey\(name\)/);
  assert.match(listSource, /projects!report_projects_project_id_fkey\(name\)/);
  assert.match(listSource, /payment_methods!reports_payment_method_id_fkey\(name\)/);
  assert.match(detailSource, /projects!report_projects_project_id_fkey\(name\)/);
});

test("catálogos continuam visíveis quando somente a lista de relatórios falha", async () => {
  const source = await readFile(workspace, "utf8");

  assert.match(source, /api<\{ reports: Report\[\] \}>\("\/api\/reports"\)[\s\S]*?\.catch\(/);
  assert.ok(source.indexOf("setProjects(") < source.indexOf("if (reportResult.error) throw reportResult.error;"));
  assert.ok(source.indexOf("setMethods(") < source.indexOf("if (reportResult.error) throw reportResult.error;"));
});
