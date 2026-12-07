// POST /api/lessons (a Vercel function; vite.config.js serves it during local development).
import { findLearnModules } from "./_lib/learn.js";
import { findLessons } from "./_lib/lessons.js";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "bad-request" }, { status: 400 });
  }
  const result = await (body?.source === "microsoft" ? findLearnModules(body) : findLessons(body));
  return Response.json(result.body, { status: result.status });
}
