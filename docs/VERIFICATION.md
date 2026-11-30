# Verification and limitations

Implementation verified on 30 November 2026 using synthetic data, Node.js 24 on Windows, Expo SDK 58, Chromium, SQLite and embedded PostgreSQL. Hosted Supabase and the Vercel development API are configured. Live health and database readiness return HTTP 200; absent, invalid and local-demo processing sessions return 401. No paid AI request was sent. The first app Auth user is confirmed and assigned administrator membership; successful app sign-in and its workflow remain pending.

Current results: **57 automated tests and 16 desktop/mobile browser tests pass**, including the emitted Node server smoke check and web export in [Linux CI](https://github.com/BrodieWicks/AssetTool/actions/runs/46317538489). Capture reliability is described in CAPTURE_RELIABILITY.md. Android/iOS Hermes exports, dependency compatibility and zero audit advisories were verified previously. Bundle compilation is not a native installation or hardware test.

The [cloud development handover](CLOUD_DEVELOPMENT_HANDOVER.md) records all four hosted migrations, four templates, nine RLS-enabled app tables, private evidence storage and the verified backend-to-database connection. The backend Secret is saved as Preview only and was never read back. The owner approved removing the extra Vercel login from this development API; Supabase JWT/organisation checks remain enforced. Public-only local Expo configuration is ready and its sign-in screen renders on port 8082. The hosted verifier and signed-in flows still await successful app sign-in; Hobby remains enabled for the personal prototype.

Hosted PostgreSQL checks also passed using transaction-local role/claim simulation: administrator/foreign-tenant permissions, optimistic revisions, duplicate creates, viewer restrictions, service-only accounting, duplicate/result caching, both spending limits and operation allowances. All test writes were rolled back; administrator membership remains intact and no AI jobs were retained. This verifies the deployed database logic, not a real JWT or Storage HTTP request.

[GitHub Actions validation](https://github.com/BrodieWicks/AssetTool/actions/runs/46238786781) also passed on implementation commit `e69485b`: clean install, TypeScript, all automated tests, desktop/mobile browser tests and production web export on Ubuntu/Node 24.

## Verified

The [iPhone AI runtime revision](IPHONE_AI_RUNTIME.md) passes **76 automated
tests**, TypeScript, emitted server checks, 28 desktop/mobile browser tests
(16 capture/report and 12 authenticated flows), and web/iOS/Android exports
(including native Hermes bytecode). Native Blob
duplicate-upload verification, cancellation/deadline compatibility, redacted
diagnostics and explicit cost confirmation have regression coverage. A refreshed
physical iPhone test remains required; no paid provider request was sent.

The [live AI configuration revision](LIVE_AI_READINESS.md) passes **67 automated tests and 24 browser tests**, including secret-presence-only readiness, no provider calls during readiness/estimates and first-paid-test rejection before any accounting reservation. Hosted budget overrun checks pass with all temporary changes rolled back. Real OpenAI API key validity and model responses remain untested because the owner has not approved the first paid inspection test.

The [device synchronisation/import revision](DEVICE_SYNC.md) passes **65 automated tests, 16 capture/report browser tests and eight authenticated-flow browser tests**, plus TypeScript, emitted server checks and web export. Two browser contexts exercise explicit import, photo/audio transfer and edits in both directions using intercepted synthetic Auth/Storage/database services. Original mock records remain unchanged and repeated imports are skipped. Native read-only diagnostics and exact-origin CORS are tested. Desktop sign-in, hosted synthetic upload and authenticated backend administration pass; physical iPhone/hosted media round trips remain pending.

| Boundary                        | Evidence                                                                                                                                                                                                              |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                      | `npm run typecheck`                                                                                                                                                                                                   |
| Capture journal and SDK files   | Real SQLite reopen/recovery tests plus asynchronous native filesystem-contract mocks verify missing/empty sources, awaited copies/writes, interrupted staging cleanup, deferred compression and idempotent attachment |
| Paid estimates                  | API tests verify no dispatch/reservation during estimates, explicit confirmation, stale-quote rejection, cached zero-cost estimates and spending limits                                                               |
| Persistent accounting           | SQLite tests cover cached results after reopening the database, concurrency and advance reservations                                                                                                                  |
| API failures                    | Synthetic provider tests cover HTTP 401/429/500, incomplete output, unreadable/invalid results and uncertain dispatch                                                                                                 |
| Duplicate requests              | Concurrent requests dispatch once; repeated successful requests use persisted results; interrupted outcomes retain reservations                                                                                       |
| Structured output safety        | Extra fields, altered inspector text, missing/foreign photo IDs and unsupported values are rejected                                                                                                                   |
| Limits                          | Organisation/inspection spend, operation count and photo limits reject before dispatch                                                                                                                                |
| Interrupted uploads             | Persistent queue retains errors, revision and evidence; retry uses deterministic paths and clears only unchanged local versions                                                                                       |
| Multi-device conflicts          | Revision conflicts preserve local documents; edits made during upload remain queued                                                                                                                                   |
| Database migration              | Unmodified numbered SQL migrations and seed apply in PGlite PostgreSQL with Supabase auth/storage scaffolding                                                                                                         |
| Tenant/security policies        | PostgreSQL checks tenant read isolation, denied foreign writes, private storage scope, immutable storage objects, viewer restrictions and service-only billing functions                                              |
| Reconciliation                  | PostgreSQL checks audited uncertain-job reconciliation retains known usage                                                                                                                                            |
| Image preparation               | Synthetic real JPEG is resized to at most 1280 px, metadata stripped, original bytes unchanged                                                                                                                        |
| Desktop/mobile browser          | Playwright tests synthetic capture → requested mock draft → manual edits → explicit approval → report export popup and persistence                                                                                    |
| Offline capture                 | Loaded browser app edits without network; records restore after reconnect/reload; labels persist between observations                                                                                                 |
| Browser camera/GPS              | Fake camera captures a retained original; explicit preparation creates derivatives and stores supplied reported accuracy in desktop/mobile browser profiles                                                           |
| Admin frontend → API → database | Playwright reads and saves limits through authenticated loopback mock administration                                                                                                                                  |
| Web production bundle           | `npm run export:web`                                                                                                                                                                                                  |

Run `npm run check` and `npm run test:e2e` for authoritative current results. The browser flow asserts no OpenAI or `/process` calls in offline mock mode. The mock administrative token is accepted only by the loopback development server; production validates Supabase sessions and membership.

## Untested external functionality

The web password-recovery revision adds six isolated desktop/mobile tests through `npm run test:auth`, covering valid/rejected/expired recovery sessions, confirmation mismatch, password-only updates, fragment cleanup, memory-only sessions and explicit recovery-email redirects. The served live frontend was checked for the correct development project URL and public key; its Auth endpoint returns 200. Supabase Site URL and exact callback now use localhost:8082. Actual password entry and fresh password sign-in remain owner actions; see [password recovery](PASSWORD_RECOVERY.md).

- Actual Android/iOS installation/build, camera, microphone, device SQLite, OS secure token persistence, permission denial and app lifecycle interruptions on physical hardware. Mobile browser emulation is not a native device test.
- Real Supabase sign-in/session expiry, JWT-backed RLS/storage integration, resumable networking against hosted storage and large historical sync. Hosted migrations, grants, RLS flags, private bucket configuration, development organisation/settings and confirmed Auth user/admin membership were verified. Transactional database role/claim tests passed; authenticated app flows remain pending.
- Actual OpenAI vision, transcription, model capability compatibility, billed token quantities, provider data retention and invoice-level accuracy. Adapter requests are tested with fake HTTP responses. Models/prices require explicit operator configuration and a capped live validation run.
- Physical microphone recording and decoding of real M4A/WebM files. The audio capture path, server duration parsing and provider contract are implemented, but need device/media integration testing.
- Native PDF creation/sharing/printing and long-report page breaks. Browser tests verify generated report HTML, escaping, provenance labels, original evidence references and export popup; they do not verify a physical print or device PDF pagination.
- Successful signed-in hosted workflows, production backups, disaster recovery, performance/load tests and independent security review. Live health/readiness and unauthenticated/invalid-session rejection are verified, including a bounded read using the deployed private credential. Remote CI uses synthetic data and no cloud credentials.

## Deliberate V1 limits

- AI can produce professional rewrites, evidence-linked visible-condition descriptions, asset/category suggestions, groups, sections, executive summaries and follow-ups. All remain unverified drafts. Schema/reference/measurement/restricted-conclusion checks reduce fabrication risk; human review is necessary. Original notes and transcripts remain separate.
- Templates support organisation-specific names/branding/report titles with a fixed category vocabulary. A custom-field designer and arbitrary report layout editor are future work.
- Voice notes are attached to observations and transcribed only on explicit processing. Automatic metadata filling from voice is not implemented; OS keyboard dictation can be used where available.
- The upload queue is persistent and explicitly drained by the user. Upload retries are whole-file retries with checksum checks, not TUS byte-range resumptions. No automatic background upload scheduler runs. Cloud conflicts need manual resolution; there is no merge UI yet.
- Native session storage is OS-secured; inspection SQLite/media are app-private with no additional application encryption. There is no signed inspector identity, tamper-evident audit of manual report revisions, evidence deletion UI, remote wipe, or collaborative review.
- Unknown provider outcomes block further inspection processing pending billing reconciliation. Exactly-once external charging cannot be proved after a lost response; the implementation avoids automatic redispatch.
- Spend estimates are lifetime USD amounts and exclude tax, cloud database/storage, bandwidth and hosting costs. Audio estimates use operator-configured per-minute pricing. New models require checking conservative token bounds.
- Future spatial tables are schema preparation only. No payments, 3D scanning, point-cloud processing, external sensor ingestion or autonomous robotics are implemented.

## Mobile capture revision

The previous core workflow has been tested on a physical iPhone by the user. New dock, keyboard, haptic, recording-interruption and safe-area behaviours require the additional [device checklist](MOBILE_CAPTURE.md). The original CI link above applies to the initial implementation.

## Capture reliability revision

The iOS failure was traced to unawaited SDK 58 copy/write promises. Atomic staged writes, file validation, stable URI resolution, a SQLite/IndexedDB capture journal and explicit derivative preparation are implemented. Native SDK operations are tested through asynchronous mocks; native image decoding, sandbox relocation and crash recovery still need physical iPhone checks. No paid OpenAI request was performed. Current hosted setup is recorded in the cloud handover; see also [capture details](CAPTURE_RELIABILITY.md) and [Windows live setup](WINDOWS_LIVE_SETUP.md).
