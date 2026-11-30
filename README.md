# One-Person AI

One person. An entire team. — the platform behind `one-person.ai`. First product: **One-Person Social Media Team**.

```bash
npm install
npm run dev        # http://localhost:3000  (redirects to /en, /es, /de, /pl or /fr)
npm test           # alignment engine, usage ledger, translation parity
npm run lint && npm run typecheck && npm run build
```

No keys are needed to run it locally: a database is created in `.data/` and an admin account is generated
(`.data/admin-credentials.txt`). Copy `.env.example` to `.env.local` to add API keys.
On hosting set `DATABASE_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`.

**Start with [`docs/IMPLEMENTATION_STATUS.md`](docs/IMPLEMENTATION_STATUS.md)** — it states what is real,
what is demo, and what is missing.

| Doc | Topic |
|---|---|
| [PRODUCT](docs/PRODUCT.md) | vision, binding decisions, honesty rules |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | stack, structure, security model, decisions |
| [ROADMAP](docs/ROADMAP.md) | phases and next iteration |
| [PROVIDERS](docs/PROVIDERS.md) | ElevenLabs, Upload-Post: verified facts and open questions |
| [DESIGN_SYSTEM](docs/DESIGN_SYSTEM.md) | tokens, components, states, motion |
| [AI_USAGE](docs/AI_USAGE.md) | credits, price list, ledger protocol, trial economics |
| [BLUEPRINT_ENGINE](docs/BLUEPRINT_ENGINE.md) | data model and renderers |
| [LOCALIZATION](docs/LOCALIZATION.md) | five languages, URLs, three language settings |
| [GROWTH_ANALYTICS](docs/GROWTH_ANALYTICS.md) | funnel events and attribution |
| [RECORDING_STUDIO](docs/RECORDING_STUDIO.md) | studio flow, reliability, test status |
| [SMART_TELEPROMPTER](docs/SMART_TELEPROMPTER.md) | voice-following teleprompter |
