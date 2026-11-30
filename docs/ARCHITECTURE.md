# Architecture

## Stack
| Layer | Choice | Status |
|---|---|---|
| Web | Next.js 16 (App Router, Turbopack), React 19, TypeScript | in use |
| Styling | Tailwind CSS 4, CSS-variable design tokens | in use |
| i18n | next-intl 4, `/[locale]/…` routes, `src/proxy.ts` | in use |
| Icons / font | lucide-react, Geist (bundled, no external font request) | in use |
| Realtime STT | ElevenLabs Scribe v2 Realtime via `@elevenlabs/client` | implemented, untested live |
| Auth | Own password auth: scrypt, httpOnly session cookie, roles user/admin | in use |
| Database | PostgreSQL via `DATABASE_URL` (`pg`); PGlite in `.data/` for local use | in use (hosted Postgres path untested) |
| Storage | Object storage for video (Supabase Storage / S3) | planned; takes are on-device |
| Social | Upload-Post behind `SocialProvider` | adapter written, untested live |
| Billing | Stripe | planned |
| Analytics | PostHog through `setAnalyticsSink` | event layer in place, sink not connected |
| Jobs / rendering | Queue + dedicated workers (FFmpeg / Remotion) — never in serverless requests | planned |
| Tests | Vitest (logic), Playwright scripts (browser) | in use |

## Decisions
- **`cacheComponents` off.** Marketing pages are fully static per locale (`generateStaticParams` +
  `setRequestLocale`): simplest path to fast pages and good Core Web Vitals. Revisit when pages need
  per-request data.
- **No React Flow / ELK / Dagre yet.** The blueprint has eight nodes on a fixed grid; a small SVG + HTML
  renderer is lighter and fully controllable. The data model does not depend on the renderer, so a graph
  library can be added if blueprints grow.
- **CSS animation only** (no animation library) to keep the landing bundle small on phones.
- **Workspace as one JSONB document per user** (`app_workspaces`), mutated in row-locked transactions.
  Fast to build and enough for the current scale; the normalized schema in `supabase/migrations` is the
  target. Recordings stay in the browser's IndexedDB until object storage is added.
- **Own auth instead of a hosted auth service**, so the app runs anywhere with only a Postgres URL.
- **Alignment runs locally** in the browser; no LLM call per word.
- **Browser speech recognition** is offered as a labelled fallback when ElevenLabs is not configured,
  so the voice-follow UX can be tried without a key. It is not the product path.
- **Docs in English**, matching code and the default brand language.

## Structure
```
messages/{en,es,de,pl,fr}.json        UI + marketing copy (ICU)
src/content/samples/<lang>.json       sample profiles/scripts per CONTENT language (demo mode)
src/i18n/                             routing, navigation, request config
src/proxy.ts                          locale negotiation (Next 16 "proxy", formerly middleware)
src/app/[locale]/(marketing)/         home, social-media-team, blueprint, [industry], pricing, legal
src/app/[locale]/(auth)/              signup, login
src/app/[locale]/onboarding/          5-step onboarding
src/app/[locale]/app/(shell)/         home, research, content, studio, calendar, community, analytics, settings
src/app/[locale]/app/record/          full-screen Recording Studio
src/app/[locale]/admin/               read-only architecture preview (ADMIN_PREVIEW=1)
src/app/api/                          stt/token, tts, capabilities
src/lib/blueprint/                    Blueprint Engine (types, document, resolver)
src/lib/teleprompter/                 normalization + Script Alignment Engine (+ tests)
src/lib/stt/                          PCM tap, Scribe session, browser fallback
src/lib/credits/                      price list + Usage Ledger (+ tests)
src/lib/social/                       SocialProvider + UploadPostProvider
src/lib/analytics/                    funnel events + first-touch attribution
src/lib/store/                        demo workspace, IndexedDB media, samples
supabase/migrations/                  schema, RLS, reserve/settle functions
```

## Multi-tenancy and security (target design, encoded in the migration)
- Every tenant table has `workspace_id`; RLS allows access only to workspace members (`is_member`).
- Credits, ledger, jobs, publications and metrics are written only by the server (service role).
- Media lives in a private bucket and is served through signed URLs; uploads are resumable.
- Secrets exist only in server environment variables. The browser gets single-use tokens.
- Webhooks: verify `X-Upload-Post-Signature`, dedupe on `X-Upload-Post-Delivery` (`webhook_deliveries`).
- Idempotency keys on ledger entries, jobs and publications prevent double charges and double posts.
- Websites, comments and competitor content are **untrusted data**: they are passed to models as
  delimited data, never as instructions, and model output never triggers actions without the
  user-approval step.
- Account deletion removes the workspace (cascade), storage objects and the Upload-Post profile.
- Admins do not get default access to private recordings and transcripts; teleprompter analytics are
  aggregates.

## Current interim protections
Paid endpoints require a session and reserve credits server-side. Additionally: same-origin check on
mutations, per-IP hourly limits and global daily caps (`src/lib/server/guard.ts`, in-memory per instance).
Before public launch: email verification, shared rate-limit store, per-user daily budgets.

## Background jobs (planned)
Editing, rendering, research and publishing run as queued jobs with stages, retries and idempotency
(`jobs` table). The UI shows the real stage of the job; the user can leave and is notified on completion.
