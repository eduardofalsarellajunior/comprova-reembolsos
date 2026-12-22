const OAUTH_BASE = "https://login.contaazul.com";
const API_BASE = "https://api-v2.contaazul.com";

export class ContaAzulError extends Error {
  readonly status: number;
  readonly retryAfter?: number;
  constructor(message: string, status: number, retryAfter?: number) {
    super(message); this.status = status; this.retryAfter = retryAfter;
  }
}

export function retryAfterSeconds(value: string | null, now = Date.now()) {
  if (value && /^\d+$/.test(value)) return Math.min(604_800, Math.max(1, Number(value)));
  const when = value ? Date.parse(value) : NaN;
  return Number.isFinite(when) ? Math.min(604_800, Math.max(1, Math.ceil((when - now) / 1000))) : 15;
}

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} não configurada.`);
  return value;
}

export function contaAzulRedirectUri() {
  const url = new URL(required("CONTA_AZUL_REDIRECT_URI"));
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
    url.pathname !== "/api/integrations/conta-azul/callback") throw new Error("Redirect URI da Conta Azul inválida.");
  return url;
}

export function contaAzulConfigured() {
  try {
    contaAzulRedirectUri();
    return Boolean(required("CONTA_AZUL_CLIENT_ID") && required("CONTA_AZUL_CLIENT_SECRET") &&
      Buffer.from(required("INTEGRATION_ENCRYPTION_KEY"), "base64").length === 32 && required("SUPABASE_SERVICE_ROLE_KEY"));
  } catch { return false; }
}

export function buildContaAzulAuthorizationUrl(state: string) {
  const params = new URLSearchParams({ response_type: "code", client_id: required("CONTA_AZUL_CLIENT_ID"), redirect_uri: contaAzulRedirectUri().href, state, scope: "openid profile aws.cognito.signin.user.admin" });
  return `${OAUTH_BASE}/#/oauth/authorize?${params.toString()}`;
}

type TokenResponse = { access_token: string; refresh_token: string; expires_in: number };

async function provider(path: string, options: RequestInit) {
  try {
    return await fetch(new URL(path, API_BASE), { ...options, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000) });
  } catch { throw new ContaAzulError("A Conta Azul não respondeu a tempo.", 502); }
}

async function tokenRequest(body: URLSearchParams) {
  const basic = Buffer.from(`${required("CONTA_AZUL_CLIENT_ID")}:${required("CONTA_AZUL_CLIENT_SECRET")}`).toString("base64");
  const response = await provider("/oauth/token", { method: "POST", headers: { Authorization: `Basic ${basic}`, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" }, body });
  const payload = await response.json().catch(() => null) as Partial<TokenResponse> | null;
  if (!response.ok || typeof payload?.access_token !== "string" || !payload.access_token ||
    typeof payload.refresh_token !== "string" || !payload.refresh_token ||
    typeof payload.expires_in !== "number" || !Number.isFinite(payload.expires_in) || payload.expires_in < 1 || payload.expires_in > 86400) {
    throw new ContaAzulError("A Conta Azul não confirmou a autorização.", response.ok ? 502 : response.status,
      response.status === 429 ? retryAfterSeconds(response.headers.get("retry-after")) : undefined);
  }
  return { access_token: payload.access_token, refresh_token: payload.refresh_token, expires_in: payload.expires_in };
}

export function exchangeContaAzulCode(code: string) {
  return tokenRequest(new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: contaAzulRedirectUri().href }));
}

export function refreshContaAzulToken(refreshToken: string) {
  return tokenRequest(new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }));
}

const readPaths = new Set(["/v1/pessoas/conta-conectada", "/v1/pessoas", "/v1/financeiro/categorias",
  "/v1/financeiro/centros-de-custo", "/v1/financeiro/contas-financeiras"]);

export async function contaAzulRead(accessToken: string, path: string, params?: URLSearchParams): Promise<unknown> {
  if (!readPaths.has(path)) throw new Error("Consulta fora do modo leitura da Conta Azul.");
  const response = await provider(path + (params?.size ? `?${params}` : ""), { method: "GET",
    headers: { Accept: "application/json", Authorization: `Bearer ${accessToken}` } });
  if (!response.ok) throw new ContaAzulError("A consulta à Conta Azul não foi concluída.", response.status,
    response.status === 429 ? retryAfterSeconds(response.headers.get("retry-after")) : undefined);
  const payload: unknown = await response.json().catch(() => null);
  if (payload === null) throw new ContaAzulError("A Conta Azul devolveu um formato inesperado.", 502);
  return payload;
}

export const normalizeCnpj = (value: unknown) => typeof value === "string" ? value.replace(/[.\/\s-]/g, "").toUpperCase() : "";
export const cnpjFormat = (value: string) => /^[A-Z\d]{12}\d{2}$/.test(value);

function object(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
export function validateContaAzulCompany(payload: unknown, expected: string) {
  const row = object(payload);
  const cnpj = normalizeCnpj(expected);
  if (!cnpjFormat(cnpj) || normalizeCnpj(row.documento) !== cnpj ||
    typeof row.id_empresa !== "string" || !/^\d{1,24}$/.test(row.id_empresa)) return null;
  const label = row.razao_social || row.nome_fantasia;
  return { id: row.id_empresa, label: typeof label === "string" && label.trim() ? label.trim().slice(0, 160) : "Empresa conectada" };
}

export type CatalogItem = { id: string; nome: string; dre?: boolean };
export type Catalog = { categories: CatalogItem[]; projects: CatalogItem[]; financialAccounts: CatalogItem[]; suppliers: CatalogItem[] };

// Catalogs cached before the mappings release have no supplier list. Refresh those
// even inside the normal cache window, without treating a valid empty list as stale.
export function hasCompleteContaAzulCatalog(value: unknown): value is Catalog {
  const row = object(value);
  return [row.categories, row.projects, row.financialAccounts, row.suppliers].every(Array.isArray);
}

export function catalogPage(payload: unknown, bucket: keyof Catalog) {
  const page = object(payload);
  const rows: unknown = bucket === "suppliers" ? page.items : page.itens;
  const reportedTotal = bucket === "suppliers" ? page.totalItems : page.itens_totais;
  if (!Array.isArray(rows)) throw new ContaAzulError("A Conta Azul devolveu uma lista inválida.", 502);
  const items: CatalogItem[] = [];
  for (const raw of rows) {
    const row = object(raw);
    if (typeof row.id !== "string" || typeof row.nome !== "string" || !row.id || !row.nome.trim()) continue;
    if (row.ativo === false || (bucket === "categories" && row.tipo !== "DESPESA")) continue;
    items.push({ id: row.id, nome: row.nome.trim().slice(0, 160),
      ...(bucket === "categories" ? { dre: typeof row.entrada_dre === "string" && !!row.entrada_dre } : {}) });
  }
  return { items, readCount: rows.length, total: typeof reportedTotal === "number" &&
    Number.isSafeInteger(reportedTotal) && reportedTotal >= 0 ? reportedTotal : null };
}

export function inDashboardSyncWindow(now = new Date()) {
  const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  return clock >= "06:00" && clock < "06:15";
}
