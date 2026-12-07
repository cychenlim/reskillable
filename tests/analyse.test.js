// The AI path with a stand-in for Gemini, so these tests cost nothing and need no key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { analyse, suggestJobs } from "../api/_lib/analyse.js";
import { data } from "../src/data/index.js";
import { withAnalysis } from "../src/lib/ai.js";
import { buildPlan } from "../src/lib/engine.js";

const goal = (skill, priority = "core", hours = 10, topics = [], googleCourse = "") => ({ skill, priority, hours, reason: "You need it", topics, googleCourse });
const REPLY = {
  isRealJob: true,
  currentTitle: "Accountant",
  targetTitle: "",
  newSkills: [
    { id: "bookkeeping", name: "Bookkeeping" },
    { id: "tax", name: "Malaysian Tax" },
    { id: "structured-query", name: "SQL" },
  ],
  cvSkills: ["bookkeeping", "structured-query", "never-defined"],
  usualSkills: ["bookkeeping"],
  upskill: [goal("bookkeeping"), goal("tax", "core", 500), goal("structured-query", "nice"), goal("never-defined"), goal("tax")],
  required: [],
  bonus: [{ skill: "python", reason: "Automates reports" }],
};

const fakeGemini = (output, finishReason = "STOP") => ({ models: { generateContent: async () => ({ text: JSON.stringify(output), candidates: [{ finishReason }] }) } });
const request = { currentJob: "accountant", cvText: "Five years of ledgers." };

test("an AI job becomes a plan with dated study goals", async () => {
  const { status, body } = await analyse(request, fakeGemini(REPLY));
  assert.equal(status, 200);
  const plan = buildPlan(
    { currentRole: body.currentId, targetRole: body.targetId, state: "Johor", hoursPerWeek: 4, cvText: request.cvText, cvSkillIds: body.cvSkillIds, startDate: "2026-12-05" },
    withAnalysis(data, body),
  );
  assert.deepEqual(plan.gap.map((g) => g.skill), ["tax"]);
  assert.deepEqual(plan.roadmap.items.map((m) => m.id), ["study-tax"]);
  assert.ok(plan.roadmap.items[0].deadline > "2026-12-05");
});

test("the reply is cleaned: duplicates, unknown ids, matching names and silly hours", async () => {
  const { body } = await analyse(request, fakeGemini(REPLY));
  const [role] = body.roles;
  assert.deepEqual(role.upskill.map((g) => g.skill), ["bookkeeping", "tax", "sql"]);
  assert.equal(role.upskill[1].hours, 30);
  assert.ok(!body.skills.some((s) => s.id === "structured-query"));
  assert.deepEqual(body.cvSkillIds, ["bookkeeping", "sql"]);
});

test("study topics become dated roadmap entries with their own search links", async () => {
  const topics = [{ title: "File an SST return", hours: 4 }, { title: "Claim capital allowances", hours: 99 }];
  const { body } = await analyse(request, fakeGemini({ ...REPLY, upskill: [goal("bookkeeping"), goal("tax", "core", 5, topics)] }));
  assert.equal(body.roles[0].upskill[1].hours, 16);
  const plan = buildPlan(
    { currentRole: body.currentId, targetRole: "", state: "Johor", hoursPerWeek: 4, cvText: "", startDate: "2026-12-05" },
    withAnalysis(data, body),
  );
  const [first, second] = plan.roadmap.items;
  assert.deepEqual([first.title, second.title], topics.map((t) => t.title));
  assert.ok(first.deadline < second.deadline);
  assert.ok(first.links[0].url.includes("SST"));
  assert.equal(plan.groups[0].topics.length, 2);
});

test("only Google courses from our list are shown, and they don't move the dates", async () => {
  const upskill = [goal("bookkeeping"), goal("tax", "core", 10, [], "made-up-course"), goal("structured-query", "nice", 10, [], "da-analyze: Analyze Data to Answer Questions")];
  const { body } = await analyse(request, fakeGemini({ ...REPLY, cvSkills: [], usualSkills: ["bookkeeping"], upskill }));
  const input = { currentRole: body.currentId, targetRole: "", state: "Johor", hoursPerWeek: 4, cvText: "", startDate: "2026-12-05" };
  const plan = buildPlan(input, withAnalysis(data, body));
  const paid = Object.fromEntries(plan.groups.map((g) => [g.skillId, g.paid?.id ?? null]));
  assert.deepEqual(paid, { tax: null, sql: "da-analyze" });
  assert.equal(plan.roadmap.totalHours, buildPlan(input, { ...withAnalysis(data, body), googleCourses: [] }).roadmap.totalHours);
});

test("a job change gets a second role", async () => {
  const reply = { ...REPLY, targetTitle: "Finance Manager", required: [goal("tax"), goal("tech-leadership")] };
  const { body } = await analyse({ ...request, targetJob: "finance manager" }, fakeGemini(reply));
  assert.equal(body.targetId, "ai-target");
  assert.equal(body.roles[1].title, "Finance Manager");
});

test("bad requests, non-jobs, refusals and API errors are reported", async () => {
  assert.equal((await analyse({ currentJob: "a" }, fakeGemini(REPLY))).status, 400);
  assert.equal((await analyse(request, fakeGemini({ ...REPLY, isRealJob: false }))).body.error, "not-a-job");
  assert.equal((await analyse(request, fakeGemini(REPLY, "SAFETY"))).body.error, "ai-failed");
  assert.equal((await analyse(request, fakeGemini({ unexpected: true }))).body.error, "ai-failed");
  const failing = (message, status) => ({ models: { generateContent: async () => { throw Object.assign(new Error(message), { status }); } } });
  assert.equal((await analyse(request, failing("boom", 500), { retryDelays: [0, 0] })).body.error, "ai-failed");
  assert.equal((await analyse(request, failing("API key not valid. Please pass a valid API key.", 400))).body.error, "no-credentials");
  assert.equal((await analyse(request, failing("Resource exhausted", 429))).body.error, "quota");
});

test("busy replies are retried, other errors are not", async () => {
  const flaky = (failures, status) => {
    const client = { calls: 0 };
    client.models = {
      generateContent: async () => {
        if (client.calls++ < failures) throw Object.assign(new Error("nope"), { status });
        return fakeGemini(REPLY).models.generateContent();
      },
    };
    return client;
  };
  const run = async (client) => [(await analyse(request, client, { retryDelays: [0, 0] })).status, client.calls];
  assert.deepEqual(await run(flaky(2, 503)), [200, 3]);
  assert.deepEqual(await run(flaky(5, 503)), [502, 3]);
  assert.deepEqual(await run(flaky(5, 429)), [429, 1]);
});

test("job suggestions keep their order and drop repeats and the current job", async () => {
  const titles = ["Finance Manager", "Accountant", "Auditor", "finance manager", "Tax Consultant", "Controller", "Treasurer"];
  const jobs = titles.map((title) => ({ title, reason: "It builds on your work" }));
  const { status, body } = await suggestJobs(request, fakeGemini({ isRealJob: true, jobs }));
  assert.equal(status, 200);
  assert.deepEqual(body.jobs.map((j) => j.title), ["Finance Manager", "Auditor", "Tax Consultant", "Controller"]);
  assert.equal((await suggestJobs(request, fakeGemini({ isRealJob: false, jobs: [] }))).body.error, "not-a-job");
});

test("without a key, nothing is sent", async () => {
  const saved = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  assert.equal((await analyse(request)).body.error, "no-credentials");
  if (saved !== undefined) process.env.GEMINI_API_KEY = saved;
});
