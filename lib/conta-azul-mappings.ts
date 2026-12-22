import { createHash } from "node:crypto";

export type ContaAzulMappingOption = { id: string; nome: string };

export type ContaAzulMappings = {
  financialAccountId: string | null;
  expenseCategories: Record<string, string>;
  projects: Record<string, string>;
  suppliers: Record<string, string>;
};

export type ContaAzulMappingsSnapshot = ContaAzulMappings & {
  sources: {
    expenseCategories: ContaAzulMappingOption[];
    projects: ContaAzulMappingOption[];
    members: ContaAzulMappingOption[];
  };
};

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const externalId = (value: unknown): value is string =>
  typeof value === "string" && /^[\x21-\x7e]{1,160}$/.test(value);

export function contaAzulMappingRevision(companyId: string, externalCompanyId: string, catalogAt: string) {
  return createHash("sha256").update(JSON.stringify([companyId, externalCompanyId, catalogAt])).digest("hex");
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function mappingEntries(value: unknown): Record<string, string> | null {
  if (!isObject(value)) return null;
  const result: Record<string, string> = {};
  const entries = Object.entries(value);
  if (entries.length > 1000) return null;
  for (const [id, target] of entries) {
    if (!uuid.test(id) || !externalId(target)) return null;
    result[id] = target;
  }
  return result;
}

export function emptyContaAzulMappings(): ContaAzulMappings {
  return { financialAccountId: null, expenseCategories: {}, projects: {}, suppliers: {} };
}

export function parseContaAzulMappings(value: unknown): ContaAzulMappings | null {
  if (!isObject(value)) return null;
  const { financialAccountId } = value;
  const expenseCategories = mappingEntries(value.expenseCategories);
  const projects = mappingEntries(value.projects);
  const suppliers = mappingEntries(value.suppliers);
  if ((financialAccountId !== null && !externalId(financialAccountId)) || !expenseCategories || !projects || !suppliers) return null;
  return { financialAccountId, expenseCategories, projects, suppliers };
}
