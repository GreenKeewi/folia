# Folia

Folia is a voice notes app built around one loop: **talk → live structured
note → save.** You hit record and think out loud; while you talk, Folia
transcribes and progressively structures what you're saying — pulling out
to-dos, formulas, diagrams, and a running summary — so what you're left with
at the end is a note worth reading, not a wall of transcript. The MVP goal is
retention: give people a reason to come back and record again, not just a
one-off demo.

This is a Next.js 16 (App Router) app on Supabase (Postgres + Auth).

## Current state

Built and working end-to-end:

- **Landing page + waitlist** — public marketing page, email capture backed
  by a `waitlist` table (`src/app/api/waitlist/`, `supabase/migrations/`).
- **Invite-gated auth** — Supabase Auth, email magic link only (no
  password, no OAuth, no MFA). Signing in requires the email to already be
  on the waitlist with `status = 'invited'` or `'active'`
  (`src/app/api/auth/request-signin/`, `src/lib/auth/`). Route protection
  runs in `src/proxy.ts` (Next 16 renamed `middleware.ts` → `proxy.ts`),
  which refreshes the Supabase session cookie and redirects unauthenticated
  visitors away from `/record`.
- **Recording + live structuring** — the core loop. Audio is streamed to a
  speech-to-text provider with an automatic fallback chain (Speechmatics
  real-time free tier → Groq free tier → Groq paid), and the transcript is
  classified into blocks (to-do, formula, diagram, chart, summary) as it
  arrives (`src/lib/stt/`, `src/lib/structure/`, `src/components/record/`).
  This orchestration, the block classifier, and to-do dedup are fully real —
  no stubs.
- **Finalization pass** — once a recording ends, `POST /api/notes/finalize`
  (`src/app/api/notes/finalize/`, `src/lib/finalize/`) runs an educational-
  content classifier, dedupes to-dos, and generates a title, summary, tags,
  study guide, and flashcards.

**What's stubbed, and why:**

- **Speech-to-text** falls back to whichever provider has a configured API
  key; with none set, `src/lib/stt/fallback.ts` still exercises the full
  provider-chain logic in tests, but nothing will transcribe real audio in a
  live environment until you set `SPEECHMATICS_API_KEY` and/or a Groq key.
- **Title / summary / tags / study guide / flashcards** are extractive
  placeholders (`src/lib/finalize/generators.ts`, plus
  `src/lib/structure/summary.ts` for the live in-session summary) — first-
  sentence heuristics and keyword frequency, not an LLM call. Each is typed
  as a `Generator<T> = (input: FinalizeInput) => Promise<T>` and passed into
  `finalizeNote` as an override, so swapping in real LLM calls means writing
  a new generator with the same signature — the pipeline, the API contract,
  and the tests don't need to change.

Not yet built: a notes gallery/library UI (`POST_LOGIN_PATH` in
`src/lib/auth/routes.ts` points at `/record` for now, with a comment marking
where `/notes` will take over), folders UI, and persistence of notes to
Supabase — the `notes`/`note_blocks`/`tags`/`folders` tables exist as
migrations (see below) ready for that wiring, but no route currently reads
or writes them.

## Architecture overview

**Stack:** Next.js 16 (App Router, TypeScript, `src/` dir, `@/*` alias),
Tailwind CSS v4, Supabase (Postgres, Auth), Vitest + Testing Library, Resend
(transactional email for magic links / waitlist invites).

**Folder structure:**

```
src/
  app/                    Routes (App Router). Layout-level metadata, landing
                           page, /record, auth routes, API routes.
    (auth)/sign-up/        Invite-gated sign-in page
    api/
      waitlist/            POST — join the waitlist
      auth/request-signin/  POST — send a magic link, only if invited
      stt/                 Speech-to-text token + transcription proxy routes
      notes/finalize/      POST — run the finalization pass on a transcript
    auth/callback/         Supabase magic-link callback
    auth/signout/          Sign-out route
    record/                The recording screen (the core loop's UI)
  components/
    record/                Recording UI: waveform, live block rendering, etc.
  lib/
    stt/                   Speechmatics + Groq providers, fallback chain
    structure/              Transcript → blocks classifier (todos, formulas,
                            diagrams, charts, running summary)
    finalize/               Post-recording pipeline: educational classifier,
                            to-do dedup, title/summary/tags/study-guide/
                            flashcard generators, orchestration
    supabase/               Browser/server Supabase clients, session proxy
    auth/                   Route-protection rules, trusted site URL
supabase/
  migrations/               SQL migrations, applied via Supabase CLI or MCP
```

**Request flow — waitlist signup:** landing page form → `POST
/api/waitlist` → insert into `waitlist` (service-role client; RLS denies
direct anon/authenticated access) → success state on the form.

**Request flow — invite sign-in:** `/sign-up` form → `POST
/api/auth/request-signin` → looks up the email in `waitlist`, requires
`status` of `invited` or `active` → Supabase sends a magic-link email via
the configured SMTP/Resend integration → user clicks the link → `/auth/
callback` exchanges the code for a session → `src/proxy.ts` sees the
session cookie and lets `/record` through.

**Request flow — a recording session:** `/record` opens a mic stream →
audio chunks go to the STT fallback chain (`startSttSession`), which tries
Speechmatics real-time, then Groq free, then Groq paid → each transcript
delta is run through the structure classifier, which appends blocks
(transcript / to-do / formula / diagram / chart) to the live note view →
summary regenerates incrementally as more transcript arrives.

**Request flow — finalization:** recording stops → client sends the full
transcript, blocks, and raw to-dos to `POST /api/notes/finalize` →
`finalizeNote` runs the educational-content gate, dedupes to-dos, and (only
when the gate passes) generates title, summary, tags, study guide, and
flashcards, collecting per-artifact errors instead of failing the whole
request if one generator throws → response is a `FinalizedNote`.

## Setup

Requires Node 20+ (see `@types/node": "^20"` in `package.json`; the CI/dev
environment this was built against uses Node 20 LTS).

```bash
npm install
npm run dev      # start the dev server on http://localhost:3000
npm test         # run the Vitest suite once
npm run test:watch
npx tsc --noEmit # typecheck
npm run lint
npm run build    # production build
```

## Environment variables

All variables actually read via `process.env` in this codebase, grepped
from source (not copied from a template):

| Variable | Required? | Used for | Where to get it |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Required | Supabase project URL for the browser client (`src/lib/supabase/client.ts`) | Supabase dashboard → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Required | Supabase anon/public key for the browser client | Supabase dashboard → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | Required (server) | Server-side Supabase client used for privileged writes that bypass RLS, e.g. inserting into `waitlist` (`src/lib/supabase/server.ts`) | Supabase dashboard → Project Settings → API. **Never expose to the client.** |
| `NEXT_PUBLIC_SITE_URL` | Required in production; defaults to `http://localhost:3000` in dev | The trusted origin used to build magic-link redirect URLs and SEO metadata (`src/lib/auth/routes.ts`) — deliberately not derived from the request's `Host` header, to prevent host-header injection into emailed links | Your deployed domain, e.g. `https://folia.app` |
| `RESEND_API_KEY` | Optional — no fallback; if unset the waitlist confirmation email is silently skipped (logged, doesn't fail the request) (`src/lib/resend.ts`) | Resend API key for the waitlist confirmation email only — auth magic-link/invite emails always go through Supabase's own mailer, not Resend | [resend.com](https://resend.com) dashboard |
| `RESEND_FROM_EMAIL` | Optional, paired with `RESEND_API_KEY` | The verified "from" address for the waitlist confirmation email | Resend dashboard → Domains, after verifying a sending domain |
| `SPEECHMATICS_API_KEY` | Optional, has safe dev fallback (STT chain falls through to Groq / fails gracefully) | Real-time speech-to-text, first in the STT fallback chain (`src/app/api/stt/speechmatics-token/route.ts`) | [speechmatics.com](https://www.speechmatics.com) account → API keys |
| `SPEECHMATICS_RT_URL` | Optional — defaults to Speechmatics' standard real-time endpoint | Overrides the Speechmatics real-time WebSocket URL, useful for regional endpoints or testing against a mock | Speechmatics docs, if you need a non-default region |
| `GROQ_API_KEY` | Optional, has safe dev fallback | Groq free-tier speech-to-text, second in the STT fallback chain (`src/app/api/stt/transcribe/route.ts`) | [console.groq.com](https://console.groq.com) → API Keys |
| `GROQ_PAID_API_KEY` | Optional — falls back to `GROQ_API_KEY` if unset | Paid-tier Groq key, used once the free tier's allowance is likely spent | Groq console, on a billed project |

Without any STT keys configured, the app still runs and the fallback chain
still exercises its logic in tests — you just won't get real transcription
in the browser. Without `RESEND_API_KEY`, the waitlist confirmation email
simply doesn't send — there's no fallback. Auth magic-link/invite emails are
unaffected either way, since they always go through Supabase's own built-in
mailer (or a custom SMTP provider, if one is configured in the Supabase
dashboard under Project Settings → Auth → SMTP Settings), independent of
Resend.

## Supabase setup

1. **Create a project** at [supabase.com](https://supabase.com) (or use an
   existing one).
2. **Apply the migrations** in `supabase/migrations/`, in filename order.
   Two ways to do this:
   - **Supabase CLI:** `supabase link --project-ref <your-project-ref>`,
     then `supabase db push`.
   - **Supabase MCP / SQL editor:** if you're driving Supabase through an
     MCP-connected agent, ask it to apply each file in
     `supabase/migrations/` in order (the filenames are timestamp-sorted).
     Equivalently, paste each file into the Supabase dashboard's SQL editor
     and run them in order. Every migration is written with `if not exists`
     guards, so re-running one that already applied is a no-op rather than
     an error.
3. **Row Level Security is enabled on every table.** `notes`, `note_blocks`,
   `tags`, and `folders` each have `auth.uid() = user_id` (or a join back to
   the owning note, for `note_blocks`/`tags`) policies scoping every
   read/write to its owner. `waitlist` has RLS enabled with **no**
   anon/authenticated policies at all — it's written only by the
   service-role client on the server, so anon and authenticated Supabase
   clients can't read or write it under any circumstance.
4. Set the four Supabase/site env vars above in your `.env.local` (dev) or
   hosting provider's environment settings (production).

## Deployment

Vercel-compatible Next.js app — no custom server, no non-standard build
step. Set the environment variables above in your hosting provider, and
make sure the Supabase migrations have been applied to the project your
deployed env vars point at before shipping.
