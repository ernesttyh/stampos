import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const outletId = "11111111-1111-4111-8111-111111111111";
function harness({ outletBrand = "brand-a", active = true, denied = false, dbError = false } = {}) {
  const filters = [], generated = [];
  const query = {
    select() { return query; },
    eq(key, value) { filters.push([key, value]); return query; },
    async maybeSingle() {
      const outlet = { id: outletId, name: "Selected outlet", brand_id: outletBrand, active };
      return { data: filters.every(([key, value]) => outlet[key] === value) ? outlet : null, error: dbError ? { message: "offline" } : null };
    },
  };
  const mocks = {
    "next/server": { NextResponse: class extends Response { static json(body, options) { return new Response(JSON.stringify(body), options); } } },
    "@/lib/admin-auth": { requireBrand: async slug => {
      if (denied) throw new Error("REDIRECT:/admin/login");
      return { brand: { id: "brand-a", slug, name: "Test brand", primary_color: "#F34800", stamps_per_reward: 12, reward_name: "Test reward", stamp_label: "bowl" } };
    } },
    "@/lib/brand": { appUrl: path => "https://example.invalid" + path },
    "@/lib/supabase/admin": { supabaseAdmin: () => ({ from: table => { assert.equal(table, "outlets"); return query; } }) },
    "@/lib/counter-poster": { counterPdfFilename: () => "test-brand-selected-outlet-a4.pdf" },
    "@/lib/counter-poster-pdf": { createCounterPosterPdf: async input => { generated.push(input); return new TextEncoder().encode("%PDF-1.7"); } },
  };
  const source = readFileSync(new URL("../src/app/admin/[brand]/print/pdf/route.ts", import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(js, { module, exports: module.exports, require: name => {
    if (!(name in mocks)) throw new Error(`Unexpected dependency ${name}`);
    return mocks[name];
  }, console, URL, Uint8Array });
  return { filters, generated, get: search => module.exports.GET(new Request("https://example.invalid/admin/test-brand/print/pdf" + search), { params: Promise.resolve({ brand: "test-brand" }) }) };
}

test("PDF download uses only the selected active outlet in the authorized brand", async () => {
  const h = harness();
  const response = await h.get("?outlet=" + outletId);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/pdf");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.match(response.headers.get("content-disposition"), /attachment;.*a4.pdf/);
  assert.deepEqual(h.filters, [["brand_id", "brand-a"], ["id", outletId], ["active", true]]);
  assert.equal(h.generated[0].outletName, "Selected outlet");
  assert.equal(new URL(h.generated[0].joinUrl).searchParams.get("outlet"), outletId);
});

test("foreign, inactive, malformed and unavailable outlets cannot generate PDFs", async () => {
  for (const options of [{ outletBrand: "brand-b" }, { active: false }]) {
    const h = harness(options);
    assert.equal((await h.get("?outlet=" + outletId)).status, 404);
    assert.equal(h.generated.length, 0);
  }
  const h = harness();
  assert.equal((await h.get("?outlet=invalid")).status, 400);
  assert.equal(h.generated.length, 0);
  const offline = harness({ dbError: true });
  assert.equal((await offline.get("?outlet=" + outletId)).status, 503);
  assert.equal(offline.generated.length, 0);
});

test("PDF route preserves auth redirects and supports a general sign-up poster", async () => {
  const denied = harness({ denied: true });
  await assert.rejects(denied.get("?outlet=" + outletId), /REDIRECT:/);
  assert.equal(denied.generated.length, 0);
  const h = harness();
  assert.equal((await h.get("")).status, 200);
  assert.equal(h.generated[0].outletName, undefined);
  assert.equal(h.generated[0].joinUrl, "https://example.invalid/test-brand/join");
  assert.equal(h.filters.length, 0);
});
