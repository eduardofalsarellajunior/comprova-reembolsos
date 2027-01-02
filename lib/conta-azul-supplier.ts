// Server-side only. Name equality is necessary, but an approved ID or the
// member's fixed login e-mail must also confirm the beneficiary's identity.
const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i;
const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function accountingEmail(value: unknown) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  // A comma or semicolon could broaden the ERP's list filter.
  return email.length <= 254 && emailPattern.test(email) ? email : null;
}

export function classifyContaAzulSupplier(raw: unknown, identity: string):
  { kind: "found"; id: string } | { kind: "missing" | "unconfirmed" } {
  const email = accountingEmail(identity);
  // The live People API returns an explicit null collection for a complete,
  // zero-row filtered search. Never infer absence without that exact zero.
  if (email && raw && typeof raw === "object" && "items" in raw && "totalItems" in raw &&
      raw.items === null && raw.totalItems === 0) return { kind: "missing" };
  if (!email || !raw || typeof raw !== "object" || !("items" in raw) || !("totalItems" in raw) ||
      !Array.isArray(raw.items) || !Number.isSafeInteger(raw.totalItems) || raw.totalItems !== raw.items.length) {
    return { kind: "unconfirmed" };
  }
  if (raw.items.length === 0) return { kind: "missing" };
  const first = raw.items[0];
  if (raw.items.length !== 1 || accountingEmail(first?.email) !== email || first?.ativo !== true ||
      typeof first.id !== "string" || !uuidPattern.test(first.id)) return { kind: "unconfirmed" };
  return { kind: "found", id: first.id };
}

export function missingSupplierNotice(to: string, reportCode: string) {
  if (!accountingEmail(to) || typeof reportCode !== "string" || !/^[\w-]{1,60}$/.test(reportCode)) return null;
  const text = `Não encontramos um fornecedor com a identificação do solicitante do relatório ${reportCode} no Conta Azul. Confira se o cadastro já existe e corrija a identificação; se não existir, cadastre o solicitante como fornecedor. Consulte os dados no INEPAD Reembolso. O relatório continua aprovado, mas o lançamento está pendente.`;
  return { to, subject: "Cadastro de fornecedor pendente | INEPAD Reembolso", text, html: `<p>${text}</p>` };
}

export function exactSupplierName(value: unknown) {
  return typeof value === "string" && value.trim().length >= 2 && value.trim().length <= 160 &&
    !/[\u0000-\u001f\u007f]/.test(value) ? value.trim() : null;
}

export function controllerMemberId(env: Record<string, string | undefined>) {
  const id = env.CONTA_AZUL_CONTROLLER_MEMBER_ID ?? "";
  return uuidPattern.test(id) ? id : null;
}

export type ExactSupplierIssue = "missing" | "ambiguous" | "identity_mismatch" | "name_missing";
type SupplierDecision = { kind: "found"; id: string } | { kind: ExactSupplierIssue | "unconfirmed" };

export function classifyExactContaAzulSupplier(raw: unknown, identity: {
  name: string; expectedId: string | null; email: string | null;
}): SupplierDecision {
  const name = exactSupplierName(identity.name);
  if (!name) return { kind: "name_missing" };
  if (!raw || typeof raw !== "object" || !("items" in raw) || !("totalItems" in raw) ||
    !Number.isSafeInteger(raw.totalItems)) return { kind: "unconfirmed" };
  if (raw.items === null && raw.totalItems === 0) return { kind: "missing" };
  if (!Array.isArray(raw.items) || raw.items.length !== raw.totalItems || raw.items.length > 50) return { kind: "unconfirmed" };
  const rows = raw.items;
  if (rows.some(row => !row || typeof row.nome !== "string" || typeof row.ativo !== "boolean" ||
      typeof row.id !== "string" || !uuidPattern.test(row.id))) return { kind: "unconfirmed" };
  const matching = rows.filter(row => row.ativo === true && row.nome.trim() === name);
  if (matching.length === 0) return { kind: "missing" };
  if (matching.length !== 1) return { kind: "ambiguous" };
  const row = matching[0];
  const trustedEmail = accountingEmail(identity.email);
  const confirmed = identity.expectedId
    ? uuidPattern.test(identity.expectedId) && row.id.toLowerCase() === identity.expectedId.toLowerCase()
    : Boolean(trustedEmail && accountingEmail(row.email) === trustedEmail);
  return confirmed ? { kind: "found", id: row.id } : { kind: "identity_mismatch" };
}

export function exactSupplierNotice(to: string, reportCode: string, name: string | null, issue: ExactSupplierIssue) {
  if (!accountingEmail(to) || !/^[\w-]{1,60}$/.test(reportCode)) return null;
  const contact = name ? `Nome buscado: "${name}".` : "O nome do solicitante não está preenchido.";
  const detail = issue === "ambiguous" ? "Há mais de um fornecedor ativo com esse nome." :
    issue === "identity_mismatch" ? "O nome foi localizado, mas o fornecedor não corresponde ao cadastro aprovado do solicitante." :
    "Não foi encontrado um fornecedor ativo com esse nome exato.";
  const text = `Relatório ${reportCode}: ${detail} ${contact} A busca usa o nome completo exato. Cadastre em Meus dados o nome como aparece no Conta Azul, incluindo grafia, acentos e abreviações. Se não houver cadastro no Conta Azul, solicite à Controladoria a criação do fornecedor. O relatório continua aprovado, mas não foi lançado.`;
  const escaped = text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
  return { to, subject: "Fornecedor não confirmado | INEPAD Reembolso", text, html: `<p>${escaped}</p>` };
}
