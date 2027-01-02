import { claimCatalog, expectedCnpj, lockedAccessToken, saveWithLock } from "@/lib/conta-azul-server";
import { contaAzulRead, hasCompleteContaAzulCatalog, validateContaAzulCompany } from "@/lib/conta-azul";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { accountingEmail, classifyExactContaAzulSupplier, controllerMemberId, exactSupplierName, exactSupplierNotice } from "@/lib/conta-azul-supplier";
import { createEmailProvider } from "@/lib/email-server";
import {
  monthOfSend, planContaAzulReimbursement, processApprovedReimbursement, verifyReimbursementInContaAzul,
  type ReimbursementDraft, type ReimbursementMappings, type ReimbursementWork,
} from "@/lib/conta-azul-reimbursement";

// Financial transport is private to the gated worker. No payout, settlement,
// supplier creation, scheduling, redirects or arbitrary URLs are supported.
const base = "https://api-v2.contaazul.com";
const search = "/v1/financeiro/eventos-financeiros/contas-a-pagar/buscar";
const create = "/v1/financeiro/contas-a-pagar";

async function findPage(token: string, query: URLSearchParams) {
  const r = await fetch(base + search + "?" + query, {
    method: "GET", headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(5000),
  });
  if (!r.ok) throw new Error("Consulta financeira não confirmada.");
  return r.json();
}

async function createOpenTitle(token: string, draft: ReimbursementDraft) {
  const r = await fetch(base + create, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000),
    headers: { Authorization: "Bearer " + token, Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(draft),
  });
  // The result is reconciled by a separate GET regardless of this response.
  if (r.status !== 201) throw new Error("Criação não confirmada.");
  await r.body?.cancel().catch(() => {});
}

export async function consumeOneApprovedReimbursement(gate: { companyId: string; after: string; reportId?: string }) {
  const started = Date.now();
  const admin = createAdminSupabase();
  if (!admin) return "not_configured";
  const { data: activation, error: activationError } = await admin.from("conta_azul_automation_activation")
    .select("starts_at").eq("company_id", gate.companyId).eq("enabled", true).maybeSingle();
  const cutoff = Date.parse(activation?.starts_at ?? "");
  if (activationError || !Number.isFinite(cutoff) || cutoff > started) return "disabled";
  gate = { ...gate, after: cutoff > Date.parse(gate.after) ? activation.starts_at : gate.after };
  const lease = await claimCatalog(admin, gate.companyId);
  if (!lease?.connection.external_company_id || !lease.connection.catalog_at ||
      !hasCompleteContaAzulCatalog(lease.connection.catalog)) {
    if (lease) await saveWithLock(admin, gate.companyId, lease.id, { lock_id: null, lock_until: null }).catch(() => {});
    return "catalog_missing";
  }
  const connection = lease.connection;
  const erp = connection.external_company_id;
  const catalog = connection.catalog;
  const catalogAt = connection.catalog_at;
  if (!erp || !catalog || !catalogAt) {
    await saveWithLock(admin, gate.companyId, lease.id, { lock_id: null, lock_until: null }).catch(() => {});
    return "catalog_missing";
  }
  try {
    if (Date.parse(connection.retry_after ?? "") > Date.now()) return "provider_cooldown";
    const { data, error } = await admin.rpc("conta_azul_payable_work", {
      p_company: gate.companyId, p_after: gate.after, p_erp: erp, p_limit: 1,
      ...(gate.reportId ? { p_report: gate.reportId } : {}),
    });
    if (error) return "queue_unavailable";
    const work = (data as ReimbursementWork[] | null)?.[0];
    if (!work) return "no_eligible_report";

    const expected = await expectedCnpj(admin, gate.companyId);
    if (!expected) return "company_not_confirmed";
    const token = await lockedAccessToken(admin, connection, lease.id);
    const tenant = validateContaAzulCompany(await contaAzulRead(token, "/v1/pessoas/conta-conectada"), expected);
    if (!tenant || tenant.id !== erp) return "company_not_confirmed";
    const { data: values, error: mapError } = await admin.from("conta_azul_company_mappings")
      .select("financial_account_id,updated_at").eq("company_id",gate.companyId)
      .eq("external_company_id",erp).maybeSingle();
    const map = values as (ReimbursementMappings & { updated_at: string }) | null;
    let draft: ReimbursementDraft | null = null;
    if (!work.reserved_competence) {
      if (mapError || !map) return "bindings_missing";
      const defer = (notify: boolean) => admin.rpc("defer_conta_azul_supplier", {
        p_report: work.report_id, p_company: gate.companyId, p_erp: erp, p_after: gate.after, p_notice: notify,
      });
      const { data: member, error: memberError } = await admin.from("company_members").select("id,email")
        .eq("company_id",gate.companyId).eq("user_id",work.requester_id).eq("active",true).maybeSingle();
      if (memberError || !member) return "requester_lookup_unavailable";
      const email = accountingEmail(member?.email);
      const [profile, binding] = await Promise.all([
        admin.from("company_member_profiles").select("full_name").eq("company_id",gate.companyId).eq("member_id",member.id).maybeSingle(),
        admin.from("conta_azul_supplier_expectations").select("supplier_id").eq("company_id",gate.companyId)
          .eq("member_id",member.id).eq("erp_company",erp).maybeSingle(),
      ]);
      if (profile.error || binding.error) return "requester_lookup_unavailable";
      const name = exactSupplierName(profile.data?.full_name);
      const supplier = name
        ? classifyExactContaAzulSupplier(await contaAzulRead(token, "/v1/pessoas", new URLSearchParams({
          pagina: "1", tamanho_pagina: "50", tipo_perfil: "Fornecedor", nomes: name,
        })), { name, expectedId: binding.data?.supplier_id ?? null, email })
        : { kind: "name_missing" } as const;
      if (supplier.kind !== "found") {
        if (supplier.kind === "unconfirmed") {
          await defer(false);
          return "supplier_not_confirmed";
        }
        const issue = supplier.kind;
        const provider = process.env.CONTA_AZUL_SUPPLIER_NOTICE_ENABLED === "true" ? createEmailProvider(process.env) : null;
        const controllerId = controllerMemberId(process.env);
        const controller = provider && controllerId ? await admin.from("company_members").select("email")
          .eq("id",controllerId).eq("company_id",gate.companyId).eq("active",true).eq("role","admin").maybeSingle() : null;
        const controllerEmail = accountingEmail(controller?.data?.email);
        // Two separate messages avoid disclosing the address of either recipient.
        const recipients = [["requester",email],["controller",controllerEmail]] as const;
        const claim = await defer(Boolean(provider && email && controllerEmail));
        if (claim.error) return "supplier_pending_not_recorded";
        const recorded = await admin.rpc("record_conta_azul_exact_supplier_issue", {
          p_report:work.report_id,p_company:gate.companyId,p_erp:erp,p_after:gate.after,p_issue:issue,p_name:name,
        });
        if (recorded.error || recorded.data !== true) return "supplier_pending_not_recorded";
        if (!provider || claim.data !== true) return supplier.kind === "missing" ? "supplier_missing" : "supplier_not_confirmed";
        const delivery = await Promise.all(recipients.filter(([kind,to]) => kind !== "controller" || to !== email)
          .map(async ([kind,to]) => {
            const message = to ? exactSupplierNotice(to,work.report_code,name,issue) : null;
            return message ? provider.send(message,`inepad-conta-azul-supplier-exact/${work.report_id}/${kind}`) : null;
          }));
        const sent = delivery.length > 0 && delivery.every(item => item?.success === true);
        const state = sent ? "sent" : delivery.some(item => item?.success === false && item.retryable) ? "pending" : "failed";
        const { error } = await admin.from("conta_azul_supplier_checks").update({ notice_state: state })
          .eq("report_id",work.report_id).eq("erp_company",erp).eq("notice_state","pending");
        return error ? "supplier_notice_unconfirmed" : sent ? "supplier_notice_sent" : "supplier_notice_not_sent";
      }
      try { draft = planContaAzulReimbursement(work, catalog, map, supplier.id, new Date()); }
      catch { return "bindings_or_report_invalid"; }
    }
    const hasTime = () => Date.now() - started < 38_000;
    let verifiedInstallmentId: string | undefined;
    return await processApprovedReimbursement(work, draft, {
      lookup: (competence) => verifyReimbursementInContaAzul((query) => {
        if (!hasTime()) throw new Error("Tempo de reconciliação esgotado.");
        return findPage(token, query);
      }, work, competence, (id) => { verifiedInstallmentId = id; }),
      reserve: async (competence) => {
        if (!hasTime() || !map || competence !== monthOfSend(new Date())) return false;
        const result = await admin.rpc("reserve_conta_azul_payable", {
          p_report:work.report_id, p_company:gate.companyId, p_erp:erp, p_approval:work.approval_id,
          p_approved_at:work.approved_at, p_after:gate.after, p_competence:competence,
          p_catalog_at:catalogAt, p_mapped_at:map.updated_at,
        });
        return !result.error && result.data === true;
      },
      create: async (payload) => {
        if (!hasTime() || payload.data_competencia !== monthOfSend(new Date())) throw new Error("Janela de envio expirou.");
        await createOpenTitle(token, payload);
      },
      record: async (state) => {
        const result = await admin.from("conta_azul_payable_attempts")
          .update({ state, checked_at: new Date().toISOString(),
            ...(state === "confirmed" && verifiedInstallmentId ? { erp_installment_id: verifiedInstallmentId } : {}) })
          .eq("report_id",work.report_id).eq("company_id",gate.companyId).eq("erp_company",erp).neq("state","confirmed");
        if (result.error) throw new Error("Resultado não persistido; reconciliar sem reenviar.");
      },
    });
  } finally {
    await saveWithLock(admin, gate.companyId, lease.id, { lock_id:null, lock_until:null }).catch(() => {});
  }
}
