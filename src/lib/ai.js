// Browser side of the AI path.
const MESSAGES = {
  "no-credentials": "AI isn’t set up yet, or the key was refused. Put a Gemini API key in .env.local and restart the site, or try a sample profile.",
  quota: "The AI limit is used up for now. Wait a minute and try again, or try a sample profile.",
  "not-a-job": "That doesn’t look like a job title. Check the spelling and try again.",
};
const FALLBACK = "The AI didn’t answer. Try again in a moment, or try a sample profile.";

// A result belongs to these inputs. If any of them change, the job is analysed again.
export const analysisKey = ({ job, target, cv }) => JSON.stringify([job, target, cv]);

async function post(body, expected) {
  let response;
  try {
    response = await fetch("/api/analyse", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    throw new Error(FALLBACK);
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.[expected]) throw new Error(MESSAGES[result?.error] ?? FALLBACK);
  return result;
}

export const requestAnalysis = (body) => post(body, "roles");

export const requestSuggestions = async (body) => (await post({ ...body, suggest: true }, "jobs")).jobs;

const LESSON_MESSAGES = {
  "no-youtube-key": "YouTube isn’t set up yet, or the key was refused. Put YOUTUBE_API_KEY in .env.local and restart the site.",
  "youtube-quota": "Today’s free YouTube searches are used up. Try again tomorrow, or use the search links.",
  "no-lessons": "No suitable playlist found for this skill. Use the search links instead.",
  "no-modules": "Microsoft Learn has no close match for this skill. Try YouTube or the search links.",
  "learn-failed": "Microsoft Learn didn’t answer. Try again in a moment.",
};

export async function requestLessons(body) {
  let response;
  try {
    response = await fetch("/api/lessons", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    throw new Error("The search didn’t answer. Try again in a moment.");
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.lessons) throw new Error(LESSON_MESSAGES[result?.error] ?? "The search didn’t answer. Try again in a moment.");
  return result;
}

// The hard-coded data plus whatever the AI added for this person.
export function withAnalysis(data, analysis) {
  if (!analysis) return data;
  return { ...data, skills: [...data.skills, ...analysis.skills], roles: [...data.roles, ...analysis.roles] };
}
