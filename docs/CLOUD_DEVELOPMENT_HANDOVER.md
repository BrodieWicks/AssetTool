# Cloud development handover — 30 November 2026

## Current state

Live AI configuration update: see [LIVE_AI_READINESS.md](LIVE_AI_READINESS.md). The owner saved an OpenAI Secret; it is now Preview-only. The organisation provider is `openai` and the live deployment flag is enabled, with an independent first-paid-test gate left locked pending explicit owner confirmation. Budgets remain USD 2 lifetime / USD 0.25 per inspection. No paid provider calls were made. Historical mock/key-unset statements below describe earlier checkpoints.

Original launch correction: the owner's iPhone used the separate checkout `C:\Users\Brodie\AssetTool` on port **8083**, still at `e5ea36d` without public cloud configuration. That clean checkout is now on `codex/cloud-development-setup`, has the same Git-ignored public `.env`, and serves the updated iOS bundle on 8083. The previous phone entry still showed its original history according to the owner. Reopen that original entry to import; read-only on-device diagnostics are available if necessary. Both local web origins 8082/8083 are explicitly allowed by Preview CORS. See DEVICE_SYNC.md; no phone records/media were reset.

Update: the [device synchronisation/import revision](DEVICE_SYNC.md) is deployed to the same development backend from executable commit `8491637`. Desktop sign-in, authenticated synthetic inspection upload and the hosted administrator dashboard now pass. The dashboard confirms the backend paid lock and USD 0 expenditure. The iOS bundle was rebuilt with the same project/backend; explicit mock-history import is available. Real physical iPhone/desktop photo/audio transfer remains pending. Older account-pending statements below describe the earlier setup checkpoint; use DEVICE_SYNC.md for current sync verification and preserved history.

The Supabase development database and Vercel Hobby backend are configured. The owner saved the backend secret privately; its value was never retrieved. Ordinary HTTPS requests return 200 from `/health` and the database-backed `/ready`. Processing rejects absent, invalid and local-demo sessions with 401. AI remains mock, paid processing is locked off, and the ledger has zero jobs and USD 0 estimated expenditure.

The owner clarified that this is a personal, non-commercial hobby prototype and explicitly approved removing the additional Vercel login from this development API. Supabase JWT and organisation permission checks remain enforced. No subscription upgrades, purchases, paid AI requests, unrelated project changes or completed production releases occurred. Source work remains on `codex/cloud-development-setup` in [draft PR #1](https://github.com/BrodieWicks/AssetTool/pull/1); `main` is unchanged.

## Resources

| Resource                                                                               | Configuration                                                                                            |
| -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| [Supabase development](https://supabase.com/dashboard/project/upijkvzhlxxppnshowdy)    | `impulse-inspect-dev`, Free, healthy, Sydney `ap-southeast-2`, PostgreSQL 17                             |
| Supabase API                                                                           | `https://upijkvzhlxxppnshowdy.supabase.co`                                                               |
| [Vercel development](https://vercel.com/brodies-projects-42b5a416/impulse-inspect-dev) | `prj_RNPyW2VPL0e4UuAm1CBMwOqMVgoG`, Hobby, Node 24, Fluid Compute, 240 seconds, configured region `syd1` |
| [Backend](https://impulse-inspect-dev-brodies-projects-42b5a416.vercel.app)            | Explicit `staging` API target, runtime environment `preview`; executable source `0e63547`                |
| Organisation                                                                           | `f2a13e3d-a82e-496d-bd01-6239635c6e8c` — Impulse Inspect Development                                     |
| [Local app](http://localhost:8082)                                                     | Expo started on port 8082; public-only `.env` configured and Git-ignored; sign-in screen renders         |

The owner's first Auth user is confirmed and assigned administrator membership in the existing development organisation. Supabase dashboard access and Impulse Inspect sign-in are distinct accounts. The app sign-in screen currently reports an unsuccessful login; a successful app session is still required for end-to-end verification.

## Owner's next step

Open the [local app](http://localhost:8082) and sign in privately with the email/password just created in Supabase Authentication. Do not use the Supabase dashboard login unless it happens to be the same credentials. Do not put the password in chat.

Password recovery is now available through **Forgot password?** on the web sign-in screen. The incorrect Supabase default redirect (`localhost:3000`) was corrected to `http://localhost:8082`, with an exact callback allow-list entry. Follow [password recovery](PASSWORD_RECOVERY.md) on this PC using a fresh email; do not open localhost recovery links on the iPhone. The Expo frontend is local, while Vercel hosts only the API. A compiled-bundle/public-key/Auth-endpoint check confirmed the frontend targets this development Supabase project.

Administrator membership is already assigned. Do not run organisation provisioning again or create a duplicate organisation. After sign-in, verify private evidence, sync, explicit mock processing and manual report export. No OpenAI key is needed for those checks.

## Database configuration

Applied and verified in filename order:

1. `202611290001_inspection_foundation.sql`
2. `202611290002_reconciliation.sql`
3. `20261129211656_explicit_api_grants.sql`
4. `20261129215540_restrict_auto_rls_execution.sql`
5. `supabase/seed.sql` — four global templates

All nine application tables have RLS enabled. `inspection-evidence` is private, permits only the configured media types, and has a 25 MiB object limit. Client evidence remains immutable. Client direct inspection writes and billing RPCs are denied; revision-safe writes and service-only accounting remain in force. Hosted migration history versions were aligned with the checked-in filenames, avoiding duplicate DDL on later CLI pushes. Do not reset this hosted database.

The optional platform auto-RLS event-trigger helper had unnecessary API execution grants; migration four removes them without disabling automatic RLS. The remaining [authenticated security-definer advisor warning](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) covers intentional, membership-checked `member_role` and `save_inspection` functions. Anonymous execution remains denied.

Hosted PostgreSQL checks passed for administrator membership, foreign-organisation read/write isolation, revision-safe create/update, duplicate create rejection, denied direct writes and client billing calls, viewer restrictions, reservation/result caching, organisation and inspection budgets, and operation allowances. These checks used transaction-local role/claim simulation and rolled back every test write. They do not verify a real signed-in JWT or the Storage HTTP API. The original administrator membership remains intact, with no retained test inspections or AI jobs.

## Backend and secret configuration

`SUPABASE_SERVICE_ROLE_KEY` is saved as a Vercel **Secret, Preview only**. The modern `sb_secret_` credential works with this existing variable name. It is absent from client configuration, source and chat; it cannot be read back from the saved Vercel Secret. Production has no application credentials. No local backend secret file was created.

Other Preview/Development settings:

```dotenv
SERVER_MODE=supabase
SUPABASE_URL=https://upijkvzhlxxppnshowdy.supabase.co
ALLOWED_ORIGIN=http://localhost:8082
AI_ALLOW_PAID_PROCESSING=false
AI_MAX_ORGANISATION_USD=2
AI_MAX_INSPECTION_USD=0.25
AI_MAX_OPERATIONS=10
AI_MAX_PHOTOS=3
AI_MAX_AUDIO_SECONDS=60
```

`OPENAI_API_KEY` remains unset. Organisation `ai_settings` also enforce lifetime USD 2, inspection USD 0.25, 10 operations, 3 photos, 60 seconds audio and 1600 output tokens, with provider **mock**. These are application organisation limits, not controls over unrelated OpenAI account activity.

Public health/readiness expose status only. `/ready` performs a bounded read of the server-only settings table, returns no rows or credentials, disables response caching, and hides connection errors. This verifies the deployed credential's database access. Inspector, processing and administration routes continue validating Supabase sessions and membership.

The Node function reuses Fastify and the Supabase client; cloud mode creates no listener or local accounting database. Node 24 ES modules and explicit emitted import paths support the ESM audio library. `npm run check` also compiles and smoke-tests emitted Node modules. Original files upload directly to private Supabase storage, bypassing the function request limit; the application API accepts at most 1 MiB of IDs/settings.

Each processing request stops before reserving another provider operation near its deadline. Completed work stays cached for the next explicit request. Unknown outcomes retain reservations; there is no automatic paid retry. Server image preparation checks original manifests/checksums and produces metadata-stripped copies bounded to 1280 pixels; originals remain separate. See [architecture](ARCHITECTURE.md) and [capture reliability](CAPTURE_RELIABILITY.md).

Use explicit deployment target **staging**, never Production for this task. The connector's documented omitted-target default unexpectedly selected Production on the first attempt; it was cancelled before build completion, with no Production credentials. Staging runtime logs report environment preview. Automatic Git deployments remain disabled; deployment must be explicit.

Vercel [limits](https://vercel.com/docs/functions/limitations) and [Fastify support](https://vercel.com/docs/frameworks/backend/fastify) were checked. The standard request limit is 4.5 MB and standard memory is 2 GB. Large/concurrent inspections and long-running AI work still need load testing and likely a durable worker. No paid queue or service was added.

## Public Expo configuration and Windows commands

The actual values are already saved in the local Git-ignored `.env`. It contains only:

```dotenv
EXPO_PUBLIC_MODE=supabase
EXPO_PUBLIC_SUPABASE_URL=https://upijkvzhlxxppnshowdy.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=THE_ACTIVE_PUBLISHABLE_KEY_ALREADY_SAVED_LOCALLY
EXPO_PUBLIC_API_URL=https://impulse-inspect-dev-brodies-projects-42b5a416.vercel.app
```

The key placeholder above is documentation only; the actual publishable value is in `.env`, not committed. Connection mode `supabase` enables cloud sign-in and sync while the hosted AI provider remains mock. No service-role, OpenAI or bypass credential belongs in public variables.

Use Node 24.x, version 24.3 or later. In Windows Command Prompt:

```bat
cd /d "%USERPROFILE%\Documents\5. Projects\Impulse Engineering\App\Asset Management Inspection"
git switch codex/cloud-development-setup
npm ci
npm run check
npm run test:e2e
npx expo start --lan --port 8082 --clear
```

Expo is already running on 8082 in this session; do not start a second server on that port. Port 8081 is occupied by Windows and was left untouched. Restart Metro after public configuration changes. On a fresh checkout, public configuration must be created again because `.env` is intentionally ignored.

For iPhone testing, keep the PC and phone on the same private Wi-Fi, open this Expo project's QR link in Expo Go, sign in with the app account, and select Impulse Inspect Development. Use synthetic/non-sensitive data. Capture one photo and optional short audio, finish, explicitly sync, request mock processing, review/edit/approve and export manually. Capture, saving, sync and export do not trigger paid AI. No local port 8787 server is needed with the hosted backend.

Retest rapid capture and attachment feedback, airplane mode/reopen, interrupted upload/retry, native JPEG/audio decoding, GPS accuracy, safe areas/keyboard, label carry-forward and native PDF sharing. Physical iPhone testing remains required. Preserve unsynchronised evidence and the existing Expo project/app data.

The optional `npm run verify:cloud -- PROJECT_REF BACKEND_URL` script requires a separate private `.env.server` containing service credentials and a public key. It creates/deletes only its synthetic test users, rows and media, sends no emails and requires paid processing locked off. It has not run against the hosted project; saving a Vercel Secret does not make its value available to local scripts. Do not retrieve or export that saved Secret to run the script.

## OpenAI preparation and expected costs

Current model documentation was checked on 30 November 2026. Models/prices are preconfigured in the development organisation while its provider stays **mock**:

| Purpose                            | Candidate                                                                      | Published standard price in USD                      | Conservative app configuration                            |
| ---------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------- | --------------------------------------------------------- |
| Vision/categories/structured draft | [gpt-6-luna](https://developers.openai.com/api/docs/models/gpt-6-luna)         | $0.10/M input; $0.50/M output; cache writes $0.125/M | Reasoning none; input 0.125, output 0.50; max output 1600 |
| Recorded audio                     | [gpt-transcribe](https://developers.openai.com/api/docs/models/gpt-transcribe) | $0.0045/minute                                       | 0.0045/minute, max 60 seconds per inspection              |

The adapters use Responses with image input/strict JSON and the JSON transcription endpoint. Account availability, token bounds, real response compatibility and quality require a separately owner-approved capped live test. Older mini examples are [deprecated](https://developers.openai.com/api/docs/deprecations). Costs are estimates, not invoices; the conservative input rate covers the published cache-write rate.

Do not purchase credits or upgrade plans. After mock verification and explicit owner approval for a paid test, the owner enters `OPENAI_API_KEY` privately as a Preview Secret. Enabling paid processing requires a separate backend flag change, organisation provider change and explicit estimate/confirmation. Adding a key alone does not authorise calls.

Current work has incurred no paid AI or subscription purchase. Mock AI costs $0. [Supabase Free](https://supabase.com/pricing) currently includes two active projects, 500 MB database, 1 GB storage and 5 GB egress, with pausing after one inactive week. The owner clarified personal hobby use under [Vercel's terms](https://vercel.com/legal/terms); the Hobby plan was retained. Hosting, storage, bandwidth and taxes are separate from the AI ledger.

## Verification and remaining limits

Passed: **57 automated tests**, TypeScript, emitted Node smoke check, all 16 browser tests and web export through [Linux CI for the deployed code](https://github.com/BrodieWicks/AssetTool/actions/runs/46317538489). Embedded PostgreSQL exercises all migrations, grants/RLS, accounting and reconciliation.

Live checks passed: database migrations and seed, nine RLS flags, private bucket configuration, role grants/advisor review, confirmed Auth user and administrator membership, hosted transactional tenant/revision/billing/budget checks described above, `/health` 200, database-backed `/ready` 200, unauthenticated/invalid/local-demo processing 401, zero AI jobs/USD 0, and the configured local sign-in screen.

Pending: successful app sign-in; actual JWT-backed tenant isolation, private evidence/sync, mock processing/report workflow; hosted verification script; paid models/account availability and billed usage; physical iPhone media/lifecycle/PDF behaviour; load/cold-start/memory tests, backups/disaster recovery and independent security review. No payments, advanced scanning or robotics were added.
