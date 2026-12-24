import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { createElement } from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { renderToString } from "react-dom/server";
import * as posterContent from "../src/lib/counter-poster.ts";

test("the SVG accessible title renders as one text node for browser hydration", () => {
  const source = readFileSync(new URL("../src/components/admin/CounterPoster.tsx", import.meta.url), "utf8");
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const module = { exports: {} };
  const mocks = { "react/jsx-runtime": jsxRuntime, "@/lib/counter-poster": posterContent };
  vm.runInNewContext(js, { module, exports: module.exports, require: name => {
    if (!(name in mocks)) throw new Error(`Unexpected dependency ${name}`);
    return mocks[name];
  } });
  const html = renderToString(createElement(module.exports.CounterPoster, { input: {
    brandName: "Chengdu Bowl", brandSlug: "chengdu-bowl", color: "#F34800",
    joinUrl: "https://example.invalid/join", outletName: "Ocean Financial Centre",
    stampsPerReward: 12, rewardName: "50% off one bowl", stampLabel: "bowl",
  }, qr: null }));
  assert.ok(html.includes('<title id="counter-poster-title">Chengdu Bowl e-stamp card - Ocean Financial Centre</title>'));
});
