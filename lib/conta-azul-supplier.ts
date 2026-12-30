// Server-side only: the matching e-mail comes from the active company membership,
// not report input, editable profile fields or a name search.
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
