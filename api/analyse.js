// POST /api/analyse (a Vercel function; vite.config.js serves it during local development).
import { analyse, suggestJobs } from "./_lib/analyse.js";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad-request" }, { status: 400 });
  }
  const result = await (body?.suggest ? suggestJobs(body) : analyse(body));
  return Response.json(result.body, { status: result.status });
}
