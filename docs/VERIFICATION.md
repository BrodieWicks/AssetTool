# Verification and limitations

Implementation verified on 30 November 2026 using synthetic data, Node.js 24 on Windows, Expo SDK 58, Chromium, SQLite and embedded PostgreSQL. Hosted Supabase migrations/configuration and a protected Vercel staging/preview build are now applied. No paid AI request was sent. The backend still requires its secret before healthy authenticated cloud operation can be verified.

Current local results: **56 automated tests and 16 desktop/mobile browser tests pass**; capture reliability is described in CAPTURE_RELIABILITY.md. Production web export passed again for cloud preparation. Android/iOS Hermes exports, dependency compatibility and zero audit advisories were verified on the previous implementation. Bundle compilation is not a native installation or hardware test.

The [cloud development handover](CLOUD_DEVELOPMENT_HANDOVER.md) records current cloud state. All four migrations and four templates are applied to the Sydney Supabase project; all nine application tables have RLS and the evidence bucket is private. The fourth migration restricts the optional auto-RLS helper's API execution. Vercel build, HTTPS/routing, module/native dependency startup and protection were exercised. The function deliberately returns a generic 503 until its backend secret is configured. `npm run check` also compiles and smoke-tests emitted Node ES modules; authenticated cloud flows and the hosted verifier await an Auth user and that secret. Hobby is used for the owner's clarified personal prototype.

[GitHub Actions validation](https://github.com/BrodieWicks/AssetTool/actions/runs/46238786781) also passed on implementation commit `e69485b`: clean install, TypeScript, all automated tests, desktop/mobile browser tests and production web export on Ubuntu/Node 24.

## Verified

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

- Actual Android/iOS installation/build, camera, microphone, device SQLite, OS secure token persistence, permission denial and app lifecycle interruptions on physical hardware. Mobile browser emulation is not a native device test.
- Real Supabase Auth/session expiry, authenticated RLS/storage integration, resumable networking against hosted storage and large historical sync. Hosted migrations, grants, RLS flags, private bucket configuration and development organisation/settings were verified; the first Auth user/admin membership and authenticated cloud flows remain pending.
- Actual OpenAI vision, transcription, model capability compatibility, billed token quantities, provider data retention and invoice-level accuracy. Adapter requests are tested with fake HTTP responses. Models/prices require explicit operator configuration and a capped live validation run.
- Physical microphone recording and decoding of real M4A/WebM files. The audio capture path, server duration parsing and provider contract are implemented, but need device/media integration testing.
- Native PDF creation/sharing/printing and long-report page breaks. Browser tests verify generated report HTML, escaping, provenance labels, original evidence references and export popup; they do not verify a physical print or device PDF pagination.
- Healthy authenticated hosted backend operation, production backups, disaster recovery, performance/load tests and independent security review. A protected Vercel development build now loads and returns an expected generic 503 for its missing service secret; HTTPS, routing and protection were exercised. Remote CI uses synthetic data and no cloud credentials.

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
