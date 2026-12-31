"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import styles from "./conta-azul-mapping.module.css";

type Item = { id: string; nome: string; dre?: boolean };
type Bindings = Record<string, string>;

export type MappingCatalog = {
  categories: Item[];
  projects: Item[];
  financialAccounts: Item[];
  suppliers?: Item[];
};

export type MappingDraft = {
  financialAccountId: string | null;
  expenseCategories: Bindings;
  projects: Bindings;
  suppliers: Bindings;
};

export type MappingSnapshot = MappingDraft & {
  sources: { expenseCategories: Item[]; projects: Item[]; members: Item[] };
};

type MappingGroupKey = "expenseCategories" | "projects" | "suppliers";
const none: Item[] = [];
const pageSize = 8;
const groups = [
  { key: "expenseCategories", source: "expenseCategories", catalog: "categories", title: "Tipos de despesa", endpoint: "Categoria de despesa no Conta Azul" },
  { key: "projects", source: "projects", catalog: "projects", title: "Projetos", endpoint: "Centro de custo no Conta Azul" },
  { key: "suppliers", source: "members", catalog: "suppliers", title: "Colaboradores", endpoint: "Fornecedor no Conta Azul" },
] as const;

const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });
const sorted = (items: Item[]) => [...items].sort((a, b) => collator.compare(a.nome, b.nome) || collator.compare(a.id, b.id));
const searchText = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").trim();

function draftFrom({ financialAccountId, expenseCategories, projects, suppliers }: MappingSnapshot): MappingDraft {
  return { financialAccountId, expenseCategories, projects, suppliers };
}

function equal(a: MappingDraft, b: MappingDraft) {
  return a.financialAccountId === b.financialAccountId && groups.every(({ key }) => {
    const entries = Object.entries(a[key]);
    return entries.length === Object.keys(b[key]).length && entries.every(([id, target]) => b[key][id] === target);
  });
}

function validMappings(draft: MappingDraft, sources: MappingSnapshot["sources"], catalog: MappingCatalog) {
  const valid: MappingDraft = {
    financialAccountId: catalog.financialAccounts.some(({ id }) => id === draft.financialAccountId) ? draft.financialAccountId : null,
    expenseCategories: {}, projects: {}, suppliers: {},
  };
  let lost = draft.financialAccountId && !valid.financialAccountId ? 1 : 0;
  for (const group of groups) {
    const local = new Set(sources[group.source].map(({ id }) => id));
    const external = new Set((catalog[group.catalog] ?? none).map(({ id }) => id));
    valid[group.key] = Object.fromEntries(Object.entries(draft[group.key]).filter(([id, target]) => {
      if (local.has(id) && external.has(target)) return true;
      lost += 1;
      return false;
    }));
  }
  return { valid, lost };
}

function MappingSelect({ name, items, value, onChange }: {
  name: string;
  items: Item[];
  value: string;
  onChange: (value: string) => void;
}) {
  const unavailable = value !== "" && !items.some((item) => item.id === value);
  return (
    <label className={styles.item}>
      <span>{name}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} disabled={!items.length && !value}>
        <option value="">Sem vínculo</option>
        {unavailable && <option value={value} disabled>Vínculo indisponível</option>}
        {items.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
      </select>
    </label>
  );
}

function MappingGroup({ title, endpoint, sources, targets, bindings, onChange }: {
  title: string;
  endpoint: string;
  sources: Item[];
  targets: Item[];
  bindings: Bindings;
  onChange: (source: string, target: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const sortedSources = useMemo(() => sorted(sources), [sources]);
  const sortedTargets = useMemo(() => sorted(targets), [targets]);
  const needle = searchText(search);
  const filtered = needle ? sortedSources.filter(({ nome }) => searchText(nome).includes(needle)) : sortedSources;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const current = Math.min(page, pageCount - 1);
  const start = current * pageSize;

  return (
    <fieldset className={styles.group}>
      <legend>{title}</legend>
      <p className={styles.description}>Vincule a: {endpoint.toLocaleLowerCase("pt-BR")}.</p>
      {!targets.length && <p className={styles.description}>Nenhum cadastro correspondente na lista consultada do Conta Azul.</p>}
      {!sources.length ? <p className={styles.description}>Nenhum cadastro ativo no INEPAD Reembolso.</p> : <>
        {sources.length > pageSize && (
          <label className={styles.item}>
            <span>Buscar em {title.toLocaleLowerCase("pt-BR")}</span>
            <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} />
          </label>
        )}
        {!filtered.length && <p className={styles.description}>Nenhum resultado para esta busca.</p>}
        <div className={styles.grid}>
          {filtered.slice(start, start + pageSize).map((source) => (
            <MappingSelect key={source.id} name={source.nome} items={sortedTargets}
              value={bindings[source.id] ?? ""} onChange={(value) => onChange(source.id, value)} />
          ))}
        </div>
        {pageCount > 1 && <div className={styles.pagination}>
          <button className={styles.button} type="button" disabled={current === 0}
            onClick={() => setPage(current - 1)} aria-label={`Página anterior: ${title}`}>Anterior</button>
          <span aria-live="polite">{current + 1} de {pageCount}</span>
          <button className={styles.button} type="button" disabled={current >= pageCount - 1}
            onClick={() => setPage(current + 1)} aria-label={`Próxima página: ${title}`}>Próxima</button>
        </div>}
      </>}
    </fieldset>
  );
}

export function ContaAzulMappingForm({ catalog, snapshot, onSave, accountOnly = false, automatic = false }: {
  catalog: MappingCatalog;
  snapshot: MappingSnapshot;
  onSave: (draft: MappingDraft) => Promise<MappingSnapshot>;
  accountOnly?: boolean;
  automatic?: boolean;
}) {
  const heading = useId();
  const [saved, setSaved] = useState(snapshot);
  const [draft, setDraft] = useState(() => draftFrom(snapshot));
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const accountOptions = useMemo(() => sorted(catalog.financialAccounts), [catalog.financialAccounts]);
  const { valid, lost } = validMappings(draft, saved.sources, catalog);
  const changed = !equal(draft, saved);

  function edit(next: (current: MappingDraft) => MappingDraft) {
    setDraft(next);
    setSuccess(false);
    setError("");
  }

  function bind(key: MappingGroupKey, source: string, target: string) {
    edit((current) => {
      const updated = { ...current[key] };
      if (target) updated[source] = target;
      else delete updated[source];
      return { ...current, [key]: updated };
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !changed || lost) return;
    setSaving(true);
    setError("");
    setSuccess(false);
    try {
      const result = await onSave(draft);
      setSaved(result);
      setDraft(draftFrom(result));
      setSuccess(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível salvar os vínculos.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={styles.panel} aria-labelledby={heading}>
      <header>
        <p className={styles.badge}>{automatic ? "Envio automático ativo" : "Envio ao Conta Azul desativado"}</p>
        <h3 id={heading}>{accountOnly ? "Conta pagadora no Conta Azul" : "Vínculos do Conta Azul"}</h3>
        <p className={styles.description}>{accountOnly
          ? "O centro de custo é escolhido no relatório e o fornecedor é identificado pelo cadastro do solicitante. Salvar a conta não cria títulos."
          : "Escolha os cadastros correspondentes. Salvar altera apenas os vínculos no INEPAD Reembolso; nenhum lançamento é criado no ERP."}</p>
      </header>
      <form className={styles.form} onSubmit={(event) => void submit(event)}>
        <fieldset className={styles.fields} disabled={saving} aria-busy={saving}>
          <fieldset className={styles.group}>
            <legend>Conta pagadora</legend>
            <MappingSelect name="Conta financeira no Conta Azul" items={accountOptions} value={draft.financialAccountId ?? ""}
              onChange={(value) => edit((current) => ({ ...current, financialAccountId: value || null }))} />
            {!accountOptions.length && <p className={styles.description}>Nenhuma conta financeira ativa na lista consultada.</p>}
          </fieldset>
          {!accountOnly && groups.map((group) => <MappingGroup key={group.key} title={group.title} endpoint={group.endpoint}
            sources={saved.sources[group.source]} targets={catalog[group.catalog] ?? none} bindings={draft[group.key]}
            onChange={(source, target) => bind(group.key, source, target)} />)}
          {lost > 0 && !accountOnly && (
            <div className={styles.warning}>
              <p role="status">{lost} {lost === 1 ? "vínculo indisponível" : "vínculos indisponíveis"}. Escolha cadastros ativos ou remova os vínculos indisponíveis antes de salvar.</p>
              <button className={styles.button} type="button" onClick={() => edit(() => valid)}>Remover vínculos indisponíveis</button>
            </div>
          )}
          <div className={styles.actions}>
            <button className={`${styles.button} ${styles.primary}`} type="submit" disabled={!changed || lost > 0}>
              {saving ? "Salvando…" : accountOnly ? "Salvar conta pagadora" : "Salvar vínculos"}
            </button>
            <button className={styles.button} type="button" disabled={!changed} onClick={() => edit(() => draftFrom(saved))}>Descartar alterações</button>
          </div>
        </fieldset>
        {error && <p className={styles.error} role="alert">{error} Você pode tentar salvar novamente.</p>}
        {success && <p className={styles.success} role="status">{automatic ? "Conta pagadora salva." : "Vínculos salvos. O envio continua desativado."}</p>}
      </form>
    </section>
  );
}
