# Localization

Languages: **en** (default), **es**, **de**, **pl**, **fr**. Adding a language = one entry in
`src/i18n/routing.ts` + one messages file + one samples file.

## Public site
- Every language has its own URL: `/en`, `/es`, `/de`, `/pl`, `/fr` (+ `/…/social-media-team`,
  `/…/social-media-team/blueprint`, `/…/social-media-team/<industry>`, `/…/pricing`, …).
- The bare domain `/` suggests a language from `Accept-Language`. A visitor on an explicit locale URL is
  never redirected (verified: `/de/pricing` stays for PL/FR/JA browsers).
- SEO: per-page `canonical`, `hreflang` for all five + `x-default`, localized title/description and Open
  Graph (`src/lib/seo.ts`), multilingual `sitemap.xml` with alternates, `robots.txt`.
- Language switcher keeps the current page and query string, so UTM parameters survive (verified).
  First-touch attribution is also stored once, independent of later navigation.

## Three independent settings in the app
| Setting | Meaning | Where |
|---|---|---|
| Interface language | language of the UI | URL locale / switcher |
| Content language | language of scripts, captions, videos | Business Profile |
| Target market | country where the user wins customers | Business Profile |

Language never implies country. Verified in the browser: Polish interface + German content + market
Germany produces a German profile and German scripts inside a Polish UI.

## Technical rules
- No hardcoded UI text in components; everything goes through next-intl (`messages/*.json`, ICU).
- Plurals use the categories each language needs (Polish: one/few/many/other).
- Numbers, currency and dates are formatted with `Intl` for the interface locale.
- Offer values (`{credits}`, `{days}`) are parameters, so the trial offer can change without retranslating.
- `tests/i18n.test.ts` fails the build when a locale is missing a key, has a different array length,
  contains invalid ICU, or drops a placeholder.
- Sample content is loaded by **content language** from `src/content/samples/<lang>.json`.

## Two kinds of text
1. **Interface translations** — technical strings, owned by the codebase.
2. **Marketing content** — headlines, blueprint copy, FAQ, industry pages, explainer video. Today these
   also live in `messages/*.json`; the schema (`blueprint_localizations`, `marketing_creatives`) prepares
   moving them to admin-editable storage.

## Translation quality — status
ES, DE, PL and FR were produced by AI localization from the English source (marketing adaptation, not
literal translation) and checked automatically for structure and placeholders. **They have not been
reviewed by native-speaking marketers.** Open choices flagged by the translators:
- ES: neutral Spanish leaning to Spain ("coste", "vídeo" without accent → "video"); "Blueprint" → "plano".
- DE: UI uses "du"; scripts for lawyers, therapists, consultants and real estate use "Sie". Real-estate
  sample uses Germany-specific terms (Bebauungsplan, Instandhaltungsrücklage).
- PL: "Blueprint" → "Schemat", "hook" kept, some first-person hooks rephrased to avoid gendered forms.
- FR: "vous" address; "Blueprint" → "schéma"; France-specific terms in real-estate samples.

## AI localization (when generation is connected)
Prompts receive content language, target market and industry separately. Content is generated for the
market, not translated from English. Legal, tax and medical statements are never carried from one
country to another; regulated industries get stricter prompts and mandatory human review.

## Voice Follow
The speech recognition session uses the script's language (`language_code`). Text normalization handles
diacritics, ł/ß, apostrophes and hyphens; inflected forms match through a shared-prefix rule. See
SMART_TELEPROMPTER.md.

## Not localized yet
Emails and notifications (none are sent yet), legal pages (placeholder drafts), explainer video.
