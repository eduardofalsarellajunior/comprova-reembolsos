import { useState } from "react";
import { createRoot } from "react-dom/client";
import { ContaAzulMappingForm, type MappingDraft, type MappingSnapshot } from "../../app/configuracoes/conta-azul-mapping";
import "../../app/configuracoes/settings.css";
import "./preview.css";

// This entry point is a standalone browser bundle. Never import the web app,
// auth client, service keys, settings loader, or an ERP API into this example.
const storageKey = "inepad-conta-azul-vinculos-demonstracao-v1";
const catalog = {
  financialAccounts: [{ id: "fixture-caixa", nome: "Caixa Reembolsos - TESTE" }],
  categories: [{ id: "fixture-reembolso", nome: "Reembolso de projetos - TESTE" }],
  projects: [{ id: "fixture-cc", nome: "Projeto Reembolso - TESTE" }],
  suppliers: [
    { id: "fixture-fornecedor-1", nome: "Fornecedor fictício 1" },
    { id: "fixture-fornecedor-2", nome: "Fornecedor fictício 2" },
    { id: "fixture-fornecedor-3", nome: "Fornecedor fictício 3" },
  ],
};
const fixture: MappingSnapshot = {
  financialAccountId: null, expenseCategories: {}, projects: {}, suppliers: {},
  sources: {
    expenseCategories: [{ id: "tipo-qa", nome: "Percurso (teste)" }],
    projects: [{ id: "projeto-qa", nome: "Projeto de homologação" }],
    members: [{ id: "colaborador-qa", nome: "Colaborador de teste" }],
  },
};

function sanitize(raw: unknown): MappingDraft {
  const row = raw && typeof raw === "object" ? raw as Partial<MappingDraft> : {};
  const select = (data: unknown, sources: { id: string }[], choices: { id: string }[]) => {
    if (!data || typeof data !== "object") return {};
    const values = data as Record<string, unknown>;
    return Object.fromEntries(sources.flatMap(({ id }) => {
      const match = choices.find((option) => option.id === values[id]);
      return match ? [[id, match.id]] : [];
    }));
  };
  return {
    financialAccountId: catalog.financialAccounts.find(({ id }) => id === row.financialAccountId)?.id ?? null,
    expenseCategories: select(row.expenseCategories, fixture.sources.expenseCategories, catalog.categories),
    projects: select(row.projects, fixture.sources.projects, catalog.projects),
    suppliers: select(row.suppliers, fixture.sources.members, catalog.suppliers),
  };
}

function readSnapshot(): MappingSnapshot {
  try {
    return { ...fixture, ...sanitize(JSON.parse(localStorage.getItem(storageKey) ?? "null")) };
  } catch { return fixture; }
}

function Preview() {
  const [snapshot, setSnapshot] = useState(readSnapshot);
  async function save(draft: MappingDraft) {
    const safe = sanitize(draft);
    try { localStorage.setItem(storageKey, JSON.stringify(safe)); }
    catch { throw new Error("O navegador não permite salvar o teste localmente. Abra o link fora de uma janela restrita."); }
    const next = { ...fixture, ...safe };
    setSnapshot(next);
    return next;
  }
  return <main className="settingsWorkspace mappingPreview">
    <header className="mappingPreviewHeader">
      <p className="mappingPreviewPath">INEPAD Reembolso / Configurações / Integrações</p>
      <h1>Conta Azul · Vínculos de teste</h1>
      <p>Dados de demonstração. Os vínculos são salvos apenas neste navegador. Nenhum acesso ao Conta Azul, ao Supabase ou à produção.</p>
    </header>
    <section className="mappingPreviewCard" aria-label="Simulador de vínculos de teste">
      <ContaAzulMappingForm catalog={catalog} snapshot={snapshot} onSave={save} />
    </section>
  </main>;
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<Preview />);
