# Impulse Inspect

An offline-first field inspection app built with React Native, Expo, TypeScript and Supabase. V1 starts with synthetic evidence and a complete local capture → explicit mock processing → inspector review → editable PDF report workflow.

**Development implementation, not a validated engineering assessment system.** Read [verification and limitations](docs/VERIFICATION.md) before using real inspection data. No payments, 3D scanning or robotics are implemented.

The [8 December live AI validation report](docs/LIVE_AI_TEST_2026-12-08.md) records genuine paid text/photo/voice/mixed processing, review/export and unchanged-request caching on the hosted development backend. It includes expenditure, the retained earlier uncertain reservation, known failures and the pending physical iPhone acceptance checklist. Earlier setup records below describe previous paid-lock checkpoints.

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

For the pre-confirmation iPhone processing failure and exact port-8083 refresh
commands, see [iPhone AI runtime investigation](docs/IPHONE_AI_RUNTIME.md).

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

## Evidence, preparation and AI boundaries

Capture persists verified original JPEG files and a durable evidence record first, without waiting for GPS, compression, transcription or AI. A capture journal recovers interrupted attachments; native file operations are awaited and checksummed. Stable evidence URIs survive changes to the iOS sandbox path. Derivatives are generated only during explicit preparation/processing and can be retried without new evidence records. PDF export can use the original while derivatives are pending.

AI may rewrite notes, describe directly visible conditions, suggest likely asset types/categories, group observations and draft report sections, summaries and follow-ups. Original notes and evidence references remain separate. Every AI description remains an unverified draft until the inspector explicitly reviews and approves an editable finding. Measurements and restricted engineering/liability conclusions are guarded; schema/prompt validation cannot establish visual truth, so human verification remains necessary.

Paid processing requires an authenticated estimate plus a separate confirmation for the quoted inspection/settings version. Existing reservations, lifetime/per-inspection budgets, media/output allowances, persisted cache and uncertain-job reconciliation remain in force. Saving, recovery, preparation, synchronisation and export never automatically call a paid provider.

See [Windows hosted setup and iPhone live-test guide](docs/WINDOWS_LIVE_SETUP.md) and [capture reliability details](docs/CAPTURE_RELIABILITY.md).

The [cloud development handover](docs/CLOUD_DEVELOPMENT_HANDOVER.md) records the migrated Sydney Supabase project and healthy Vercel Hobby development API. Live health/database readiness, unauthenticated rejection and transactional database isolation/budget checks pass. Desktop sign-in, authenticated synthetic inspection upload and the hosted administrator dashboard were verified. Local public configuration is ready on Expo port 8082, and paid processing stays locked off. Physical iPhone/desktop evidence transfer remains to be verified.

For iPhone/desktop configuration, preserved mock history and explicit snapshot import, follow [device synchronisation](docs/DEVICE_SYNC.md). Import checks original photo/audio checksums, retains the old workspace, avoids repeated copies and uploads only on explicit synchronisation. Paid AI stays disabled during verification.

## Continuous mobile capture

The workspace now has docked capture actions and a separate observation editor. See [mobile capture changes and device checklist](docs/MOBILE_CAPTURE.md).
