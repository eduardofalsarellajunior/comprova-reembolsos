import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import test from "node:test";
const { PGlite } = await import(process.env.COMPROVA_PGLITE_MODULE || "@electric-sql/pglite");

test("Conta Azul stores company credentials behind RLS and only grants the required backend operations", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema comprova;
      grant usage on schema comprova to anon, authenticated, service_role;
      create table comprova.companies (id uuid primary key);
      insert into comprova.companies values ('11111111-1111-4111-8111-111111111111'), ('22222222-2222-4222-8222-222222222222');
    `);
    await db.exec(await readFile(new URL("../supabase/migrations/20261216160058_comprova_conta_azul_read_only_pilot.sql", import.meta.url), "utf8"));
    const table = "comprova.conta_azul_company_connections";
    const { rows } = await db.query(`select relrowsecurity as enabled,
      has_table_privilege('anon', '${table}', 'select') as anonymous,
      has_table_privilege('authenticated', '${table}', 'select,insert,update,delete') as client,
      has_table_privilege('service_role', '${table}', 'delete') as backend_delete
      from pg_class where oid='${table}'::regclass`);
    assert.deepEqual(rows[0], { enabled: true, anonymous: false, client: false, backend_delete: false });
    await db.exec("set role service_role");
    await db.query(`insert into ${table}(company_id) values ($1)`, ["11111111-1111-4111-8111-111111111111"]);
    await assert.rejects(db.query(`update ${table} set status='connected'`), (error) => error.code === "23514");
    await assert.rejects(db.query(`update ${table} set oauth_state_hash='incomplete'`), (error) => error.code === "23514");
    await db.query(`update ${table} set status='connected', external_company_id='erp-fixture',
      access_token_ciphertext='fixture-access-cipher', refresh_token_ciphertext='fixture-refresh-cipher',
      token_expires_at=now()+interval '1 hour'`);
    await assert.rejects(db.query(`insert into ${table}(company_id,external_company_id) values ($1,'erp-fixture')`,
      ["22222222-2222-4222-8222-222222222222"]), (error) => error.code === "23505");
    await db.exec("reset role; set role authenticated");
    await assert.rejects(db.query(`select access_token_ciphertext from ${table}`), (error) => error.code === "42501");
  } finally { await db.close(); }
});
