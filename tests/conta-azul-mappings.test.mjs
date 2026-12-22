import test from "node:test";
import assert from "node:assert/strict";
import { contaAzulMappingRevision, emptyContaAzulMappings, parseContaAzulMappings } from "../lib/conta-azul-mappings.ts";

const fixture = "10000000-0000-4000-8000-000000000001";

test("mapping payload accepts complete replacements including intentional removals", () => {
  const mappings = { ...emptyContaAzulMappings(), financialAccountId: "supplier-fixture", suppliers: { [fixture]: "a-123" } };
  assert.deepEqual(parseContaAzulMappings(mappings), mappings);
  assert.deepEqual(parseContaAzulMappings(emptyContaAzulMappings()), emptyContaAzulMappings());
});

test("mapping payload rejects missing groups, unexpected values, invalid keys and object pollution", () => {
  assert.equal(parseContaAzulMappings({}), null);
  assert.equal(parseContaAzulMappings({ ...emptyContaAzulMappings(), suppliers: { [fixture]: { id: "supplier" } } }), null);
  assert.equal(parseContaAzulMappings({ ...emptyContaAzulMappings(), suppliers: { notAUuid: "supplier" } }), null);
  assert.equal(parseContaAzulMappings({ ...emptyContaAzulMappings(), financialAccountId: " " }), null);
  assert.equal(parseContaAzulMappings({ ...emptyContaAzulMappings(), projects: JSON.parse('{"__proto__":"polluted"}') }), null);
});

test("a mapping form revision changes when its company, ERP tenant or catalog changes", () => {
  const t = "2026-12-22T15:00:00Z";
  const initial = contaAzulMappingRevision("app-a", "erp-a", t);
  assert.equal(contaAzulMappingRevision("app-a", "erp-a", t), initial);
  assert.notEqual(contaAzulMappingRevision("app-b", "erp-a", t), initial);
  assert.notEqual(contaAzulMappingRevision("app-a", "erp-b", t), initial);
  assert.notEqual(contaAzulMappingRevision("app-a", "erp-a", "2026-12-22T15:01:00Z"), initial);
});
