"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { api, CatalogItem, Company, loadMyCompanies, Member, money, supabase } from "@/lib/workspace-browser";
import { DOCUMENTS_BUCKET } from "@/lib/supabase/config";
import { equalProjectAllocations, formatBrlInput, formatPercentageInput, hasExpenseFields, normalizeProjectAllocations, parseAllocationPercentage, parsePositiveBrl, REPORT_CURRENCY, validExpenseDescription } from "@/lib/report-validation";
import ReceiptWorkspace from "./receipt-workspace";
import GeoapifyRoutePicker, { GeoapifyAddressField } from "./geoapify-route-picker";
import BrlInput from "./brl-input";
import { MAX_MILEAGE_STOPS, type MapPoint, type RoutePoint } from "@/lib/mileage-route";
import { GEOAPIFY_MAP_ENDPOINT, type GeoapifyRoute } from "@/lib/geoapify-maps";
import { fillProjectCostCenters, type ReportCostCenterCatalog } from "@/lib/report-cost-centers";
import { openReportsFirst, reportStatusLabels, visibleReportStatus } from "@/lib/report-status";
import ReportStatusBadge from "../report-status-badge";

type Report = {
  id: string; company_id: string; owner_id: string; name: string; description: string; notes: string;
  status: string; total_amount: number | string; currency: string;
  period_start: string | null; period_end: string | null;
  cost_center_id: string | null; project_id: string | null; payment_method_id: string | null; approval_flow_id: string | null;
  rejection_reason: string | null; created_at: string; updated_at: string;
  report_code: string | null; submitted_at: string | null;
  report_expenses: { expense_id: string; position: number }[];
  projects?: { name: string } | null;
  report_projects?: { project_id: string; allocation_percentage: number | string; position: number; conta_azul_cost_center_id?: string | null; projects?: { name: string } | null }[];
  payment_methods?: { name: string } | null;
};
type Expense = {
  id: string; receipt_id: string | null; user_id: string; supplier: string; expense_date: string | null;
  entry_source: "manual" | "ocr";
  amount: number | string | null; currency: string; category: string; description: string;
  receipts: { file_name: string; storage_path: string } | null;
  expense_mileage_details?: { origin: string; destination: string; intermediate_stops: string[] } | null;
};
type ProjectAllocationForm = { projectId: string; percentage: string; costCenterId?: string };
type Form = { name: string; description: string; notes: string; projectAllocations: ProjectAllocationForm[]; paymentMethodId: string };
type MileagePolicy = { id: string; is_default: boolean; rate_per_km: number | string | null; max_km: number | string | null; requires_manual_receipt: boolean | null; active: boolean };
type MileageLink = { member_id: string; policy_id: string };
type SupplierAlert = { report_id: string; report_code: string | null; issue: string; searched_name: string | null };
const supplierAlertReasons: Record<string, string> = {
  missing: "Não encontramos um fornecedor ativo com o nome exato.",
  ambiguous: "Há mais de um fornecedor ativo com esse nome. A Controladoria precisa conferir o cadastro.",
  identity_mismatch: "O nome foi encontrado, mas não foi possível confirmar que o fornecedor pertence ao solicitante.",
  name_missing: "O cadastro do solicitante está sem nome completo.",
  previous_check: "A verificação anterior não confirmou o fornecedor.",
};
const emptyForm: Form = { name: "", description: "", notes: "", projectAllocations: [], paymentMethodId: "" };
const emptyManual = { supplier: "", date: "", amount: "", category: "", description: "" };
const emptyMileage = {
  date: "", distance: "", source: "manual" as "manual" | "geoapify",
  points: [{ id: 0, label: "" }, { id: 1, label: "" }] as RoutePoint[], nextPointId: 2,
  mapResult: null as GeoapifyRoute | null,
};
function formFromReport(report: Report): Form {
  const saved = [...(report.report_projects || [])].sort((a, b) => a.position - b.position);
  return {
    name: report.name,
    description: report.description,
    notes: report.notes,
    projectAllocations: saved.length
      ? saved.map((item) => ({ projectId: item.project_id, percentage: formatPercentageInput(item.allocation_percentage),
        ...(item.conta_azul_cost_center_id ? { costCenterId: item.conta_azul_cost_center_id } : {}) }))
      : report.project_id ? [{ projectId: report.project_id, percentage: "100,00" }] : [],
    paymentMethodId: report.payment_method_id || "",
  };
}

export default function ReportsWorkspace({ reportId = "" }: { reportId?: string }) {
  const router = useRouter();
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [companies, setCompanies] = useState<{ company: Company; role: string }[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [reports, setReports] = useState<Report[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [projects, setProjects] = useState<CatalogItem[]>([]);
  const [costCatalog, setCostCatalog] = useState<{ companyId: string; data?: ReportCostCenterCatalog; error?: boolean }>();
  const [supplierAlerts, setSupplierAlerts] = useState<{ key: string; alerts: SupplierAlert[] }>();
  const [methods, setMethods] = useState<CatalogItem[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<CatalogItem[]>([]);
  const [mileagePolicies, setMileagePolicies] = useState<MileagePolicy[]>([]);
  const [mileageLinks, setMileageLinks] = useState<MileageLink[]>([]);
  const [manual, setManual] = useState(emptyManual);
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [editingExpenseId, setEditingExpenseId] = useState("");
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [addExpenseOpen, setAddExpenseOpen] = useState(false);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [mileageModalOpen, setMileageModalOpen] = useState(false);
  const [detailsEditing, setDetailsEditing] = useState(false);
  const [mileage, setMileage] = useState(emptyMileage);
  const [geoapifyConfigured, setGeoapifyConfigured] = useState<boolean | null>(null);
  const [mileageFile, setMileageFile] = useState<File | null>(null);
  const [newForm, setNewForm] = useState<Form>(emptyForm);
  const [editOverride, setEditOverride] = useState<{ reportId: string; form: Form } | null>(null);
  const [selectedExpenses, setSelectedExpenses] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const company = companies.find((entry) => entry.company.id === companyId)?.company;
  const supplierAlertsKey = companyId + ":" + reportId;
  const visibleSupplierAlerts = supplierAlerts?.key === supplierAlertsKey ? supplierAlerts.alerts : [];
  const currentCostCatalog = costCatalog?.companyId === companyId ? costCatalog : undefined;
  const costCenters = currentCostCatalog?.data?.centers ?? [];
  const centerDefaults = currentCostCatalog?.data?.defaults ?? [];
  const activeReport = reports.find((report) => report.id === reportId && report.company_id === companyId && visibleReportStatus(report.status));
  const savedForm = activeReport ? formFromReport(activeReport) : emptyForm;
  const editForm = editOverride?.reportId === activeReport?.id ? editOverride?.form || savedForm : savedForm;
  const pendingCenterDefaults = savedForm.projectAllocations.some((item) => !item.costCenterId && centerDefaults.some((entry) => entry.projectId === item.projectId));
  const visibleReports = useMemo(() => openReportsFirst(reports.filter((report) => {
    const status = visibleReportStatus(report.status);
    return report.company_id === companyId && status && (statusFilter === "all" || status === statusFilter)
      && report.name.toLowerCase().includes(search.toLowerCase());
  })), [reports, companyId, statusFilter, search]);
  const linkedIds = new Set(reports.flatMap((report) => report.report_expenses || []).map((item) => item.expense_id));
  const available = expenses.filter((expense) => expense.user_id === userId && !linkedIds.has(expense.id) && hasExpenseFields(expense) && expenseCategories.some((entry) => entry.name === expense.category));
  const reportExpenses = (activeReport?.report_expenses || []).map((item) => expenses.find((expense) => expense.id === item.expense_id)).filter((item): item is Expense => Boolean(item));
  const editable = !!activeReport && activeReport.currency === REPORT_CURRENCY && activeReport.owner_id === userId && ["draft", "rejected"].includes(activeReport.status);
  const isDirty = !!activeReport && JSON.stringify(editForm) !== JSON.stringify(savedForm);
  const allExpensesLoaded = !!activeReport?.report_expenses.length && reportExpenses.length === activeReport.report_expenses.length;
  const allExpensesValid = allExpensesLoaded && reportExpenses.every(hasExpenseFields);
  const currentMember = members.find((member) => member.user_id === userId);
  const linkedMileagePolicyId = mileageLinks.find((link) => link.member_id === currentMember?.id)?.policy_id;
  const defaultMileagePolicy = mileagePolicies.find((policy) => policy.is_default && policy.active);
  const specificMileagePolicy = mileagePolicies.find((policy) => policy.id === linkedMileagePolicyId && policy.active);
  const mileageRate = Number(specificMileagePolicy?.rate_per_km ?? defaultMileagePolicy?.rate_per_km ?? 0);
  const mileagePointsReady = mileage.points.every((point) => point.label.trim().length >= 2);
  const mileageDistance = mileage.source === "manual" ? parsePositiveBrl(mileage.distance) : mileage.mapResult?.distanceKm;
  const mileageReceiptRequired = specificMileagePolicy?.requires_manual_receipt ?? defaultMileagePolicy?.requires_manual_receipt ?? false;
  const mileageMapActive = mileage.source === "geoapify" && geoapifyConfigured === true;
  const mileageMapPointsReady = mileage.points.every((point) => !!point.coordinates);
  const validForm = (form: Form) => {
    const allocations = normalizeProjectAllocations(form.projectAllocations);
    return !!form.name.trim() && !!allocations
      && allocations.every((allocation) => projects.some((item) => item.id === allocation.projectId))
      && methods.some((item) => item.id === form.paymentMethodId);
  };

  useEffect(() => {
    if (!companyId) return;
    const controller = new AbortController();
    void api<ReportCostCenterCatalog>(`/api/reports/conta-azul-cost-centers?companyId=${encodeURIComponent(companyId)}`, { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setCostCatalog({ companyId, data }); })
      .catch(() => { if (!controller.signal.aborted) setCostCatalog({ companyId, error: true }); });
    return () => controller.abort();
  }, [companyId]);

  useEffect(() => {
    if (!companyId) return;
    const controller = new AbortController();
    const query = new URLSearchParams({ companyId, ...(reportId ? { reportId } : {}) });
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void api<{ alerts: SupplierAlert[] }>(`/api/reports/conta-azul-supplier-alerts?${query}`, { signal: controller.signal })
        .then(({ alerts }) => { if (!controller.signal.aborted) setSupplierAlerts({ key: supplierAlertsKey, alerts }); })
        .catch(() => { /* Supplier alerts must not block opening or editing a report. */ });
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    const timer = window.setInterval(refresh, 60_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [companyId, reportId, supplierAlertsKey]);

  const refreshData = useCallback(async (id: string) => {
    const [reportResult, expenseResult, memberResult, projectResult, methodResult, categoryResult, mileageResult, mileageLinkResult] = await Promise.all([
      api<{ reports: Report[] }>("/api/reports")
        .then((payload) => ({ payload, error: null as Error | null }))
        .catch((error: unknown) => ({
          payload: { reports: [] as Report[] },
          error: error instanceof Error ? error : new Error("Não foi possível carregar os relatórios."),
        })),
      supabase.from("expenses").select("id,receipt_id,user_id,supplier,expense_date,amount,currency,category,description,entry_source,receipts(file_name,storage_path),expense_mileage_details(origin,destination,intermediate_stops)").order("expense_date", { ascending: false }),
      supabase.from("company_members").select("*").eq("company_id", id),
      supabase.rpc<CatalogItem[]>("list_report_projects", { p_company_id: id }),
      supabase.from("payment_methods").select("*").eq("company_id", id).eq("active", true).order("name"),
      supabase.from("expense_categories").select("*").eq("company_id", id).eq("active", true).order("name"),
      supabase.from("mileage_policies").select("id,is_default,rate_per_km,max_km,requires_manual_receipt,active").eq("company_id", id).eq("active", true).order("is_default", { ascending: false }),
      supabase.from("mileage_policy_members").select("member_id,policy_id").eq("company_id", id),
    ]);
    if (expenseResult.error || memberResult.error || projectResult.error || methodResult.error || categoryResult.error || mileageResult.error || mileageLinkResult.error) throw new Error("Não foi possível carregar os dados do relatório.");
    const reportPayload = reportResult.payload;
    if (!reportResult.error) {
      setReports(reportPayload.reports);
      const linkedExpenseIds = new Set(reportPayload.reports.flatMap((report) => report.report_expenses || []).map((row) => row.expense_id));
      setSelectedExpenses((current) => current.filter((expenseId) => !linkedExpenseIds.has(expenseId)));
    }
    setExpenses((expenseResult.data || []) as Expense[]);
    setMembers((memberResult.data || []) as Member[]);
    setProjects((projectResult.data || []) as CatalogItem[]);
    setMethods((methodResult.data || []) as CatalogItem[]);
    setExpenseCategories((categoryResult.data || []) as CatalogItem[]);
    setMileagePolicies((mileageResult.data || []) as MileagePolicy[]);
    setMileageLinks((mileageLinkResult.data || []) as MileageLink[]);
    if (reportResult.error) throw reportResult.error;
    return reportPayload.reports || [];
  }, []);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      setUserId(data.user.id);
      const entries = await loadMyCompanies(data.user.id);
      const id = entries[0]?.company.id || "";
      setCompanies(entries); setCompanyId(id);
      if (id) {
        const loadedReports = await refreshData(id);
        const requested = reportId ? loadedReports.find((report) => report.id === reportId) : null;
        if (requested && requested.company_id !== id && entries.some((entry) => entry.company.id === requested.company_id)) {
          setCompanyId(requested.company_id);
          await refreshData(requested.company_id);
        }
      }
    }).catch((error) => setNotice(error instanceof Error ? error.message : "Não foi possível carregar sua conta.")).finally(() => setLoading(false));
  }, [refreshData, reportId]);

  async function run(action: () => Promise<unknown>) {
    setBusy(true); setNotice("");
    try { await action(); } catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível concluir."); }
    finally { setBusy(false); }
  }

  function resetManual() { setManual(emptyManual); setManualFile(null); setEditingExpenseId(""); }

  function switchCompany(id: string) {
    setCompanyId(id);
    router.replace("/relatorios");
    setNewForm(emptyForm);
    setMembers([]);
    setProjects([]);
    setMethods([]);
    setExpenseCategories([]);
    void run(() => refreshData(id));
  }

  function setEditForm(form: Form) {
    if (activeReport) setEditOverride({ reportId: activeReport.id, form });
  }

  function payload(form: Form) {
    return {
      name: form.name.trim(), description: form.description.trim(), notes: form.notes.trim(),
      projects: normalizeProjectAllocations(form.projectAllocations), paymentMethodId: form.paymentMethodId,
    };
  }

  function toggleProject(form: Form, projectId: string, selected: boolean) {
    const ids = selected
      ? [...form.projectAllocations.map((item) => item.projectId), projectId]
      : form.projectAllocations.map((item) => item.projectId).filter((id) => id !== projectId);
    const centersByProject = new Map(form.projectAllocations.map((item) => [item.projectId, item.costCenterId]));
    return { ...form, projectAllocations: equalProjectAllocations(ids).map((item) => ({
      ...item, costCenterId: centersByProject.get(item.projectId),
    })) };
  }

  function changeProjectPercentage(form: Form, projectId: string, percentage: string) {
    return { ...form, projectAllocations: form.projectAllocations.map((item) => item.projectId === projectId ? { ...item, percentage } : item) };
  }

  function allocationTotal(form: Form) {
    return form.projectAllocations.reduce((total, item) => total + Math.round((parseAllocationPercentage(item.percentage) || 0) * 100), 0) / 100;
  }

  function allocationName(projectId: string) {
    return projects.find((item) => item.id === projectId)?.name
      || activeReport?.report_projects?.find((item) => item.project_id === projectId)?.projects?.name
      || (activeReport?.project_id === projectId ? activeReport.projects?.name : null)
      || "Projeto anterior indisponível";
  }

  async function createReport() {
    if (!validForm(newForm)) return;
    await run(async () => {
      const result = await api<{ report: Report }>("/api/reports", { method: "POST", body: JSON.stringify({ companyId, ...payload(newForm) }) });
      setNewForm(emptyForm); await refreshData(companyId); router.push(`/relatorios/${encodeURIComponent(result.report.id)}`);
    });
  }
  async function saveReport() {
    if (!activeReport || !validForm(editForm)) return;
    await run(async () => { await api(`/api/reports/${activeReport.id}`, { method: "PATCH", body: JSON.stringify(payload(editForm)) }); await refreshData(companyId); setEditOverride(null); setDetailsEditing(false); setNotice("Relatório atualizado."); });
  }
  async function attachExpenses() {
    if (!activeReport || !editable) return;
    const expenseIds = selectedExpenses.filter((id) => available.some((expense) => expense.id === id));
    if (!expenseIds.length) return;
    await run(async () => { await api(`/api/reports/${activeReport.id}/expenses`, { method: "POST", body: JSON.stringify({ expenseIds }) }); setSelectedExpenses([]); setAssignModalOpen(false); await refreshData(companyId); setNotice("Despesas adicionadas ao relatório."); });
  }
  async function removeExpense(expenseId: string) {
    if (!activeReport) return;
    await run(async () => { await api(`/api/reports/${activeReport.id}/expenses`, { method: "DELETE", body: JSON.stringify({ expenseId }) }); await refreshData(companyId); setNotice("Despesa retirada do relatório."); });
  }
  async function submitReport() {
    if (!activeReport || !editable || isDirty || !allExpensesValid || !validForm(editForm)) return;
    if (!window.confirm("Enviar este relatório para aprovação? Ele ficará bloqueado para edição até ser rejeitado ou aprovado.")) return;
    await run(async () => {
      if (pendingCenterDefaults) {
        // Ask the server to fill the saved allocation, not a stale form snapshot.
        await api(`/api/reports/${activeReport.id}`, { method: "PATCH", body: "{}" });
      }
      await api(`/api/reports/${activeReport.id}/submit`, { method: "POST" });
      await refreshData(companyId);
      setNotice("Relatório enviado para aprovação.");
    });
  }
  async function withdrawReport() {
    if (!activeReport || !window.confirm("Retirar o relatório da aprovação? Um novo envio começará novamente pela primeira etapa.")) return;
    await run(async () => {
      const { error } = await supabase.rpc("withdraw_report", { p_report_id: activeReport.id });
      if (error) throw new Error(error.message);
      await refreshData(companyId); setNotice("Relatório retirado da aprovação. Você já pode editá-lo.");
    });
  }
  function editManualExpense(expense: Expense) {
    setEditingExpenseId(expense.id);
    setManual({ supplier: expense.supplier, date: expense.expense_date || "", amount: formatBrlInput(expense.amount), category: expense.category, description: expense.description });
    setManualFile(null);
    setManualModalOpen(true);
  }
  async function saveManualExpense() {
    if (!activeReport || !editable) return;
    await run(async () => {
      const amount = parsePositiveBrl(manual.amount);
      if (!manual.supplier.trim() || !manual.date || !manual.category || amount === null || !validExpenseDescription(manual.description)) throw new Error("Informe fornecedor, data, tipo de despesa, descrição e um valor positivo em reais.");
      if (editingExpenseId) {
        const { data, error } = await supabase.from("expenses").update({
          supplier: manual.supplier.trim(), expense_date: manual.date, amount, category: manual.category, description: manual.description.trim(), updated_at: new Date().toISOString(),
        }).eq("id", editingExpenseId).eq("user_id", userId).eq("entry_source", "manual").select("id").maybeSingle();
        if (error || !data) throw new Error("Não foi possível atualizar a despesa manual.");
      } else {
        let receiptId: string | null = null;
        let path = "";
        if (company?.require_receipt && !manualFile) throw new Error("Sua empresa exige um comprovante.");
        if (manualFile) {
          if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(manualFile.type) || !manualFile.size || manualFile.size > 20 * 1024 * 1024) throw new Error("Use uma imagem JPG, PNG, WebP ou PDF de até 20 MB.");
          const fileName = manualFile.name.replace(/[^a-zA-Z0-9._-]/g, "-");
          path = `${userId}/${crypto.randomUUID()}-${fileName}`;
          const { error } = await supabase.storage.from(DOCUMENTS_BUCKET).upload(path, manualFile, { contentType: manualFile.type, upsert: false });
          if (error) throw new Error("Não foi possível armazenar o comprovante.");
          const { data, error: receiptError } = await supabase.from("receipts").insert({
            user_id: userId, file_name: manualFile.name, storage_path: path, mime_type: manualFile.type, size_bytes: manualFile.size, status: "completed",
          }).select("id").single();
          if (receiptError || !data) {
            await supabase.storage.from(DOCUMENTS_BUCKET).remove([path]);
            throw new Error("Não foi possível registrar o comprovante.");
          }
          receiptId = data.id;
        }
        const { error } = await supabase.rpc("add_manual_report_expense", {
          p_report_id: activeReport.id, p_supplier: manual.supplier, p_date: manual.date,
          p_amount: amount, p_category: manual.category, p_description: manual.description, p_receipt_id: receiptId,
        });
        if (error) {
          if (receiptId) {
            const { data: removed } = await supabase.from("receipts").delete().eq("id", receiptId).select("id");
            if (removed?.length) await supabase.storage.from(DOCUMENTS_BUCKET).remove([path]);
          }
          throw new Error(error.message);
        }
      }
      resetManual(); setManualModalOpen(false); await refreshData(companyId); setNotice("Despesa manual salva.");
    });
  }
  function setMileagePoint(point: RoutePoint) {
    setMileage((current) => ({ ...current, mapResult: null, points: current.points.map((item) => item.id === point.id ? point : item) }));
    setNotice("");
  }

  function openMileageMap() {
    setMileage((current) => ({ ...current, source: "geoapify" }));
    setNotice("");
    if (geoapifyConfigured === true) return;
    void run(async () => {
      const { configured } = await api<{ configured: boolean }>(GEOAPIFY_MAP_ENDPOINT, {
        method: "POST", body: JSON.stringify({ action: "status" }),
      });
      setGeoapifyConfigured(configured);
    });
  }

  function pickMileagePoint(coordinates: MapPoint) {
    if (busy) return;
    const index = mileage.points.findIndex((item) => !item.label.trim());
    if (index < 0) return;
    setMileagePoint({ id: mileage.points[index].id, coordinates,
      label: `Ponto ${String.fromCharCode(65 + index)} (${coordinates.latitude.toFixed(6)}, ${coordinates.longitude.toFixed(6)})` });
  }

  async function calculateMileageRoute() {
    if (!mileageMapPointsReady || busy) return;
    await run(async () => {
      const points = mileage.points.map(({ coordinates }) => coordinates);
      setMileage((current) => ({ ...current, mapResult: null }));
      const result = await api<GeoapifyRoute>(GEOAPIFY_MAP_ENDPOINT, {
        method: "POST",
        body: JSON.stringify({ action: "route", points }),
      });
      setMileage((current) => ({ ...current, mapResult: result }));
      setNotice(`Distância calculada pelo Geoapify: ${formatBrlInput(result.distanceKm)} km.`);
    });
  }
  async function saveMileageExpense() {
    if (!activeReport || !editable || !mileageRate || busy) return;
    await run(async () => {
      const distance = mileageDistance;
      if (!mileage.date || !mileagePointsReady) throw new Error("Informe a data, a origem, o destino e todas as paradas adicionadas.");
      if (mileage.source === "geoapify" && !mileage.mapResult) throw new Error("Calcule a distância pelo mapa antes de salvar.");
      if (!distance || distance <= 0) throw new Error("Informe uma distância positiva.");
      const labels = mileage.points.map((point) => point.label.trim());
      let receiptId: string | null = null;
      let path = "";
      try {
        if (mileageFile) {
          if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(mileageFile.type) || !mileageFile.size || mileageFile.size > 20 * 1024 * 1024) throw new Error("Use uma imagem JPG, PNG, WebP ou PDF de até 20 MB.");
          path = `${userId}/${crypto.randomUUID()}-${mileageFile.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
          const { error: uploadError } = await supabase.storage.from(DOCUMENTS_BUCKET).upload(path, mileageFile, { contentType: mileageFile.type, upsert: false });
          if (uploadError) throw new Error("Não foi possível armazenar o comprovante.");
          const { data, error } = await supabase.from("receipts").insert({ user_id: userId, file_name: mileageFile.name, storage_path: path, mime_type: mileageFile.type, size_bytes: mileageFile.size, status: "completed" }).select("id").single();
          if (error || !data) throw new Error("Não foi possível registrar o comprovante.");
          receiptId = data.id;
        }
        const { error } = await supabase.rpc("add_mileage_itinerary_expense", {
          p_report_id: activeReport.id, p_date: mileage.date, p_origin: labels[0], p_destination: labels.at(-1),
          p_intermediate_stops: labels.slice(1, -1),
          p_distance_km: distance, p_source: mileage.source, p_provider_distance_meters: mileage.source === "geoapify" ? mileage.mapResult?.distanceMeters : null,
          p_receipt_id: receiptId,
        });
        if (error) throw new Error(error.message);
      } catch (error) {
        if (receiptId) await supabase.from("receipts").delete().eq("id", receiptId);
        if (path) await supabase.storage.from(DOCUMENTS_BUCKET).remove([path]);
        throw error;
      }
      setMileage(emptyMileage); setMileageFile(null); setMileageModalOpen(false);
      await refreshData(companyId); setNotice("Percurso adicionado ao relatório.");
    });
  }
  async function deleteReport() {
    if (!activeReport || !window.confirm(`Excluir o relatório “${activeReport.name}”? As despesas voltarão a ficar disponíveis.`)) return;
    await run(async () => { await api(`/api/reports/${activeReport.id}`, { method: "DELETE" }); await refreshData(companyId); router.push("/relatorios"); });
  }
  async function openReceipt(expense: Expense) {
    if (!expense.receipts?.storage_path) return;
    const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).createSignedUrl(expense.receipts.storage_path, 300);
    if (error || !data?.signedUrl) { setNotice("Não foi possível abrir o comprovante."); return; }
    window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  function reportFields(form: Form, setForm: (form: Form) => void, disabled = false) {
    const total = allocationTotal(form);
    return <div className="settingsGrid">
      <label>Nome do relatório<input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} disabled={disabled} placeholder="Ex.: Visita ao cliente — novembro" /></label>
      <label>Descrição<input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} disabled={disabled} placeholder="Finalidade da viagem ou evento" /></label>
      <label>Forma de pagamento<select required value={form.paymentMethodId} onChange={(event) => setForm({ ...form, paymentMethodId: event.target.value })} disabled={disabled}><option value="">Selecione uma forma de pagamento</option>{form.paymentMethodId && !methods.some((item) => item.id === form.paymentMethodId) && <option value={form.paymentMethodId} disabled>{activeReport?.payment_methods?.name || "Forma anterior indisponível"}</option>}{methods.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <fieldset className="wideField reportProjectField" disabled={disabled}>
        <legend>Projetos</legend>
        <p className="muted">Selecione um ou mais projetos. Ao alterar a seleção, o sistema sugere uma divisão igual.</p>
        {currentCostCatalog?.data?.connected && <p className="muted">O centro de custo aprovado aparece automaticamente para cada projeto, inclusive em rateios. Se não houver um vínculo ativo, selecione o centro correspondente.</p>}
        {currentCostCatalog?.error && <p className="muted" role="status">Centros de custo indisponíveis. Recarregue a página antes de enviar um relatório de reembolso.</p>}
        <div className="reportProjectOptions">{projects.map((project) => {
          const checked = form.projectAllocations.some((item) => item.projectId === project.id);
          return <label key={project.id}><input type="checkbox" checked={checked} onChange={(event) => setForm(toggleProject(form, project.id, event.target.checked))} />{project.name}</label>;
        })}</div>
        {!!form.projectAllocations.length && <div className="reportAllocationList">{fillProjectCostCenters(form.projectAllocations, centerDefaults).map((allocation) => {
          const defaultId = centerDefaults.find((entry) => entry.projectId === allocation.projectId)?.costCenterId;
          const automatic = !!defaultId && defaultId === allocation.costCenterId;
          return <div className="reportAllocationRow" key={allocation.projectId}>
          <span>{allocationName(allocation.projectId)}</span>
          <label><span className="srOnly">Percentual de {allocationName(allocation.projectId)}</span><input inputMode="decimal" value={allocation.percentage} onChange={(event) => setForm(changeProjectPercentage(form, allocation.projectId, event.target.value))} onBlur={(event) => { const parsed = parseAllocationPercentage(event.target.value); if (parsed !== null) setForm(changeProjectPercentage(form, allocation.projectId, formatPercentageInput(parsed))); }} aria-invalid={parseAllocationPercentage(allocation.percentage) === null} /><b>%</b></label>
          {!projects.some((item) => item.id === allocation.projectId) && !disabled && <button type="button" onClick={() => setForm(toggleProject(form, allocation.projectId, false))}>Remover</button>}
          {(currentCostCatalog?.data?.connected || allocation.costCenterId) && <label className="reportCostCenter">
            <span>Centro de custo · {allocationName(allocation.projectId)}</span>
            <select value={allocation.costCenterId ?? ""} disabled={automatic} onChange={(event) => {
              const costCenterId = event.target.value || undefined;
              setForm({ ...form, projectAllocations: form.projectAllocations.map((item) =>
                item.projectId === allocation.projectId ? { ...item, costCenterId } : item) });
            }}>
              <option value="">Selecione o centro de custo</option>
              {allocation.costCenterId && !costCenters.some((center) => center.id === allocation.costCenterId) &&
                <option value={allocation.costCenterId} disabled>Centro anterior indisponível</option>}
              {costCenters.map((center) => <option key={center.id} value={center.id}>{center.name}</option>)}
            </select>
            {automatic && <small>Preenchido pelo vínculo do projeto</small>}
          </label>}
        </div>; })}</div>}
        <p className={Math.abs(total - 100) < 0.001 ? "allocationTotal allocationTotalValid" : "allocationTotal allocationTotalInvalid"}>Total: {formatPercentageInput(total)}% {Math.abs(total - 100) < 0.001 ? "— divisão válida" : "— deve somar 100,00%"}</p>
      </fieldset>
      <label className="wideField">Observações<textarea value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} disabled={disabled} placeholder="Informações úteis para quem vai aprovar" /></label>
    </div>;
  }

  if (loading) return <main className="authShell"><div className="authCard">Carregando relatórios…</div></main>;
  if (!userId) return <main className="authShell"><div className="authCard"><h2>Entre no INEPAD Reembolso</h2><p>Entre na sua conta para criar e acompanhar relatórios.</p><Link className="primary" href="/login">Ir para o login</Link></div></main>;
  return <main style={{ "--company-accent": company?.brand_color || "#174f84" } as CSSProperties}>
    <section className="results reportWorkspace">
      <div className="resultsHeader"><div><span className="sectionNumber">Prestação de contas</span><h1>{reportId ? "Relatório de reembolso" : "Relatórios de reembolso"}</h1><p>{reportId ? "Confira as despesas e acompanhe a aprovação e o pagamento." : "Organize despesas, personalize o relatório e acompanhe cada etapa."}</p></div>{reportId ? <Link className="settingsButton" href="/relatorios">← Voltar para relatórios</Link> : <Link className="settingsButton" href="/configuracoes?secao=dados-empresa">Configurar empresa →</Link>}</div>
      {notice && !mileageModalOpen && !manualModalOpen && !assignModalOpen && <p className="notice reportNotice" role="status">{notice}</p>}
      {visibleSupplierAlerts.length > 0 && <section className="reportCard" aria-label="Pendências de fornecedor no Conta Azul">
        <h2>Fornecedor pendente no Conta Azul</h2>
        <p>O lançamento está pendente. A busca usa o <strong>nome completo exato</strong>. Cadastre em Meus dados o nome como aparece no Conta Azul, com a mesma grafia, acentos e abreviações. Se o fornecedor ainda não existir, peça à Controladoria que o cadastre.</p>
        <ul>{visibleSupplierAlerts.map((alert) => <li key={alert.report_id}>
          {reportId ? <strong>{alert.report_code || "Este relatório"}</strong> : <Link href={`/relatorios/${encodeURIComponent(alert.report_id)}`}>{alert.report_code || "Abrir relatório"}</Link>}
          {" — "}{supplierAlertReasons[alert.issue] ?? "Fornecedor ainda não confirmado."}
          {alert.searched_name && <> Nome buscado: <strong>{alert.searched_name}</strong>.</>}
        </li>)}</ul>
      </section>}
      {!companies.length ? <section className="reportCard"><h2>Seu acesso ainda não está vinculado a uma empresa</h2><p className="muted">Seu login está pronto. Informe à equipe INEPAD o mesmo e-mail que você usou para entrar. Um administrador libera seu vínculo e define seus projetos e aprovadores.</p><p className="muted">Depois da liberação, atualize esta página.</p><Link href="/configuracoes?secao=dados-empresa" className="settingsButton">Configurar uma nova empresa</Link></section> : reportId ? <>
        {!activeReport ? <section className="reportCard"><h2>Relatório não encontrado</h2><p className="muted">O relatório não existe ou você não possui acesso a ele.</p><Link className="primary" href="/relatorios">Voltar para relatórios</Link></section> : <>
          <section className="reportCard reportDetail">
            <div className="reportDetailHeader"><div><ReportStatusBadge status={activeReport.status} /><h2>{activeReport.name}</h2>{activeReport.report_code && <p>{activeReport.report_code}</p>}<p>{reportExpenses.length} despesa(s) · Total <strong>{money(activeReport.total_amount, activeReport.currency)}</strong></p></div><div className="actions">{editable && <>{activeReport.status === "draft" && !activeReport.submitted_at && <button onClick={deleteReport} disabled={busy}>Excluir relatório aberto</button>}<button type="button" className="dark" onClick={() => { setNotice(""); setAddExpenseOpen(true); }} disabled={busy}>Adicionar Despesa</button><button onClick={submitReport} disabled={busy || isDirty || !allExpensesValid || !validForm(editForm)}>Enviar para aprovação</button></>}{activeReport.status === "submitted" && (activeReport.owner_id === userId || companies.find((item) => item.company.id === companyId)?.role === "admin") && <button onClick={withdrawReport} disabled={busy}>Retirar da aprovação</button>}</div></div>
            {activeReport.status === "approved" && <p className="muted">O status muda para Pago após a confirmação da quitação integral no Conta Azul.</p>}
            {editable && isDirty && <p className="muted">Salve as alterações antes de enviar para aprovação.</p>}
            {editable && allExpensesLoaded && !allExpensesValid && <p className="warningBox">Preencha descrição e valor positivo em reais em todas as despesas antes de enviar.</p>}
            {activeReport.currency !== REPORT_CURRENCY && <p className="muted">Relatório histórico em {activeReport.currency}, preservado sem conversão.</p>}
            {activeReport.rejection_reason && <p className="warningBox"><strong>Motivo da rejeição:</strong> {activeReport.rejection_reason}</p>}
            <div className="reportSectionHeader"><h3>Detalhes do relatório</h3>{editable && !detailsEditing && <button className="expenseButton" type="button" onClick={() => setDetailsEditing(true)}>Editar Detalhes</button>}</div>
            {!detailsEditing ? <div className="reportDetailsSummary">
              <div><span>Descrição</span><strong>{activeReport.description || "Sem descrição"}</strong></div>
              <div><span>Forma de pagamento</span><strong>{activeReport.payment_methods?.name || "Não informada"}</strong></div>
              <div><span>Projetos</span><strong>{(editable ? fillProjectCostCenters(editForm.projectAllocations, centerDefaults) : editForm.projectAllocations).map((item) => {
                const center = costCenters.find((entry) => entry.id === item.costCenterId)?.name;
                return `${allocationName(item.projectId)} (${item.percentage}%)${center ? " — " + center : ""}`;
              }).join(" · ") || "Não informados"}</strong></div>
              {activeReport.notes && <div><span>Observações</span><strong>{activeReport.notes}</strong></div>}
            </div> : <>{reportFields(editForm, setEditForm)}<div className="actions"><button type="button" onClick={() => { setEditOverride(null); setDetailsEditing(false); }} disabled={busy}>Cancelar</button><button type="button" className="dark" onClick={saveReport} disabled={busy || !validForm(editForm)}>Salvar alterações</button></div></>}
            <h3>Despesas vinculadas</h3>{reportExpenses.length ? <div className="reportExpenseList">{reportExpenses.map((expense) => <div className="reportExpenseRow" key={expense.id}>{expense.receipts ? <button className="fileLink" onClick={() => openReceipt(expense)}>{expense.receipts.file_name}</button> : <span>Sem comprovante</span>}<span>{expense.expense_mileage_details ? <><b>Percurso</b><small className="mileageSummary">{[expense.expense_mileage_details.origin, ...(expense.expense_mileage_details.intermediate_stops ?? []), expense.expense_mileage_details.destination].join(" → ")}</small></> : expense.supplier || "Fornecedor não identificado"}</span><span>{expense.expense_date || "Sem data"}</span><span>{expense.category}</span><strong>{money(expense.amount, activeReport.currency)}</strong>{editable && <div className="rowActions">{expense.entry_source === "manual" && !expense.expense_mileage_details && <button onClick={() => editManualExpense(expense)} disabled={busy}>Editar</button>}<button onClick={() => removeExpense(expense.id)} disabled={busy}>Retirar</button></div>}</div>)}</div> : <p className="muted">Nenhuma despesa neste relatório.</p>}
          </section>

          {addExpenseOpen && <div className="modalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAddExpenseOpen(false); }}>
            <section className="modal reportCard addExpenseMenu" role="dialog" aria-modal="true" aria-labelledby="add-expense-title">
              <button className="modalClose" type="button" aria-label="Fechar opções de despesa" onClick={() => setAddExpenseOpen(false)}>×</button>
              <span className="modalEyebrow">Relatório aberto</span><h2 id="add-expense-title">Adicionar Despesa</h2><p className="muted">Escolha como deseja incluir a despesa neste relatório.</p>
              <div className="addExpenseOptions">
                <button type="button" onClick={() => { setAddExpenseOpen(false); resetManual(); setManualModalOpen(true); }}><strong>Manualmente</strong><span>Selecione um comprovante e preencha todas as informações.</span></button>
                <button type="button" onClick={() => { setAddExpenseOpen(false); setAiModalOpen(true); }}><strong>Por IA</strong><span>Envie comprovantes para leitura e revisão automática.</span></button>
                <button type="button" onClick={() => { setAddExpenseOpen(false); setNotice(""); setMileage(emptyMileage); setMileageFile(null); setMileageModalOpen(true); }}><strong>Lançar Percurso</strong><span>Calcule o reembolso pela distância e pela política de R$/km.</span></button>
                <button type="button" onClick={() => { setAddExpenseOpen(false); setAssignModalOpen(true); }}><strong>Atribuir despesas avulsas</strong><span>Use despesas já registradas e ainda sem relatório.</span></button>
              </div>
            </section>
          </div>}

          {assignModalOpen && <div className="modalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setAssignModalOpen(false); }}>
            <section className="modal reportCard reportExpenseModal" role="dialog" aria-modal="true" aria-labelledby="assign-expense-title">
              <button className="modalClose" type="button" aria-label="Fechar despesas avulsas" disabled={busy} onClick={() => setAssignModalOpen(false)}>×</button>
              <span className="modalEyebrow">Despesas Avulsas</span><h2 id="assign-expense-title">Atribuir despesas avulsas</h2>
              {notice && <p className="notice" role="status">{notice}</p>}
              {available.length ? <><div className="selectExpenseList">{available.map((expense) => <label className="selectExpense" key={expense.id}><input type="checkbox" checked={selectedExpenses.includes(expense.id)} disabled={busy} onChange={(event) => setSelectedExpenses((current) => event.target.checked ? [...current, expense.id] : current.filter((id) => id !== expense.id))} /><span><strong>{expense.receipts?.file_name || "Sem comprovante"}</strong><small>{expense.supplier || "Fornecedor não identificado"} · {expense.expense_date || "Sem data"} · {money(expense.amount)}</small></span></label>)}</div><div className="actions"><button type="button" onClick={() => setAssignModalOpen(false)} disabled={busy}>Cancelar</button><button type="button" className="dark" onClick={attachExpenses} disabled={busy || !selectedExpenses.length}>{selectedExpenses.length ? `Atribuir ${selectedExpenses.length} ${selectedExpenses.length === 1 ? "despesa" : "despesas"}` : "Atribuir despesas"}</button></div></> : <><p className="muted">Não há despesas avulsas disponíveis.</p><Link className="expenseButton" href="/despesas-avulsas">Abrir Despesas Avulsas</Link></>}
            </section>
          </div>}

          {mileageModalOpen && <div className="modalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setMileageModalOpen(false); }}>
            <section className="modal reportCard reportExpenseModal mileageModal" role="dialog" aria-modal="true" aria-labelledby="mileage-title">
              <button className="modalClose" type="button" aria-label="Fechar percurso" disabled={busy} onClick={() => setMileageModalOpen(false)}>×</button>
              <span className="modalEyebrow">Quilometragem</span><h2 id="mileage-title">Lançar Percurso</h2>
              {!mileageRate ? <p className="warningBox">Nenhuma política ativa com valor por km está disponível para sua conta.</p> : <form onSubmit={(event) => { event.preventDefault(); void saveMileageExpense(); }}>
                <div className="mileageMode" role="group" aria-label="Forma de cálculo do percurso">
                  <button type="button" disabled={busy} aria-pressed={mileage.source === "manual"} onClick={() => { setNotice(""); setMileage((current) => ({ ...current, source: "manual" })); }}>Informar manualmente</button>
                  <button type="button" disabled={busy} aria-pressed={mileage.source === "geoapify"} onClick={openMileageMap}>Selecionar no mapa</button>
                </div>
                {mileageMapActive && <GeoapifyRoutePicker points={mileage.points} segments={mileage.mapResult?.segments} onPick={pickMileagePoint} />}
                {mileage.source === "geoapify" && !mileageMapActive && <p className="mileageHint" role="status">{busy
                  ? "Verificando disponibilidade do mapa…" : "O mapa não está configurado ou está indisponível. Use o percurso manual."}</p>}
                <div className="settingsGrid">
                  <label>Data<input required type="date" disabled={busy} value={mileage.date} onChange={(event) => setMileage({ ...mileage, date: event.target.value })} /></label>
                  <label>Valor por km<input readOnly value={money(mileageRate)} /></label>
                </div>
                <fieldset className="mileageItinerary" disabled={busy}>
                  <legend>Trajeto</legend>
                  <p className="mileageHint">{mileageMapActive
                    ? "Selecione uma sugestão para cada endereço ou clique no mapa para preencher o próximo ponto vazio."
                    : "Inclua as paradas na ordem em que serão visitadas."}</p>
                  {mileage.points.map((point, index) => {
                    const isStop = index > 0 && index < mileage.points.length - 1;
                    const label = index === 0 ? "Origem" : isStop ? `Parada ${index}` : "Destino final";
                    return <div className="mileagePoint" key={point.id}>
                      <span className="mileagePointBadge" aria-hidden="true">{String.fromCharCode(65 + index)}</span>
                      {mileageMapActive
                        ? <GeoapifyAddressField point={point} label={label} disabled={busy} onChange={setMileagePoint} />
                        : <label>{label}<input required maxLength={300} value={point.label}
                          onChange={(event) => setMileagePoint({ id: point.id, label: event.target.value })}
                          placeholder={index === 0 ? "Endereço ou local de saída" : "Endereço ou nome do local"} /></label>}
                      {isStop && <button type="button" className="expenseButton" aria-label={`Remover parada ${index}`} onClick={() => {
                        setNotice(""); setMileage((current) => ({ ...current, mapResult: null, points: current.points.filter((item) => item.id !== point.id) }));
                      }}>Remover</button>}
                    </div>;
                  })}
                  <div className="mileageItineraryActions">
                    <button type="button" className="expenseButton" disabled={mileage.points.length - 2 >= MAX_MILEAGE_STOPS} onClick={() => {
                      setNotice(""); setMileage((current) => ({ ...current, mapResult: null, nextPointId: current.nextPointId + 1,
                        points: [...current.points.slice(0, -1), { id: current.nextPointId, label: "" }, current.points[current.points.length - 1]] }));
                    }}>+ Adicionar parada</button>
                    {mileageMapActive && <button type="button" className="expenseButton dark" onClick={calculateMileageRoute} disabled={!mileageMapPointsReady}>Calcular distância</button>}
                  </div>
                </fieldset>
                <div className="settingsGrid">
                  <label>Distância total (km)<BrlInput required={mileage.source === "manual"} disabled={busy} readOnly={mileage.source === "geoapify"}
                    value={mileage.source === "manual" ? mileage.distance : formatBrlInput(mileage.mapResult?.distanceKm)}
                    onValueChange={(distance) => setMileage((current) => ({ ...current, distance }))} placeholder="0,00" /></label>
                  <label>Reembolso calculado<input readOnly value={money((mileageDistance || 0) * mileageRate)} /></label>
                  <label className="wideField">Comprovante ({mileageReceiptRequired ? "obrigatório" : "opcional"})<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => { setMileageFile(event.target.files?.[0] || null); event.target.value = ""; }} />{mileageFile?.name}</label>
                </div>
                {notice && <p className="notice" role="status">{notice}</p>}
                <div className="actions"><button type="button" onClick={() => { setNotice(""); setMileageModalOpen(false); }} disabled={busy}>Cancelar</button><button type="submit" className="dark" disabled={busy || (mileage.source === "geoapify" && !mileage.mapResult)}>Adicionar percurso</button></div>
              </form>}
            </section>
          </div>}

          {manualModalOpen && <div className="modalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) { resetManual(); setManualModalOpen(false); } }}>
            <section className="modal reportCard reportExpenseModal" role="dialog" aria-modal="true" aria-labelledby="manual-expense-title">
              <button className="modalClose" type="button" aria-label="Fechar despesa manual" disabled={busy} onClick={() => { resetManual(); setManualModalOpen(false); }}>×</button>
              <span className="modalEyebrow">Despesa manual</span><h2 id="manual-expense-title">{editingExpenseId ? "Editar despesa" : "Adicionar despesa manualmente"}</h2>
              <form onSubmit={(event) => { event.preventDefault(); void saveManualExpense(); }}>
                <div className="settingsGrid">
                  <label>Fornecedor<input required maxLength={160} value={manual.supplier} onChange={(event) => setManual({ ...manual, supplier: event.target.value })} /></label>
                  <label>Data<input required type="date" value={manual.date} onChange={(event) => setManual({ ...manual, date: event.target.value })} /></label>
                  <label>Valor (R$)<BrlInput required value={manual.amount} onValueChange={(amount) => setManual((current) => ({ ...current, amount }))} placeholder="0,00" /></label>
                  <label>Categoria<select required value={manual.category} onChange={(event) => setManual({ ...manual, category: event.target.value })}><option value="">Selecione</option>{Array.from(new Set([...expenseCategories.map((item) => item.name), ...(editingExpenseId && manual.category ? [manual.category] : [])])).map((name) => <option key={name}>{name}</option>)}</select></label>
                  <label className="wideField">Descrição da despesa<input required maxLength={1000} value={manual.description} onChange={(event) => setManual({ ...manual, description: event.target.value })} /></label>
                  {!editingExpenseId && <label className="wideField">Comprovante ({company?.require_receipt ? "obrigatório" : "opcional"})<input key={activeReport.id} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => { setManualFile(event.target.files?.[0] || null); event.target.value = ""; }} />{manualFile?.name}</label>}
                </div>
                {notice && <p className="notice" role="status">{notice}</p>}
                <div className="actions"><button type="button" onClick={() => { resetManual(); setManualModalOpen(false); }} disabled={busy}>Cancelar</button><button type="submit" className="dark" disabled={busy}>{editingExpenseId ? "Salvar despesa" : "Adicionar despesa"}</button></div>
              </form>
            </section>
          </div>}

          {aiModalOpen && <div className="modalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setAiModalOpen(false); }}>
            <section className="modal aiExpenseModal" role="dialog" aria-modal="true" aria-labelledby="ai-expense-title">
              <button className="modalClose" type="button" aria-label="Fechar despesas por IA" disabled={busy} onClick={() => setAiModalOpen(false)}>×</button>
              <span className="modalEyebrow">Leitura inteligente</span><h2 id="ai-expense-title">Adicionar despesas por IA</h2><p>Envie imagens ou PDFs, confira os campos identificados e envie as despesas selecionadas ao relatório.</p>
              <ReceiptWorkspace key={activeReport.id} reportId={activeReport.id} reportName={activeReport.name} companyId={companyId} currency={activeReport.currency} userId={userId}
                knownLinkedIds={linkedIds} categoryOptions={expenseCategories.map((entry) => entry.name)} disabled={busy} initialOpen
                onBusyChange={setBusy} onRefresh={async () => { await refreshData(companyId); }} onAttached={(count, refreshed) => {
                  setAiModalOpen(false);
                  setNotice(`${count === 1 ? "1 despesa adicionada" : `${count} despesas adicionadas`} ao relatório. ${refreshed ? "O relatório continua aberto." : "Atualize a página para ver a lista atualizada."}`);
                }} />
            </section>
          </div>}
        </>}
      </> : <>
        <label className="workspaceSelector">Empresa <select value={companyId} onChange={(event) => switchCompany(event.target.value)} disabled={busy}>{companies.map(({ company: item }) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <div className="reportGrid"><section className="reportCard"><h2>Novo relatório</h2>{!projects.length && <p className="muted">Nenhum projeto está disponível para o seu acesso. Peça ao administrador para liberar um projeto ativo.</p>}{reportFields(newForm, setNewForm)}<p className="muted">Moeda: Real (R$). Ao enviar, o relatório vai para os responsáveis definidos pelo administrador.</p><button className="dark" onClick={createReport} disabled={busy || !validForm(newForm)}>Criar relatório</button></section>
          <section className="reportCard" aria-labelledby="my-reports-title"><h2 id="my-reports-title">Seus relatórios</h2>
            <div className="reportFilters"><input aria-label="Buscar relatório" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Buscar por nome" /><select aria-label="Filtrar por status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">Todos os status</option>{Object.entries(reportStatusLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></div>
            <div className="reportList">{visibleReports.map((report) => <Link key={report.id} className="reportListItem" href={`/relatorios/${encodeURIComponent(report.id)}`}>
              <span><strong>{report.name}</strong><ReportStatusBadge status={report.status} />
                <small>{report.report_code && `${report.report_code} · `}{money(report.total_amount, report.currency)} · {report.report_expenses?.length || 0} despesa(s)</small>
                <small>{members.find((member) => member.user_id === report.owner_id)?.email || "Colaborador"}</small>
              </span><b aria-hidden="true">›</b>
            </Link>)}{!visibleReports.length && <p className="muted">Nenhum relatório neste filtro.</p>}</div>
          </section>
        </div>
      </>}
    </section>
  </main>;
}
