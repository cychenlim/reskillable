// Server only: picks modules for a skill from Microsoft Learn's free catalogue. No key is needed.
// Microsoft has marked this catalogue address for retirement; its replacement is the Learn Platform API.
import { z } from "zod";

const CATALOG = "https://learn.microsoft.com/api/catalog/?type=modules&locale=en-us";
const MAX_MODULES = 3;
const TIMEOUT_MS = 40_000;
const KEEP_MS = 6 * 60 * 60 * 1000;
const COMMON_WORDS = new Set(["and", "the", "for", "with", "your", "from", "into", "how", "course", "basic", "using", "introduction", "skill"]);

const Request_ = z.object({
  skill: z.string().trim().min(2).max(80),
  topics: z.array(z.string().max(80)).max(4).default([]),
});

const reply = (status, body) => ({ status, body });
// Whole words only, with a plural "s" or "es" removed, so "tax" finds "taxes" but never "syntax".
const stem = (word) => word.replace(/(?<=[sx])es$|(?<=[^s])s$/, "");
const words = (text) => (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).map(stem).filter((w) => w.length > 1 && !COMMON_WORDS.has(w));

// A module counts only if its title has every word of the skill, or most of one study topic (three words, or all of a two-word topic).
export function pickCatalogModules(modules, skill, topics) {
  const wanted = words(skill);
  const topicWords = topics.map((t) => new Set(words(t)));
  // Modules about one business system are left out unless the skill is that system.
  const system = /dynamics 365|business central/i;
  return modules
    .filter((module) => system.test(skill) || !system.test(module.title ?? ""))
    .map((module) => {
      const title = new Set(words(module.title ?? ""));
      const summary = new Set(words(module.summary ?? ""));
      const wholeSkill = wanted.length > 0 && wanted.every((w) => title.has(w));
      const hits = topicWords.map((set) => ({ count: [...set].filter((w) => title.has(w)).length, size: set.size }));
      const topicHits = Math.max(0, ...hits.filter((h) => h.count >= 3 || (h.count === 2 && h.size === 2)).map((h) => h.count));
      if (!wholeSkill && topicHits === 0) return null;
      const extra = new Set(topicWords.flatMap((set) => [...set]).filter((w) => summary.has(w))).size;
      const beginner = module.levels?.includes("beginner") ? 1 : 0;
      // A learner closing a gap is best served by a starting module.
      const starter = /^(introduction|intro to|get started|fundamentals|describe|explore)/i.test(module.title ?? "") ? 3 : 0;
      return { module, score: (wholeSkill ? 10 : 0) + topicHits * 3 + extra + beginner + starter };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.module.duration_in_minutes - b.module.duration_in_minutes)
    .slice(0, MAX_MODULES)
    .map(({ module }) => ({
      id: module.uid,
      title: module.title,
      channel: "Microsoft Learn catalogue",
      provider: "Microsoft Learn",
      hours: Math.max(0.5, Math.ceil(module.duration_in_minutes / 30) / 2),
      url: module.url.split("?")[0],
    }));
}

// The whole catalogue is several megabytes, so it is fetched once and kept for a few hours.
const cache = { at: 0, modules: null };

export async function findLearnModules(rawBody, { fetcher = fetch, store = cache } = {}) {
  const parsed = Request_.safeParse(rawBody);
  if (!parsed.success) return reply(400, { error: "bad-request" });
  const { skill, topics } = parsed.data;

  try {
    if (!store.modules || Date.now() - store.at > KEEP_MS) {
      const response = await fetcher(CATALOG, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      const body = response.ok ? await response.json() : null;
      if (!Array.isArray(body?.modules)) throw Object.assign(new Error("catalogue"), { status: response.status });
      store.modules = body.modules;
      store.at = Date.now();
    }
  } catch (error) {
    console.error("learn failed:", error?.name, error?.status ?? "");
    return reply(502, { error: "learn-failed" });
  }

  const lessons = pickCatalogModules(store.modules, skill, topics);
  return lessons.length > 0 ? reply(200, { lessons }) : reply(404, { error: "no-modules" });
}
