# One-Person AI — Product

**Promise:** One person. An entire team. · **Principle:** Delivering powerful capabilities through simplicity.

One-Person AI is an umbrella brand for AI-powered one-person teams. The customer is one person running a
business (real estate agent, freelancer, lawyer, therapist, coach, consultant, local business owner, solo
founder) who has expertise but no time or team for marketing. They should feel they *hired a team*, not
bought a tool. In marketing we show the powerful system; in the product we show **Choose. Record. Approve.**

## Products
| Product | Status |
|---|---|
| One-Person Social Media Team | In development — the only product being built |
| One-Person Marketing / Video Editing / Sales Team | Coming soon (waitlist only) |

Shared across products: account, workspace, Business Profile, Brand Kit, subscription, AI credits,
integrations, asset library, admin, AI infrastructure, notifications, localization.

## Binding decisions (do not reopen without a real blocker)
1. **Interactive Blueprint** is the centre of the landing page and of marketing video. One data model
   renders the web map, the mobile flow and (later) graphics, PDF and 9:16 / 16:9 video.
2. **Free trial:** 14 days, $100 in AI credits, no credit card. Product credits ≠ provider cost.
3. **Social integration:** Upload-Post first, behind a `SocialProvider` abstraction.
4. **Global-first:** EN (default), ES, DE, PL, FR from the first public release.
5. **Voice-Adaptive Smart Teleprompter** on mobile and desktop, using ElevenLabs Scribe v2 Realtime
   (`scribe_v2_realtime`). The script follows the voice.

## The growth loop
Research → Ideas → Scripts → Smart Recording → AI Editing → Publishing → Comments & Performance → Research.

## Customer journey
Short/Reel/TikTok → link in bio → homepage → Social Media Team → Interactive Blueprint → video explainer →
free trial → onboarding → first value → paid subscription. UTM and creative id are kept along the way.

## Activation milestones (Time to First Value)
First script → first recording → first edited video → first published video. Home always answers
"What should I do next?" with one primary action.

## Honesty rules (product-level)
- No invented testimonials, partners, statistics or social proof.
- Numeric promises ("30 videos in one hour") only after real product results confirm them.
- Anything that is a mock is labelled (Demo mode / Sample content / Concept preview). No fake progress bars.
- AI scores and comment labels are hypotheses, never guarantees or diagnoses.
- Regulated professions: drafts for the professional's review; content is created per market, never
  copied between countries.

## Decisions made during implementation
See ARCHITECTURE.md ("Decisions") and IMPLEMENTATION_STATUS.md.
