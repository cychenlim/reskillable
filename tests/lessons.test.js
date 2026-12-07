// YouTube lessons with a stand-in for the API, so these tests need no key and use no quota.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findLessons, pickLessons, toMinutes } from "../api/_lib/lessons.js";
import { data } from "../src/data/index.js";
import { buildPlan } from "../src/lib/engine.js";

const video = (id, title, duration = "PT12M", privacyStatus = "public") => ({
  id,
  snippet: { title, channelTitle: "Ledger School" },
  contentDetails: { duration },
  status: { privacyStatus },
});
const VIDEOS = [video("a", "Welcome", "PT45S"), video("b", "Ledgers"), video("c", "Journals"), video("d", "Hidden", "PT9M", "private"), video("e", "Bank reconciliation")];

const fakeYouTube = (videos = VIDEOS) => {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, options });
    const items = url.includes("/search?")
      ? [{ id: { playlistId: "PL1" } }]
      : url.includes("/playlistItems?")
        ? videos.map((v) => ({ contentDetails: { videoId: v.id } }))
        : videos;
    return { ok: true, status: 200, json: async () => ({ items }) };
  };
  return { fetcher, calls };
};

test("a playlist becomes lessons, without trailers or private videos", async () => {
  const { fetcher, calls } = fakeYouTube();
  const options = { fetcher, apiKey: "test-key", store: new Map() };
  const { status, body } = await findLessons({ skill: "Bookkeeping" }, options);
  assert.equal(status, 200);
  assert.deepEqual(body.lessons.map((l) => l.id), ["b", "c", "e"]);
  assert.ok(calls.every((c) => !c.url.includes("test-key") && c.options.headers["x-goog-api-key"] === "test-key"));
  await findLessons({ skill: "bookkeeping" }, options);
  assert.equal(calls.length, 3, "a repeat is answered from memory");
});

test("videos that match the study topics are kept, in playlist order", () => {
  const videos = ["Intro", "History", "Tools", "Setup", "Tips", "Extra", "Bank reconciliation"].map((title) => ({ title }));
  const picked = pickLessons(videos, ["Reconcile a bank statement"]).map((v) => v.title);
  assert.deepEqual(picked, ["Intro", "History", "Tools", "Setup", "Bank reconciliation"]);
});

test("durations are read, and problems are reported", async () => {
  assert.equal(toMinutes("PT1H2M30S"), 63);
  assert.equal((await findLessons({ skill: "Tax" }, { apiKey: "" })).body.error, "no-youtube-key");
  const refused = async () => ({ ok: false, status: 403, json: async () => ({ error: { errors: [{ reason: "quotaExceeded" }] } }) });
  assert.equal((await findLessons({ skill: "Tax" }, { fetcher: refused, apiKey: "k", store: new Map() })).body.error, "youtube-quota");
  const empty = fakeYouTube([]);
  assert.equal((await findLessons({ skill: "Tax" }, { fetcher: empty.fetcher, apiKey: "k", store: new Map() })).status, 404);
});

test("lessons become modules with dates for a skill that had none", () => {
  const role = { id: "r", title: "Bookkeeper", aliases: [], implies: [], upskill: [{ skill: "ledgers", priority: "core", weight: 3, hours: 10, topics: [] }], required: [], bonus: [], pivots: [] };
  const catalog = { ...data, roles: [role], skills: [{ id: "ledgers", name: "Ledgers", aliases: [], prereqs: [] }] };
  const lessons = { ledgers: { lessons: [{ id: "b", title: "Ledgers", channel: "Ledger School", minutes: 40, url: "https://www.youtube.com/watch?v=b" }] } };
  const plan = buildPlan({ currentRole: "r", targetRole: "", state: "Johor", hoursPerWeek: 4, cvText: "", startDate: "2026-12-06", lessons }, catalog);
  assert.deepEqual(plan.roadmap.items.map((m) => [m.title, m.hours]), [["Ledgers", 1.5]]);
  assert.equal(plan.groups[0].topics.length, 0);
});
