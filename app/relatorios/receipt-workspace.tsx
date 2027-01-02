"use client";

import { type ChangeEvent, type DragEvent, useEffect, useMemo, useRef, useState } from "react";
import type { Expense } from "@/lib/expenses";
import Link from "next/link";
import ScrollableTable from "@/app/scrollable-table";
import { expenseReviewIssues, expenseReviewLabels, formatBrlInput, hasExpenseFields, isBrlCurrencyLabel, parsePositiveBrl } from "@/lib/report-validation";
import { DOCUMENTS_BUCKET } from "@/lib/supabase/config";
import { api, supabase } from "@/lib/workspace-browser";
import styles from "./receipt-workspace.module.css";
import BrlInput from "./brl-input";
import ExpenseReviewNotice from "./expense-review-notice";

type PendingFile = {
  id: string;
  file: File;
  status: "pronto" | "enviando" | "lendo" | "concluido" | "erro";
  error?: string;
  receipt?: { id: string; file_name: string; storage_path: string };
};

const acceptedTypes = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const receiptCleanupBatchSize = 100;

function money(value: number | null, currency: string) {
  if (value === null) return "";
  try { return new Intl.NumberFormat("pt-BR", { style: "currency", currency: currency || "BRL" }).format(value); }
  catch { return value.toFixed(2).replace(".", ","); }
}

function safeFileName(name: string) {
  const extension = name.match(/\.(?:jpe?g|png|webp|pdf)$/i)?.[0] || "";
  const base = name.slice(0, extension ? -extension.length : undefined)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-").slice(0, 80);
  return `${base || "comprovante"}${extension.toLowerCase()}`;
}

type ExpenseRow = {
  id: string;
  receipt_id: string;
  supplier: string;
  expense_date: string | null;
  amount: number | string | null;
  currency: string;
  category: string;
  description: string;
  confidence: "alta" | "media" | "baixa";
  notes: string;
  created_at: string;
  receipts?: ReceiptSummary;
};

type ReceiptSummary = { file_name: string; storage_path: string };
type ReceiptTarget = { id: string; name: string; report_code: string | null };
type HistoryReview = { target: ReceiptTarget; ids: string[]; selectedIds: string[] };
const normalizeLabel = (value: string) => value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function mapExpense(row: ExpenseRow, receipt: ReceiptSummary): Expense {
  return {
    id: row.id,
    receiptId: row.receipt_id,
    sourceFile: receipt.file_name,
    storagePath: receipt.storage_path,
    supplier: row.supplier || "",
    date: row.expense_date || "",
    amount: row.amount === null ? null : Number(row.amount),
    currency: row.currency || "BRL",
    category: row.category || "Outros",
    description: row.description || "",
    confidence: row.confidence || "baixa",
    notes: row.notes || "",
    createdAt: row.created_at,
  };
}

type ReceiptWorkspaceProps = {
  reportId?: string;
  reportName?: string;
  companyId: string;
  currency: string;
  userId: string;
  knownLinkedIds: ReadonlySet<string>;
  categoryOptions: readonly string[];
  disabled: boolean;
  initialOpen?: boolean;
  initialHistoryOpen?: boolean;
  standalone?: boolean;
  onBusyChange: (busy: boolean) => void;
  onRefresh: () => Promise<void>;
  onAttached?: (count: number, refreshed: boolean) => void;
};

export default function ReceiptWorkspace({ reportId = "", reportName = "", companyId, currency, userId, knownLinkedIds, categoryOptions, disabled, initialOpen, initialHistoryOpen = false, standalone = false, onBusyChange, onRefresh, onAttached }: ReceiptWorkspaceProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const clearingRef = useRef(false);
  const attachingRef = useRef(false);
  const attachErrorRef = useRef<HTMLParagraphElement>(null);
  const historyReviewHeadingRef = useRef<HTMLHeadingElement>(null);
  const [files, setFiles] = useState<PendingFile[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [batchIds, setBatchIds] = useState<string[]>([]);
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [attachedIds, setAttachedIds] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [clearingHistory, setClearingHistory] = useState(false);
  const [historyNotice, setHistoryNotice] = useState("");
  const [historySelection, setHistorySelection] = useState<string[]>([]);
  const [reportTargets, setReportTargets] = useState<ReceiptTarget[]>([]);
  const [reportTargetsUnavailable, setReportTargetsUnavailable] = useState(false);
  const [targetId, setTargetId] = useState(reportId);
  const [historyReview, setHistoryReview] = useState<HistoryReview | null>(null);
  const [allocatedReportId, setAllocatedReportId] = useState("");
  const [showHistory, setShowHistory] = useState(initialHistoryOpen);
  const [notice, setNotice] = useState("");
  const [attaching, setAttaching] = useState(false);
  const [attachError, setAttachError] = useState("");

  const total = useMemo(() => expenses.reduce((sum, row) => sum + (parsePositiveBrl(amountDrafts[row.id] ?? row.amount) || 0), 0), [expenses, amountDrafts]);
  const batch = new Set(historyReview?.ids ?? batchIds);
  const justRead = expenses.filter((row) => batch.has(row.id));
  const isLinked = (row: Expense) => knownLinkedIds.has(row.id) || attachedIds.includes(row.id);
  const usableCurrency = (row: Expense) => row.currency === currency || (currency === "BRL" && isBrlCurrencyLabel(row.currency));
  const reviewSelection = historyReview?.selectedIds ?? selectedIds;
  const selected = justRead.filter((row) => reviewSelection.includes(row.id) && !isLinked(row) && usableCurrency(row));
  const historyChosen = expenses.filter((row) => historySelection.includes(row.id) && !isLinked(row) && usableCurrency(row));
  const historyTarget = reportTargets.find((report) => report.id === targetId);
  const currentTarget = historyReview?.target ?? (standalone ? null : { id: reportId, name: reportName });

  useEffect(() => {
    if (attachError) attachErrorRef.current?.focus();
  }, [attachError]);
  const reviewReportId = historyReview?.target.id;
  useEffect(() => {
    if (reviewReportId) historyReviewHeadingRef.current?.focus();
  }, [reviewReportId]);

  useEffect(() => {
    if (initialHistoryOpen) void loadHistory();
    // The history loader is intentionally run only when the workspace is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialHistoryOpen]);

  function reviewedExpense(row: Expense): Expense {
    const draft = amountDrafts[row.id];
    return draft === undefined ? row : { ...row, amount: parsePositiveBrl(draft) };
  }

  function requiredReview(row: Expense) {
    return expenseReviewIssues(reviewedExpense(row), categoryOptions.includes(row.category), usableCurrency(row));
  }

  function prepareReview(row: Expense) {
    const normalized = normalizeLabel(row.category);
    const matches = categoryOptions.filter((entry) => normalizeLabel(entry) === normalized);
    return {
      ...row,
      currency: usableCurrency(row) ? currency : row.currency,
      category: categoryOptions.includes(row.category) ? row.category : matches.length === 1 ? matches[0] : row.category,
    };
  }

  function startHistoryReview() {
    if (locked || !historyTarget || !historyChosen.length) return;
    if (historyChosen.length > 200) {
      setHistoryNotice("Selecione até 200 despesas por alocação.");
      return;
    }
    const ids = historyChosen.map((row) => row.id);
    const reviewed = new Map(historyChosen.map((row) => [row.id, prepareReview(row)]));
    setAttachError("");
    setHistoryNotice("");
    setAllocatedReportId("");
    setExpenses((current) => current.map((row) => reviewed.get(row.id) ?? row));
    setHistoryReview({ target: historyTarget, ids, selectedIds: ids });
    setShowHistory(false);
  }

  async function loadHistory() {
    setHistoryLoading(true);
    try {
      const [{ data, error }, targets] = await Promise.all([
        supabase.from("expenses").select("*, receipts!inner(file_name, storage_path)")
          .eq("user_id", userId).eq("entry_source", "ocr").order("created_at", { ascending: false }),
        supabase.from("reports").select("id,name,report_code")
          .eq("owner_id", userId).eq("company_id", companyId).eq("currency", currency).in("status", ["draft", "rejected"]).order("name"),
      ]);
      setReportTargets(targets.error ? [] : (targets.data || []) as ReceiptTarget[]);
      setReportTargetsUnavailable(Boolean(targets.error));
      if (error) throw error;
      const history = ((data || []) as ExpenseRow[])
        .map((row) => mapExpense(row, row.receipts!))
        .filter((row) => !standalone || !knownLinkedIds.has(row.id));
      setExpenses((current) => {
        const drafts = new Map(current.map((row) => [row.id, row]));
        return history.map((row) => drafts.get(row.id) ?? row);
      });
    } catch {
      setNotice("Não foi possível carregar o histórico.");
    } finally {
      setHistoryLoading(false);
    }
  }


  async function downloadReceipts(rows: Expense[] = expenses) {
    if (!rows.length) return;
    try {
      setNotice("Preparando os comprovantes para download…");
      for (const row of rows) {
        const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).createSignedUrl(row.storagePath, 60 * 60);
        if (error || !data?.signedUrl) throw new Error(`Não foi possível preparar ${row.sourceFile}.`);
        const link = document.createElement("a");
        link.href = data.signedUrl;
        link.download = row.sourceFile;
        link.target = "_blank";
        document.body.appendChild(link);
        link.click();
        link.remove();
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      setNotice(`${rows.length} comprovante(s) enviado(s) para download.`);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Não foi possível baixar os comprovantes.");
    }
  }


  function addFiles(list: FileList | File[]) {
    if (disabled || processing || historyLoading) return;
    const incoming = Array.from(list);
    const valid = incoming.filter((file) => acceptedTypes.includes(file.type) && file.size > 0 && file.size <= 20 * 1024 * 1024);
    const invalidCount = incoming.length - valid.length;
    setFiles((current) => [...current, ...valid.map((file) => ({ id: crypto.randomUUID(), file, status: "pronto" as const }))]);
    if (invalidCount) setNotice(`${invalidCount} arquivo(s) ignorado(s). Use JPG, PNG, WEBP ou PDF de até 20 MB.`);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  async function analyze() {
    if (locked || historyReview) return;
    const queue = files.filter((item) => item.status === "pronto" || item.status === "erro");
    if (!queue.length) return;
    setProcessing(true);
    onBusyChange(true);
    setNotice("");
    setAttachError("");
    let processed = 0;
    let failures = 0;
    let rowsRead = 0;

    try {
      for (const item of queue) {
        let receipt = item.receipt;
        let storagePath = "";
        setFiles((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: receipt ? "lendo" : "enviando", error: undefined } : entry));
        try {
          let storedRows: ExpenseRow[] | undefined;
          if (receipt) {
            const [previous, receiptState] = await Promise.all([
              supabase.from("expenses").select("*").eq("receipt_id", receipt.id).eq("user_id", userId),
              supabase.from("receipts").select("status").eq("id", receipt.id).eq("user_id", userId).single(),
            ]);
            if (previous.error || receiptState.error || !receiptState.data) throw new Error("Não foi possível confirmar o estado da leitura anterior.");
            if (previous.data?.length || receiptState.data.status === "completed") storedRows = (previous.data || []) as ExpenseRow[];
            else if (receiptState.data.status === "processing") throw new Error("A leitura anterior ainda pode estar em andamento. Aguarde antes de tentar novamente.");
          } else {
            storagePath = `${userId}/${crypto.randomUUID()}-${safeFileName(item.file.name)}`;
            const { error: uploadError } = await supabase.storage.from(DOCUMENTS_BUCKET).upload(storagePath, item.file, { contentType: item.file.type, upsert: false });
            if (uploadError) throw new Error("Não foi possível armazenar o comprovante.");
            const { data, error: receiptError } = await supabase.from("receipts").insert({
              user_id: userId,
              file_name: item.file.name,
              storage_path: storagePath,
              mime_type: item.file.type,
              size_bytes: item.file.size,
            }).select("id,file_name,storage_path").single();
            if (receiptError || !data) throw new Error("Não foi possível registrar o comprovante.");
            receipt = data as NonNullable<PendingFile["receipt"]>;
            const savedReceipt = receipt;
            setFiles((current) => current.map((entry) => entry.id === item.id ? { ...entry, receipt: savedReceipt, status: "lendo" } : entry));
          }
          const savedReceipt = receipt;
          const response = storedRows ?? (await api<{ expenses: ExpenseRow[] }>("/api/analyze", {
            method: "POST",
            body: JSON.stringify({ receiptId: savedReceipt.id }),
          })).expenses;
          const rows = (response || []).map((row) => prepareReview(mapExpense(row, savedReceipt)));
          const ids = rows.map((row) => row.id);
          setExpenses((current) => [...rows.filter((row) => !current.some((entry) => entry.id === row.id)), ...current]);
          setBatchIds((current) => Array.from(new Set([...current, ...ids])));
          setSelectedIds((current) => Array.from(new Set([...current, ...ids])));
          setFiles((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: "concluido", error: rows.length ? undefined : "Nenhuma despesa identificada" } : entry));
          processed++;
          rowsRead += rows.length;
        } catch (error) {
          const message = error instanceof Error ? error.message : "Erro inesperado.";
          if (storagePath && !receipt) await supabase.storage.from(DOCUMENTS_BUCKET).remove([storagePath]).catch(() => {});
          setFiles((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: "erro", error: message } : entry));
          failures++;
        }
      }
      const summary = `${processed} arquivo(s) lido(s), ${rowsRead} despesa(s) encontrada(s)${failures ? `; ${failures} falha(s)` : ""}.`;
      const refreshed = !rowsRead || await onRefresh().then(() => true, () => false);
      setNotice(`${summary}${rowsRead ? standalone ? " Confira os dados antes de salvá-los como despesas avulsas." : " Confira os dados antes de vinculá-los." : ""}${refreshed ? "" : " Não foi possível atualizar a lista de despesas disponíveis."}`);
    } finally {
      setProcessing(false);
      onBusyChange(false);
    }
  }

  async function attachReadExpenses() {
    if (locked || attachingRef.current || !selected.length) return;
    if (currentTarget && selected.length > 200) {
      setAttachError("Selecione até 200 despesas por vez. As demais ficam disponíveis para incluir depois.");
      return;
    }
    const rows = selected.map((row) => {
      const reviewed = prepareReview(reviewedExpense(row));
      return { ...reviewed, supplier: reviewed.supplier.trim(), description: reviewed.description.trim(), amount: parsePositiveBrl(reviewed.amount) };
    });
    for (const row of rows) {
      const missing = expenseReviewIssues(row, categoryOptions.includes(row.category), usableCurrency(row));
      if (missing.length) {
        setAttachError(`Revise ${missing.map((issue) => expenseReviewLabels[issue]).join(", ")} em “${row.sourceFile}” ou desmarque essa despesa para continuar.`);
        return;
      }
    }
    attachingRef.current = true;
    setAttaching(true);
    onBusyChange(true);
    setNotice("");
    setAttachError("");
    try {
      for (const row of rows) {
        try { await persistExpense(row); } catch { throw new Error(`Não foi possível salvar a revisão de “${row.sourceFile}”. Tente novamente.`); }
      }
      const savedRows = new Map(rows.map((row) => [row.id, row]));
      setExpenses((current) => current.map((row) => savedRows.get(row.id) ?? row));
      const ids = new Set(rows.map((row) => row.id));
      if (currentTarget) {
        const result = await api<{ count?: number }>(`/api/reports/${encodeURIComponent(currentTarget.id)}/expenses`, {
          method: "POST",
          body: JSON.stringify({ expenseIds: rows.map((row) => row.id) }),
        });
        if (result.count !== rows.length) throw new Error("Não foi possível confirmar todas as despesas no relatório. Confira a lista antes de tentar novamente.");
        setAttachedIds((current) => [...current, ...ids]);
      }
      setSelectedIds((current) => current.filter((id) => !ids.has(id)));
      const refreshed = await onRefresh().then(() => true, () => false);
      if (historyReview) {
        setHistorySelection((current) => current.filter((id) => !ids.has(id)));
        setHistoryReview(null);
        setShowHistory(true);
        setAllocatedReportId(historyReview.target.id);
        setHistoryNotice(`${rows.length === 1 ? "1 despesa alocada" : `${rows.length} despesas alocadas`} a “${historyReview.target.name}”.${refreshed ? "" : " Atualize a página para ver os vínculos."}`);
      } else if (currentTarget) {
        onAttached?.(rows.length, refreshed);
      } else {
        setNotice(refreshed
          ? `${rows.length} despesa(s) salva(s) como avulsa(s). Você poderá atribuí-las a um relatório depois.`
          : "Despesas salvas. Atualize a página para vê-las em Despesas Avulsas.");
      }
    } catch (error) {
      setAttachError(error instanceof Error ? error.message : "Não foi possível vincular as despesas.");
    } finally {
      attachingRef.current = false;
      setAttaching(false);
      onBusyChange(false);
    }
  }

  async function openReceipt(row: Expense) {
    const { data, error } = await supabase.storage.from(DOCUMENTS_BUCKET).createSignedUrl(row.storagePath, 60);
    if (error || !data) setNotice("Não foi possível abrir o comprovante.");
    else window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  function updateExpense(id: string, field: keyof Expense, value: string) {
    if (attachError) setAttachError("");
    if (field === "amount") {
      setAmountDrafts((current) => ({ ...current, [id]: value }));
      return;
    }
    setExpenses((current) => current.map((row) => row.id === id ? {
      ...row,
      [field]: value,
    } : row));
  }

  async function persistExpense(row: Expense) {
    const { data, error } = await supabase.from("expenses").update({
      supplier: row.supplier,
      expense_date: row.date || null,
      amount: row.amount,
      currency: row.currency,
      category: row.category,
      description: row.description,
      notes: row.notes,
      updated_at: new Date().toISOString(),
    }).eq("id", row.id).eq("user_id", userId).select("id");
    if (error || !data?.length) throw new Error("Esta despesa está bloqueada por um relatório enviado ou não pôde ser salva.");
  }

  async function saveExpense(row: Expense) {
    try {
      row = reviewedExpense(row);
      if (!hasExpenseFields(row) || !categoryOptions.includes(row.category)) throw new Error("Selecione o tipo de despesa e informe descrição e valor positivo em reais.");
      await persistExpense(row);
      const saved = row;
      setExpenses((current) => current.map((item) => item.id === saved.id ? { ...item, amount: saved.amount } : item));
      setNotice("Alteração salva no histórico.");
      await onRefresh();
      return saved;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Não foi possível salvar a despesa.";
      setNotice(message);
      return null;
    }
  }

  async function removeHistoryExpenses(rows: Expense[], bulk = false) {
    if (locked || clearingRef.current) return;
    const ids = rows.filter((row) => !isLinked(row)).map((row) => row.id);
    setAllocatedReportId("");
    if (!ids.length) {
      setHistoryNotice("Nenhuma leitura livre para excluir. As despesas vinculadas foram preservadas.");
      return;
    }
    if (bulk && !window.confirm(`Excluir as despesas selecionáveis do histórico de leitura por IA (até ${ids.length})? As despesas vinculadas a relatórios serão preservadas. Esta ação não pode ser desfeita.`)) return;

    clearingRef.current = true;
    setClearingHistory(true);
    onBusyChange(true);
    setHistoryNotice("");
    const deleted = new Set<string>();
    const paths = new Set<string>();
    let failed = false;
    let storageFailed = false;
    try {
      for (let offset = 0; offset < ids.length; offset += receiptCleanupBatchSize) {
        const requested = ids.slice(offset, offset + receiptCleanupBatchSize);
        const { data, error } = await supabase.rpc("clear_unlinked_receipts", { p_expense_ids: requested });
        if (error || !data || typeof data !== "object"
          || !("deleted_ids" in data) || !Array.isArray(data.deleted_ids)
          || !("storage_paths" in data) || !Array.isArray(data.storage_paths)) throw new Error("Falha ao limpar o histórico.");
        for (const id of requested) if (data.deleted_ids.includes(id)) deleted.add(id);
        for (const path of data.storage_paths) if (typeof path === "string" && path.startsWith(`${userId}/`)) paths.add(path);
      }
    } catch {
      failed = true;
    }

    try {
      try {
        const unusedPaths = [...paths];
        for (let offset = 0; offset < unusedPaths.length; offset += receiptCleanupBatchSize) {
          const { error } = await supabase.storage.from(DOCUMENTS_BUCKET).remove(unusedPaths.slice(offset, offset + receiptCleanupBatchSize));
          storageFailed ||= Boolean(error);
        }
      } catch {
        storageFailed = true;
      }
      if (deleted.size) {
        setExpenses((current) => current.filter((row) => !deleted.has(row.id)));
        setBatchIds((current) => current.filter((id) => !deleted.has(id)));
        setSelectedIds((current) => current.filter((id) => !deleted.has(id)));
        setHistorySelection((current) => current.filter((id) => !deleted.has(id)));
        setAmountDrafts((current) => Object.fromEntries(Object.entries(current).filter(([id]) => !deleted.has(id))));
        setFiles((current) => current.flatMap<PendingFile>((item) =>
          !item.receipt || !paths.has(item.receipt.storage_path) ? [item]
            : item.status === "concluido" ? [] : [{ ...item, status: "pronto", receipt: undefined, error: undefined }],
        ));
        await onRefresh().catch(() => {});
      }

      const message = deleted.size === 1 ? "1 despesa excluída do histórico." : `${deleted.size} despesas excluídas do histórico.`;
      if (failed) {
        setHistoryNotice(deleted.size ? `${message} Não foi possível concluir a limpeza. Tente novamente.` : "Não foi possível limpar os comprovantes. Tente novamente.");
      } else if (!deleted.size) {
        setHistoryNotice("Nenhuma leitura livre foi excluída. Atualize o histórico antes de tentar novamente.");
      } else {
        const preserved = deleted.size < rows.length ? " As demais despesas foram preservadas." : "";
        const storageWarning = storageFailed ? " Não foi possível remover alguns arquivos do armazenamento." : "";
        setHistoryNotice(message + preserved + storageWarning);
      }
    } finally {
      clearingRef.current = false;
      setClearingHistory(false);
      onBusyChange(false);
    }
  }

  function copyTable() {
    const headers = ["Arquivo", "Fornecedor", "Data", "Valor", "Moeda", "Categoria", "Descrição", "Confiança", "Observações"];
    const rows = expenses.map(reviewedExpense).map((row) => [row.sourceFile, row.supplier, row.date, row.amount?.toFixed(2).replace(".", ",") || "", row.currency, row.category, row.description, row.confidence, row.notes]);
    navigator.clipboard.writeText([headers, ...rows].map((row) => row.join("\t")).join("\n"));
    setNotice("Tabela copiada. Agora é só colar no Excel ou em outro sistema.");
  }

  function exportCsv() {
    const rows = [
      ["Arquivo", "Fornecedor", "Data", "Valor", "Moeda", "Categoria", "Descrição", "Confiança", "Observações"],
      ...expenses.map(reviewedExpense).map((row) => [row.sourceFile, row.supplier, row.date, formatBrlInput(row.amount), row.currency, row.category, row.description, row.confidence, row.notes]),
    ];
    const csv = "\uFEFF" + rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `reembolsos-${new Date().toLocaleDateString("pt-BR").replaceAll("/", "-")}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const locked = disabled || processing || historyLoading || clearingHistory || attaching;
  const uploadLocked = locked || historyReview !== null;
  const hasQueue = files.some((item) => item.status === "pronto" || item.status === "erro");

  return (
    <details className={styles.reader} open={initialOpen || undefined}>
      <summary>
        <span><strong>Ler comprovantes</strong><small>{standalone ? "Extraia despesas e mantenha-as disponíveis para atribuição futura." : "Extraia despesas de imagens ou PDFs para este relatório."}</small></span>
      </summary>
      <div className={styles.body}>
      <div className={`${styles.dropzone} ${dragging ? styles.dragging : ""}`} onDragOver={(event) => { event.preventDefault(); if (!uploadLocked) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); if (!uploadLocked) onDrop(event); }}>
        <input ref={inputRef} type="file" multiple hidden disabled={uploadLocked} accept={acceptedTypes.join(",")} onChange={(event: ChangeEvent<HTMLInputElement>) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }} />
        <div><strong>Solte seus comprovantes aqui</strong><small>JPG, PNG, WebP ou PDF · até 20 MB por arquivo</small></div>
        <button type="button" onClick={() => inputRef.current?.click()} disabled={uploadLocked}>Escolher arquivos</button>
      </div>
      {files.length > 0 && <div className="filePanel">
        <div className="filePanelHeader"><strong>{files.length} arquivo(s) no lote</strong><button type="button" onClick={() => setFiles([])} disabled={uploadLocked}>Limpar fila</button></div>
        <div className="fileList">{files.map((item) => <div className="fileItem" key={item.id}>
          <span className={`fileType ${item.file.type === "application/pdf" ? "pdf" : "image"}`}>{item.file.type === "application/pdf" ? "PDF" : "IMG"}</span>
          <span className="fileName"><strong>{item.file.name}</strong><small>{(item.file.size / 1024 / 1024).toFixed(1)} MB{item.error ? ` · ${item.error}` : ""}</small></span>
          <span className={`status ${item.status}`}>{item.status === "enviando" ? "Enviando…" : item.status === "lendo" ? "Lendo…" : item.status === "concluido" ? "Lido" : item.status === "erro" ? "Falhou" : "Na fila"}</span>
        </div>)}</div>
        <button type="button" className="primary" onClick={analyze} disabled={uploadLocked || !hasQueue}>{processing ? "Processando…" : "Ler arquivos do lote"}<span aria-hidden="true">→</span></button>
      </div>}
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {justRead.length > 0 && <section aria-label="Revisão das despesas lidas" className={styles.review}>
        <h4 ref={historyReviewHeadingRef} tabIndex={historyReview ? -1 : undefined}>{historyReview ? `Revise a alocação para “${historyReview.target.name}”` : currentTarget ? "Confira os dados antes de vincular" : "Confira os dados antes de salvar"}</h4>
        <p className="muted">Revise fornecedor, data, valor, tipo de despesa e descrição. Desmarque as despesas que não devem {currentTarget ? "entrar neste relatório" : "ficar disponíveis"}.</p>
        {justRead.some((row) => !isLinked(row) && requiredReview(row).length > 0) && <p className="expenseReviewGuidance">As despesas em vermelho com <strong>?</strong> exigem conferência. Corrija os campos indicados ou desmarque a despesa para continuar com as demais.</p>}
        {historyReview && <p className="muted">As despesas só entram no relatório depois que você clicar em Confirmar alocação.</p>}
        {justRead.map((row) => {
          const linked = isLinked(row);
          const unavailable = linked || !usableCurrency(row);
          const amountText = amountDrafts[row.id] ?? formatBrlInput(row.amount);
          const issues = linked ? [] : requiredReview(row);
          return <div key={row.id} className={styles.expense} data-review-required={issues.length > 0}>
            <div className={styles.expenseHeading}>
              <label><input type="checkbox" checked={linked || (!unavailable && reviewSelection.includes(row.id))} disabled={locked || unavailable} onChange={(event) => {
                const checked = event.target.checked;
                const toggle = (current: string[]) => checked ? [...current, row.id] : current.filter((id) => id !== row.id);
                if (historyReview) setHistoryReview((current) => current && { ...current, selectedIds: toggle(current.selectedIds) });
                else setSelectedIds(toggle);
              }} />{linked ? "Já vinculada" : !usableCurrency(row) ? `Moeda diferente (${row.currency}): só despesas em reais podem ser incluídas` : currentTarget ? "Incluir no relatório" : "Salvar como avulsa"}</label>
              <button type="button" className="fileLink" onClick={() => openReceipt(row)}>{row.sourceFile}</button>
              <span className={`confidence ${row.confidence}`}>{row.confidence === "alta" ? "Leitura alta" : "Revisar leitura"}</span>
            </div>
            <ExpenseReviewNotice issues={issues} />
            <div className={styles.expenseFields}>
              <label>Fornecedor<input maxLength={160} aria-invalid={issues.includes("supplier")} value={row.supplier} disabled={locked || linked} onChange={(event) => updateExpense(row.id, "supplier", event.target.value)} /></label>
              <label>Data<input type="date" aria-invalid={issues.includes("date")} value={row.date} disabled={locked || linked} onChange={(event) => updateExpense(row.id, "date", event.target.value)} /></label>
              <label>Valor ({row.currency})<BrlInput aria-invalid={issues.includes("amount")} value={amountText} disabled={locked || linked} onValueChange={(value) => updateExpense(row.id, "amount", value)} /></label>
              <label>Tipo de despesa<select required aria-invalid={issues.includes("category")} value={categoryOptions.includes(row.category) ? row.category : ""} disabled={locked || linked} onChange={(event) => updateExpense(row.id, "category", event.target.value)}><option value="">Selecione um tipo cadastrado</option>{categoryOptions.map((item) => <option key={item}>{item}</option>)}</select>{row.category && !categoryOptions.includes(row.category) && <small>Leitura da IA: {row.category}. Escolha um tipo cadastrado.</small>}</label>
              <label className={styles.full}>Descrição da despesa<input required maxLength={1000} aria-invalid={issues.includes("description")} value={row.description} disabled={locked || linked} onChange={(event) => updateExpense(row.id, "description", event.target.value)} /></label>
            </div>
            {row.notes && <p className="muted">{row.notes}</p>}
          </div>;
        })}
        {attachError && <p ref={attachErrorRef} className={styles.attachError} role="alert" tabIndex={-1}>{attachError}</p>}
        {!selected.length && <p className="muted">Selecione pelo menos uma despesa em reais que ainda não esteja vinculada.</p>}
        <div className="actions">
          {historyReview && <button type="button" onClick={() => { setHistoryReview(null); setAttachError(""); setShowHistory(true); }} disabled={locked}>Voltar ao histórico</button>}
          <button type="button" className="primary" onClick={attachReadExpenses} disabled={locked || selected.length === 0}>{attaching ? "Salvando…" : historyReview ? `Confirmar alocação (${selected.length})` : `${currentTarget ? "Adicionar" : "Salvar"} ${selected.length || ""} ${selected.length === 1 ? "despesa" : "despesas"} ${currentTarget ? "ao relatório" : "como avulsas"}`}</button>
        </div>
      </section>}

      {!historyReview && <button type="button" className={styles.historyToggle} aria-expanded={showHistory} disabled={locked} onClick={() => {
        if (!showHistory) void loadHistory();
        setShowHistory(!showHistory);
      }}>{showHistory ? "Fechar" : "Abrir"} histórico e exportação</button>}
      {showHistory && <div className={styles.history}>
      <section aria-label="Histórico de comprovantes">
        <div className="resultsHeader"><div><span className="sectionNumber">Histórico</span><h2>Seus comprovantes</h2><p>{historyLoading ? "Carregando…" : expenses.length ? "Edite um campo e clique em salvar." : "As próximas leituras aparecerão aqui."}</p></div>
          {expenses.length > 0 && <div className="actions"><button onClick={copyTable}>Copiar tabela</button><button onClick={() => downloadReceipts()}>Baixar comprovantes</button><button className="dark" onClick={exportCsv}>Baixar Excel (CSV)</button><button type="button" className="deleteAll" onClick={() => removeHistoryExpenses(expenses, true)} disabled={locked}>{clearingHistory ? "Limpando…" : "Limpar comprovantes"}</button></div>}
        </div>
        {historyNotice && <p className={styles.notice} role="status">{historyNotice}{allocatedReportId && <> <Link href={`/relatorios/${encodeURIComponent(allocatedReportId)}`}>Abrir relatório</Link></>}</p>}
        {expenses.length > 0 && <div className={styles.allocate}>
          <label>Relatório de destino<select value={historyTarget?.id ?? ""} onChange={(event) => setTargetId(event.target.value)} disabled={locked || reportTargets.length === 0}>
            <option value="">Selecione um relatório</option>
            {reportTargets.map((report) => <option key={report.id} value={report.id}>{report.report_code ? `${report.report_code} · ${report.name}` : report.name}</option>)}
          </select></label>
          <button type="button" className="primary" onClick={startHistoryReview} disabled={locked || !historyTarget || !historyChosen.length}>Revisar alocação{historyChosen.length > 0 ? ` (${historyChosen.length})` : ""}</button>
          <p className="muted">{historyLoading ? "Carregando relatórios…" : reportTargetsUnavailable ? "Não foi possível consultar os relatórios. Feche e abra o histórico para tentar novamente." : reportTargets.length ? "Marque uma ou mais despesas livres e escolha o relatório. Você poderá revisar os dados antes de confirmar." : "Você ainda não tem um relatório aberto nesta empresa para receber despesas."}</p>
        </div>}
        {expenses.length > 0 ? <><ScrollableTable label="Histórico de comprovantes" className="tableWrap" stickyColumn={2}><table>
          <thead><tr><th scope="col">Selecionar</th><th>Arquivo</th><th>Fornecedor</th><th>Data</th><th>Valor</th><th>Categoria</th><th>Descrição</th><th>Leitura</th><th>Ações</th></tr></thead>
          <tbody>{expenses.map((row) => {
            const issues = isLinked(row) ? [] : requiredReview(row);
            return <tr key={row.id} data-review-required={issues.length > 0}>
            <td><input className={styles.allocateCheck} type="checkbox" aria-label={`Selecionar despesa de ${row.sourceFile}`} checked={historySelection.includes(row.id) && !isLinked(row) && usableCurrency(row)} disabled={locked || isLinked(row) || !usableCurrency(row)} onChange={(event) => {
              const checked = event.target.checked;
              setHistorySelection((current) => checked ? [...current, row.id] : current.filter((id) => id !== row.id));
            }} />{isLinked(row) ? <small>Já vinculada</small> : !usableCurrency(row) ? <small>Moeda diferente</small> : null}</td>
            <td className="source" title={row.sourceFile}><button className="sourceLink" onClick={() => openReceipt(row)}>{row.sourceFile}<span aria-hidden="true">↗</span></button><ExpenseReviewNotice issues={issues} /></td>
            <td><input value={row.supplier} onChange={(e) => updateExpense(row.id, "supplier", e.target.value)} /></td>
            <td><input type="date" value={row.date} onChange={(e) => updateExpense(row.id, "date", e.target.value)} /></td>
            <td><div className="moneyInput"><span>{row.currency === "BRL" ? "R$" : row.currency}</span><BrlInput aria-label={`Valor de ${row.sourceFile}`} value={amountDrafts[row.id] ?? formatBrlInput(row.amount)} onValueChange={(value) => updateExpense(row.id, "amount", value)} /></div></td>
            <td><select aria-label="Tipo de despesa" value={row.category} onChange={(e) => updateExpense(row.id, "category", e.target.value)}><option value="">Selecione</option>{row.category && !categoryOptions.includes(row.category) && <option disabled>{row.category}</option>}{categoryOptions.map((category) => <option key={category}>{category}</option>)}</select></td>
            <td><input value={row.description} onChange={(e) => updateExpense(row.id, "description", e.target.value)} /></td>
            <td><span className={`confidence ${row.confidence}`}>{row.confidence === "alta" ? "Alta" : row.confidence === "media" ? "Revisar" : "Baixa"}</span></td>
            <td><div className="rowActions"><button onClick={() => saveExpense(row)} disabled={locked}>Salvar</button><button className="delete" onClick={() => removeHistoryExpenses([row])} disabled={locked || isLinked(row)} aria-label={`Excluir ${row.sourceFile}`}>×</button></div></td>
          </tr>; })}</tbody>
          <tfoot><tr><td colSpan={4}>{expenses.length} despesa(s)</td><td>{money(total, "BRL")}</td><td colSpan={4} /></tr></tfoot>
        </table></ScrollableTable><p className="hint"><span>?</span> Linhas vermelhas exigem conferência antes de alocar. Clique no nome do arquivo para abrir o comprovante original.</p></> : <div className="emptyHistory"><span>⌁</span><h3>Nenhum comprovante salvo</h3><p>Envie o primeiro lote acima para iniciar seu histórico.</p></div>}
      </section></div>}
      </div>
    </details>
  );
}
