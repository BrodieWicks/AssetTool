# Impulse Inspect

An offline-first field inspection app built with React Native, Expo, TypeScript and Supabase. V1 starts with synthetic evidence and a complete local capture → explicit mock processing → inspector review → editable PDF report workflow.

**Development implementation, not a validated engineering assessment system.** Read [verification and limitations](docs/VERIFICATION.md) before using real inspection data. No payments, 3D scanning or robotics are implemented.

![Inspection workspace](docs/screenshots/workspace.png)

## Run the synthetic workflow

Requirements: Node.js 24.3 or later and npm. Use the version pinned in `package-lock.json`.

```sh
npm ci
npm start
```

Open with a compatible Expo Go/development build on Android or iOS. On Windows, iOS builds require EAS or a Mac. For a browser preview:

```sh
npm run web
```

No account, API key or backend is needed for the local workflow. The default is mock mode. Click **Try a synthetic inspection**, finish it, generate a mock draft, enter/approve inspector findings and export the PDF. Synthetic evidence is a labelled stub, not an actual photo. Mock mode never analyses images or recognises speech and has **$0 API expenditure**.

Native devices persist inspections and the upload queue in SQLite. The browser preview uses IndexedDB. Captured originals and smaller AI copies remain separate. Browser capture needs HTTPS or localhost and camera permission; browser PDF export uses Print / Save as PDF. Native PDF export uses Expo Print and Sharing.

The optional local backend provides the administrator dashboard:

```sh
npm run server
```

It binds to `127.0.0.1:8787`, uses durable development SQLite accounting, and only supports mock administration. The app's offline mock processing does not need it and does not create backend usage entries. For another web port, set the backend's `ALLOWED_ORIGIN` accordingly. Full [Supabase / OpenAI setup](docs/SETUP.md) is separate.

## Validate

```sh
npm run check
npx playwright install chromium
npm run test:e2e
npm run export:web
```

Tests use synthetic data, fake providers, real SQLite, and embedded PostgreSQL through PGlite. Browser tests start their own app/backend on ports 8093/8789, exercise desktop and mobile layouts, and use a fake camera/GPS. They make no paid AI calls. A development SQLite warning on Node 24 is expected.

## Implementation map

- `App.tsx`, `src/`: capture, local persistence, immutable evidence, queue, review, reporting, administration.
- `server/`: authenticated HTTP service, provider adapters, strict structured output validation, reservations, cached results and accounting.
- `supabase/migrations/`: tenancy, RLS, revision-safe sync, private storage, AI jobs, budgets and future spatial references.
- `scripts/`: organisation provisioning and controlled reconciliation.
- `tests/`: API errors, interrupted upload recovery, duplicate requests, invalid results, allowance enforcement, security and browser flows.
- [Architecture and processing contract](docs/ARCHITECTURE.md)
- [Setup and operations](docs/SETUP.md)
- [Verification and untested functionality](docs/VERIFICATION.md)

## Evidence and AI boundaries

All processing is requested explicitly. Finishing, saving, synchronising, editing and exporting do not make AI calls. Audio is transcribed only during requested processing. Regenerating one observation keeps unchanged audio cached and leaves other observation results alone.

The initial AI contract intentionally limits generation: AI can suggest a category and assess photograph usability, but factual finding text must exactly match the inspector's original text. Free-form AI defect descriptions, engineering measurements, condition ratings and compliance decisions are excluded. Summaries use a deterministic report scaffold. Audio transcripts are labelled unverified and need manual inspector review. Inspectors can author, edit, approve or reject findings independently of AI.

Templates include general, industrial asset, residential property and construction defect inspections. Organisation administrators can configure organisation-specific templates in `inspection_templates`; report brand/title are snapshotted into each inspection and can be edited without AI. Custom report layout engines are a future extension.

## Continuous mobile capture

The workspace now has docked capture actions and a separate observation editor. See [mobile capture changes and device checklist](docs/MOBILE_CAPTURE.md).
