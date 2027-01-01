"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { CatalogItem, Company, loadMyCompanies, money, supabase } from "@/lib/workspace-browser";
import { DOCUMENTS_BUCKET } from "@/lib/supabase/config";
import { parsePositiveBrl, validExpenseDescription } from "@/lib/report-validation";
import ReceiptWorkspace from "../relatorios/receipt-workspace";
import BrlInput from "../relatorios/brl-input";

type LooseExpense = {
  id: string; receipt_id: string | null; user_id: string; supplier: string; expense_date: string | null;
  amount: number | string | null; currency: string; category: string; description: string; entry_source: "manual" | "ocr";
  receipts: { file_name: string; storage_path: string } | null;
};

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
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const company = companies.find((entry) => entry.company.id === companyId)?.company;
  const available = useMemo(() => expenses.filter((expense) => !linkedIds.has(expense.id)), [expenses, linkedIds]);

  const refreshData = useCallback(async (id: string, ownerId: string) => {
    const [expenseResult, linkResult, categoryResult] = await Promise.all([
      supabase.from("expenses").select("id,receipt_id,user_id,supplier,expense_date,amount,currency,category,description,entry_source,receipts(file_name,storage_path)").eq("user_id", ownerId).order("created_at", { ascending: false }),
      supabase.from("report_expenses").select("expense_id"),
      supabase.from("expense_categories").select("*").eq("company_id", id).eq("active", true).order("name"),
    ]);
    if (expenseResult.error || linkResult.error || categoryResult.error) throw new Error("Não foi possível carregar as despesas avulsas.");
    setExpenses((expenseResult.data || []) as LooseExpense[]);
    setLinkedIds(new Set((linkResult.data || []).map((row: { expense_id: string }) => row.expense_id)));
    setCategories((categoryResult.data || []) as CatalogItem[]);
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
    try { await refreshData(id, userId); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Não foi possível trocar a empresa."); }
    finally { setBusy(false); }
  }

  async function saveManualExpense() {
    if (!companyId || !userId || busy) return;
    setBusy(true); setNotice("");
    let receiptId: string | null = null;
    let storagePath = "";
    let created = false;
    try {
      const amount = parsePositiveBrl(manual.amount);
      if (!manual.supplier.trim() || !manual.date || !manual.category || amount === null || !validExpenseDescription(manual.description)) {
        throw new Error("Informe fornecedor, data, tipo de despesa, descrição e um valor positivo em reais.");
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
      <div className="resultsHeader"><div><span className="sectionNumber">Organização</span><h1>Despesas Avulsas</h1><p>Registre despesas agora e atribua-as a um relatório quando quiser.</p></div><button className="expenseButton dark" type="button" onClick={() => { setNotice(""); setManualOpen(true); }} disabled={busy}>Adicionar despesa manualmente</button></div>
      {notice && !manualOpen && <p className="notice reportNotice" role="status">{notice}</p>}
      {!!companies.length && <label className="workspaceSelector">Empresa <select value={companyId} onChange={(event) => void switchCompany(event.target.value)} disabled={busy}>{companies.map(({ company: item }) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      <section className="reportCard"><h2>Despesas ainda não atribuídas</h2><p className="muted">Estas despesas não fazem parte de nenhum relatório.</p>
        {available.length ? <div className="reportExpenseList">{available.map((expense) => <div className="reportExpenseRow looseExpenseRow" key={expense.id}>
          {expense.receipts ? <button className="fileLink" onClick={() => void openReceipt(expense)}>{expense.receipts.file_name}</button> : <span>Sem comprovante</span>}
          <span>{expense.supplier || "Fornecedor não identificado"}</span><span>{expense.expense_date || "Sem data"}</span><span>{expense.category}</span><strong>{money(expense.amount)}</strong><span>{expense.entry_source === "ocr" ? "IA" : "Manual"}</span>
        </div>)}</div> : <p className="muted">Nenhuma despesa avulsa no momento.</p>}
      </section>
      {!!companyId && <section className="reportCard"><h2>Adicionar despesas por IA</h2><p className="muted">Envie imagens ou PDFs, confira a leitura e salve as despesas sem vinculá-las a um relatório.</p>
        <ReceiptWorkspace key={companyId} companyId={companyId} currency="BRL" userId={userId} knownLinkedIds={linkedIds} categoryOptions={categories.map((entry) => entry.name)} disabled={busy} standalone initialOpen
          onBusyChange={setBusy} onRefresh={() => refreshData(companyId, userId)} />
      </section>}
    </section>
    {manualOpen && <div className="modalBackdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setManualOpen(false); }}>
      <section className="modal reportCard reportExpenseModal" role="dialog" aria-modal="true" aria-labelledby="loose-manual-title">
        <button className="modalClose" type="button" aria-label="Fechar despesa avulsa" disabled={busy} onClick={() => setManualOpen(false)}>×</button>
        <span className="modalEyebrow">Despesa avulsa</span><h2 id="loose-manual-title">Adicionar despesa manualmente</h2>
        <form onSubmit={(event) => { event.preventDefault(); void saveManualExpense(); }}><div className="settingsGrid">
          <label>Fornecedor<input required maxLength={160} value={manual.supplier} onChange={(event) => setManual({ ...manual, supplier: event.target.value })} /></label>
          <label>Data<input required type="date" value={manual.date} onChange={(event) => setManual({ ...manual, date: event.target.value })} /></label>
          <label>Valor (R$)<BrlInput required placeholder="0,00" value={manual.amount} onValueChange={(amount) => setManual((current) => ({ ...current, amount }))} /></label>
          <label>Tipo de despesa<select required value={manual.category} onChange={(event) => setManual({ ...manual, category: event.target.value })}><option value="">Selecione</option>{categories.map((item) => <option key={item.id}>{item.name}</option>)}</select></label>
          <label className="wideField">Descrição da despesa<input required maxLength={1000} value={manual.description} onChange={(event) => setManual({ ...manual, description: event.target.value })} /></label>
          <label className="wideField">Comprovante ({company?.require_receipt ? "obrigatório" : "opcional"})<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(event) => { setManualFile(event.target.files?.[0] || null); event.target.value = ""; }} />{manualFile?.name}</label>
        </div>{notice && <p className="notice" role="status">{notice}</p>}<div className="actions"><button type="button" onClick={() => setManualOpen(false)} disabled={busy}>Cancelar</button><button type="submit" className="dark" disabled={busy}>Salvar como avulsa</button></div></form>
      </section>
    </div>}
  </main>;
}
