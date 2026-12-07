// Microsoft Learn matching with a stand-in catalogue.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findLearnModules, pickCatalogModules } from "../api/_lib/learn.js";

const module = (uid, title, minutes = 40, summary = "") => ({ uid, title, summary, duration_in_minutes: minutes, levels: ["beginner"], url: `https://learn.microsoft.com/${uid}/?WT.mc_id=x` });
const CATALOG = [
  module("syntax", "Understand the command syntax in PowerShell"),
  module("taxes", "Set up taxes for sales", 72),
  module("accounts", "Configure storage accounts"),
  module("reconcile", "Reconcile bank statements", 25),
];

test("only close matches are picked, by whole words", () => {
  assert.deepEqual(pickCatalogModules(CATALOG, "Tax", []).map((m) => m.id), ["taxes"]);
  assert.deepEqual(pickCatalogModules(CATALOG, "Ledgers", ["Reconcile a bank statement"]).map((m) => m.id), ["reconcile"]);
  assert.deepEqual(pickCatalogModules(CATALOG, "Patient Care", ["Record patient vitals"]), []);
  const [picked] = pickCatalogModules(CATALOG, "Tax", []);
  assert.equal(picked.hours, 1.5);
  assert.ok(!picked.url.includes("?"));
});

test("business-system modules are left out unless asked for", () => {
  const catalog = [module("d365", "Project management in Dynamics 365"), module("plain", "Basics of project management")];
  assert.deepEqual(pickCatalogModules(catalog, "Project Management", []).map((m) => m.id), ["plain"]);
  assert.equal(pickCatalogModules(catalog, "Dynamics 365", []).length, 1);
});

test("the catalogue is fetched once, and failures are reported", async () => {
  let calls = 0;
  const fetcher = async () => (calls++, { ok: true, status: 200, json: async () => ({ modules: CATALOG }) });
  const store = { at: 0, modules: null };
  assert.equal((await findLearnModules({ skill: "Tax" }, { fetcher, store })).status, 200);
  assert.equal((await findLearnModules({ skill: "Patient Care" }, { fetcher, store })).body.error, "no-modules");
  assert.equal(calls, 1);
  const broken = async () => ({ ok: false, status: 500 });
  assert.equal((await findLearnModules({ skill: "Tax" }, { fetcher: broken, store: { at: 0, modules: null } })).body.error, "learn-failed");
});
