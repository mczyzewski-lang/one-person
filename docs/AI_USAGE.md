# AI Usage, Credits and Cost Control

## Three separate things
1. **Product credits** — what the user sees and spends. Marketed as "$100 in AI credits" for the trial
   (100 credits, 1 credit shown as $1 of value).
2. **Commercial value of credits** — set by plans and packages (admin, Stripe). Not decided yet.
3. **Real provider cost** — API, rendering, storage, social integration, infrastructure.

Users never see tokens or provider prices. They see how many credits a feature costs, before it runs.

## Price list (`src/lib/credits/pricing.ts`, table `operation_prices`)
| Operation | Unit | Credits / unit | Estimated provider cost / unit |
|---|---|---|---|
| `realtime_stt` (Scribe v2 Realtime) | minute | 0.15 | $0.007 |
| `tts_question` | request | 0.2 | $0.01 |
| `script_generation` | script | 0.5 | $0.02 |
| `research` | request | 3 | $0.12 |

**All provider costs are placeholders.** They were not confirmed against current price lists (the
provider sites were unreachable from the build environment) and must be replaced with real numbers,
then validated against invoices. Editing, rendering, image and video generation are not priced yet.

## Trial economics (hypothesis to test)
- Offer: 14 days, 100 credits, no card. Ceiling of real cost per trial user: $5 (`max_actual_cost_usd`;
  working hypothesis $3–5).
- With the placeholder prices, spending all 100 credits on one operation costs about: $4.7 (voice-follow
  recording, 667 min), $4 (200 scripts), $4 (33 research runs). So the credit grant and the cost ceiling
  are consistent *if* the placeholders hold. The SQL `reserve_credits` function additionally enforces
  the real-cost ceiling per account, independent of credits.
- The trial must be able to deliver the advertised value: a business profile, ideas, several scripts
  and several recorded and edited videos. Editing cost is the unknown that decides this — measure it
  before fixing the offer publicly.

## Usage Ledger protocol
`reserve` → run the operation → `settle` (actual units) or `release` (failure).
- Reservation checks: trial not expired, cost ceiling not reached, `granted − used − reserved ≥ cost`.
- Settlement charges actual usage and **never more than was reserved**.
- Every entry carries an idempotency key (`unique (workspace_id, idempotency_key)`); retries return the
  existing entry. Parallel operations are serialized by a row lock on `credit_accounts`.
- Each entry stores user, workspace, project, operation, provider, model, units, estimated and actual
  provider cost, credits, status, timestamps.

Implemented in two places with the same rules: `src/lib/credits/ledger.ts` (pure logic, 7 unit tests:
grant once, reserve/settle, cap at reservation, idempotent retries, parallel overspend, release,
expired trial) and `supabase/migrations/0001_init.sql` (`reserve_credits`, `settle_credits`).

**Current enforcement:** the demo workspace applies the ledger in the browser (a recording with
ElevenLabs voice follow reserves credits at start and settles by actual minutes at stop). That is a UX
demonstration, not a security control. Server-side enforcement starts when Supabase is connected, and
must be in place before any public deployment with provider keys.

## Realtime STT cost control
- A session is opened only when recording starts in Voice Follow mode and closed when recording stops,
  the mode changes, or the take is abandoned. Nothing is connected while browsing scripts.
- Paused recording: audio is not sent.
- Token endpoint: same-origin + per-IP hourly limit + global daily cap (interim).
- To do: idle timeout on long silence, hard maximum session length, per-user daily minutes.

## Abuse protection (planned, proportional)
Email verification, rate limits, one trial per verified email and soft device signals, per-user /
global / per-provider daily budgets, a single concurrent costly job per trial workspace, anomaly alerts.
No invasive fingerprinting.

## Trial expiry
No charge, no automatic conversion. New costly operations are refused (`trial_expired`); projects stay
available for the retention period; the user is shown what they created and can choose a plan.
