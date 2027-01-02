import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
const { PGlite } = await import(process.env.COMPROVA_PGLITE_MODULE || "@electric-sql/pglite");

test("só serviço com vínculo e prova integral altera um relatório aprovado uma vez", async () => {
  const db = new PGlite();
  const ids = Array.from({ length: 7 }, (_, i) => `00000000-0000-4000-8000-00000000000${i + 1}`);
  const [company, report, installment, event, lock, other, unrelated] = ids;
  const value = async (sql, params = []) => Object.values((await db.query(sql, params)).rows[0])[0];
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create schema comprova; grant usage on schema comprova to anon, authenticated, service_role;
      create table comprova.reports(id uuid primary key,company_id uuid,report_code text,status text,currency text,
        approved_at timestamptz,total_amount numeric,paid_at timestamptz,updated_at timestamptz);
      create table comprova.conta_azul_payable_outbox(report_id uuid primary key, company_id uuid,
        external_reference text, due_date date, approved_at timestamptz, amount numeric);
      create table comprova.conta_azul_payable_attempts(report_id uuid primary key, company_id uuid,
        erp_company text, competence date, state text);
      create table comprova.conta_azul_company_connections(company_id uuid primary key,external_company_id text,
        status text,lock_id uuid,lock_until timestamptz);
      grant select(id,company_id,report_code,status,currency,approved_at,total_amount) on comprova.reports to service_role;
      grant select on comprova.conta_azul_payable_outbox,comprova.conta_azul_payable_attempts to service_role;
      grant select, update on comprova.conta_azul_company_connections to service_role;
      create function comprova.mark_report_paid(uuid) returns boolean language sql as 'select true';
      grant execute on function comprova.mark_report_paid(uuid) to authenticated;
      insert into comprova.reports values
        ('${report}','${company}','QA-Z','approved','BRL','2027-01-01',16.06,null,null),
        ('${unrelated}','${company}','QA-N','approved','BRL','2027-01-01',16.06,null,null);
      insert into comprova.conta_azul_payable_outbox values
        ('${report}','${company}','INEPAD-${report}','2027-01-08','2027-01-01',16.06);
      insert into comprova.conta_azul_payable_attempts values ('${report}','${company}','erp-qa','2027-01-01','confirmed');
      insert into comprova.conta_azul_company_connections values ('${company}','erp-qa','connected','${lock}',now()+interval '2 minutes');
    `);
    await db.exec(await readFile(new URL("../supabase/migrations/20270102021611_comprova_confirm_paid_from_conta_azul.sql", import.meta.url), "utf8"));
    const rpc = "select comprova.confirm_conta_azul_report_paid($1,$2,$3,$4,$5,$6,$7,$8,$9)";
    const args = [company, "erp-qa", lock, report, installment, event, 1606, 1606, 0];
    await db.exec("set role authenticated");
    await assert.rejects(value("select comprova.mark_report_paid($1)", [report]), /permission denied/);
    await assert.rejects(value(rpc, args), /permission denied/);
    await assert.rejects(db.exec("update comprova.reports set status='paid'"), /permission denied/);
    await db.exec("reset role; set role service_role");
    assert.equal(await value("select count(*)::int from comprova.conta_azul_settlement_work($1,$2,25)", [company,"erp-qa"]), 1);
    for (const [index, different] of [[0, other], [1, "erp-wrong"], [2, other], [3, unrelated],
      [5, null], [6, 1607], [7, 1605], [8, 1], [8, null]]) {
      const invalid = args.slice();
      invalid[index] = different;
      assert.equal(await value(rpc, invalid), false);
    }
    assert.equal(await value("select status from comprova.reports where id=$1", [report]), "approved");
    assert.equal(await value(rpc, args), true);
    assert.equal(await value(rpc, args), false);
    assert.equal(await value("select count(*)::int from comprova.conta_azul_settlement_work($1,$2,25)", [company,"erp-qa"]), 0);
    await db.exec("reset role");
    assert.equal(await value("select status from comprova.reports where id=$1", [report]), "paid");
    assert.equal(await value("select paid_at is not null from comprova.reports where id=$1", [report]), true);
    assert.equal(await value("select erp_payment_event_id from comprova.conta_azul_payable_attempts where report_id=$1", [report]), event);
    assert.equal(await value("select status from comprova.reports where id=$1", [unrelated]), "approved");
  } finally {
    await db.close();
  }
});
