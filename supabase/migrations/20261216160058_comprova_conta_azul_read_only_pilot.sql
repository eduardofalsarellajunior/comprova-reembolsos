-- Reembolso owns its own OAuth state and encrypted credentials by company.
-- The browser never reads these tables; even company admins use authorized server routes.
create table comprova.conta_azul_company_connections (
  company_id uuid primary key references comprova.companies(id) on delete cascade,
  status text not null default 'disconnected'
    check (status in ('disconnected', 'connected', 'reconnect_required')),
  external_company_id text unique,
  external_company_name text,
  access_token_ciphertext text,
  refresh_token_ciphertext text,
  token_expires_at timestamptz,
  refresh_uncertain boolean not null default false,
  oauth_state_hash text unique,
  oauth_actor_id uuid,
  oauth_expires_at timestamptz,
  lock_id uuid,
  lock_until timestamptz,
  retry_after timestamptz,
  catalog jsonb,
  catalog_at timestamptz,
  check ((lock_id is null) = (lock_until is null)),
  check ((oauth_state_hash is null) = (oauth_actor_id is null) and
    (oauth_state_hash is null) = (oauth_expires_at is null)),
  check (status <> 'connected' or (external_company_id is not null and
    access_token_ciphertext is not null and refresh_token_ciphertext is not null and token_expires_at is not null))
);

alter table comprova.conta_azul_company_connections enable row level security;
revoke all on comprova.conta_azul_company_connections from public, anon, authenticated, service_role;
grant select, insert, update on comprova.conta_azul_company_connections to service_role;
