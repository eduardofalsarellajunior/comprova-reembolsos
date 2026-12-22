import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
const { PGlite } = await import(process.env.COMPROVA_PGLITE_MODULE || "@electric-sql/pglite");

const enterprise = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
const admin = "10000000-0000-4000-8000-000000000003";
const employee = "10000000-0000-4000-8000-000000000004";
const category = "10000000-0000-4000-8000-000000000005";
const project = "10000000-0000-4000-8000-000000000006";
const otherProject = "10000000-0000-4000-8000-000000000007";
const migration = "20261222165207_comprova_conta_azul_mappings.sql";
const moment = "2026-12-22T13:10:00-03:00";
const catalog = {
  categories: [{ id: "category-fixture" }],
  projects: [{ id: "cost-fixture" }],
  financialAccounts: [{ id: "account-fixture" }],
  suppliers: [{ id: "supplier-fixture" }],
};

test("admin-only mappings atomically validate the company, local records, live catalog and ERP tenant", async () => {
  const db = new PGlite();
  const table = "comprova.conta_azul_company_mappings";
  const baseArgs = [enterprise, admin, "fixture-tenant", moment, "account-fixture",
    JSON.stringify({ [category]: "category-fixture" }), JSON.stringify({ [project]: "cost-fixture" }),
    JSON.stringify({ [employee]: "supplier-fixture" })];
  const call = (changes = {}) => db.query(
    "select comprova.save_conta_azul_mappings($1,$2,$3,$4,$5,$6,$7,$8)",
    baseArgs.map((value, index) => Object.hasOwn(changes, index) ? changes[index] : value),
  );
  const read = async (tenant) => (await db.query(
    `select financial_account_id, expense_categories, projects, suppliers from ${table}
      where company_id = $1 and external_company_id = $2`, [enterprise, tenant],
  )).rows[0];
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema comprova;
      grant usage on schema comprova to anon, authenticated, service_role;
      create table comprova.companies (id uuid primary key);
      create table comprova.company_members (id uuid primary key default gen_random_uuid(), company_id uuid, user_id uuid, active boolean, role text);
      create table comprova.expense_categories (id uuid primary key, company_id uuid, name text, active boolean);
      create table comprova.projects (like comprova.expense_categories including all);
      create table comprova.company_member_profiles (member_id uuid, company_id uuid, full_name text);
      insert into comprova.companies values ('${enterprise}'), ('${other}');
      insert into comprova.company_members(company_id,user_id,active,role)
        values ('${enterprise}','${admin}',true,'admin'), ('${enterprise}','${employee}',true,'employee');
      insert into comprova.expense_categories values ('${category}','${enterprise}','Categoria fictícia',true);
      insert into comprova.projects values ('${project}','${enterprise}','Projeto fictício',true),
        ('${otherProject}','${other}','Projeto externo',true);
    `);
    for (const file of ["20261216160058_comprova_conta_azul_read_only_pilot.sql", migration]) {
      await db.exec(await readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8"));
    }
    await db.query(`
      insert into comprova.conta_azul_company_connections
        (company_id,status,external_company_id,access_token_ciphertext,refresh_token_ciphertext,token_expires_at,catalog,catalog_at)
        values ($1,'connected','fixture-tenant','fake','fake',now() + interval '1 hour',$2,$3)
    `, [enterprise, JSON.stringify(catalog), moment]);
    const expected = {
      financial_account_id: "account-fixture", expense_categories: { [category]: "category-fixture" },
      projects: { [project]: "cost-fixture" }, suppliers: { [employee]: "supplier-fixture" },
    };
    assert.equal((await db.query(`select relrowsecurity from pg_class where oid = '${table}'::regclass`)).rows[0].relrowsecurity, true);
    for (const role of ["anon", "authenticated"]) {
      await db.exec(`set role ${role}`);
      await assert.rejects(call(), { code: "42501" });
      await assert.rejects(read("fixture-tenant"), { code: "42501" });
      await db.exec("reset role");
    }
    await db.exec("set role service_role");
    await assert.rejects(call({ 1: employee }), { code: "42501" });
    await call();
    assert.deepEqual(await read("fixture-tenant"), expected);
    await assert.rejects(call({ 6: JSON.stringify({ [otherProject]: "cost-fixture" }) }), { code: "22023" });
    await assert.rejects(call({ 7: JSON.stringify({ [employee]: "unknown-supplier" }) }), { code: "22023" });
    await assert.rejects(call({ 4: "unknown-account" }), { code: "22023" });
    await assert.rejects(call({ 3: "2026-12-21T00:00:00Z" }), { code: "55000" });
    assert.deepEqual(await read("fixture-tenant"), expected);
    await db.exec("reset role");
    await db.exec("update comprova.expense_categories set active = false");
    await db.exec("set role service_role");
    await assert.rejects(call(), { code: "22023" });
    assert.deepEqual(await read("fixture-tenant"), expected);
    await db.exec("update comprova.conta_azul_company_connections set external_company_id = 'other-erp-tenant'");
    await assert.rejects(call(), { code: "55000" });
    assert.equal(await read("other-erp-tenant"), undefined);
    await call({ 2: "other-erp-tenant", 4: null, 5: "{}", 6: "{}", 7: "{}" });
    assert.deepEqual(await read("other-erp-tenant"), { financial_account_id: null, expense_categories: {}, projects: {}, suppliers: {} });
    assert.deepEqual(await read("fixture-tenant"), expected);
  } finally { await db.close(); }
});
