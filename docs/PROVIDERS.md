# Providers

**Important limitation of this iteration:** the build environment could not reach `elevenlabs.io` or
`docs.upload-post.com` (network policy). Facts below marked **[SDK]** were verified by reading the
official npm packages (`@elevenlabs/client` 1.38.0, `@elevenlabs/types`, `@elevenlabs/elevenlabs-js`,
`upload-post` 2.29.0). Items marked **[UNVERIFIED]** come from memory or are open questions and must be
checked against the live documentation, pricing pages and terms before launch.

## ElevenLabs — Scribe v2 Realtime (speech-to-text for the teleprompter)
- Model id `scribe_v2_realtime`. **[SDK]**
- WebSocket `wss://api.elevenlabs.io/v1/speech-to-text/realtime`. **[SDK]**
- Query parameters: `model_id`, `token`, `commit_strategy` (`manual` | `vad`), `audio_format`
  (`pcm_8000` … `pcm_48000`, `ulaw_8000`), `vad_silence_threshold_secs` (0.3–3.0), `vad_threshold`
  (0.1–0.9), `min_speech_duration_ms`, `min_silence_duration_ms`, `language_code` (ISO-639-1/3),
  `include_timestamps`, `include_language_detection`, `keyterms` (≤50), `no_verbatim`,
  `filter_background_audio`, `enable_logging`. **[SDK]**
- Client → server: `{ message_type: "input_audio_chunk", audio_base_64, commit, sample_rate, previous_text? }`. **[SDK]**
- Server → client: `session_started`, `partial_transcript {text}`, `committed_transcript {text}`,
  `committed_transcript_with_timestamps {text, language_code?, words[{text,start,end,type,logprob}]}`,
  plus error events (`auth_error`, `quota_exceeded`, `rate_limited`, `session_time_limit_exceeded`,
  `insufficient_audio_activity`, …). **[SDK]**
- Browser auth: server calls `POST https://api.elevenlabs.io/v1/single-use-token/realtime_scribe` with
  `xi-api-key`; response `{ token }`, "expires after 15 minutes, consumed on use". **[SDK]**
- `enable_logging=false` (zero retention) is enterprise-only. **[SDK]**
- Price per audio hour, concurrency limits, maximum session length, language quality for PL/DE. **[UNVERIFIED]**
  The ledger uses a placeholder estimate of $0.007/min.

## ElevenLabs — Text-to-Speech (AI interviewer)
- `/api/tts` calls `POST /v1/text-to-speech/{voice_id}` with `{ text, model_id }`. **[UNVERIFIED]** request
  shape, model id default (`eleven_multilingual_v2`), pricing, commercial voice licensing.
- Voice library with licensing metadata is modelled (`voice_library`), admin UI not built.

## Upload-Post (social)
- Base URL `https://api.upload-post.com/api`, header `Authorization: Apikey <key>`. **[SDK]**
- Multi-tenant: one **profile** per end user. `POST /uploadposts/users {username}` (409 if exists,
  403 `PROFILE_LIMIT_REACHED` at plan limit), `DELETE /uploadposts/users`, `GET /uploadposts/users`. **[SDK]**
- Connect flow (white-label): `POST /uploadposts/users/generate-jwt` with `username`, `redirect_url`,
  `logo_image`, `platforms[]`, `connect_title`, `connect_description`, `language`
  (`en|es|de|fr|pt|pl|tr` — all five of our languages), `ui_labels`, `connect_theme`. **[SDK]**
- Upload: `POST /upload` (multipart; `user`, `platform[]`, `title`, `video`, `scheduled_date`, `timezone`,
  `async_upload`, per-platform fields), header `Idempotency-Key`. Status: `GET /uploadposts/status`
  (`request_id` or `job_id`). Schedule: `GET/DELETE/PATCH /uploadposts/schedule[/{job_id}]`. **[SDK]**
- Comments: `GET /uploadposts/comments`, `POST /uploadposts/comments/create` (comment or reply),
  `DELETE /uploadposts/comments/delete`; README says Instagram, Facebook, YouTube, LinkedIn, TikTok. **[SDK]**
- Analytics: `/analytics/{profile}`, `/uploadposts/post-analytics[...]`, `/uploadposts/best-times`. **[SDK]**
- Webhooks: events incl. `upload_completed`, `comment_received`; signed with `X-Upload-Post-Signature`
  (secret via `POST /uploadposts/users/webhook-secret`); at-least-once, retried up to 6 times over
  ~8.5 h; dedupe on `X-Upload-Post-Delivery`; deliveries logged 7 days. **[SDK]**
- Platforms in the client: TikTok, Instagram, YouTube, LinkedIn, Facebook, X, Threads, Pinterest,
  Reddit, Bluesky and more. **[SDK]**
- **[UNVERIFIED] — must be answered before Phase 4:** exact response shapes used by our adapter
  (marked in code), signature algorithm, rate limits, file size limits, pricing and profile limits at
  100 / 1,000 / 10,000 users, terms for reselling inside a SaaS, data retention, per-platform account
  type restrictions (e.g. Instagram business accounts), platform audit requirements for TikTok.

## Not selected yet (to evaluate when their phase starts)
LLM for scripts/research (Anthropic / OpenAI / Gemini), web research (Firecrawl, search APIs, YouTube
Data API — check derived-metrics and storage rules before building outlier detection), image/video
generation for B-roll, Stripe, PostHog. No scraping that bypasses platform rules.
