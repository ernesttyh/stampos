import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const outletId = "11111111-1111-4111-8111-111111111111";
function harness({ existing = null, outletBrand = "brand-a", active = true } = {}) {
  const writes = [];
  const outletFilters = [];
  const db = { from(table) {
    let inserted;
    const filters = [];
    const query = {
      select() { return query; },
      eq(key, value) { filters.push([key, value]); return query; },
      async maybeSingle() {
        if (table === "customers") return { data: existing, error: null };
        assert.equal(table, "outlets");
        outletFilters.push(...filters);
        const outlet = { id: outletId, brand_id: outletBrand, active };
        return { data: filters.every(([key, value]) => outlet[key] === value) ? outlet : null, error: null };
      },
      insert(row) {
        writes.push({ table, row }); inserted = row;
        return table === "events" ? Promise.resolve({ error: null }) : query;
      },
      async single() { return { data: { ...inserted, id: "new-customer" }, error: null }; },
    };
    return query;
  } };
  const source = readFileSync(new URL("../src/lib/customers.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} };
  const mocks = {
    "./supabase/admin": { supabaseAdmin: () => db },
    "./phone": { normalisePhone: phone => phone },
    "./notify": { notifyCustomer: () => { throw new Error("No live sends allowed"); } },
  };
  vm.runInNewContext(js, { module, exports: module.exports, require: name => {
    if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
    return mocks[name];
  }, Date });
  return { api: module.exports, writes, outletFilters };
}
const input = { name: "Test member", phone: "+6590000001", verifiedPhone: "+6590000001", marketingConsent: false, signupOutletId: outletId };

test("verified registration saves its active same-brand outlet on the new customer and signup event", async () => {
  const h = harness();
  const result = await h.api.signupOrLogin({ id: "brand-a" }, input);
  assert.equal(result.created, true);
  assert.equal(result.customer.signup_outlet_id, outletId);
  assert.equal(h.writes.find(w => w.table === "customers").row.marketing_consent, false);
  assert.equal(h.writes.find(w => w.table === "events").row.meta.outlet_id, outletId);
  assert.deepEqual(h.outletFilters, [["brand_id", "brand-a"], ["id", outletId], ["active", true]]);
});

test("foreign-brand, inactive and malformed signup outlets never create customer records", async () => {
  for (const options of [{ outletBrand: "brand-b" }, { active: false }]) {
    const h = harness(options);
    assert.match((await h.api.signupOrLogin({ id: "brand-a" }, input)).error, /unavailable/);
    assert.equal(h.writes.length, 0);
  }
  const h = harness();
  assert.match((await h.api.signupOrLogin({ id: "brand-a" }, { ...input, signupOutletId: "invalid" })).error, /valid outlet/);
  assert.equal(h.writes.length, 0);
});

test("signing into an existing card at a new outlet preserves its original signup attribution", async () => {
  const existing = { id: "existing", signup_outlet_id: "original-outlet", name: "Original", marketing_consent: false };
  const h = harness({ existing });
  const result = await h.api.signupOrLogin({ id: "brand-a" }, { ...input, name: "Changed", marketingConsent: true });
  assert.equal(result.customer, existing);
  assert.equal(result.created, false);
  assert.equal(h.outletFilters.length, 0);
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].row.type, "relogin");
});

test("general online signup is allowed without assigning a guessed outlet", async () => {
  const h = harness();
  const result = await h.api.signupOrLogin({ id: "brand-a" }, { ...input, signupOutletId: null });
  assert.equal(result.created, true);
  assert.equal(result.customer.signup_outlet_id, null);
  assert.equal(h.outletFilters.length, 0);
});

test("required outlet policy blocks new registrations with no outlet before any writes", async () => {
  for (const signupOutletId of [null, undefined, ""]) {
    const h = harness();
    const result = await h.api.signupOrLogin({ id: "brand-a", slug: "chengdu-bowl" }, { ...input, signupOutletId }, { requireSignupOutlet: true });
    assert.match(result.error, /select the outlet/);
    assert.equal(h.writes.length, 0);
    assert.equal(h.outletFilters.length, 0);
  }
});

test("required registration accepts an active same-brand outlet and rejects other outlets", async () => {
  const h = harness();
  const result = await h.api.signupOrLogin({ id: "brand-a", slug: "chengdu-bowl" }, input, { requireSignupOutlet: true });
  assert.equal(result.created, true);
  assert.equal(result.customer.signup_outlet_id, outletId);
  for (const options of [{ outletBrand: "brand-b" }, { active: false }]) {
    const rejected = harness(options);
    assert.match((await rejected.api.signupOrLogin({ id: "brand-a" }, input, { requireSignupOutlet: true })).error, /unavailable/);
    assert.equal(rejected.writes.length, 0);
  }
});

test("required outlet policy preserves existing cards and their original signup outlet", async () => {
  const existing = { id: "existing", signup_outlet_id: null, name: "Original" };
  const h = harness({ existing });
  const result = await h.api.signupOrLogin({ id: "brand-a", slug: "chengdu-bowl" }, { ...input, signupOutletId: null }, { requireSignupOutlet: true });
  assert.equal(result.created, false);
  assert.equal(result.customer, existing);
  assert.equal(result.customer.signup_outlet_id, null);
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].row.type, "relogin");
});

function signupRouteHarness(h, slug = "chengdu-bowl") {
  const calls = { sessions: 0, clearedProofs: 0 };
  const source = readFileSync(new URL("../src/app/api/card/signup/route.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} };
  const mocks = {
    "next/server": { NextResponse: { json: (body, options) => ({ status: options?.status ?? 200, body }) } },
    "@/lib/brand": { getBrandBySlug: async () => ({ id: "brand-a", slug }) },
    "@/lib/customers": h.api,
    "@/lib/session": { setCustomerSession: async () => { calls.sessions++; } },
    "@/lib/customer-otp": { getVerifiedPhone: async () => input.verifiedPhone, clearPhoneProof: async () => { calls.clearedProofs++; } },
    "@/lib/auth-throttle": { sameOrigin: () => true },
  };
  vm.runInNewContext(js, { module, exports: module.exports, require: name => {
    if (!(name in mocks)) throw new Error(`Unexpected dependency: ${name}`);
    return mocks[name];
  } });
  return { calls, post: body => module.exports.POST({ json: async () => ({ ...input, slug, ...body }) }) };
}

test("the public Chengdu signup route cannot bypass required outlet selection via request JSON", async () => {
  const h = harness(), route = signupRouteHarness(h);
  const result = await route.post({ signupOutletId: null, requireSignupOutlet: false });
  assert.equal(result.status, 400);
  assert.match(result.body.error, /select the outlet/);
  assert.equal(h.writes.length, 0);
  assert.deepEqual(route.calls, { sessions: 0, clearedProofs: 0 });
});

test("the public Chengdu signup route creates the card with its valid outlet", async () => {
  const h = harness(), route = signupRouteHarness(h);
  const result = await route.post({ signupOutletId: outletId });
  assert.equal(result.status, 200);
  assert.equal(result.body.created, true);
  assert.equal(h.writes.find(w => w.table === "customers").row.signup_outlet_id, outletId);
  assert.deepEqual(route.calls, { sessions: 1, clearedProofs: 1 });
});

test("other brands retain their optional-outlet public signup flow", async () => {
  const h = harness(), route = signupRouteHarness(h, "pilot");
  assert.equal((await route.post({ signupOutletId: null })).status, 200);
  assert.equal(h.writes.find(w => w.table === "customers").row.signup_outlet_id, null);
});
