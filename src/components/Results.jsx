import { useState } from "react";
import { eventSearchLinks, WEEKLY_STUDY_TIME } from "../lib/engine.js";
import { formatDate, formatHours, plural } from "../lib/format.js";

const PRIORITY = {
  core: { text: "Core", style: "bg-blush" },
  important: { text: "Important", style: "bg-butter" },
  nice: { text: "Nice to Have", style: "bg-lilac" },
};
const SECTIONS = [
  { id: "insight", label: "Insight", style: "bg-sun" },
  { id: "course", label: "Course", style: "bg-mint" },
  { id: "roadmap", label: "Roadmap", style: "bg-lilac" },
];
const TAB_COLOURS =["bg-cobalt text-white", "bg-ink text-white", "bg-sun", "bg-mint", "bg-blush"];

export default function Results({ plan, route, go, setPicks, catalog, isAi, searches, dropModules, retryModules }) {
  const skillName = (id) => catalog.skills.find((s) => s.id === id)?.name ?? id;
  const roleTitle = (id) => catalog.roles.find((r) => r.id === id).title;
  const [announcement, setAnnouncement] = useState("");
  const pivot = plan.mode === "pivot";
  const current = catalog.roles.find((r) => r.id === plan.currentRole);
  const goalTitle = roleTitle(plan.goalRole);
  const { roadmap } = plan;

  const swap = (skillId, module) => {
    setPicks((p) => ({ ...p, swaps: [...p.swaps, { skillId, moduleId: module.id }] }));
    setAnnouncement(`Swapped ${module.title} for another module.`);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-14 px-4 py-10">
      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>

      <header className="stagger space-y-4">
        <p className="note text-xl">{pivot ? "your next chapter" : "level up where you are"}</p>
        <h1 className="title text-5xl break-words sm:text-7xl">
          {pivot ? (
            <>
              <span className="block text-3xl text-neutral-600 sm:text-4xl">
                {current.title} <span aria-hidden="true">→</span>
                <span className="sr-only">to</span>
              </span>{" "}
              {goalTitle}
            </>
          ) : (
            `Your ${current.title} Plan`
          )}
        </h1>
        <div className="no-print flex flex-wrap items-center gap-3">
          <label className="flex flex-col items-start gap-1">
            <span className="label">Free Time</span>
            <select name="study" className="field w-auto!" value={route.study} onChange={(e) => go({ study: e.target.value })}>
              {WEEKLY_STUDY_TIME.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-col items-start gap-1 sm:ml-auto sm:items-end">
            <button type="button" className="btn" onClick={() => window.print()}>
              Download PDF
            </button>
            <p className="note text-lg">no account needed: choose “Save as PDF”</p>
          </div>
        </div>
        <nav aria-label="Plan sections" className="no-print flex flex-wrap gap-1 border-b-2 border-ink">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className={`tab label hover:underline ${s.style}`}>
              {s.label}
            </a>
          ))}
        </nav>
        {isAi && (
          <p className="border-2 border-ink bg-lilac px-3 py-2 text-sm font-semibold">
            AI made this skill list, and modules are matched automatically. Check that they fit your work. Study hours are estimates.
          </p>
        )}
      </header>

      <section aria-labelledby="insight" className="space-y-5">
        <h2 id="insight" className="title text-5xl">
          Skill Insight
        </h2>
        <div className="card taped grid gap-5 p-5 md:grid-cols-[3fr_2fr] md:items-center">
          <div>
            <p className="label">{pivot ? `Readiness for ${goalTitle}` : "Future-Ready Score"}</p>
            <p className="title text-7xl tabular-nums">{plan.score}%</p>
            <div className="mt-2 h-4 border-2 border-ink bg-white" aria-hidden="true">
              <div className="grow grow-bar h-full bg-leaf" style={{ width: `${plan.score}%` }} />
            </div>
          </div>
          {pivot && plan.carryOver.length > 0 ? (
            <div>
              <p className="note text-xl">skills that carry over →</p>
              <ul className="flex flex-wrap gap-2">
                {plan.carryOver.map((id) => (
                  <li key={id} className="sticker bg-mint">
                    {skillName(id)}
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="note text-xl">
              {plan.gap.length > 0 ? `${plural(plan.gap.length, "skill")} to close the gap ↓` : "you’re all caught up ✓"}
            </p>
          )}
        </div>

        <div className="grid items-start gap-4 md:grid-cols-3">
          <div className="card bg-butter/50! p-4 md:col-span-2">
            <h3 className="label">You Need</h3>
            <ul className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              {plan.gap.length === 0 && <li>You cover the whole list. Try a different goal on the About You page.</li>}
              {plan.gap.map((g) => (
                <li key={g.skill} className="lift min-w-0 bg-white p-3 shadow-sm">
                  <span className="font-semibold">{skillName(g.skill)}</span>{" "}
                  <span className={`sticker text-xs! ${PRIORITY[g.priority].style}`}>{PRIORITY[g.priority].text}</span>
                  {g.reason && <span className="mt-1 block text-neutral-700">{g.reason}</span>}
                </li>
              ))}
            </ul>
          </div>
          <div className="min-w-0 space-y-4">
            <div className="card bg-mint/40! p-4">
              <h3 className="label">You Have</h3>
              <ul className="mt-2 space-y-1 text-sm">
                {plan.have.length === 0 && <li>Nothing on this list yet. Your course starts from the basics.</li>}
                {plan.have.map((g) => (
                  <li key={g.skill}>✓ {skillName(g.skill)}</li>
                ))}
              </ul>
            </div>
            <div className="card bg-lilac/40! p-4">
              <h3 className="label">Worth Learning</h3>
              <ul className="mt-2 space-y-3 text-sm">
                {plan.bonus.length === 0 && <li>No extras for this plan. Focus on the skills you need.</li>}
                {plan.bonus.map((b) => (
                  <li key={b.skill}>
                    <span className="font-semibold">{skillName(b.skill)}</span>
                    <span className="block text-neutral-700">{b.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="course" className="space-y-6">
        <div>
          <p className="note text-xl">only the parts you need</p>
          <h2 id="course" className="title text-5xl">
            Your Custom Course
          </h2>
          <div className="mt-2 flex flex-wrap gap-2 tabular-nums">
            <span className="sticker bg-sun">{plan.modules.length > 0 || !isAi ? plural(plan.modules.length, "Module") : `${plural(plan.gap.length, "Skill")} to Learn`}</span>
            <span className="sticker bg-lilac">{formatHours(roadmap.totalHours)} Total</span>
            {plan.modules.length > 0 && <span className="sticker bg-blush">{plural(new Set(plan.modules.map((m) => m.provider)).size, "Source")}</span>}
            {plan.skippedCount > 0 && <span className="sticker bg-mint">Skipped {plural(plan.skippedCount, "Module")} You Don’t Need</span>}
          </div>
        </div>

        {plan.groups.some((g) => g.paid) && (
          <p className="card p-4 text-sm">
            Google certificate courses are optional and paid, and your roadmap dates don’t count them. Google lists USD 29 a month in Malaysia after a 7-day free trial, and Coursera offers financial aid.{" "}
            <a className="font-semibold text-cobalt underline hover:bg-butter" href="https://grow.google/intl/en_my/certificates/" target="_blank" rel="noreferrer">
              Check the current price
            </a>
          </p>
        )}

        {plan.groups.map((group, index) => (
          <div key={group.skillId} className="reveal">
            <h3 className={`tab label ${TAB_COLOURS[index % TAB_COLOURS.length]}`}>{group.skillName}</h3>
            <div className="card space-y-3 p-4">
              {group.modules.map((m) => (
                <article key={m.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-dashed border-neutral-300 pb-3 last:border-0 last:pb-0">
                  <div className="min-w-0 flex-1 basis-64">
                    <h4 className="font-semibold break-words">{m.title}</h4>
                    <p className="text-sm break-words text-neutral-700">
                      <span translate="no">{m.provider}</span> · {m.minutes ? `${m.minutes} min video, about ` : m.hoursEstimated ? "about " : ""}
                      {formatHours(m.hours)}
                      {m.minutes ? " with practice" : ""} · from <span translate="no">{m.course}</span>
                    </p>
                    {!m.verified && <p className="text-xs font-semibold text-rose">Check the module list on the course page.</p>}
                    <p className="print-only text-xs break-all">{m.url}</p>
                  </div>
                  <div className="no-print flex gap-2">
                    <a className="btn btn-small" href={m.url} target="_blank" rel="noreferrer">
                      Open Module <span aria-hidden="true">↗</span>
                    </a>
                    {group.alternatives.length > 0 && (
                      <button type="button" className="btn btn-light btn-small" aria-label={`Swap ${m.title}`} onClick={() => swap(group.skillId, m)}>
                        Swap
                      </button>
                    )}
                  </div>
                </article>
              ))}
              {group.paid && (
                <article className="flex flex-wrap items-start justify-between gap-3 border-2 border-ink bg-butter/50 p-3">
                  <div className="min-w-0 flex-1 basis-64">
                    <p className="label">Paid Option · Google Certificate Course</p>
                    <h4 className="font-semibold break-words">{group.paid.title}</h4>
                    <p className="text-sm break-words text-neutral-700">
                      <span translate="no">Coursera</span> · {formatHours(group.paid.hours)} · part of the <span translate="no">Google {group.paid.certificate}</span> certificate
                    </p>
                    <p className="print-only text-xs break-all">{group.paid.url}</p>
                  </div>
                  <a className="no-print btn btn-small" href={group.paid.url} target="_blank" rel="noreferrer">
                    Open Course<span className="sr-only">: {group.paid.title}</span> <span aria-hidden="true">↗</span>
                  </a>
                </article>
              )}
              {group.foundOn && (
                <div className="no-print flex flex-wrap items-center justify-between gap-2">
                  <p className="note text-lg">picked automatically from {group.foundOn}: check they suit you</p>
                  <button type="button" className="btn btn-light btn-small" onClick={() => dropModules(group.skillId)}>
                    Remove Modules<span className="sr-only"> for {group.skillName}</span>
                  </button>
                </div>
              )}
              {group.modules.length === 0 && group.fallback.length > 0 && (
                <div aria-live="polite">
                  {searches[group.skillId]?.none ? (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm">
                        No matching free module found. Search{" "}
                        {group.fallback.map((link) => (
                          <a key={link.url} className="mr-3 font-semibold text-cobalt underline hover:bg-butter" href={link.url} target="_blank" rel="noreferrer">
                            {link.provider}
                            <span className="sr-only"> for {group.skillName}</span>
                          </a>
                        ))}
                      </p>
                      <button type="button" className="no-print btn btn-light btn-small" onClick={() => retryModules(group.skillId)}>
                        Try Again<span className="sr-only"> for {group.skillName}</span>
                      </button>
                    </div>
                  ) : (
                    <p className="note text-lg">finding the best modules…</p>
                  )}
                </div>
              )}
              {group.modules.length === 0 && group.fallback.length === 0 && (
                <p className="text-sm">A module in another group already teaches this skill.</p>
              )}
            </div>
          </div>
        ))}
      </section>

      <section aria-labelledby="roadmap" className="space-y-6">
        <div>
          <p className="note text-xl">
            {roadmap.items.length > 0 ? `course done by ${formatDate(roadmap.finishDate)}` : "events to keep you sharp"}
          </p>
          <h2 id="roadmap" className="title text-5xl">
            Your Roadmap
          </h2>
          {roadmap.overflow && (
            <p className="font-semibold text-rose">This course takes more than 12 months. Choose more free time to finish sooner.</p>
          )}
        </div>
        <ol className="space-y-6 border-l-2 border-ink pl-5">
          {roadmap.phases
            .filter((p) => p.items.length + p.events.length + p.milestones.length > 0)
            .map((phase) => (
              <li key={phase.key} className="reveal card relative p-4">
                <span aria-hidden="true" className="absolute top-5 -left-[27px] size-3 bg-ink" />
                <h3 className="title text-3xl">{phase.label}</h3>
                {phase.items.length > 0 && (
                  <ul className="mt-2 space-y-1 text-sm tabular-nums">
                    {phase.items.map((m) => (
                      <li key={m.id} className="flex flex-wrap justify-between gap-x-4">
                        <span className="min-w-0 break-words">{m.title}</span>
                        <span className="label">Due {formatDate(m.deadline)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {phase.events.map((e) => (
                  <div key={e.id} className="lift mt-3 -rotate-[0.4deg] bg-butter p-3 shadow-sm">
                    <p className="label">
                      {[formatDate(e.date), e.location, e.state === e.location ? null : e.state].filter(Boolean).join(" · ")}
                    </p>
                    <p className="font-semibold break-words">
                      <a className="underline hover:text-cobalt" href={e.url} target="_blank" rel="noreferrer">
                        {e.name} <span aria-hidden="true">↗</span>
                      </a>
                    </p>
                    <p className="text-sm">{e.blurb}</p>
                    {e.practise.length > 0 && <p className="note text-lg">practise: {e.practise.map(skillName).join(", ")}</p>}
                    <p className="print-only text-xs break-all">{e.url}</p>
                  </div>
                ))}
                {phase.milestones.map((text) => (
                  <p key={text} className="mt-3 inline-block bg-mint px-3 py-1 text-sm font-semibold">
                    <span aria-hidden="true">⚑ </span>
                    {text}
                  </p>
                ))}
              </li>
            ))}
        </ol>
        {isAi && (
          <p className="card p-4 text-sm">
            Find events for your job in {route.state}:{" "}
            {eventSearchLinks(goalTitle, route.state).map((link) => (
              <a key={link.url} className="mr-3 font-semibold text-cobalt underline hover:bg-butter" href={link.url} target="_blank" rel="noreferrer">
                {link.provider}
              </a>
            ))}
          </p>
        )}
      </section>

      <div className="no-print flex flex-wrap justify-center gap-3">
        <button type="button" className="btn btn-light" onClick={() => go({ step: "form" })}>
          Edit My Details
        </button>
        <button type="button" className="btn" onClick={() => window.print()}>
          Download PDF
        </button>
      </div>
    </div>
  );
}
