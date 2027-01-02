import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { activeProjectCostCenterDefaults, fillProjectCostCenters } from "../lib/report-cost-centers.ts";

test("centros ativos preenchem cada projeto sem alterar o rateio nem substituir escolhas", () => {
  const [first, second, stale, alias] = [1, 2, 3, 4].map((number) => `00000000-0000-4000-8000-00000000000${number}`);
  const [centerA, centerB, inactive] = [1, 2, 3].map((number) => `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${number}`);
  const defaults = activeProjectCostCenterDefaults({ [first]: centerA.toUpperCase(), [second]: centerB, [stale]: inactive, [alias]: centerA, bogus: centerB },
    [{ id: centerA, name: "Administrativo" }, { id: centerB, name: "Comercial" }]);
  assert.deepEqual(defaults, [{ projectId: first, costCenterId: centerA }, { projectId: second, costCenterId: centerB }, { projectId: alias, costCenterId: centerA }]);
  assert.deepEqual(fillProjectCostCenters([{ projectId: first, percentage: 100 }], defaults), [{ projectId: first, percentage: 100, costCenterId: centerA }]);
  assert.deepEqual(fillProjectCostCenters([{ projectId: first, percentage: 60, position: 0 }, { projectId: second, percentage: 40, position: 1 }], defaults),
    [{ projectId: first, percentage: 60, position: 0, costCenterId: centerA }, { projectId: second, percentage: 40, position: 1, costCenterId: centerB }]);
  assert.deepEqual(fillProjectCostCenters([{ projectId: first, percentage: 90, costCenterId: centerB }, { projectId: stale, percentage: 10 }], defaults),
    [{ projectId: first, percentage: 90, costCenterId: centerB }, { projectId: stale, percentage: 10 }]);
});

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
