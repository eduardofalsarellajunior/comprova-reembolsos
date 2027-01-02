"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { api, CatalogItem, Company, loadMyCompanies, money, supabase } from "@/lib/workspace-browser";
import { DOCUMENTS_BUCKET } from "@/lib/supabase/config";
import { expenseReviewIssues, expenseReviewLabels, formatBrlInput, isBrlCurrencyLabel, isReportDate, parsePositiveBrl, validExpenseDescription } from "@/lib/report-validation";
import ReceiptWorkspace from "../relatorios/receipt-workspace";
import BrlInput from "../relatorios/brl-input";
import ExpenseReviewNotice from "../relatorios/expense-review-notice";

type LooseExpense = {
  id: string; receipt_id: string | null; user_id: string; supplier: string; expense_date: string | null;
  amount: number | string | null; currency: string; category: string; description: string; entry_source: "manual" | "ocr";
  receipts: { file_name: string; storage_path: string } | null;
  expense_mileage_details?: { expense_id: string } | null;
};
type LooseTarget = { id: string; name: string; report_code: string | null };

const emptyManual = { supplier: "", date: "", amount: "", category: "", description: "" };

export default function LooseExpensesWorkspace() {
  const [userId, setUserId] = useState("");
  const [companies, setCompanies] = useState<{ company: Company; role: string }[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [categories, setCategories] = useState<CatalogItem[]>([]);
  const [expenses, setExpenses] = useState<LooseExpense[]>([]);
  const [linkedIds, setLinkedIds] = useState<Set<string>>(new Set());
  const [manual, setManual] = useState(emptyManual);
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [editId, setEditId] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reportList, setReportList] = useState<{ companyId: string; items: LooseTarget[]; unavailable: boolean }>();
  const [targetId, setTargetId] = useState("");
  const [allocatedReportId, setAllocatedReportId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const company = companies.find((entry) => entry.company.id === companyId)?.company;
  const available = useMemo(() => expenses.filter((expense) => !linkedIds.has(expense.id)), [expenses, linkedIds]);
  const selected = available.filter((expense) => selectedIds.includes(expense.id));
  const targets = reportList?.companyId === companyId ? reportList.items : [];
  const target = targets.find((report) => report.id === targetId);
  const activeCategories = new Set(categories.map((category) => category.name));
  const canEdit = (expense: LooseExpense) => !expense.expense_mileage_details && isBrlCurrencyLabel(expense.currency);
  const reviews = new Map(available.map((expense) => [expense.id, expenseReviewIssues(
    { ...expense, date: expense.expense_date }, activeCategories.has(expense.category), expense.currency === "BRL",
  )]));

  const refreshData = useCallback(async (id: string, ownerId: string) => {
    const [expenseResult, linkResult, categoryResult, reportResult] = await Promise.all([
      supabase.from("expenses").select("id,receipt_id,user_id,supplier,expense_date,amount,currency,category,description,entry_source,receipts(file_name,storage_path),expense_mileage_details(expense_id)").eq("user_id", ownerId).order("created_at", { ascending: false }),
      supabase.from("report_expenses").select("expense_id"),
      supabase.from("expense_categories").select("*").eq("company_id", id).eq("active", true).order("name"),
      supabase.from("reports").select("id,name,report_code").eq("owner_id", ownerId).eq("company_id", id).eq("currency", "BRL").in("status", ["draft", "rejected"]).order("name"),
    ]);
    if (expenseResult.error || linkResult.error || categoryResult.error) throw new Error("Não foi possível carregar as despesas avulsas.");
    setExpenses((expenseResult.data || []) as LooseExpense[]);
    setLinkedIds(new Set((linkResult.data || []).map((row: { expense_id: string }) => row.expense_id)));
    setCategories((categoryResult.data || []) as CatalogItem[]);
    setReportList({ companyId: id, items: reportResult.error ? [] : (reportResult.data || []) as LooseTarget[], unavailable: !!reportResult.error });
  }, []);

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      setUserId(data.user.id);
      const entries = await loadMyCompanies(data.user.id);
      const id = entries[0]?.company.id || "";
      setCompanies(entries); setCompanyId(id);
      if (id) await refreshData(id, data.user.id);
    }).catch((error) => setNotice(error instanceof Error ? error.message : "Não foi possível carregar sua conta."))
      .finally(() => setLoading(false));
  }, [refreshData]);

  async function switchCompany(id: string) {
    setCompanyId(id); setBusy(true); setNotice("");
    setTargetId(""); setAllocatedReportId(""); setSelectedIds([]);
    try { await refreshData(id, userId); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível trocar a empresa."); }
    finally { setBusy(false); }
  }

  function openExpenseForm(expense?: LooseExpense) {
    setNotice(""); setAllocatedReportId(""); setManualFile(null);
    setEditId(expense?.id ?? "");
    setManual(expense ? {
      supplier: expense.supplier, date: expense.expense_date ?? "", amount: formatBrlInput(expense.amount),
      category: activeCategories.has(expense.category) ? expense.category : "", description: expense.description,
    } : emptyManual);
    setManualOpen(true);
  }

  function retainPendingSelection(ids: Set<string>) {
    setSelectedIds((current) => current.filter((id) => !ids.has(id)));
  }

  async function assignSelected() {
    if (busy || !target || !selected.length) return;
    setAllocatedReportId("");
    if (selected.length > 200) { setNotice("Selecione até 200 despesas por atribuição."); return; }
    const invalid = selected.find((row) => (reviews.get(row.id)?.length ?? 0) > 0);
    if (invalid) {
      const label = invalid.receipts?.file_name || invalid.supplier || "despesa sem fornecedor";
      const fields = reviews.get(invalid.id)?.map((issue) => expenseReviewLabels[issue]).join(", ");
      setNotice(`Conferência obrigatória em “${label}”: ${fields}. Corrija a despesa ou desmarque-a para continuar.`);
      return;
    }
    setBusy(true); setNotice("");
    const ids = selected.map((row) => row.id);
    try {
      const result = await api<{ count: number }>(`/api/reports/${encodeURIComponent(target.id)}/expenses`, {
        method: "POST", body: JSON.stringify({ expenseIds: ids }),
      });
      if (result.count !== ids.length) throw new Error("Não foi possível confirmar todas as despesas. Confira o relatório antes de repetir.");
      const linkedNow = new Set(ids);
      retainPendingSelection(linkedNow);
      setLinkedIds((current) => new Set([...current, ...linkedNow]));
      setAllocatedReportId(target.id);
      setNotice(`${ids.length === 1 ? "1 despesa atribuída" : `${ids.length} despesas atribuídas`} a “${target.name}”. O relatório não foi enviado para aprovação.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível atribuir as despesas.");
    } finally {
      setBusy(false);
    }
  }

  async function deleteUnassigned(rows: LooseExpense[]) {
    if (busy || !rows.length) return;
    setAllocatedReportId("");
    if (rows.length > 100) { setNotice("Selecione até 100 despesas por exclusão."); return; }
    if (!window.confirm(`Excluir ${rows.length} despesa(s) avulsa(s)? Esta ação não pode ser desfeita.`)) return;
    setBusy(true); setNotice("");
    try {
      const ids = rows.map((row) => row.id);
      const { data, error } = await supabase.rpc("delete_unlinked_expenses", { p_expense_ids: ids });
      if (error || !data || typeof data !== "object"
        || !("deleted_ids" in data) || !Array.isArray(data.deleted_ids)
        || !("storage_paths" in data) || !Array.isArray(data.storage_paths)) {
        throw new Error("Não foi possível excluir as despesas. Nenhuma exclusão foi confirmada.");
      }
      const deletedIds: unknown[] = data.deleted_ids;
      const deleted = new Set(ids.filter((id) => deletedIds.includes(id)));
      if (!deleted.size) {
        setNotice("Nenhuma despesa foi excluída. Despesas que já foram vinculadas ou protegidas são preservadas.");
        return;
      }
      retainPendingSelection(deleted);
      setExpenses((current) => current.filter((expense) => !deleted.has(expense.id)));
      const paths = [...new Set(data.storage_paths.filter((path: unknown): path is string => typeof path === "string" && path.startsWith(`${userId}/`)))];
      let storageOk = true;
      if (paths.length) {
        try {
          const storageResult = await supabase.storage.from(DOCUMENTS_BUCKET).remove(paths);
          storageOk = !storageResult.error;
        } catch { storageOk = false; }
      }
      const message = deleted.size === 1 ? "1 despesa excluída." : `${deleted.size} despesas excluídas.`;
      setNotice(message + (deleted.size < rows.length ? " As demais foram preservadas." : "") + (storageOk ? "" : " Alguns arquivos não puderam ser removidos."));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível excluir as despesas.");
    } finally {
      setBusy(false);
    }
  }

  async function saveManualExpense() {
    if (!companyId || !userId || busy) return;
    setBusy(true); setNotice("");
    let receiptId: string | null = null;
    let storagePath = "";
    let created = false;
    try {
      const amount = parsePositiveBrl(manual.amount);
      if (!manual.supplier.trim() || !manual.date || !isReportDate(manual.date) || !activeCategories.has(manual.category) || amount === null || !validExpenseDescription(manual.description)) {
        throw new Error("Informe fornecedor, data, tipo de despesa, descrição e um valor positivo em reais.");
      }
      if (editId) {
        const { data, error } = await supabase.rpc("update_unlinked_expense", {
          p_company_id: companyId, p_expense_id: editId, p_supplier: manual.supplier.trim(), p_date: manual.date, p_amount: amount,
          p_category: manual.category, p_description: manual.description.trim(),
        });
        if (error || data !== editId) {
          throw new Error(error?.code === "42501" ? "A despesa já não está disponível para edição. Atualize a página para conferir." : "Não foi possível salvar a edição. Confira os dados e tente novamente.");
        }
        setExpenses((current) => current.map((row) => row.id === editId ? {
          ...row, supplier: manual.supplier.trim(), expense_date: manual.date, amount, category: manual.category, description: manual.description.trim(), currency: "BRL",
        } : row));
        setEditId(""); setManualOpen(false); setNotice("Despesa avulsa atualizada.");
        return;
      }
      if (company?.require_receipt && !manualFile) throw new Error("Sua empresa exige um comprovante.");
      if (manualFile) {
        if (!["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(manualFile.type) || !manualFile.size || manualFile.size > 20 * 1024 * 1024) {
          throw new Error("Use uma imagem JPG, PNG, WebP ou PDF de até 20 MB.");
        }
        storagePath = `${userId}/${crypto.randomUUID()}-${manualFile.name.replace(/[^a-zA-Z0-9._-]/g, "-")}`;
        const { error: uploadError } = await supabase.storage.from(DOCUMENTS_BUCKET).upload(storagePath, manualFile, { contentType: manualFile.type, upsert: false });
        if (uploadError) throw new Error("Não foi possível armazenar o comprovante.");
        const { data, error } = await supabase.from("receipts").insert({ user_id: userId, file_name: manualFile.name, storage_path: storagePath, mime_type: manualFile.type, size_bytes: manualFile.size, status: "completed" }).select("id").single();
        if (error || !data) throw new Error("Não foi possível registrar o comprovante.");
        receiptId = data.id;
      }
      const { error } = await supabase.rpc("add_loose_manual_expense", {
        p_company_id: companyId, p_supplier: manual.supplier.trim(), p_date: manual.date, p_amount: amount,
        p_category: manual.category, p_description: manual.description.trim(), p_receipt_id: receiptId,
      });
      if (error) throw new Error(error.message);
      created = true;
      setManual(emptyManual); setManualFile(null); setManualOpen(false);
      await refreshData(companyId, userId);
      setNotice("Despesa salva como avulsa. Ela já pode ser atribuída a um relatório aberto.");
    } catch (error) {
      if (!created && receiptId) await supabase.from("receipts").delete().eq("id", receiptId);
      if (!created && storagePath) await supabase.storage.from(DOCUMENTS_BUCKET).remove([storagePath]);
      setNotice(error instanceof Error ? error.message : "Não foi possível salvar a despesa avulsa.");
    } finally { setBusy(false); }
  }

  async function openReceipt(expense: LooseExpense) {
    if (!expense.receipts?.storage_path) return;
    const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).createSignedUrl(expense.receipts.storage_path, 300);
    if (error || !data?.signedUrl) setNotice("Não foi possível abrir o comprovante.");
    else window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  if (loading) return <main className="authShell"><div className="authCard">Carregando despesas avulsas…</div></main>;
  if (!userId) return <main className="authShell"><div className="authCard"><h2>Entre no INEPAD Reembolso</h2><Link className="primary" href="/login">Ir para o login</Link></div></main>;
  return <main style={{ "--company-accent": company?.brand_color || "#174f84" } as CSSProperties}>
    <section className="results reportWorkspace looseExpensesWorkspace">
      <div className="resultsHeader"><div><span className="sectionNumber">Organização</span><h1>Despesas Avulsas</h1><p>Registre despesas agora e atribua-as a um relatório quando quiser.</p></div><button className="expenseButton dark" type="button" onClick={() => openExpenseForm()} disabled={busy}>Adicionar despesa manualmente</button></div>
      {notice && !manualOpen && <p className="notice reportNotice" role="status">{notice}{allocatedReportId && <> <Link href={`/relatorios/${encodeURIComponent(allocatedReportId)}`}>Abrir relatório</Link></>}</p>}
      {!!companies.length && <label className="workspaceSelector">Empresa <select value={companyId} onChange={(event) => void switchCompany(event.target.value)} disabled={busy}>{companies.map(({ company: item }) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      <section className="reportCard" aria-label="Despesas ainda não atribuídas"><h2>Despesas ainda não atribuídas</h2><p className="muted">Marque as despesas que deseja atribuir ou excluir. Você pode editar uma despesa por vez.</p>
        {Array.from(reviews.values()).some((issues) => issues.length > 0) && <p className="expenseReviewGuidance">As despesas em vermelho com <strong>?</strong> exigem conferência. Use <strong>Editar</strong> para corrigir os dados antes de atribuí-las.</p>}
        {!!available.length && <div className="looseExpenseTools">
          <label>Relatório de destino<select value={target?.id ?? ""} onChange={(event) => setTargetId(event.target.value)} disabled={busy || !targets.length}>
            <option value="">Selecione um relatório aberto</option>
            {targets.map((report) => <option key={report.id} value={report.id}>{report.report_code ? `${report.report_code} · ` : ""}{report.name}</option>)}
          </select></label>
          <div className="actions">
            <button type="button" className="dark" onClick={assignSelected} disabled={busy || !target || !selected.length}>Atribuir selecionadas{selected.length ? ` (${selected.length})` : ""}</button>
            <button type="button" onClick={() => void deleteUnassigned(selected)} disabled={busy || !selected.length}>Excluir selecionadas</button>
          </div>
          {!targets.length && <p className="muted">{reportList?.unavailable ? "Não foi possível carregar os relatórios. Atualize a página para tentar novamente." : "Crie um relatório aberto nesta empresa para atribuir despesas."}</p>}
        </div>}
        {available.length ? <div className="reportExpenseList">{available.map((expense) => {
          const issues = reviews.get(expense.id) ?? [];
          return <div className="reportExpenseRow looseExpenseRow" key={expense.id} data-review-required={issues.length > 0}>
          <label className="looseExpenseCheck"><input type="checkbox" aria-label={`Selecionar despesa de ${expense.receipts?.file_name || expense.supplier || "fornecedor não identificado"}`} checked={selectedIds.includes(expense.id)} disabled={busy} onChange={(event) => {
            const checked = event.target.checked;
            setSelectedIds((current) => checked ? [...current, expense.id] : current.filter((id) => id !== expense.id));
          }} /></label>
          {expense.receipts ? <button className="fileLink" onClick={() => void openReceipt(expense)}>{expense.receipts.file_name}</button> : <span>Sem comprovante</span>}
          <span>{expense.supplier || "Fornecedor não identificado"}</span><span>{expense.expense_date || "Sem data"}</span><span>{expense.category || "Sem tipo de despesa"}</span><strong>{expense.currency === "BRL" ? money(expense.amount) : `${expense.amount ?? ""} ${expense.currency}`}</strong><span>{expense.entry_source === "ocr" ? "IA" : "Manual"}</span>
          <div className="rowActions"><button type="button" onClick={() => openExpenseForm(expense)} disabled={busy || !canEdit(expense)} title={!canEdit(expense) ? "Percurso ou despesa em outra moeda não pode ser editado aqui." : undefined}>Editar</button><button type="button" onClick={() => void deleteUnassigned([expense])} disabled={busy}>Excluir</button></div>
          <ExpenseReviewNotice issues={issues} />
        </div>; })}</div> : <p className="muted">Nenhuma despesa avulsa no momento.</p>}
      </section>
      {!!companyId && <section className="reportCard"><h2>Adicionar despesas por IA</h2><p className="muted">Envie imagens ou PDFs, confira a leitura e salve as despesas sem vinculá-las a um relatório.</p>
        <ReceiptWorkspace key={companyId} companyId={companyId} currency="BRL" userId={userId} knownLinkedIds={linkedIds} categoryOptions={categories.map((entry) => entry.name)} disabled={busy} standalone initialOpen
          onBusyChange={setBusy} onRefresh={() => refreshData(companyId, userId)} />
      </section>}
    </section>
    {manualOpen && <div className="modalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setManualOpen(false); }}>
      <section className="modal reportCard reportExpenseModal" role="dialog" aria-modal="true" aria-labelledby="loose-manual-title">
        <button className="modalClose" type="button" aria-label="Fechar despesa avulsa" disabled={busy} onClick={() => setManualOpen(false)}>×</button>
        <span className="modalEyebrow">Despesa avulsa</span><h2 id="loose-manual-title">{editId ? "Editar despesa avulsa" : "Adicionar despesa manualmente"}</h2>
        <form onSubmit={(event) => { event.preventDefault(); void saveManualExpense(); }}><div className="settingsGrid">
          <label>Fornecedor<input required maxLength={160} value={manual.supplier} onChange={(event) => setManual({ ...manual, supplier: event.target.value })} /></label>
          <label>Data<input required type="date" value={manual.date} onChange={(event) => setManual({ ...manual, date: event.target.value })} /></label>
          <label>Valor (R$)<BrlInput required placeholder="0,00" value={manual.amount} onValueChange={(amount) => setManual((current) => ({ ...current, amount }))} /></label>
          <label>Tipo de despesa<select required value={manual.category} onChange={(event) => setManual({ ...manual, category: event.target.value })}><option value="">Selecione</option>{categories.map((item) => <option key={item.id}>{item.name}</option>)}</select></label>
          <label className="wideField">Descrição da despesa<input required maxLength={1000} value={manual.description} onChange={(event) => setManual({ ...manual, description: event.target.value })} /></label>
          {!editId && <label className="wideField">Comprovante ({company?.require_receipt ? "obrigatório" : "opcional"})<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => { setManualFile(event.target.files?.[0] || null); event.target.value = ""; }} />{manualFile?.name}</label>}
        </div>{notice && <p className="notice" role="status">{notice}</p>}<div className="actions"><button type="button" onClick={() => setManualOpen(false)} disabled={busy}>Cancelar</button><button type="submit" className="dark" disabled={busy}>{editId ? "Salvar alterações" : "Salvar como avulsa"}</button></div></form>
      </section>
    </div>}
  </main>;
}
