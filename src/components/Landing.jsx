import { useRef, useState } from "react";
import { data, personas } from "../data/index.js";
import { matchKnownRole } from "../lib/engine.js";

export default function Landing({ onJob, onDemo }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const input = useRef(null);

  const submit = (event) => {
    event.preventDefault();
    const typed = text.trim();
    // Known jobs use our own data. Any other job goes to the AI.
    if (typed.length >= 2) return onJob(matchKnownRole(typed, data.roles)?.id ?? typed);
    setError("Type your current job first, for example Graphic Designer.");
    input.current.focus();
  };

  return (
    <div className="stagger mx-auto flex max-w-3xl flex-col items-center px-4 py-14 text-center">
      <p className="note text-xl underline decoration-wavy underline-offset-4">start with what you do</p>

      <div className="mt-4 flex w-full flex-wrap items-center justify-center gap-3">
        <span className="sticker -rotate-2 bg-mint">Skip What You Know</span>
        <span className="sticker rotate-2 bg-butter">Made for Malaysia</span>
      </div>

      <h1 className="selected-frame title mt-4 text-6xl sm:text-8xl">What’s Your Job?</h1>

      <form onSubmit={submit} noValidate className="card taped mt-10 w-full max-w-xl bg-butter! p-5 text-left">
        <label htmlFor="job" className="label">
          Your Current Job
        </label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            ref={input}
            id="job"
            name="job"
            type="text"
            list="job-list"
            maxLength={80}
            autoComplete="off"
            className="field min-w-0 flex-1"
            placeholder="e.g. Graphic Designer…"
            value={text}
            aria-invalid={error ? "true" : undefined}
            aria-describedby="job-error"
            onChange={(e) => {
              setText(e.target.value);
              setError("");
            }}
          />
          <button type="submit" className="btn">
            Build My Plan <span aria-hidden="true">→</span>
          </button>
        </div>
        <datalist id="job-list">
          {data.roles.map((r) => (
            <option key={r.id} value={r.title} />
          ))}
        </datalist>
        <p id="job-error" aria-live="polite" className="mt-2 text-sm font-semibold break-words text-rose">
          {error}
        </p>
      </form>

      <p className="mt-8 text-2xl font-bold sm:text-3xl">
        A course made only from the modules you need, plus events in your state.
      </p>

      <p className="note mt-8 text-lg">or try a sample profile ↓</p>
      <div className="mt-2 flex flex-wrap justify-center gap-3">
        {personas.map((p) => (
          <button key={p.id} type="button" className="btn btn-light" onClick={() => onDemo(p)}>
            Try {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
