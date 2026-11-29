# Verification and limitations

Implementation verified on 29 November 2026 using synthetic data, Node.js 24 on Windows, Expo SDK 58, Chromium, SQLite and embedded PostgreSQL. No paid AI request was sent and no cloud deployment was performed.

Current local results: **36 automated tests and 14 desktop/mobile browser tests pass** (see MOBILE_CAPTURE.md for the capture revision). Expo successfully exported production web bundles and Android/iOS Hermes bundles. Bundle compilation is not a native installation or hardware test. `npx expo install --check` reports compatible dependencies and `npm audit` reports zero advisories for the locked dependency tree.

[GitHub Actions validation](https://github.com/BrodieWicks/AssetTool/actions/runs/46238786781) also passed on implementation commit `e69485b`: clean install, TypeScript, all automated tests, desktop/mobile browser tests and production web export on Ubuntu/Node 24.

## Verified

| Boundary                        | Evidence                                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| TypeScript                      | `npm run typecheck`                                                                                                                                                      |
| Persistent accounting           | SQLite tests cover cached results after reopening the database, concurrency and advance reservations                                                                     |
| API failures                    | Synthetic provider tests cover HTTP 401/429/500, incomplete output, unreadable/invalid results and uncertain dispatch                                                    |
| Duplicate requests              | Concurrent requests dispatch once; repeated successful requests use persisted results; interrupted outcomes retain reservations                                          |
| Structured output safety        | Extra fields, altered inspector text, missing/foreign photo IDs and unsupported values are rejected                                                                      |
| Limits                          | Organisation/inspection spend, operation count and photo limits reject before dispatch                                                                                   |
| Interrupted uploads             | Persistent queue retains errors, revision and evidence; retry uses deterministic paths and clears only unchanged local versions                                          |
| Multi-device conflicts          | Revision conflicts preserve local documents; edits made during upload remain queued                                                                                      |
| Database migration              | Unmodified numbered SQL migrations and seed apply in PGlite PostgreSQL with Supabase auth/storage scaffolding                                                            |
| Tenant/security policies        | PostgreSQL checks tenant read isolation, denied foreign writes, private storage scope, immutable storage objects, viewer restrictions and service-only billing functions |
| Reconciliation                  | PostgreSQL checks audited uncertain-job reconciliation retains known usage                                                                                               |
| Image preparation               | Synthetic real JPEG is resized to at most 1280 px, metadata stripped, original bytes unchanged                                                                           |
| Desktop/mobile browser          | Playwright tests synthetic capture → requested mock draft → manual edits → explicit approval → report export popup and persistence                                       |
| Offline capture                 | Loaded browser app edits without network; records restore after reconnect/reload; labels persist between observations                                                    |
| Browser camera/GPS              | Fake camera captures a retained original/derivative and stores supplied reported accuracy in desktop/mobile browser profiles                                             |
| Admin frontend → API → database | Playwright reads and saves limits through authenticated loopback mock administration                                                                                     |
| Web production bundle           | `npm run export:web`                                                                                                                                                     |

Run `npm run check` and `npm run test:e2e` for authoritative current results. The browser flow asserts no OpenAI or `/process` calls in offline mock mode. The mock administrative token is accepted only by the loopback development server; production validates Supabase sessions and membership.

## Untested external functionality

- Actual Android/iOS installation/build, camera, microphone, device SQLite, OS secure token persistence, permission denial and app lifecycle interruptions on physical hardware. Mobile browser emulation is not a native device test.
- Real Supabase Auth/session expiry, deployed RLS/storage integration, resumable networking against hosted storage, large historical sync and organisation provisioning against a hosted project. SQL policies are exercised in embedded PostgreSQL with emulated Supabase schemas, not a complete Supabase installation.
- Actual OpenAI vision, transcription, model capability compatibility, billed token quantities, provider data retention and invoice-level accuracy. Adapter requests are tested with fake HTTP responses. Models/prices require explicit operator configuration and a capped live validation run.
- Physical microphone recording and decoding of real M4A/WebM files. The audio capture path, server duration parsing and provider contract are implemented, but need device/media integration testing.
- Native PDF creation/sharing/printing and long-report page breaks. Browser tests verify generated report HTML, escaping, provenance labels, original evidence references and export popup; they do not verify a physical print or device PDF pagination.
- Hosted backend deployment, HTTPS, production backups, disaster recovery, performance/load tests and independent security review. Remote CI has passed as linked above; it uses synthetic data and no cloud credentials.

## Deliberate V1 limits

- AI is conservative: it categorises inspector text and assesses image usability. It does not write free-form defect findings. Report summaries are deterministic scaffolds and editable by inspectors. This keeps invented measurements, condition grades and compliance findings outside the AI output contract.
- Templates support organisation-specific names/branding/report titles with a fixed category vocabulary. A custom-field designer and arbitrary report layout editor are future work.
- Voice notes are attached to observations and transcribed only on explicit processing. Automatic metadata filling from voice is not implemented; OS keyboard dictation can be used where available.
- The upload queue is persistent and explicitly drained by the user. Upload retries are whole-file retries with checksum checks, not TUS byte-range resumptions. No automatic background upload scheduler runs. Cloud conflicts need manual resolution; there is no merge UI yet.
- Native session storage is OS-secured; inspection SQLite/media are app-private with no additional application encryption. There is no signed inspector identity, tamper-evident audit of manual report revisions, evidence deletion UI, remote wipe, or collaborative review.
- Unknown provider outcomes block further inspection processing pending billing reconciliation. Exactly-once external charging cannot be proved after a lost response; the implementation avoids automatic redispatch.
- Spend estimates are lifetime USD amounts and exclude tax, cloud database/storage, bandwidth and hosting costs. Audio estimates use operator-configured per-minute pricing. New models require checking conservative token bounds.
- Future spatial tables are schema preparation only. No payments, 3D scanning, point-cloud processing, external sensor ingestion or autonomous robotics are implemented.

## Mobile capture revision

The previous core workflow has been tested on a physical iPhone by the user. New dock, keyboard, haptic, recording-interruption and safe-area behaviours require the additional [device checklist](MOBILE_CAPTURE.md). The original CI link above applies to the initial implementation.
