import { useEffect, useRef, useState } from "react";
import { data } from "../data/index.js";
import { buildProfile, extractSkills, matchKnownRole, suggestSkill, WEEKLY_STUDY_TIME } from "../lib/engine.js";
import { CV_ACCEPT, cvFileKind, readCvFile } from "../lib/cvFile.js";
import JobSuggestions from "./JobSuggestions.jsx";
import PivotToggle, { targetOptions } from "./PivotToggle.jsx";

const MAX_CV_CHARS = 20000;

// A clipboard drawn in square pixels, to match the headings.
function PasteIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-8" shapeRendering="crispEdges" aria-hidden="true">
      <path className="fill-ink" d="M2 2h12v14H2z" />
      <path className="fill-white" d="M3 3h10v12H3z" />
      <path className="fill-ink" d="M5 1h6v4H5zM7 0h2v1H7z" />
      <path className="fill-lilac" d="M6 2h4v2H6z" />
      <path className="fill-ink" d="M5 7h6v1H5zM5 9h6v1H5zM5 11h4v1H5z" />
    </svg>
  );
}

const FILE_TYPES = [
  { name: "PDF", style: "bg-blush", tilt: "-rotate-2" },
  { name: "DOCX", style: "bg-lilac", tilt: "rotate-1" },
  { name: "PNG", style: "bg-mint", tilt: "-rotate-1" },
  { name: "JPG", style: "bg-butter", tilt: "rotate-2" },
  { name: "TXT", style: "bg-sun", tilt: "-rotate-2" },
];

// An arrow rising out of a tray, in square pixels.
function UploadIcon() {
  return (
    <svg viewBox="0 0 16 16" className="size-10" shapeRendering="crispEdges" aria-hidden="true">
      <path className="fill-ink" d="M7 1h2v1H7zM6 2h4v1H6zM5 3h6v1H5zM7 4h2v6H7z" />
      <path className="fill-ink" d="M2 9h2v5h8V9h2v7H2z" />
    </svg>
  );
}

export default function ProfileForm({ route, go, cv, setCv, picks, setPicks, catalog, ai, analyseJob, ideas, suggestTargets }) {
  const role = data.roles.find((r) => r.id === route.job) ?? null;
  const isAiJob = !role && route.job !== "";
  const [jobText, setJobText] = useState(role?.title ?? route.job);
  const [targetError, setTargetError] = useState("");
  const [loading, setLoading] = useState(false);
  const [aiError, setAiError] = useState("");
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const skillName = (id) => catalog.skills.find((s) => s.id === id)?.name ?? picks.custom.find((s) => s.id === id)?.name ?? id;
  const [jobError, setJobError] = useState("");
  const [fileError, setFileError] = useState("");
  const [skillText, setSkillText] = useState("");
  const [skillError, setSkillError] = useState("");
  const [fixes, setFixes] = useState([]);
  const [pasteNote, setPasteNote] = useState("");
  const [reading, setReading] = useState("");
  const [dragging, setDragging] = useState(false);
  const cvBox = useRef(null);

  const aiRole = ai ? catalog.roles.find((r) => r.id === ai.currentId) : null;
  const cvSkills = [...extractSkills(cv, catalog.skills), ...(ai?.cvSkillIds ?? []).map((id) => ({ id }))];
  const profile = [...buildProfile({ currentRole: role ?? aiRole, cvSkills, addedSkills: picks.added, removedSkills: picks.removed })];
  const source = (id) => {
    if (cvSkills.some((s) => s.id === id)) return { text: "From CV", style: "bg-mint" };
    if ((role ?? aiRole)?.implies.includes(id)) return { text: "From Job", style: "bg-lilac" };
    return { text: "Added", style: "bg-blush" };
  };

  const changeJob = (value) => {
    setJobText(value);
    setJobError("");
    setAiError("");
    const next = matchKnownRole(value, data.roles);
    const job = next?.id ?? (value.trim().length >= 2 ? value.trim() : "");
    if (job === route.job) return;
    // Choices belong to a job. Typing out a job that isn't in our list keeps them.
    const kindChanged = (next?.id ?? "") !== (role?.id ?? "");
    // A job to move into was picked for the old job, so it goes.
    go({ job, target: "", demo: "" });
    if (kindChanged) setPicks({ added: [], removed: [], swaps: [], custom: [] });
  };

  const togglePivot = (on) => {
    setTargetError("");
    go({ pivot: on ? "1" : "", target: role ? route.target || targetOptions(role, data.roles)[0].id : route.target });
    // Turning the switch on is enough to get suggestions.
    if (on && isAiJob && !route.target && ideas.jobs.length === 0 && !ideas.loading) suggestTargets();
  };

  const readFile = async (event) => {
    const input = event.target;
    loadFile(input.files[0]);
    input.value = "";
  };

  const loadFile = async (file) => {
    if (!file) return;
    setFileError("");
    setReading(cvFileKind(file) === "image" ? "Reading the image…" : "Reading your file…");
    try {
      const text = await readCvFile(file, (pct) => mounted.current && setReading(`Reading the image… ${pct}%`));
      if (!mounted.current) return;
      // A file replaces what was there, so the box always shows what was read.
      setCv(text.slice(0, MAX_CV_CHARS + 1));
    } catch (error) {
      if (mounted.current) setFileError(error.message);
    }
    if (mounted.current) setReading("");
  };

  // Pastes the clipboard into the CV box, over any selected text, as Ctrl+V would.
  const pasteCv = async () => {
    const box = cvBox.current;
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) return setPasteNote("Your clipboard is empty. Copy your CV first.");
      setCv(cv.slice(0, box.selectionStart) + text + cv.slice(box.selectionEnd));
      setPasteNote("");
    } catch {
      // The browser said no, so the keyboard is the way in.
      box.focus();
      setPasteNote("Your browser blocked the paste button. Press Ctrl+V, or long-press the box, to paste.");
    }
  };

  const removeSkill = (id) =>
    setPicks({ ...picks, swaps: [], added: picks.added.filter((s) => s !== id), removed: [...picks.removed, id] });
  const addSkills = (ids, custom = []) =>
    setPicks({
      ...picks,
      swaps: [],
      custom: [...picks.custom.filter((s) => !custom.some((c) => c.id === s.id)), ...custom],
      added: [...new Set([...picks.added, ...ids])],
      removed: picks.removed.filter((s) => !ids.includes(s)),
    });

  const acceptFix = (fix) => {
    addSkills([fix.id]);
    const left = skillText.split(",").map((part) => part.trim()).filter((part) => part && part !== fix.typed);
    setSkillText(left.join(", "));
    setFixes(fixes.filter((f) => f.typed !== fix.typed));
    if (left.length === 0) setSkillError("");
    document.getElementById("add-skill").focus();
  };

  // Adds every typed skill that matches the skill list. Unmatched words stay in the box.
  const addTypedSkills = () => {
    const parts = skillText.split(",").map((part) => part.trim()).filter(Boolean);
    const ids = new Set();
    const unknown = [];
    for (const part of parts) {
      const named = catalog.skills.find((s) => s.name.toLowerCase() === part.toLowerCase());
      const found = named ? [named] : extractSkills(part, catalog.skills);
      if (found.length === 0) unknown.push(part);
      found.forEach((s) => ids.add(s.id));
    }
    const found = unknown.map((typed) => ({ typed, ...suggestSkill(typed, catalog.skills) })).filter((f) => f.id);
    let hopeless = unknown.filter((typed) => !found.some((f) => f.typed === typed));
    // For a job the AI will analyse, a skill outside our list is kept as typed.
    const custom = isAiJob
      ? hopeless.map((name) => ({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""), name: name.slice(0, 60) })).filter((s) => s.id)
      : [];
    custom.forEach((s) => ids.add(s.id));
    hopeless = hopeless.filter((name) => !custom.some((s) => s.name === name.slice(0, 60)));
    if (ids.size > 0) addSkills([...ids], custom);
    setSkillText([...found.map((f) => f.typed), ...hopeless].join(", "));
    setFixes(found);
    if (parts.length === 0) setSkillError("Type a skill first, for example Figma.");
    else if (hopeless.length > 0) setSkillError(`No match for “${hopeless.join(", ")}”. Try a skill such as Figma, SQL or Photoshop.`);
    else setSkillError("");
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!route.job) {
      setJobError("Type your current job first, for example Accountant.");
      document.getElementById("current-job").focus();
      return;
    }
    if (isAiJob && route.pivot === "1" && route.target.trim().length < 2) {
      setTargetError("Pick a suggested job first, or turn off “Open to Changing Jobs”.");
      document.getElementById("suggest-jobs")?.focus();
      return;
    }
    if (cv.length > MAX_CV_CHARS) {
      document.getElementById("cv").focus();
      return;
    }
    if (isAiJob && !ai) {
      if (loading) return;
      setLoading(true);
      setAiError("");
      try {
        await analyseJob();
      } catch (error) {
        if (mounted.current) {
          setAiError(error.message);
          setLoading(false);
        }
        return;
      }
      if (!mounted.current) return;
    }
    go({ step: "results" });
  };

  return (
    <form onSubmit={submit} noValidate className="stagger mx-auto max-w-2xl space-y-8 px-4 py-10">
      <div>
        <p className="note text-xl">a little about you</p>
        <h1 className="title text-7xl">About You</h1>
      </div>

      <section aria-labelledby="work-heading" className="card taped space-y-5 p-5">
        <h2 id="work-heading" className="sticker bg-sun">
          Your Work
        </h2>
        <div>
          <label htmlFor="current-job" className="label">
            Current Job
          </label>
          <input
            id="current-job"
            name="job"
            type="text"
            list="role-list"
            autoComplete="off"
            className="field mt-1"
            maxLength={80}
            placeholder="e.g. Accountant…"
            value={jobText}
            aria-invalid={jobError ? "true" : undefined}
            aria-describedby="current-job-error"
            onChange={(e) => changeJob(e.target.value)}
          />
          <datalist id="role-list">
            {data.roles.map((r) => (
              <option key={r.id} value={r.title} />
            ))}
          </datalist>
          <p id="current-job-error" aria-live="polite" className="mt-1 text-sm font-semibold text-rose">
            {jobError}
          </p>
        </div>

        {route.job && <PivotToggle checked={route.pivot === "1"} onChange={togglePivot} />}

        {isAiJob && route.pivot === "1" && (
          <JobSuggestions
            ideas={ideas}
            chosen={route.target}
            error={targetError}
            onSuggest={() => {
              setTargetError("");
              suggestTargets();
            }}
            onChoose={(title) => {
              setTargetError("");
              setAiError("");
              go({ target: title });
            }}
          />
        )}

        {role && route.pivot === "1" && (
          <div className="rise">
            <label htmlFor="target" className="label">
              Job You Want
            </label>
            <select id="target" name="target" className="field mt-1" value={route.target} onChange={(e) => go({ target: e.target.value })}>
              {targetOptions(role, data.roles).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                  {role.pivots.includes(r.id) ? " (suggested)" : ""}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="state" className="label">
              Your State
            </label>
            <select id="state" name="state" autoComplete="address-level1" className="field mt-1" value={route.state} onChange={(e) => go({ state: e.target.value })}>
              {data.states.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="study" className="label">
              Free Time
            </label>
            <select id="study" name="study" className="field mt-1" value={route.study} onChange={(e) => go({ study: e.target.value })}>
              {WEEKLY_STUDY_TIME.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section aria-labelledby="cv-heading" className="card taped space-y-3 p-5">
        <h2 id="cv-heading" className="sticker bg-mint">
          Your CV
        </h2>
        <div>
          <input id="cv-file" name="cv-file" type="file" accept={CV_ACCEPT} onChange={readFile} className="peer sr-only" />
          <label
            htmlFor="cv-file"
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              loadFile(e.dataTransfer.files[0]);
            }}
            className={`flex cursor-pointer flex-col items-center gap-3 border-2 border-dashed border-ink px-4 py-6 text-center transition-[background-color,translate] duration-200 motion-reduce:transition-none hover:bg-butter peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 ${dragging ? "-translate-y-0.5 bg-sun" : "bg-white"}`}
          >
            <UploadIcon />
            <span className="label">Upload Your CV</span>
            <span className="text-sm">Click to choose a file, or drop it here</span>
            <span className="flex flex-wrap justify-center gap-2" aria-label="Accepted files: PDF, Word, PNG, JPG, TXT">
              {FILE_TYPES.map((t) => (
                <span key={t.name} aria-hidden="true" className={`sticker ${t.style} ${t.tilt}`}>
                  {t.name}
                </span>
              ))}
            </span>
          </label>
          <p aria-live="polite" className="mt-1 text-sm font-semibold break-words text-rose">
            {fileError}
          </p>
          <p aria-live="polite" className="mt-1 text-sm font-semibold">
            {reading}
          </p>
        </div>
        <div>
          <label htmlFor="cv" className="sr-only">
            Or Paste Your CV
          </label>
          <button
            type="button"
            onClick={pasteCv}
            aria-label="Paste your CV"
            title="Paste your CV"
            className="inline-flex size-12 -rotate-3 items-center justify-center border-2 border-ink bg-butter shadow-[3px_3px_0_var(--color-ink)] transition-[rotate,translate,background-color,box-shadow] duration-200 motion-reduce:transition-none hover:rotate-0 hover:bg-sun active:translate-x-[3px] active:translate-y-[3px] active:shadow-none"
          >
            <PasteIcon />
          </button>
          <p aria-live="polite" className="mt-1 text-sm font-semibold text-rose">
            {pasteNote}
          </p>
          <textarea
            ref={cvBox}
            id="cv"
            name="cv"
            rows={8}
            autoComplete="off"
            className="field mt-1 text-sm"
            placeholder="e.g. Designer with 5 years of Photoshop and branding work…"
            value={cv}
            onChange={(e) => setCv(e.target.value)}
          />
          <p aria-live="polite" className="text-sm font-semibold text-rose">
            {cv.length > MAX_CV_CHARS ? "Your CV is too long. Paste only the experience and skills sections." : ""}
          </p>
          <p className="note text-lg">{isAiJob ? "your CV goes to Google Gemini, which may use it to improve its products. Leave out private details." : "your CV stays on this device ✓"}</p>
        </div>
      </section>

      <section aria-labelledby="skills-heading" className="card taped space-y-4 p-5">
        <h2 id="skills-heading" className="sticker bg-blush">
          Skills You Have
        </h2>
        {profile.length === 0 ? (
          <p className="text-sm">No skills yet. Choose your job, paste your CV or add a skill below.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {profile.map((id) => (
              <li key={id} className={`sticker pop ${source(id).style}`}>
                {skillName(id)}
                <span className="label text-[0.65rem]!">{source(id).text}</span>
                <button type="button" aria-label={`Remove ${skillName(id)}`} className="px-1.5 hover:bg-ink hover:text-white" onClick={() => removeSkill(id)}>
                  <span aria-hidden="true">✕</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div>
          <label htmlFor="add-skill" className="label">
            Add a Skill
          </label>
          <div className="mt-1 flex gap-2">
            <input
              id="add-skill"
              name="add-skill"
              type="text"
              autoComplete="off"
              className="field min-w-0 flex-1"
              placeholder="e.g. Figma, SQL…"
              value={skillText}
              aria-invalid={skillError ? "true" : undefined}
              aria-describedby="add-skill-status"
              onChange={(e) => {
                setSkillText(e.target.value);
                setSkillError("");
                setFixes([]);
              }}
              onKeyDown={(e) => {
                // Enter adds the skill instead of submitting the whole form.
                if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
                e.preventDefault();
                addTypedSkills();
              }}
            />
            <button type="button" className="btn" onClick={addTypedSkills}>
              Add
            </button>
          </div>
          <div id="add-skill-status" aria-live="polite" className="mt-1 text-sm font-semibold break-words">
            {fixes.map((fix) => (
              <p key={fix.typed} className="mt-1 flex flex-wrap items-center gap-2">
                “{fix.typed}”: did you mean
                <button type="button" className="btn btn-light btn-small normal-case!" onClick={() => acceptFix(fix)}>
                  {fix.name}
                  {fix.term.toLowerCase() !== fix.name.toLowerCase() && ` (${fix.term})`}?
                </button>
              </p>
            ))}
            {skillError && <p className="text-rose">{skillError}</p>}
          </div>
        </div>
      </section>

      <button type="submit" className="btn w-full py-4 text-base!" disabled={loading}>
        {loading ? "Analysing Your Job…" : "Build My Roadmap"} {!loading && <span aria-hidden="true">→</span>}
      </button>
      <p aria-live="polite" className="text-sm font-semibold text-rose">
        {aiError}
      </p>
      {isAiJob && <p className="note text-lg">{loading ? "this can take up to a minute…" : "this job is analysed by AI"}</p>}
    </form>
  );
}
