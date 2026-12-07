import { useEffect, useRef, useState } from "react";
import Landing from "./components/Landing.jsx";
import Nav from "./components/Nav.jsx";
import ProfileForm from "./components/ProfileForm.jsx";
import Results from "./components/Results.jsx";
import { data, personas } from "./data/index.js";
import { analysisKey, requestAnalysis, requestLessons, requestSuggestions, withAnalysis } from "./lib/ai.js";
import { buildPlan, WEEKLY_STUDY_TIME } from "./lib/engine.js";
import { today } from "./lib/dates.js";
import { useRoute } from "./lib/route.js";

const NO_PICKS = { added: [], removed: [], swaps: [], custom: [] };
const NO_IDEAS = { key: "", jobs: [], loading: false, error: "" };

export default function App() {
  const [route, go] = useRoute();
  const [cv, setCv] = useState("");
  const [typed, setTyped] = useState(false);
  const [cvError, setCvError] = useState("");
  const [picks, setPicks] = useState(NO_PICKS);
  const [demoRun, setDemoRun] = useState(0);
  const [analysis, setAnalysis] = useState(null);
  const [ideas, setIdeas] = useState(NO_IDEAS);
  const wantedIdeas = useRef("");
  const [videos, setVideos] = useState({ key: "", skills: {} });

  // Loads the sample CV when a demo profile is chosen (also after a page reload).
  useEffect(() => {
    const persona = personas.find((p) => p.id === route.demo);
    if (!persona) return;
    let active = true;
    setCvError("");
    fetch(persona.cv)
      .then((response) => {
        if (!response.ok) throw new Error(response.statusText);
        return response.text();
      })
      .then((text) => active && setCv(text))
      .catch(() => active && setCvError("The sample CV didn’t load. Reload the page, or paste your own CV."));
    return () => {
      active = false;
    };
  }, [route.demo, demoRun]);

  // Warns before a reload throws away a CV or skill choices that aren't in the URL.
  const unsaved = typed || Object.values(picks).some((list) => list.length > 0);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  const editCv = (text) => {
    setCv(text);
    setTyped(text.trim() !== "");
    setPicks((p) => ({ ...p, swaps: [] }));
  };

  const reset = () => {
    setCv("");
    setTyped(false);
    setCvError("");
    setPicks(NO_PICKS);
  };

  const startJob = (job) => {
    // A CV the user typed or uploaded stays. A sample CV is cleared.
    if (typed) setPicks(NO_PICKS);
    else reset();
    go({ step: "form", job, target: "", pivot: "", demo: "" });
  };

  const startDemo = (persona) => {
    if (typed && !window.confirm("Replace your CV with the sample CV?")) return;
    reset();
    setDemoRun((run) => run + 1);
    go({
      step: "form",
      job: persona.currentRole,
      target: persona.targetRole ?? "",
      pivot: persona.openToPivot ? "1" : "",
      state: persona.state,
      demo: persona.id,
    });
  };

  const knownRole = data.roles.find((r) => r.id === route.job);
  const isAiJob = !knownRole && route.job !== "";
  const target = route.pivot === "1" ? route.target : "";
  const key = analysisKey({ job: route.job, target: isAiJob ? target : "", cv });
  const ai = isAiJob && analysis?.key === key ? analysis.result : null;
  const catalog = withAnalysis(data, ai);
  const ready = Boolean(knownRole || ai);

  // Module searches per skill: { loading } while searching, then { found } or { none }. They belong to one job and CV.
  const lessonState = videos.key === key ? videos.skills : {};
  const setLesson = (forKey, skillId, value) =>
    setVideos((now) => ({ key: forKey, skills: { ...(now.key === forKey ? now.skills : {}), [skillId]: value } }));

  const hoursPerWeek = (WEEKLY_STUDY_TIME.find((s) => s.id === route.study) ?? WEEKLY_STUDY_TIME[1]).hours;
  const state = data.states.some((s) => s.name === route.state) ? route.state : "W.P. Kuala Lumpur";
  const step = route.step === "results" && !ready ? "form" : route.step;

  const plan =
    step === "results"
      ? buildPlan(
          {
            currentRole: ai ? ai.currentId : knownRole.id,
            targetRole: ai ? ai.targetId : route.target,
            openToPivot: route.pivot === "1",
            state,
            hoursPerWeek,
            cvText: cv,
            cvSkillIds: ai?.cvSkillIds,
            addedSkills: picks.added,
            removedSkills: picks.removed,
            swaps: picks.swaps,
            lessons: Object.fromEntries(Object.entries(lessonState).filter(([, s]) => s?.found).map(([id, s]) => [id, s.found])),
            startDate: today(),
          },
          catalog,
        )
      : null;

  // Job suggestions belong to the job and CV they were made from.
  const ideasKey = analysisKey({ job: route.job, target: "", cv });
  wantedIdeas.current = ideasKey;

  const addedSkills = () =>
    picks.added
      .map((id) => catalog.skills.find((s) => s.id === id) ?? picks.custom.find((s) => s.id === id))
      .filter(Boolean)
      .map(({ id, name }) => ({ id, name }));

  const suggestTargets = async () => {
    const key = ideasKey;
    setIdeas({ ...NO_IDEAS, key, loading: true });
    try {
      const jobs = await requestSuggestions({ currentJob: route.job, cvText: cv, addedSkills: addedSkills() });
      // The job or CV changed while waiting, so these no longer fit.
      if (wantedIdeas.current !== key) return setIdeas((now) => (now.key === key ? NO_IDEAS : now));
      setIdeas({ ...NO_IDEAS, key, jobs });
      // The most relevant job is chosen already.
      go({ target: jobs[0].title });
    } catch (error) {
      setIdeas((now) => (now.key === key ? { ...NO_IDEAS, key, error: error.message } : now));
    }
  };

  // Finds modules for each skill that has no hand-picked one: Microsoft Learn first, then YouTube. One skill at a time.
  const searching = Object.values(lessonState).some((s) => s?.loading);
  const missing = searching ? undefined : plan?.groups.find((g) => g.modules.length === 0 && g.fallback.length > 0 && !lessonState[g.skillId]);
  const asked = useRef(new Set());
  useEffect(() => {
    if (!missing) return;
    const forKey = key;
    const id = `${forKey}|${missing.skillId}`;
    if (asked.current.has(id)) return;
    asked.current.add(id);
    setLesson(forKey, missing.skillId, { loading: true });
    const search = { skill: missing.skillName, topics: missing.topics.map((t) => t.title.slice(0, 80)).slice(0, 4) };
    requestLessons({ ...search, source: "microsoft" })
      .catch(() => requestLessons({ ...search, source: "youtube" }))
      .then(
        (found) => setLesson(forKey, missing.skillId, { found }),
        () => setLesson(forKey, missing.skillId, { none: true }),
      )
      .finally(() => asked.current.delete(id));
  }, [key, missing?.skillId]);

  // "Removed" stays recorded, so the same modules aren't fetched again straight away.
  const dropModules = (skillId) => setLesson(key, skillId, { none: true });
  const retryModules = (skillId) => setLesson(key, skillId, null);

  const analyseJob = async () => {
    const result = await requestAnalysis({
      currentJob: route.job,
      targetJob: target,
      cvText: cv,
      addedSkills: addedSkills(),
    });
    setAnalysis({ key, result });
    setPicks((p) => ({ ...p, swaps: [] }));
  };

  return (
    <>
      <a href="#main" className="btn sr-only focus:not-sr-only focus:absolute! focus:top-2 focus:left-2 focus:z-20 focus:px-5! focus:py-3!">
        Skip to Content
      </a>
      <Nav route={route} go={go} ready={ready} />
      <main id="main" tabIndex={-1} className="pb-[env(safe-area-inset-bottom)] focus:outline-none">
        <p aria-live="polite" className="px-4 text-center font-semibold text-rose">
          {cvError}
        </p>
        {step === "form" ? (
          <ProfileForm key={route.step} route={route} go={go} cv={cv} setCv={editCv} picks={picks} setPicks={setPicks} catalog={catalog} ai={ai} analyseJob={analyseJob} ideas={ideas.key === ideasKey ? ideas : NO_IDEAS} suggestTargets={suggestTargets} />
        ) : step === "results" ? (
          <Results plan={plan} route={route} go={go} setPicks={setPicks} catalog={catalog} isAi={Boolean(ai)} searches={lessonState} dropModules={dropModules} retryModules={retryModules} />
        ) : (
          <Landing onJob={startJob} onDemo={startDemo} />
        )}
      </main>
    </>
  );
}
