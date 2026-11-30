# Growth Analytics

Code: `src/lib/analytics/events.ts`. `track(event, props)` attaches first-touch attribution and the
interface locale to every event and forwards it to the configured sink. **No sink is connected yet**
(PostHog planned), so events are currently a no-op in production and logged to the console in development.

## Attribution
Captured once per browser on first page view and stored in `localStorage` (`op.attribution`):
`utm_source, utm_medium, utm_campaign, utm_content, utm_term, creative_id (?cid=), landing_path,
landing_locale, referrer host, first_seen_at`. It is copied into the workspace at signup
(`workspaces.acquisition` in the schema), so every later activation event can be tied to the creative.

Link format for marketing: `https://one-person.ai/<locale>/social-media-team?utm_source=tiktok&utm_medium=organic&utm_campaign=<name>&cid=<creative id>`.

## Funnel events
| Event | Fired | Status |
|---|---|---|
| Landing Page Viewed | home, industry pages | ✅ |
| Product Selected | Social Media Team landing | ✅ |
| Blueprint Opened / Module Expanded / Completed | blueprint | ✅ |
| Video Explainer Started / Completed | explainer player | ✅ (no video yet) |
| Waitlist Joined | coming-soon products | ✅ (demo storage) |
| Trial Started | signup | ✅ (demo) |
| Email Verified | — | ⬜ needs auth |
| Business Profile Completed, Brand Kit Created | onboarding | ✅ |
| Social Account Connected | — | ⬜ |
| First Research Completed, First Idea Approved | — | ⬜ |
| First Script Generated | onboarding (sample scripts, flagged `source: "sample"`) | 🟡 |
| Recording Studio Opened, Voice Follow Started `{provider, language}`, First Video Recorded | studio | ✅ |
| First Video Edited / Approved / Published, Trial Converted To Paid | — | ⬜ |

## Dimensions for comparison
Channel (utm_source/medium), campaign, creative id, language, country (only where privacy rules allow),
industry, product, signup cohort. Goal: find which videos produce *activated and paying* users, not just
signups — activation events are therefore keyed to the stored creative id.

## Limits to keep in mind
- Organic social traffic often arrives without UTM (link in bio opened in an in-app browser, copied
  links). Use one bio link per language/channel with fixed UTM, and `cid` per pinned video where possible.
- In-app browsers have separate storage from the system browser: when the user is asked to open the
  studio in Safari/Chrome, first-touch data does not follow unless the link carries the parameters.
- Do not claim a video "generated sales" without data that supports that attribution.

## Privacy
Attribution is first-party and contains no personal data. A consent mechanism is required before
connecting any analytics sink in the EU.
