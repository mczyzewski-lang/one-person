# Roadmap

Legend: ✅ done · 🟡 partly · ⬜ not started. Details and evidence: IMPLEMENTATION_STATUS.md.

## Phase 1 — Brand & Acquisition
- ✅ Design system (tokens, components, light/dark)
- ✅ Homepage (branded link-in-bio)
- ✅ Social Media Team landing (11 sections)
- ✅ Interactive Blueprint Engine: desktop map, dedicated mobile flow, full-diagram view
- 🟡 Video explainer component (ready; no video recorded yet — shows an honest pending state)
- ✅ Industry landing structure (8 industries × 5 languages, each with its own copy)
- 🟡 Free trial flow (works in demo mode; no server accounts or email verification yet)
- 🟡 Acquisition analytics (events + first-touch attribution in place; no sink connected)
- ✅ Five languages (EN, ES, DE, PL, FR) with localized URLs, hreflang, sitemap

## Phase 2 — First Value
- 🟡 Onboarding (5 steps; profile and scripts come from labelled samples, not AI)
- ⬜ AI Business Profile from website (Firecrawl + LLM)
- 🟡 Brand Kit (colors, font, caption style with live preview; not yet applied to video)
- ⬜ Niche Intelligence MVP · ⬜ AI content ideas · ⬜ AI script generation
- 🟡 Formats: Hook + Content ✅ · Question + Answer 🟡 (question card + TTS endpoint; audio not merged into video)
- ⬜ ElevenLabs voice library (admin)
- 🟡 Content Board (list view with real statuses; no kanban yet)

## Phase 3 — Video Production & Smart Recording
- ✅ Mobile + desktop Recording Studio (one responsive implementation)
- 🟡 ElevenLabs Scribe v2 Realtime integration (implemented; **not yet tested with a live key**)
- ✅ Smart Script Alignment Engine (unit-tested with simulated transcripts in 5 languages)
- ✅ Voice Follow / Constant Speed / Manual modes, switchable while recording
- ✅ Batch Recording · ✅ upload fallback · ✅ download
- ⬜ Transcription of final take · ⬜ automatic editing · ⬜ captions · ⬜ branding · ⬜ editors · ⬜ export
- ⬜ **Real-device tests (iOS Safari, Android Chrome) — required before the studio is called done**

## Phase 4 — Publishing & Intelligence
- 🟡 Upload-Post adapter (written from the official client; untested live)
- ⬜ Connections · ⬜ Publishing Engine · ⬜ Calendar · ⬜ Community Inbox · ⬜ Comment to Content · ⬜ Performance

## Phase 5 — Monetization & Scale
- ⬜ Stripe subscriptions, credit packages, top-ups · ⬜ full Admin · ⬜ AI B-roll · ⬜ Blueprint video engine (Remotion)

## Cross-cutting (must exist before the first paid AI operation runs server-side)
- 🟡 Usage Ledger: logic + tests + SQL functions ✅ · server enforcement ⬜
- ⬜ Supabase auth, RLS applied, storage · ⬜ job queue · ⬜ abuse protection beyond rate limits

## Next iteration (priority order)
1. Deploy a private test build with `ELEVENLABS_API_KEY`; test Voice Follow on a real phone in 5 languages;
   measure latency and wrong jumps; tune the aligner.
2. Supabase: auth, apply migration, move workspace + ledger server-side, resumable uploads.
3. AI Business Profile + script generation behind the server ledger.
4. Editing pipeline v1 (transcript → cuts → captions → brand → render) on a worker.
