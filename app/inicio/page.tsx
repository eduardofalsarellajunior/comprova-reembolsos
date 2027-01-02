"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { loadMyCompanies, money, supabase } from "@/lib/workspace-browser";
import { openReportsFirst, reportStatusLabels, visibleReportStatus } from "@/lib/report-status";
import ReportStatusBadge from "../report-status-badge";
import styles from "./dashboard.module.css";

type Company = { id: string; name: string };
type Report = { id: string; name: string; report_code: string | null; status: string; total_amount: number | string; currency: string; updated_at: string };
type Step = { flow_id: string; step_order: number };
type Instance = { report_id: string; flow_id: string; current_step: number };
type Summary = { companyId: string; reports: Report[]; approvals: Report[] };
const reportFields = "id,name,report_code,status,total_amount,currency,updated_at";
const pageSize = 100;

async function readPages<T>(getPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await getPage(offset, offset + pageSize - 1);
    if (error || !data) throw new Error("Não foi possível atualizar o resumo.");
    rows.push(...data);
    if (data.length < pageSize) return rows;
  }
}

async function loadSummary(companyId: string, userId: string, signal: AbortSignal): Promise<Summary> {
  const [reports, steps] = await Promise.all([
    readPages<Report>((from, to) => supabase.from("reports").select(reportFields).eq("company_id", companyId)
      .eq("owner_id", userId).in("status", ["draft", "rejected", "submitted", "in_review", "approved", "paid"])
      .order("updated_at", { ascending: false }).order("id").range(from, to).abortSignal(signal)),
    readPages<Step>((from, to) => supabase.from("approval_steps").select("flow_id,step_order").eq("approver_user_id", userId)
      .order("id").range(from, to).abortSignal(signal)),
  ]);
  const currentSteps = new Set(steps.map((step) => `${step.flow_id}:${step.step_order}`));
  const flows = [...new Set(steps.map((step) => step.flow_id))];
  const ids = new Set<string>();
  for (let i = 0; i < flows.length; i += pageSize) {
    const instances = await readPages<Instance>((from, to) => supabase.from("approval_instances")
      .select("report_id,flow_id,current_step").eq("status", "pending").in("flow_id", flows.slice(i, i + pageSize))
      .order("id").range(from, to).abortSignal(signal));
    for (const instance of instances) {
      if (currentSteps.has(`${instance.flow_id}:${instance.current_step}`)) ids.add(instance.report_id);
    }
  }
  const approvals: Report[] = [];
  const pending = [...ids];
  for (let i = 0; i < pending.length; i += pageSize) {
    const { data, error } = await supabase.from("reports").select(reportFields).eq("company_id", companyId)
      .in("status", ["submitted", "in_review"]).in("id", pending.slice(i, i + pageSize)).abortSignal(signal);
    if (error || !data) throw new Error("Não foi possível atualizar as aprovações.");
    approvals.push(...data);
  }
  approvals.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return { companyId, reports, approvals };
}

export default function DashboardPage() {
  const [account, setAccount] = useState<{ userId: string; companies: Company[] }>();
  const [accountError, setAccountError] = useState(false);
  const [companyId, setCompanyId] = useState("");
  const [summary, setSummary] = useState<Summary>();
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      const userId = data.user?.id || "";
      const companies = userId ? (await loadMyCompanies(userId)).map(({ company }) => company) : [];
      if (active) {
        setAccount({ userId, companies });
        setCompanyId(companies[0]?.id || "");
      }
    }).catch(() => { if (active) setAccountError(true); });
    return () => { active = false; };
  }, []);

  const userId = account?.userId || "";
  useEffect(() => {
    if (!companyId || !userId) return;
    const controller = new AbortController();
    void loadSummary(companyId, userId, controller.signal)
      .then((value) => { if (!controller.signal.aborted) setSummary(value); })
      .catch(() => { if (!controller.signal.aborted) setLoadError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [companyId, userId, refresh]);

  function update(id = companyId) {
    setCompanyId(id);
    setLoading(true);
    setLoadError(false);
    setRefresh((value) => value + 1);
  }

  const current = !loading && !loadError && summary?.companyId === companyId ? summary : undefined;
  const approvalHref = (id?: string) => `/aprovacoes?${new URLSearchParams({ empresa: companyId, ...(id ? { relatorio: id } : {}) })}`;

  return <main className="results reportWorkspace">
    <div className="resultsHeader">
      <div><span className="sectionNumber">Área de trabalho</span><h1>Tela Inicial</h1><p>Acompanhe seus reembolsos e veja o que aguarda sua decisão.</p></div>
      {!!companyId && <button className="settingsButton" type="button" disabled={loading} onClick={() => update()}>Atualizar resumo</button>}
    </div>
    {accountError ? <p className="notice reportNotice" role="alert">Não foi possível carregar sua conta. Recarregue a página para tentar novamente.</p> :
      !account ? <p className="notice reportNotice" role="status">Carregando sua tela inicial…</p> :
        !userId ? <section className="reportCard"><h2>Entre no INEPAD Reembolso</h2><Link className="settingsButton" href="/login">Entrar na minha conta</Link></section> :
          !account.companies.length ? <section className="reportCard"><h2>Seu acesso ainda não está vinculado a uma empresa</h2><p>Peça a um administrador para liberar seu cadastro.</p></section> : <>
            {account.companies.length > 1 && <label className="workspaceSelector">Empresa <select value={companyId} onChange={(event) => update(event.target.value)}>
              {account.companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
            </select></label>}
            {loading && <p className="notice reportNotice" role="status">Carregando resumo…</p>}
            {loadError && <p className="notice reportNotice" role="alert">Não foi possível carregar o resumo. Use “Atualizar resumo” para tentar novamente.</p>}
            {current && <>
              <section className={`reportCard ${styles.approvals}`} aria-labelledby="dashboard-approvals">
                <div className={styles.sectionHeader}><h2 id="dashboard-approvals">Aprovações para você <span className={styles.count}>{current.approvals.length}</span></h2>
                  <Link className="settingsButton" href={approvalHref()}>Ver aprovações</Link></div>
                {current.approvals.length ? <><p>Estes relatórios estão na etapa que depende da sua decisão.</p><div className="reportList">
                  {current.approvals.slice(0, 5).map((report) => <ReportLink key={report.id} report={report} href={approvalHref(report.id)} />)}
                </div></> : <p>Você não tem aprovações pendentes nesta empresa.</p>}
              </section>
              <section className="reportCard" aria-labelledby="dashboard-my-reports">
                <div className={styles.sectionHeader}><h2 id="dashboard-my-reports">Meus relatórios</h2><Link className="settingsButton" href="/relatorios">Ver todos os relatórios</Link></div>
                <dl className={styles.summary}>{Object.keys(reportStatusLabels).map((key) => <div key={key}>
                  <dt><ReportStatusBadge status={key} /></dt>
                  <dd>{current.reports.filter((report) => visibleReportStatus(report.status) === key).length}</dd>
                </div>)}</dl>
                {current.reports.length ? <><h3>Relatórios recentes</h3><div className="reportList">
                  {openReportsFirst(current.reports).slice(0, 8).map((report) => <ReportLink key={report.id} report={report} href={`/relatorios/${encodeURIComponent(report.id)}`} />)}
                </div></> : <p>Você ainda não tem relatórios nesta empresa.</p>}
              </section>
            </>}
          </>}
  </main>;
}

function ReportLink({ report, href }: { report: Report; href: string }) {
  return <Link href={href} className="reportListItem"><span><strong>{report.name}</strong>
    <ReportStatusBadge status={report.status} />
    <small>{[report.report_code, money(report.total_amount, report.currency)].filter(Boolean).join(" · ")}</small>
  </span><b aria-hidden="true">›</b></Link>;
}
