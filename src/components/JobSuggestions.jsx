// The job someone wants, picked from what the AI suggests for their current job and CV.
export default function JobSuggestions({ ideas, chosen, onChoose, onSuggest, error }) {
  return (
    <fieldset className="rise min-w-0 space-y-2" aria-describedby="target-error">
      <legend className="label">Job You Want</legend>
      {ideas.jobs.map((job) => (
        <label key={job.title} className="flex cursor-pointer items-start gap-3 border-2 border-ink bg-white p-3 hover:bg-butter has-checked:bg-butter">
          <input
            type="radio"
            name="target"
            className="mt-1 size-4 shrink-0 accent-cobalt"
            checked={chosen === job.title}
            onChange={() => onChoose(job.title)}
          />
          <span className="min-w-0 break-words">
            <span className="block font-semibold">{job.title}</span>
            <span className="block text-sm">{job.reason}</span>
          </span>
        </label>
      ))}
      {ideas.jobs.length === 0 && (
        <>
          {chosen && !ideas.loading && <p className="font-semibold break-words">Chosen: {chosen}</p>}
          <button id="suggest-jobs" type="button" className="btn btn-light" disabled={ideas.loading} onClick={onSuggest}>
            {ideas.loading ? "Finding Jobs That Fit…" : "Suggest Jobs"}
          </button>
          <p className="note text-lg">AI reads your job and CV to suggest these</p>
        </>
      )}
      <p id="target-error" aria-live="polite" className="text-sm font-semibold text-rose">
        {ideas.error || error}
      </p>
    </fieldset>
  );
}
