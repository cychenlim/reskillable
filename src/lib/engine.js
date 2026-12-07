// The matching engine: pure functions, no JSON imports, so hard-coded and AI data can both feed it.
import { addDays, addMonths, monthKey, monthLabel } from "./dates.js";

const PRIORITY_ORDER = { core: 0, important: 1, nice: 2 };
const MAX_MODULES_PER_SKILL = 2;
const ENOUGH_HOURS_PER_SKILL = 6;
const MIN_EVENT_WINDOW_MONTHS = 6;
const MAX_PLAN_MONTHS = 12;

// Study time per week, as offered in the form. `hours` is the planning value (middle of the range).
export const WEEKLY_STUDY_TIME = [
  { id: "1-2", label: "1–2 hours a week", hours: 1.5 },
  { id: "3-5", label: "3–5 hours a week", hours: 4 },
];

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function matchKnownRole(text, roles) {
  const wanted = (text ?? "")
    .trim()
    .toLowerCase()
    .replace(/^(junior|senior|jr\.?|sr\.?)\s+/, "");
  return roles.find((r) => r.id === wanted || r.aliases.includes(wanted)) ?? null;
}

export function extractSkills(cvText, skills) {
  const text = (cvText ?? "").toLowerCase();
  const found = [];
  for (const skill of skills) {
    const alias = skill.aliases.find((a) =>
      new RegExp(`(?<![a-z0-9])${escapeRegex(a)}(?![a-z0-9])`).test(text),
    );
    if (alias) found.push({ id: skill.id, evidence: alias });
  }
  return found;
}

// Number of single-letter edits between two words. Two swapped neighbours count as one edit.
function editDistance(a, b) {
  const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) rows[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
      }
    }
  }
  return rows[a.length][b.length];
}

// The closest skill to a misspelled word, or null when nothing is close enough.
export function suggestSkill(text, skills) {
  const typed = (text ?? "").trim().toLowerCase();
  if (typed.length < 3) return null;
  const allowed = typed.length < 5 ? 1 : 2;
  let best = null;
  for (const skill of skills) {
    for (const term of [skill.name, ...skill.aliases]) {
      const distance = editDistance(typed, term.toLowerCase());
      if (distance <= allowed && (!best || distance < best.distance)) best = { id: skill.id, name: skill.name, term, distance };
    }
  }
  return best;
}

export function buildProfile({ currentRole, cvSkills = [], addedSkills = [], removedSkills = [] }) {
  const profile = new Set([...(currentRole?.implies ?? []), ...cvSkills.map((s) => s.id), ...addedSkills]);
  for (const id of removedSkills) profile.delete(id);
  return profile;
}

export function analyseGap(profile, currentRole, { openToPivot = false, targetRole = null } = {}) {
  const pivot = openToPivot && targetRole !== null;
  const goalRole = pivot ? targetRole : currentRole;
  const goal = pivot ? goalRole.required : goalRole.upskill;

  const have = goal.filter((g) => profile.has(g.skill));
  const gap = goal
    .filter((g) => !profile.has(g.skill))
    .sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);
  const gapIds = new Set(gap.map((g) => g.skill));
  const bonus = (goalRole.bonus ?? []).filter((b) => !profile.has(b.skill) && !gapIds.has(b.skill));
  const total = goal.reduce((sum, g) => sum + g.weight, 0);
  const owned = have.reduce((sum, g) => sum + g.weight, 0);

  return {
    mode: pivot ? "pivot" : "upskill",
    currentRole: currentRole.id,
    goalRole: goalRole.id,
    have,
    gap,
    bonus,
    carryOver: pivot ? have.map((g) => g.skill) : [],
    score: total === 0 ? 0 : Math.round((owned / total) * 100),
  };
}

// Orders gap skills so that a prerequisite which is also in the gap comes first.
export function orderByPrereqs(gap, skills) {
  const byId = new Map(skills.map((s) => [s.id, s]));
  const pending = new Map(gap.map((g) => [g.skill, g]));
  const ordered = [];
  const visit = (entry) => {
    if (!pending.has(entry.skill)) return;
    pending.delete(entry.skill);
    for (const pre of byId.get(entry.skill)?.prereqs ?? []) {
      if (pending.has(pre)) visit(pending.get(pre));
    }
    ordered.push(entry);
  };
  gap.forEach(visit);
  return ordered;
}

function flattenModules(courses) {
  return courses.flatMap((course) =>
    course.modules.map((m) => ({
      ...m,
      url: m.url ?? course.url,
      courseId: course.id,
      course: course.title,
      provider: course.provider,
      verified: course.verified !== false,
    })),
  );
}

function scoreModule(module, gapIds, providerUse) {
  let score = module.level === 1 ? 3 : 0;
  if (module.skills.filter((s) => gapIds.has(s)).length >= 2) score += 2;
  score -= module.hours / 10;
  if ((providerUse.get(module.provider) ?? 0) >= 2) score -= 2;
  if (!module.verified) score -= 0.5;
  return score;
}

export function searchLinks(skillName) {
  const q = encodeURIComponent(skillName);
  return [
    { provider: "Coursera", url: `https://www.coursera.org/search?query=${q}` },
    { provider: "YouTube", url: `https://www.youtube.com/results?search_query=${q}+course` },
    { provider: "Microsoft Learn", url: `https://learn.microsoft.com/en-us/search/?terms=${q}` },
  ];
}

export function pickModules(gap, profile, courses, skills) {
  const all = flattenModules(courses);
  const gapIds = new Set(gap.map((g) => g.skill));
  const nameOf = (id) => skills.find((s) => s.id === id)?.name ?? id;
  const providerUse = new Map();
  const picked = [];
  const pickedIds = new Set();
  const groups = [];

  for (const entry of orderByPrereqs(gap, skills)) {
    const candidates = all.filter((m) => m.skills.includes(entry.skill));
    const chosen = [];
    let hours = picked.filter((m) => m.skills.includes(entry.skill)).reduce((sum, m) => sum + m.hours, 0);

    while (chosen.length < MAX_MODULES_PER_SKILL && hours < ENOUGH_HOURS_PER_SKILL) {
      const usedHere = new Set(chosen.map((m) => m.provider));
      const next = candidates
        .filter((m) => !pickedIds.has(m.id))
        // Prefer a second provider for the same skill, so the course really mixes sources.
        .map((m) => ({ m, score: scoreModule(m, gapIds, providerUse) - (usedHere.has(m.provider) ? 1 : 0) }))
        .sort((a, b) => b.score - a.score)[0]?.m;
      if (!next) break;
      const item = { ...next, skillId: entry.skill };
      chosen.push(item);
      picked.push(item);
      pickedIds.add(next.id);
      providerUse.set(next.provider, (providerUse.get(next.provider) ?? 0) + 1);
      hours += next.hours;
    }

    const alreadyCovered = picked.some((m) => m.skills.includes(entry.skill));
    groups.push({
      skillId: entry.skill,
      skillName: nameOf(entry.skill),
      priority: entry.priority,
      modules: chosen,
      fallback: alreadyCovered ? [] : searchLinks(nameOf(entry.skill)),
    });
  }

  for (const group of groups) {
    group.alternatives = all
      .filter((m) => m.skills.includes(group.skillId) && !pickedIds.has(m.id))
      .sort((a, b) => scoreModule(b, gapIds, providerUse) - scoreModule(a, gapIds, providerUse));
  }

  return { groups, modules: picked, ...countSkipped(picked, courses, profile) };
}

// Modules we left out of the courses we took something from.
function countSkipped(picked, courses, profile) {
  const pickedIds = new Set(picked.map((m) => m.id));
  const usedCourses = new Set(picked.map((m) => m.courseId));
  const skipped = flattenModules(courses).filter((m) => usedCourses.has(m.courseId) && !pickedIds.has(m.id));
  const known = skipped.filter((m) => m.skills.every((s) => profile.has(s)));
  return { skippedCount: skipped.length, skippedKnownCount: known.length };
}

// Re-applies the user's swaps, in order, on top of a freshly picked course.
function applySwaps(course, swaps, courses, profile) {
  if (swaps.length === 0) return course;
  const swapped = swaps.reduce((groups, s) => swapModule(groups, s.skillId, s.moduleId), course.groups);
  const modules = swapped.flatMap((g) => g.modules);
  const groups = swapped.map((g) => ({
    ...g,
    fallback: modules.some((m) => m.skills.includes(g.skillId)) ? [] : searchLinks(g.skillName),
  }));
  return { groups, modules, ...countSkipped(modules, courses, profile) };
}

// Replaces one picked module with the next alternative for the same skill; the old one goes to the back.
export function swapModule(groups, skillId, moduleId) {
  const target = groups.find((g) => g.skillId === skillId);
  const incoming = target?.alternatives[0];
  if (!incoming || !target.modules.some((m) => m.id === moduleId)) return groups;
  return groups.map((group) => {
    // A module that teaches several skills must not be offered again elsewhere.
    if (group.skillId !== skillId) {
      return { ...group, alternatives: group.alternatives.filter((m) => m.id !== incoming.id) };
    }
    const old = group.modules.find((m) => m.id === moduleId);
    const [next, ...rest] = group.alternatives;
    return {
      ...group,
      modules: group.modules.map((m) => (m.id === moduleId ? { ...next, skillId } : m)),
      alternatives: [...rest, old],
    };
  });
}

export function eventSearchLinks(jobTitle, state) {
  const q = encodeURIComponent(`${jobTitle} ${state}`);
  const path = encodeURIComponent(jobTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
  return [
    { provider: "Meetup", url: `https://www.meetup.com/find/?keywords=${q}` },
    { provider: "Eventbrite", url: `https://www.eventbrite.com/d/malaysia/${path}/` },
  ];
}

// Adds one paid Google certificate course to each skill that has a match. It is extra: the roadmap doesn't count it.
// The AI's choice for this person comes first, then a course tagged with the skill. No course is shown twice.
function addPaidCourses(groups, gap, courses = []) {
  const used = new Set();
  return groups.map((group) => {
    const choice = gap.find((g) => g.skill === group.skillId)?.googleCourse;
    const free = courses.filter((c) => !used.has(c.id));
    const paid = free.find((c) => c.id === choice) ?? free.find((c) => c.skills.includes(group.skillId)) ?? null;
    if (paid) used.add(paid.id);
    return { ...group, paid };
  });
}

// A skill with no module gets study topics of its own, or one study goal, when we know how long it takes.
function studyTopics(group, goal) {
  const entry = goal.find((g) => g.skill === group.skillId);
  if (group.modules.length > 0 || group.fallback.length === 0 || !entry?.hours) return [];
  const make = (id, title, hours, search) => ({ id, title, hours, skills: [group.skillId], skillId: group.skillId, links: searchLinks(search) });
  if (!entry.topics?.length) return [make(`study-${group.skillId}`, `Find a course and study ${group.skillName}`, entry.hours, group.skillName)];
  return entry.topics.map((t, i) => make(`study-${group.skillId}-${i + 1}`, t.title, t.hours, t.title));
}

// Lessons the person asked for (YouTube or Microsoft Learn) become the modules of a skill that had none.
function addLessons(course, lessons = {}) {
  const groups = course.groups.map((group) => {
    const found = lessons[group.skillId];
    if (!found || group.modules.length > 0) return group;
    const modules = found.lessons.map((v) => ({
      id: `found-${group.skillId}-${v.id}`,
      title: v.title,
      provider: v.provider ?? "YouTube",
      course: v.channel,
      url: v.url,
      minutes: v.minutes,
      // A video gets twice its length, to leave time for practice, rounded up to the half hour.
      hours: v.hours ?? Math.ceil((v.minutes * 2) / 30) / 2,
      skills: [group.skillId],
      skillId: group.skillId,
      verified: true,
    }));
    return { ...group, modules, fallback: [], alternatives: [], foundOn: modules[0]?.provider };
  });
  return { ...course, groups, modules: groups.flatMap((g) => g.modules) };
}

export function buildRoadmap(modules,{ hoursPerWeek, startDate, mode, goalTitle }) {
  let cumulative = 0;
  const items = modules.map((m) => {
    cumulative += m.hours;
    return { ...m, deadline: addDays(startDate, Math.ceil(cumulative / hoursPerWeek) * 7) };
  });

  const finishDate = items.at(-1)?.deadline ?? startDate;
  const cap = addMonths(startDate, MAX_PLAN_MONTHS);
  const overflow = finishDate > cap;
  const minEnd = addMonths(startDate, MIN_EVENT_WINDOW_MONTHS);
  const windowEnd = overflow ? cap : finishDate > minEnd ? finishDate : minEnd;

  const phases = [];
  for (let i = 0; ; i++) {
    const key = monthKey(addMonths(`${monthKey(startDate)}-01`, i));
    if (key > monthKey(windowEnd)) break;
    const inMonth = items.filter((m) => monthKey(m.deadline) === key && m.deadline <= windowEnd);
    phases.push({
      key,
      label: monthLabel(key),
      items: inMonth,
      hours: inMonth.reduce((sum, m) => sum + m.hours, 0),
      deadline: inMonth.at(-1)?.deadline ?? null,
      events: [],
      milestones: [],
    });
  }

  const addMilestone = (date, text) => {
    const phase = phases.find((p) => p.key === monthKey(date > windowEnd ? windowEnd : date));
    phase?.milestones.push(text);
  };
  if (items.length > 0) {
    const core = items.slice(0, Math.max(1, Math.ceil(items.length / 2))).at(-1);
    addMilestone(
      core.deadline,
      mode === "pivot" ? "Portfolio project: lead a self-initiated project" : "Apply it at work: propose a small project",
    );
    addMilestone(
      finishDate,
      mode === "pivot" ? `Start applying for ${goalTitle} roles` : "Ask for new responsibilities or a promotion",
    );
  }

  return { phases, finishDate, windowEnd, overflow, totalHours: cumulative, items };
}

export function matchEvents(roadmap, events, { state, goalRoleId, profile, startDate }) {
  // Every state is listed. The person's own state comes first, then the rest of Malaysia, then online.
  const locate = (eventState) => {
    if (eventState === state) return { rank: 3, label: "In your state" };
    if (eventState === "Online") return { rank: 1, label: "Online" };
    return { rank: 2, label: eventState };
  };

  const matched = [];
  for (const event of events) {
    const location = locate(event.state);
    if (event.date < startDate || event.date > roadmap.windowEnd) continue;
    const learned = new Set([...profile, ...roadmap.items.filter((m) => m.deadline <= event.date).flatMap((m) => m.skills)]);
    const practise = event.skills.filter((s) => learned.has(s));
    if (!event.roles.includes(goalRoleId) && practise.length === 0) continue;
    matched.push({ ...event, practise, location: location.label, rank: location.rank });
  }
  matched.sort((a, b) => b.rank - a.rank || b.practise.length - a.practise.length || a.date.localeCompare(b.date));

  const phases = roadmap.phases.map((phase) => ({
    ...phase,
    events: matched.filter((e) => monthKey(e.date) === phase.key),
  }));
  return { ...roadmap, phases };
}

export function buildPlan(input, data) {
  const { skills, roles, courses, events } = data;
  const hoursPerWeek = input.hoursPerWeek;
  const currentRole = roles.find((r) => r.id === input.currentRole);
  if (!currentRole) throw new Error(`Unknown role: ${input.currentRole}`);
  const targetRole = roles.find((r) => r.id === input.targetRole) ?? null;

  const found = extractSkills(input.cvText, skills);
  // The AI can recognise CV skills that the keyword scan misses.
  const extra = (input.cvSkillIds ?? []).filter((id) => !found.some((s) => s.id === id)).map((id) => ({ id }));
  const cvSkills = [...found, ...extra];
  const profile = buildProfile({ currentRole, cvSkills, addedSkills: input.addedSkills, removedSkills: input.removedSkills });
  const analysis = analyseGap(profile, currentRole, { openToPivot: input.openToPivot, targetRole });
  const goalRole = roles.find((r) => r.id === analysis.goalRole);
  const picked = applySwaps(pickModules(analysis.gap, profile, courses, skills), input.swaps ?? [], courses, profile);
  const course = addLessons(picked, input.lessons);
  const groups = addPaidCourses(
    course.groups.map((g) => ({ ...g, topics: studyTopics(g, analysis.gap) })),
    analysis.gap,
    data.googleCourses,
  );
  // Roadmap entries stay in course order: real modules, or study topics where there are none.
  const base = buildRoadmap(groups.flatMap((g) => (g.modules.length > 0 ? g.modules : g.topics)), {
    hoursPerWeek,
    startDate: input.startDate,
    mode: analysis.mode,
    goalTitle: goalRole.title,
  });
  const roadmap = matchEvents(base, events, {
    state: input.state,
    goalRoleId: analysis.goalRole,
    profile,
    startDate: input.startDate,
  });

  return { ...analysis, profile: [...profile], cvSkills, ...course, groups, roadmap, hoursPerWeek };
}
