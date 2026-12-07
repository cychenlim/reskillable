// Server only: finds a YouTube playlist for a skill and picks the videos worth watching, using the YouTube Data API.
import { z } from "zod";

const API = "https://www.googleapis.com/youtube/v3/";
const MAX_PLAYLISTS = 3;
const MAX_LESSONS = 5;
const MIN_LESSONS = 3;
// Shorter videos tend to be trailers; longer ones are whole courses in one block.
const MIN_MINUTES = 3;
const MAX_MINUTES = 180;
const TIMEOUT_MS = 20_000;
const COMMON_WORDS = new Set(["and", "the", "for", "with", "your", "from", "into", "how", "course", "basics", "using"]);

const Request_ = z.object({
  skill: z.string().trim().min(2).max(80),
  topics: z.array(z.string().max(80)).max(4).default([]),
});

// A search is the scarce part of the free allowance, so each answer is kept while the server runs.
const cache = new Map();

const reply = (status, body) => ({ status, body });
const words = (text) => (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => w.length > 2 && !COMMON_WORDS.has(w));

// "PT1H2M30S" → minutes
export function toMinutes(duration) {
  const [, days = 0, hours = 0, minutes = 0, seconds = 0] = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(duration ?? "") ?? [];
  return Math.round(Number(days) * 1440 + Number(hours) * 60 + Number(minutes) + Number(seconds) / 60);
}

// Keeps the videos that mention what this person needs to study, then fills up from the start. Playlist order stays.
export function pickLessons(videos, topics) {
  const wanted = new Set(topics.flatMap(words));
  const best = videos
    .map((video, order) => ({ video, order, score: new Set(words(video.title).filter((w) => wanted.has(w))).size }))
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, MAX_LESSONS);
  return best.sort((a, b) => a.order - b.order).map((entry) => entry.video);
}

export async function findLessons(rawBody, { fetcher = fetch, apiKey = process.env.YOUTUBE_API_KEY, store = cache } = {}) {
  const parsed = Request_.safeParse(rawBody);
  if (!parsed.success) return reply(400, { error: "bad-request" });
  const { skill, topics } = parsed.data;
  if (!apiKey) return reply(503, { error: "no-youtube-key" });

  const key = JSON.stringify([skill.toLowerCase(), topics]);
  if (store.has(key)) return reply(200, store.get(key));

  const signal = AbortSignal.timeout(TIMEOUT_MS);
  // The key goes in a header, so it never appears in a web address.
  const get = async (path, params) => {
    const response = await fetcher(`${API}${path}?${new URLSearchParams(params)}`, { headers: { "x-goog-api-key": apiKey }, signal });
    const body = await response.json().catch(() => null);
    if (response.ok && body) return body;
    throw Object.assign(new Error("youtube"), { status: response.status, reason: body?.error?.errors?.[0]?.reason });
  };

  try {
    const search = await get("search", { part: "snippet", type: "playlist", q: `${skill} course`, maxResults: String(MAX_PLAYLISTS), relevanceLanguage: "en", safeSearch: "strict" });
    for (const found of search.items ?? []) {
      const playlistId = found.id?.playlistId;
      if (!playlistId) continue;
      const list = await get("playlistItems", { part: "contentDetails", playlistId, maxResults: "50" });
      const ids = (list.items ?? []).map((item) => item.contentDetails?.videoId).filter(Boolean);
      if (ids.length < MIN_LESSONS) continue;
      const details = await get("videos", { part: "snippet,contentDetails,status", id: ids.join(",") });
      const byId = new Map((details.items ?? []).map((v) => [v.id, v]));
      const videos = ids
        .map((id) => byId.get(id))
        .filter((v) => v && v.status?.privacyStatus === "public")
        .map((v) => ({
          id: v.id,
          title: v.snippet.title,
          channel: v.snippet.channelTitle,
          minutes: toMinutes(v.contentDetails.duration),
          url: `https://www.youtube.com/watch?v=${v.id}&list=${playlistId}`,
        }))
        .filter((v) => v.minutes >= MIN_MINUTES && v.minutes <= MAX_MINUTES);
      if (videos.length < MIN_LESSONS) continue;
      const result = { playlist: videos[0].channel, lessons: pickLessons(videos, [skill, ...topics]) };
      store.set(key, result);
      return reply(200, result);
    }
    return reply(404, { error: "no-lessons" });
  } catch (error) {
    console.error("lessons failed:", error?.name, error?.status ?? "", error?.reason ?? "");
    if (error?.status === 429 || /quota|rateLimit/i.test(error?.reason ?? "")) return reply(429, { error: "youtube-quota" });
    if (error?.status === 400 || error?.status === 401 || error?.status === 403) return reply(503, { error: "no-youtube-key" });
    return reply(502, { error: "youtube-failed" });
  }
}
