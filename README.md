# Reskillable

A hackathon project for workers in Malaysia. Enter your current job, your CV and your free time, and Reskillable shows which skills you already have, which you still need, and builds a short custom course from real free modules, with a dated roadmap, events in your state and a PDF to download. No sign-up.

Live site: https://reskillable.vercel.app

## How it works

- **Built-in jobs:** Software Engineer and Graphic Designer (with an "open to changing jobs" pivot to Creative Director) use hand-checked data in `src/data`. The plan is made by a pure engine in `src/lib/engine.js`, so the same input always gives the same plan.
- **Any other job:** Google Gemini lists the skills the job needs, reads the CV for skills and suggests jobs to move into. Its answers are forced into a fixed schema (zod).
- **Modules:** for each missing skill, the app searches the Microsoft Learn catalogue first, then YouTube, and keeps only the best matches. Every module is a real link.
- **CV files:** PDF, Word (.docx), PNG, JPG and TXT are read in the browser (pdf.js, mammoth, Tesseract). Nothing is uploaded unless the job is an AI one, in which case the CV text goes to Gemini.

## Run it

```
npm install
npm run dev
npm test
```

Create `.env.local` with your own keys (never commit it):

```
GEMINI_API_KEY=...
YOUTUBE_API_KEY=...
```

The built-in jobs work without keys. Other jobs need `GEMINI_API_KEY`, and module search for non-tech skills needs `YOUTUBE_API_KEY`. The Microsoft Learn catalogue needs no key.

## Stack

React 19, Vite, Tailwind CSS v4, Vercel serverless functions in `api/`, `@google/genai`, zod, pdf.js, mammoth, Tesseract.js.

## Data, licences and limits

- AI: Google Gemini (`gemini-3.5-flash-lite`), subject to Google's terms. AI skill lists can be wrong.
- Modules: Microsoft Learn catalogue API (free; Microsoft has marked it for retirement) and the YouTube Data API v3 (free quota of about 100 searches a day).
- The list of Google certificate courses in `src/data/courses.json` was collected from public Coursera pages without permission from Coursera. Treat it as unverified and replace it with an official source before any real launch.
- Module matching is keyword based, so some matches are generic.
- No accounts and no database. Progress is not saved.
