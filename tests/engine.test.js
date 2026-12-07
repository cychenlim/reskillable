import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { data, personas } from "../src/data/index.js";
import { buildPlan, extractSkills, matchKnownRole, suggestSkill, swapModule, WEEKLY_STUDY_TIME } from "../src/lib/engine.js";

const START = "2026-12-05";
const cv = (path) => readFileSync(new URL(`../public${path}`, import.meta.url), "utf8");
const [se, gd] = personas;
const plan = (persona, extra = {}) =>
  buildPlan({ ...persona, cvText: cv(persona.cv), startDate: START, ...extra }, data);

const plans = {
  "Software Engineer (upskill)": plan(se),
  "Graphic Designer (upskill)": plan(gd),
  "Graphic Designer -> Creative Director": plan(gd, { openToPivot: true }),
};

for (const [name, result] of Object.entries(plans)) {
  test(`${name}: every gap skill is covered and the roadmap has events`, () => {
    assert.ok(result.gap.length > 0);
    for (const group of result.groups) {
      const covered = result.modules.some((m) => m.skills.includes(group.skillId));
      assert.ok(covered, `no module for ${group.skillId}`);
    }
    // The designer's short plan uses one whole Adobe course, so it draws on two sources.
    assert.ok(new Set(result.modules.map((m) => m.provider)).size >= (name === "Graphic Designer (upskill)" ? 2 : 3));
    assert.ok(result.skippedCount > 0);
    assert.ok(result.roadmap.phases.flatMap((p) => p.events).length >= 3);
    assert.equal(result.roadmap.overflow, false);
  });
}

test("the toggle changes the goal, gap and events", () => {
  const a = plans["Graphic Designer (upskill)"];
  const b = plans["Graphic Designer -> Creative Director"];
  assert.equal(a.mode, "upskill");
  assert.equal(b.mode, "pivot");
  assert.ok(b.carryOver.includes("typography"));
  assert.notDeepEqual(a.gap.map((g) => g.skill), b.gap.map((g) => g.skill));
});

test("more hours per week finishes sooner", () => {
  assert.ok(plan(se, { hoursPerWeek: 12 }).roadmap.finishDate < plan(se, { hoursPerWeek: 4 }).roadmap.finishDate);
});

test("study time options: 3–5 hours a week finishes sooner than 1–2 hours", () => {
  const finish = (id) => {
    const option = WEEKLY_STUDY_TIME.find((s) => s.id === id);
    return plan(se, { hoursPerWeek: option.hours }).roadmap.finishDate;
  };
  assert.ok(finish("3-5") < finish("1-2"), `${finish("3-5")} ${finish("1-2")}`);
});

test("every state sees events from all of Malaysia, labelled with where they are", () => {
  const ids = (state) => plan(se, { state }).roadmap.phases.flatMap((p) => p.events.map((e) => e.id)).sort();
  for (const { name } of data.states) {
    const events = plan(se, { state: name }).roadmap.phases.flatMap((p) => p.events);
    assert.deepEqual(ids(name), ids("Johor"), name);
    for (const e of events) {
      assert.equal(e.location, e.state === name ? "In your state" : e.state);
    }
  }
});

test("state neighbours are symmetrical", () => {
  for (const state of data.states) {
    for (const n of state.neighbours) {
      assert.ok(data.states.find((s) => s.name === n).neighbours.includes(state.name), `${state.name} / ${n}`);
    }
  }
});

test("swaps carry into the plan without duplicating modules", () => {
  const base = plans["Software Engineer (upskill)"];
  const group = base.groups.find((g) => g.modules.length && g.alternatives.length);
  const result = plan(se, { swaps: [{ skillId: group.skillId, moduleId: group.modules[0].id }] });
  const ids = result.modules.map((m) => m.id);
  assert.ok(ids.includes(group.alternatives[0].id));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(result.roadmap.items.map((m) => m.id), ids);
});

test("job titles with a seniority prefix still match", () => {
  assert.equal(matchKnownRole("Junior Software Engineer", data.roles)?.id, "software-engineer");
});

test("CV matching respects word boundaries", () => {
  const ids = extractSkills("I enjoy digital art and legit work.", data.skills).map((s) => s.id);
  assert.ok(!ids.includes("git"));
});

test("misspelled skills get a suggestion, unrelated words do not", () => {
  assert.equal(suggestSkill("pyton", data.skills)?.id, "python");
  assert.equal(suggestSkill("Pyhton", data.skills)?.id, "python");
  assert.equal(suggestSkill("photoshp", data.skills)?.id, "adobe-suite");
  assert.equal(suggestSkill("juggling", data.skills), null);
  assert.equal(suggestSkill("xy", data.skills), null);
});

test("swap replaces a module with an alternative", () => {
  const { groups } = plans["Software Engineer (upskill)"];
  const group = groups.find((g) => g.modules.length && g.alternatives.length);
  const swapped = swapModule(groups, group.skillId, group.modules[0].id).find((g) => g.skillId === group.skillId);
  assert.equal(swapped.modules[0].id, group.alternatives[0].id);
});

test("summary", () => {
  for (const [name, r] of Object.entries(plans)) {
    console.log(
      `${name}: score ${r.score}% | gap ${r.gap.map((g) => g.skill).join(", ")} | ${r.modules.length} modules, ` +
        `${r.roadmap.totalHours}h, ${new Set(r.modules.map((m) => m.provider)).size} providers, skipped ${r.skippedCount} ` +
        `(${r.skippedKnownCount} already known) | finish ${r.roadmap.finishDate} | events: ` +
        r.roadmap.phases.flatMap((p) => p.events.map((e) => `${e.name} [${e.location}]`)).join("; "),
    );
  }
});
