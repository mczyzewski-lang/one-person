# Implementation Status

Last updated: 2026-11-30 (first iteration). This file states what is real, what is demo, and what is missing.

## Verified in this iteration
- `next build`: 142 static pages across 5 locales; TypeScript and ESLint clean.
- `vitest`: 40 tests pass (alignment 21, ledger 7, translations 12).
- Browser audit (Chromium): 8 page types × 5 locales × 4 widths (360/390/768/1440) — HTTP 200, no
  horizontal overflow, no console errors, no untranslated keys.
- Locale negotiation, hreflang, canonical, UTM preserved on language switch, first-touch attribution.
- End-to-end in the browser with a fake camera: signup → onboarding (PL interface, DE content) →
  Recording Studio → record → switch prompter modes while recording → review → accept → stored → listed
  as Recorded.

## Real and working
- Design system, homepage, Social Media Team landing, 40 industry pages, blueprint page, pricing.
- Blueprint Engine with desktop, mobile, full-diagram and static renderers, industry variants.
- Five-language architecture and copy (AI-localized; not reviewed by native marketers).
- Recording Studio: camera, recording, pause, countdown, batch, review, download, upload fallback.
- Teleprompter: Constant speed and Manual modes; Script Alignment Engine.
- Usage Ledger logic; SocialProvider interface; funnel event layer; SQL schema with RLS.

## Thoughts dump (added in iteration 1b)
- `/app/thoughts`: type or dictate ideas; `POST /api/ai/thoughts` sends them to OpenAI (Chat Completions,
  JSON-schema response) and returns a summary, themes and 3–5 scripts in the content language; selected
  scripts are added to Content as ready to record. Costs 1 credit per run (reserved, then settled or released).
- Dictation uses ElevenLabs Scribe v2 Realtime when configured, otherwise browser speech recognition.
- **Not yet run against the live OpenAI API** (no key). UI flow verified in the browser with a mocked
  response; the no-key path shows a clear message and releases the reserved credit. The default model
  (`OPENAI_MODEL`, `gpt-4o-mini`) should be set to the model you want to use.
- Admin (`/<locale>/admin`) now shows where to add `ELEVENLABS_API_KEY` and `OPENAI_API_KEY` and whether
  each is set. It has no access control yet; it never shows key values.

## Accounts, sessions and server-side data (iteration 1c)
- **Password accounts.** `POST /api/auth/signup|login|logout`; passwords hashed with scrypt; session is a
  random token in an httpOnly, SameSite=Lax cookie (only its SHA-256 is stored); 30-day expiry.
- **Roles.** `user` and `admin`. `/[locale]/admin` is rendered only for admins (others are redirected to
  login). It lists users (trial end, credits left, scripts/recorded, acquisition source) and the waitlist count.
- **Admin account.** Created at startup from `ADMIN_EMAIL` + `ADMIN_PASSWORD`. On a local database with
  neither set, an admin `admin@one-person.ai` gets a random password written once to
  `.data/admin-credentials.txt` (git-ignored). On a hosted database no admin exists until the variables are set.
- **Workspace on the server.** Profile, brand kit, scripts, statuses, take metadata, trial dates and the
  credit ledger are stored per user (`app_workspaces.doc`, JSONB). The browser may change only
  profile / brand kit / items / prompter settings / onboarded; identity, trial and ledger are server-owned.
- **Credits enforced on the server.** `/api/stt/token`, `/api/tts` and `/api/ai/thoughts` require a session
  and reserve credits in a row-locked transaction before calling the provider; they settle or release
  afterwards. Guests get 401.
- **Database.** `DATABASE_URL` → PostgreSQL (`pg`). Without it → PGlite in `.data/pglite` (local use only;
  serverless hosts must set `DATABASE_URL`). Tables are created automatically (`app_users`,
  `app_sessions`, `app_workspaces`, `app_waitlist`).
- **Verified in the browser** against the local database: guest redirects, validation, signup, onboarding,
  reload from server, recording a take, login from a second browser with the same data, wrong password,
  duplicate email (409), ledger/identity tamper attempt ignored, user blocked from admin, logout, admin
  login and users table.

- **API keys in the admin panel.** An admin can paste `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `OPENAI_MODEL`
  and `ELEVENLABS_TTS_VOICE_ID`. Values are stored AES-256-GCM encrypted in `app_settings` (key derived from
  `APP_SECRET`, else `DATABASE_URL`, else a local file), never returned to the browser (only the last four
  characters), and take effect without a redeploy. An environment variable with the same name wins.
  Verified in the browser: save, mask, remove, non-admin gets 403, no plaintext in the database files.
- The admin panel shows a red warning when `DATABASE_URL` is missing (data on a temporary disk).

- **Connecting social accounts (Upload-Post).** `POST /api/social/connect-link` creates the user's
  profile and returns the hosted connect page (opened in a new tab, in the interface language, with our
  logo); `GET /api/social/accounts` lists YouTube, Instagram, TikTok, Facebook and LinkedIn with
  connected / reconnect-needed status. Used in onboarding step 3 and in Settings. Request and response
  shapes were checked against the Upload-Post documentation (`access_url`, `profile.social_accounts`).
  Verified in the browser with mocked provider responses; **not yet exercised with a live key from the
  build environment**. Publishing, scheduling and comments are still not built.

**Still missing in this area:** email verification and password reset (no email provider), recordings are
still stored on the device (IndexedDB) — video files need object storage; account deletion does not yet
remove provider-side data; rate limits are per server instance; the richer `supabase/migrations` schema
(normalized tables + RLS) is the target once the app outgrows the JSON document.
**Not tested:** the `pg` driver path against a real hosted PostgreSQL.

## Research, Calendar, Community, Analytics v1 (iteration 1g)
- **Research** (`POST /api/ai/research`, 3 credits): one run asks OpenAI to search the web (Responses API `web_search` tool) for audience questions and niche topics and returns topics, questions and who to watch. Each topic is a *fact* (with a source URL the model opened) or an *AI suggestion*. If web search is unavailable the run falls back to a plain answer and the UI says every item is a suggestion without a source. A topic or question opens Thoughts dump prefilled, where it becomes scripts. Not yet: recurring runs, outlier detection, platform data, embeddings.
- **Calendar** (`POST /api/social/publish`): uploads a rendered video from the device to Upload-Post, now or scheduled, for selected connected platforms, with an idempotency key. Posts are `pending`/`scheduled` until `POST /api/social/publications` reads `completed` from the provider. List view only; no week/month grid, no per-platform copy yet.
- **Community** (`POST /api/ai/comment`, 0.3 credit): paste a comment → label, reply draft in the comment's language, and a Question + Answer script when the comment is worth a video. Nothing is posted. Automatic import of comments from connected accounts is not built.
- **Analytics**: production counts and credit use from the user's own data, plus platform numbers exactly as Upload-Post returns them.
- **Verified** in the browser with mocked AI responses and the real no-key paths. **Not yet run** against live OpenAI web search or a live Upload-Post upload; the request shapes for both are the main risk.

## Editor v1, brand from site, studio fixes (iteration 1f)
- **Video editor** (`/app/edit?id=…`, phone and desktop): trim, hook title, captions in the brand style with editable text, real export to 720×1280. Preview and export share one canvas renderer (`src/lib/studio/render.ts`); export plays the video once and records the canvas with the original audio. The original take is kept. Captions are timed from the Voice Follow timeline when the take has one, otherwise spread evenly. **Not automatic editing**: no pause removal, B-roll or AI cuts yet; no multi-track timeline. Verified in Chromium at phone and desktop sizes; not yet on iOS Safari.
- **Brand Kit from the website**: colours actually used on buttons, links and headings plus the body font are read from the rendered page during the screenshot.
- **Desktop recording** is cropped to the 9:16 frame shown in the preview (canvas capture), so review and file match.
- **Teleprompter**: one line of context above the line being read, current word underlined, tap a word to re-anchor, hint when the engine lost the speaker. Root cause of the reported drifting is not yet identified — needs the provider shown in the studio and a description of when it happens.
- **Landing**: website field accepts addresses without `https://`; a public, rate-limited screenshot preview appears while typing. Teleprompter section shows two AI-generated clips (front-camera and side view), labelled as an illustration.
- **App**: team switcher under the logo, six more teams on the homepage as coming soon, credits pill fixed for languages with plural forms.
- Upload-Post connect page: the name shown as the inviter is now "One-Person AI". The layout and the data-use notice on that page belong to Upload-Post and cannot be moved from our side.

## Conversion pass (iteration 1e)
- **Landing:** hero with a website field (carried into signup and onboarding), three proof bullets, "Eight roles. Zero hires." pattern interrupt, the system as three modules + brain (each ending with an outcome) with an honest status line, stacked offer with risk reversal. The interactive blueprint stays on desktop and on its own page; phones get the modules view. The video placeholder and the concept-preview grid were removed from the landing.
- **Industry pages:** headline pattern "The One-Person Social Media Team for <audience>" (localized), short addresses such as `/en/lawyer`, `/en/estate-agent`, `/en/coach` redirecting to the full pages.
- **Onboarding step 1:** one field (website) or, without a website, name + two sentences. Language and market default from the interface language and sit behind "Change". Business name and industry are detected by the AI and editable on the confirmation screen.
- **Profile confirmation:** readable cards with inline editing, list editing for problems and pillars.
- **Screenshot:** the site preview is a real screenshot from a bundled headless Chromium (every request it makes is checked against the public-address guard); falls back to the share image. Not yet confirmed on the Railway host.

## Website analysis in onboarding (iteration 1d)
- Step 2 now runs two real requests and shows their progress: `POST /api/site/preview` fetches the user's
  website (title, description, share image, theme color, text) and `POST /api/ai/business-profile` asks
  OpenAI for the Business Profile, a short summary and three first scripts in the content language
  (2 credits). The user sees a preview card of the site, then a confirmation screen with the source badge.
- The website fetch is SSRF-guarded (http/https only, public addresses only, re-checked on each redirect,
  1.5 MB / 10 s limits) and unit-tested. Page text is passed to the model as untrusted data.
- The preview shows the site's own share image (`og:image`) in a browser frame, not a rendered screenshot;
  a real screenshot needs a headless browser or a screenshot service.
- Fallbacks: site unreachable → profile from the user's description; OpenAI not configured or failing →
  industry template (labelled as a starter template), credits released.
- **Verified** with mocked API responses in the browser and unit tests. **Not yet run** against live
  OpenAI or a real website from the build environment.

## Implemented but not verified against the live service
- **ElevenLabs Scribe v2 Realtime** (token route, WebSocket session, audio pipeline, reconnects). Built
  from the official SDK types; no API key was available.
- **ElevenLabs TTS route** — request shape from memory.
- **UploadPostProvider** — endpoints from the official client; response shapes marked unverified.
- **Browser speech recognition fallback** — fails in headless Chromium; needs a real browser check.
- **SQL migration** — never applied to a database.

## Not built
AI research, idea and script generation; website analysis; editing pipeline, captions, rendering,
editors; publishing, calendar, community inbox, comment-to-content, performance; Stripe, plans,
top-ups; full admin (users, usage, voices, providers, health); emails and notifications; explainer video;
blueprint video engine; PDF/graphic export; kanban view; legal texts (placeholders marked as drafts).

## Blockers and risks
1. **Provider documentation could not be opened** from the build environment (network policy blocked
   `elevenlabs.io`, `docs.upload-post.com`). Pricing, limits and commercial terms are unverified — see
   PROVIDERS.md. Allow those hosts or review manually.
2. **No API keys** (ElevenLabs, OpenAI, Upload-Post, Stripe) and no hosted database were available. Needed for the next iteration.
3. **Voice Follow is unproven on real devices.** iOS Safari is the main technical risk (AudioContext +
   MediaRecorder + WebSocket at once, memory on long takes).
4. **Trial economics** depend on editing cost, which is unknown until the pipeline exists.
5. **Upload-Post terms** for reselling in a multi-tenant SaaS and per-platform restrictions must be
   confirmed before Phase 4.
6. **Public launch gate:** do not send paid traffic until server auth, server-side ledger and at least
   script → recording → edited video work end to end.

## Environment variables
See `.env.example`. Without any key the app runs fully in demo/fallback mode.
