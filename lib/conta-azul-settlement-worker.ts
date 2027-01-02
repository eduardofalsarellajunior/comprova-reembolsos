import { setTimeout as delay } from "node:timers/promises";
import { contaAzulRead, validateContaAzulCompany } from "@/lib/conta-azul";
import { claimCatalog, expectedCnpj, lockedAccessToken, saveWithLock } from "@/lib/conta-azul-server";
import { proveContaAzulSettlement, settlementId, type SettlementWork } from "@/lib/conta-azul-settlement";
import { createAdminSupabase } from "@/lib/supabase/admin";

const root = "https://api-v2.contaazul.com/v1/financeiro/eventos-financeiros";
const horizon = 42_000;

export async function syncContaAzulSettlements(companyId: string) {
  const started = Date.now();
  const admin = createAdminSupabase();
  if (!admin) return { outcome: "not_configured" };
  const lease = await claimCatalog(admin, companyId);
  if (!lease) return { outcome: "unavailable" };
  let checked = 0;
  let confirmed = 0;
  try {
    const connection = lease.connection;
    const erp = connection.external_company_id;
    if (!erp) return { outcome: "unavailable" };
    const { data, error } = await admin.rpc("conta_azul_settlement_work", { p_company: companyId, p_erp: erp, p_limit: 25 });
    if (error || !Array.isArray(data)) return { outcome: "unavailable" };
    if (!data.length) return { outcome: "complete", checked, confirmed };
    const cnpj = await expectedCnpj(admin, companyId);
    if (!cnpj) return { outcome: "unavailable" };
    const token = await lockedAccessToken(admin, connection, lease.id);
    const tenant = validateContaAzulCompany(await contaAzulRead(token, "/v1/pessoas/conta-conectada"), cnpj);
    if (!tenant || tenant.id !== erp) return { outcome: "unavailable" };

    // Explicit GET-only transport. It does not import the dispatch worker or expose a payable writer.
    async function get(path: string) {
      if (Date.now() - started >= horizon) throw new Error("Settlement check deadline.");
      await delay(275);
      const response = await fetch(root + path, {
        method: "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
        headers: { Authorization: "Bearer " + token, Accept: "application/json" },
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error("Settlement check unavailable.");
      return response.json();
    }
    const encoded = (id: string) => {
      if (!settlementId(id)) throw new Error("Invalid settlement identifier.");
      return encodeURIComponent(id);
    };
    for (const work of data as SettlementWork[]) {
      if (Date.now() - started >= horizon - 6000) break;
      const proof = await proveContaAzulSettlement(work, {
        search: (query) => get("/contas-a-pagar/buscar?" + query),
        installment: (id) => get("/parcelas/" + encoded(id)),
        eventInstallments: (id) => get("/" + encoded(id) + "/parcelas"),
      });
      if (proof) {
        const result = await admin.rpc("confirm_conta_azul_report_paid", {
          p_company: companyId, p_erp: erp, p_lock: lease.id, p_report: work.report_id,
          p_installment: proof.installmentId, p_event: proof.eventId, p_total_cents: proof.totalCents,
          p_paid_cents: proof.paidCents, p_balance_cents: proof.balanceCents,
        });
        if (result.error) return { outcome: "unavailable", checked, confirmed };
        if (result.data === true) confirmed++;
      }
      const touched = await admin.from("conta_azul_payable_attempts")
        .update({ settlement_checked_at: new Date().toISOString() })
        .eq("company_id", companyId).eq("erp_company", erp).eq("report_id", work.report_id).eq("state", "confirmed");
      if (touched.error) return { outcome: "unavailable", checked, confirmed };
      checked++;
    }
    return { outcome: checked === data.length ? "complete" : "time_budget", checked, confirmed };
  } catch {
    return { outcome: "unavailable", checked, confirmed };
  } finally {
    await saveWithLock(admin, companyId, lease.id, { lock_id: null, lock_until: null }).catch(() => {});
  }
}
