"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/workspace-browser";
import type { Catalog } from "@/lib/conta-azul";

type Status = { configured: boolean; hasCnpj: boolean;
  connection: { status: "disconnected" | "connected" | "reconnect_required"; name: string | null } | null;
  catalog: Catalog | null; catalogAt: string | null };
const root = "/api/integrations/conta-azul";
const callbacks: Record<string, string> = {
  conectado: "Empresa autorizada. Você já pode consultar os cadastros do ERP.",
  "sessao-expirada": "A autorização venceu ou não pertence a este navegador. Inicie a conexão novamente.",
  "empresa-divergente": "O CNPJ da Conta Azul não corresponde ao CNPJ desta empresa. Confira antes de reconectar.",
  "nao-autorizado": "A autorização não foi concluída por um administrador.",
  indisponivel: "Não foi possível concluir a conexão. Confira a configuração da integração.",
};
const showError = (error: unknown) => error instanceof Error ? error.message : "A integração não respondeu.";
const getStatus = (companyId: string, signal?: AbortSignal) =>
  api<Status>(`${root}/status?companyId=${encodeURIComponent(companyId)}`, { signal });

export default function ContaAzulSettings({ companyId }: { companyId: string }) {
  const [status, setStatus] = useState<Status>();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { setStatus(await getStatus(companyId)); }, [companyId]);
  useEffect(() => {
    const controller = new AbortController();
    void getStatus(companyId, controller.signal).then((snapshot) => {
      if (controller.signal.aborted) return;
      setStatus(snapshot);
      const code = new URLSearchParams(window.location.search).get("conta_azul");
      if (code && Object.hasOwn(callbacks, code)) setNotice(callbacks[code]);
    }).catch((error: unknown) => { if (!controller.signal.aborted) setNotice(showError(error)); });
    return () => controller.abort();
  }, [companyId]);

  async function connect() {
    setBusy(true); setNotice("");
    try {
      const { authorizationUrl } = await api<{ authorizationUrl: string }>(`${root}/start`, { method: "POST", body: JSON.stringify({ companyId }) });
      const url = new URL(authorizationUrl);
      if (url.origin !== "https://login.contaazul.com" || !url.hash.startsWith("#/oauth/authorize?")) throw new Error("Endereço de autorização inesperado.");
      window.location.assign(url);
    } catch (error) { setNotice(showError(error)); setBusy(false); }
  }

  async function sync() {
    setBusy(true); setNotice("");
    try {
      const data = await api<{ catalog: Catalog; catalogAt: string; fromCache: boolean }>(`${root}/catalog`, {
        method: "POST", body: JSON.stringify({ companyId }),
      });
      setStatus((old) => old && { ...old, catalog: data.catalog, catalogAt: data.catalogAt });
      setNotice(data.fromCache ? "Cadastros consultados da cópia das últimas 24 horas." : "Cadastros atualizados. Não foi criado nenhum lançamento.");
    } catch (error) { setNotice(showError(error)); await load().catch(() => {}); }
    finally { setBusy(false); }
  }

  const connected = status?.connection?.status === "connected";
  const needsReconnect = status?.connection?.status === "reconnect_required";
  const label = { categories: "Categorias de despesa", projects: "Centros de custo", financialAccounts: "Contas financeiras" };
  return <article className="settingsRecord">
    <div className="settingsRecordHeading"><div><strong>Conta Azul</strong>
      <p>Piloto de leitura. Não cria fornecedores, contas a pagar ou baixas.</p>
      {status && (connected ? <p>Empresa conectada: {status.connection?.name}</p>
        : needsReconnect ? <p>A autorização precisa ser refeita.</p>
        : !status.configured ? <p>Integração ainda não configurada no servidor.</p> : <p>Empresa ainda não conectada.</p>)}
      {status?.configured && !status.hasCnpj && <p>Antes de conectar, preencha o CNPJ em <Link href="/configuracoes?secao=dados-empresa">Dados da empresa</Link>.</p>}
    </div>
      {status?.configured && status.hasCnpj && (connected
        ? <button type="button" className="settingsButton" disabled={busy} onClick={() => void sync()}>Consultar cadastros</button>
        : <button type="button" className="settingsButton" disabled={busy} onClick={() => void connect()}>{needsReconnect ? "Reconectar Conta Azul" : "Conectar Conta Azul"}</button>)}
    </div>
    {status?.catalog && connected && <>
      <p>Atualizado em {status.catalogAt ? new Date(status.catalogAt).toLocaleString("pt-BR") : "data indisponível"}</p>
      {(Object.keys(label) as Array<keyof Catalog>).map((kind) => <details key={kind}>
        <summary>{label[kind]} ({status.catalog![kind].length})</summary>
        <ul>{status.catalog![kind].map((item) => <li key={item.id}>{item.nome}{kind === "categories" && !item.dre ? " — vínculo com a DRE não informado" : ""}</li>)}</ul>
      </details>)}
    </>}
    {notice && <p role="status">{notice}</p>}
  </article>;
}
