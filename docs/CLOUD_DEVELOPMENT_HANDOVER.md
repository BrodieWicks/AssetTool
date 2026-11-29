# Cloud development setup — 30 November 2026

## Current state

Cloud database setup is applied and the Vercel development deployment is built. Its backend secret is still missing, so it deliberately returns a generic **503 configuration incomplete** response. No subscriptions were upgraded, credits purchased, paid AI requests sent, or unrelated projects changed. The owner clarified that this is a **personal, non-commercial hobby prototype**, so it uses Vercel Hobby. Source changes are on `codex/cloud-development-setup`; `main` remains unchanged.

Current resources:

- [Supabase development project](https://supabase.com/dashboard/project/upijkvzhlxxppnshowdy), healthy in Sydney; API URL `https://upijkvzhlxxppnshowdy.supabase.co`.
- [Vercel development project](https://vercel.com/brodies-projects-42b5a416/impulse-inspect-dev), project ID `prj_RNPyW2VPL0e4UuAm1CBMwOqMVgoG`, Hobby, Node 24, Sydney, Fluid Compute, 240 seconds and Vercel Authentication enabled.
- Application organisation `f2a13e3d-a82e-496d-bd01-6239635c6e8c`, **Impulse Inspect Development**, provisioned with mock provider, the proposed current model IDs/prices and the conservative limits. It has **no administrator membership yet**, because the project currently has no Auth user.
- All **four** migrations and four templates are applied. All nine application tables have RLS enabled, and `inspection-evidence` is private with a 25 MiB limit. Cloud migration history versions were aligned with the checked-in filenames so later CLI pushes do not repeat applied DDL.
- The optional Supabase auto-RLS event-trigger helper had unnecessary API execution grants. A fourth migration removed them without disabling automatic RLS. The remaining [advisor warning](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) covers the two intentionally authenticated, membership-checked functions `member_role` and `save_inspection`; anonymous execution and client accounting RPCs remain denied.
- Vercel Preview/Development variables are configured for Supabase mode, URL, localhost CORS, paid-processing lock and all five conservative ceilings. **The Supabase backend secret is not yet entered.** OpenAI is unset, and Production has no application credentials.
- [Development backend](https://impulse-inspect-dev-brodies-projects-42b5a416.vercel.app), deployment `dpl_6mQkL1PmkfH2ZovoN5C7Yz8JuYrG`, code commit `3041f04`, target **staging**, runtime environment **preview**, configured region **syd1**, Node **24.x**. Build is READY; the actual function loads its ES modules/native dependencies and responds with the expected generic 503 until its missing key is entered. Ordinary unauthenticated access redirects through Vercel protection. No production release was completed.

## Owner's remaining Vercel step

The browser form is prepared with key `SUPABASE_SERVICE_ROLE_KEY`, type **Secret**, environment **Preview only**; Production is unselected. In the [Supabase API Keys page](https://supabase.com/dashboard/project/upijkvzhlxxppnshowdy/settings/api-keys), copy **Secret keys → default** (the `sb_secret_` key, not the publishable key). Paste it directly into the prepared [Vercel environment variable form](https://vercel.com/brodies-projects-42b5a416/impulse-inspect-dev/settings/environment-variables) and save. Do not reveal or paste it into chat. The existing variable name accepts the modern backend secret key. No new key or paid integration is required.

After the owner returns control, redeploy **staging** explicitly and verify health/auth/database connectivity. Do not ask the owner to deploy Production. OpenAI remains unset and `AI_ALLOW_PAID_PROCESSING=false`. The development organisation still needs its first Auth user/admin membership, and native access through Vercel protection remains a separate unresolved testing step.

Vercel's [current terms, section 4](https://vercel.com/legal/terms) restrict Hobby to personal or non-commercial use. The owner explicitly clarified that this is a hobby task, and the development environment uses **Hobby without an upgrade**. Commercial use later would need an eligible arrangement; [Pro currently starts at USD 20/month plus applicable usage and taxes](https://vercel.com/pricing). No trial or upgrade was started, and the other projects were not modified.

## Implemented safeguards and deployment adaptation

- `api/index.ts` bridges Node requests into the existing Fastify service and waits for the response to complete. The warm function reuses the app/client. It refuses local-demo mode, returns a generic 503 for incomplete configuration, and creates no listener or local database.
- `server/runtime.ts` shares authenticated configuration between the existing Windows server and cloud entrypoint. Supabase mode no longer creates `server-data`; cloud accounting remains in PostgreSQL. Supabase network operations have a 15-second timeout. Node 24 is required.
- `vercel.json` selects Sydney `syd1`, a 240-second function duration, explicit API routing and no Expo build. Automatic Git deployments are disabled; an eventual deployment must be requested explicitly as **preview**, never production for this task. Do not disable deployment protection automatically.
- Backend defaults and provisioning now use **USD 2 organisation lifetime, USD 0.25 per inspection, 10 operations, 3 photos, 60 seconds audio, 1600 output tokens**, provider **mock**. Existing hosted settings would need an explicit update; source defaults do not overwrite existing organisations.
- `AI_ALLOW_PAID_PROCESSING=false` is the default backend lock. Even an administrator selecting OpenAI or sending a valid quote cannot dispatch paid processing while locked. Deployment ceilings also reject higher mobile settings. Limits still run through atomic database reservations and existing cache/uncertain-job protections.
- Paid processing continues to require an authenticated fresh estimate and a separate explicit confirmation. Estimates, capture, uploads, manual report edits and PDF export do not call OpenAI.
- Each processing request has a 180-second work window and stops before reserving another operation unless at least 110 seconds remain for the provider's 90-second timeout and settlement. Successful earlier operations remain cached. The user requests a fresh estimate and repeats the explicit processing action to continue; there is no automatic paid continuation or retry. Killed/unknown provider outcomes retain their existing reservation and require reconciliation.
- Photo count and recording count are bounded before downloading; audio duration is still measured from server-downloaded bytes. Original checksums/private evidence remain separate from metadata-stripped 1280-pixel provider copies. The recording count cannot exceed the operation allowance, preventing an unbounded collection of retained audio buffers.
- Optional reasoning effort is configurable, forwarded to Responses and included in analysis cache identity when specified. Choose **none** for the proposed small GPT-6 test; leave model default for a model that does not accept that parameter. Existing cache identity is preserved when this option is absent.
- The administrator UI shows the deployment paid-processing lock. Secrets are never accepted by the mobile UI.
- A third migration declares service-role table permissions explicitly and removes unnecessary anonymous/client grants. This supports new Supabase projects with automatic grants disabled, without weakening existing RLS or service-only accounting functions.
- A fourth migration restricts execution of Supabase's optional auto-RLS event-trigger helper; it is not an app RPC. Tests cover projects with that helper present, and the conditional migration also works when it is absent. Node is pinned to `24.x` in both package metadata and Vercel settings so the platform's newer default cannot select an untested major version.
- The backend uses ES modules and explicit `.js` relative specifiers so emitted Node code can load the ESM-only audio library. `npm run check` now also compiles with NodeNext and runs an offline emitted-server smoke check, catching failures that the Expo/tsx resolver can hide. The Vercel build no longer reports the earlier import/type errors.

The implementation uses the standard Node function entrypoint rather than relocating or rebuilding the Expo application. Vercel also [supports Fastify directly](https://vercel.com/docs/frameworks/backend/fastify), but the existing server entrypoint was outside its automatic detection locations.

## Vercel capacity assessment

[Current function limits](https://vercel.com/docs/functions/limitations) include 300 seconds maximum on Hobby, 800 seconds generally available on Pro (longer-duration beta excluded here), default 2 GB memory and a standard 4.5 MB request/response limit. The API itself accepts at most 1 MiB of IDs/settings, with originals uploaded directly to private Supabase Storage; originals never travel through the Vercel request body. Server downloads are at most 25 MiB per evidence object and photo decode is limited to 40 million pixels. Initial tests should use one observation, one ordinary JPEG and at most a short voice note.

Sequential large-inspection processing is not a durable background job. The deadline avoids starting another paid operation near timeout, but it does not guarantee that a platform interruption or database outage cannot occur. Retained running/uncertain reservations handle that case conservatively. Large inspections, many simultaneous users, aggregate accounting queries and long-running analysis require workload/load testing and likely a durable worker/queue before rollout. No paid queue/service was added.

A Vercel-authenticated preview is suitable for browser verification but native Expo requests do not inherit a browser login. Never put a Vercel bypass secret/share token in an `EXPO_PUBLIC_` variable. Before physical-iPhone cloud testing, provide a preview access method appropriate for native clients while retaining Supabase JWT and organisation checks. Any material reduction in deployment protection needs owner approval. The local Windows backend remains available for development meanwhile.

Vercel build, HTTPS, entrypoint routing, Node module/native dependency startup and deployment protection are now exercised. The function returns its own generic 503 because the service secret is absent. Health 200, authenticated database/storage/sync/processing, cold-start performance, concurrency/memory load and native access remain unverified. The build takes place in Vercel's build region; runtime is configured for Sydney. No sensitive evidence was processed.

Use explicit API target `staging` for this development project. Omitting target on the first API attempt unexpectedly selected Production; that attempt was cancelled before build completion, with no Production credentials present. A successful staging record is reported by runtime logs as environment `preview`. Do not rely on the connector documentation's omitted-target default for future deployments.

## Current model candidates and costs

Checked against official OpenAI documentation on **30 November 2026**. Account-specific access and actual responses remain untested; no model is enabled automatically.

| Purpose                                                  | Candidate                                                                        | Published standard USD price                                                    | Proposed configuration                                                                             |
| -------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Image understanding, categories, structured report draft | [`gpt-6-luna`](https://developers.openai.com/api/docs/models/gpt-6-luna)         | $0.10 / million input; $0.50 / million output; cache writes $0.125 / million    | Reasoning **none**, input estimate **0.125**, output **0.50**, maximum output **1600**             |
| Stronger visual review, if explicitly selected later     | [`gpt-6.1-terra`](https://developers.openai.com/api/docs/models/gpt-6.1-terra)   | $1 / million input; $5 / million output; 30-minute cache writes $1.25 / million | Initially leave unselected; its conservative reservations can consume the small test budget faster |
| File transcription                                       | [`gpt-transcribe`](https://developers.openai.com/api/docs/models/gpt-transcribe) | **$0.0045 per minute**                                                          | Audio USD/minute **0.0045**, at most **60 seconds** across inspection                              |

GPT-6 Luna and Terra document image input, Responses and structured outputs. GPT-Transcribe documents the existing `/audio/transcriptions` endpoint; the [reference](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create) documents JSON responses. The source supports these request contracts, including explicit reasoning effort. A capped owner-approved live test is still required to verify output size, duration, token accounting, image budget assumptions and response compatibility. Low-detail images are for coarse descriptions; they cannot substantiate engineering measurements or findings.

Use the conservative **0.125** input price for Luna to cover the published cache-write rate; resulting application costs intentionally overestimate ordinary $0.10 input. The ledger is an estimate, not an invoice. Discounts are not used to stretch the budget. A hypothetical 5,000-input/1,000-output draft costs about **$0.001125** at that conservative schedule; 60 seconds of transcription adds **$0.0045**. Actual usage varies, and advance reservations are deliberately larger.

The old guide's `gpt-4.1-mini`, `gpt-5-mini` and `gpt-4o-mini-transcribe` examples are [deprecated](https://developers.openai.com/api/docs/deprecations); do not use them as new deployment defaults. Transcription replacements are documented in the [current speech guide](https://developers.openai.com/api/docs/guides/speech-to-text).

No OpenAI purchase is authorised. After mock infrastructure verification, the owner enters `OPENAI_API_KEY` directly into the backend project's **Preview** sensitive environment variable (or local ignored `.env.server` in Notepad), never chat, GitHub, Expo, screenshots or a URL. Keep `AI_ALLOW_PAID_PROCESSING=false` and organisation provider `mock` until the owner approves a specific paid test. Adding a key alone does not authorise processing. Enable the backend lock and organisation provider only after that approval, request a fresh estimate, then confirm the paid action separately. Provider account budgets/alerts are additional controls; the USD 2 limit here applies to this application's organisation ledger, not all other OpenAI organisation activity.

## Database and environment configuration

The dedicated development project already has these applied. For a new project, apply once in order:

1. `supabase/migrations/202611290001_inspection_foundation.sql`
2. `supabase/migrations/202611290002_reconciliation.sql`
3. `supabase/migrations/20261129211656_explicit_api_grants.sql`
4. `supabase/migrations/20261129215540_restrict_auto_rls_execution.sql`
5. `supabase/seed.sql`

The migrations explicitly grant required authenticated table access and restrict accounting RPCs to service role. Data API is enabled, automatic grants for future tables are disabled, and `inspection-evidence` is private. The owner still needs to create the first development Auth user with a password entered privately; the agent can then bind that user to the existing organisation as administrator. Do not run organisation provisioning again for this existing development organisation, send invitations or expose passwords in chat.

Server-only Preview environment, with values entered in secure settings:

```dotenv
SERVER_MODE=supabase
SUPABASE_URL=https://upijkvzhlxxppnshowdy.supabase.co
SUPABASE_SERVICE_ROLE_KEY=ENTER_DIRECTLY_IN_SECRET_SETTINGS
ALLOWED_ORIGIN=http://localhost:8081
AI_ALLOW_PAID_PROCESSING=false
AI_MAX_ORGANISATION_USD=2
AI_MAX_INSPECTION_USD=0.25
AI_MAX_OPERATIONS=10
AI_MAX_PHOTOS=3
AI_MAX_AUDIO_SECONDS=60
```

Leave `OPENAI_API_KEY` unset initially. Set Node **24.x**, Fluid Compute, standard 2 GB memory, Sydney region and Preview-only credentials. Keep the production environment unconfigured. Use only the AssetTool development branch/commit. Exact browser origin must match `ALLOWED_ORIGIN`; native Expo does not use browser CORS. Do not set `AI_PROVIDER=openai`: Supabase organisation settings, not that development default, choose the hosted provider.

The **complete public Expo variable set** is:

```dotenv
EXPO_PUBLIC_MODE=supabase
EXPO_PUBLIC_SUPABASE_URL=https://upijkvzhlxxppnshowdy.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=ACTUAL_PUBLIC_PUBLISHABLE_OR_ANON_KEY
EXPO_PUBLIC_API_URL=https://impulse-inspect-dev-brodies-projects-42b5a416.vercel.app
```

These names are exact. The public publishable key is available in this Supabase project's API settings; it has not been committed. Backend connectivity still awaits the server-only secret and preview verification. No service-role/OpenAI/Vercel bypass key belongs here. For same-Wi-Fi Windows testing only, the backend URL is `http://YOUR_PC_WIFI_IPV4:8787`; `localhost` on the phone means the phone itself. Public variables are compiled into Expo; restart Metro after changes.

## Windows and physical-iPhone commands

Use **Command Prompt**, Node 24.3+ and this checkout. Changes are already in the working branch; do not overwrite existing `.env` files. In a fresh clone, switch to the development branch after fetching it.

```bat
cd /d "%USERPROFILE%\Documents\5. Projects\Impulse Engineering\App\Asset Management Inspection"
git switch codex/cloud-development-setup
npm ci
npm run check
npm run test:e2e
```

For local mock capture while cloud setup is pending:

```bat
npx expo start --lan --clear
```

Keep `EXPO_PUBLIC_MODE=mock` for that flow. On the same private Wi-Fi, open the QR code in the iPhone camera and launch Expo Go. Use the same app/project and preserve unsynchronised evidence.

After the dedicated Supabase project is ready, copy `.env.server.example` to `.env.server` only if the real file does not already exist, edit with Notepad, and set its server credentials privately. Configure the four public variables in `.env`. For a Windows backend, also use `HOST=0.0.0.0`, `PORT=8787`, `ipconfig` to identify the PC Wi-Fi IPv4, and:

```bat
npm run server:configured
```

The development organisation already exists; the agent will add administrator membership after the owner creates an Auth user. In a second terminal run `npx expo start --lan --clear`. Check `http://YOUR_PC_WIFI_IPV4:8787/health` in iPhone Safari, then sign into Expo with that user, select the development organisation, capture one ordinary non-sensitive photo and optional short recording, finish, sync and explicitly request **mock** processing. Review/edit/approve the draft and export without more processing. The detailed private-network/firewall instructions remain in [WINDOWS_LIVE_SETUP.md](WINDOWS_LIVE_SETUP.md); an Expo tunnel alone does not expose the backend.

Once HTTPS backend access is working, the new repeatable synthetic verifier runs from `.env.server` with the **public** key additionally set as `SUPABASE_ANON_KEY`:

```bat
npm run verify:cloud -- ACTUAL_DEV_PROJECT_REF https://ACTUAL_PREVIEW_BACKEND
```

This creates temporary synthetic users without sending emails, two isolated organisations, one JPEG/inspection and mock jobs. It exercises authentication, actual sync transport and duplicate uploads, revisions, tenant/viewer restrictions, private storage/checksums, backend authentication, explicit zero-cost processing/cache, report HTML and denied budget reservations. It refuses a backend where paid processing is enabled. It signs out/deletes only its newly created temporary users, objects and rows; incomplete cleanup fails explicitly. It does not touch the development administrator or unrelated data. This script has passed type checking but **has not run against hosted Supabase**. On a Vercel-protected preview it will stop at the protection layer until an appropriate authenticated testing path is configured; do not embed a bypass in the mobile app.

Retest on the physical iPhone: rapid photos and “Photo attached”, multiple voice recordings/playback, airplane mode and reopening after saves, interrupted upload/retry, native JPEG/audio decoding, cached location accuracy, safe areas/keyboard, save-and-next labels, manual review and native PDF sharing. These source changes do not substitute for that hardware test.

## Verification record and outstanding work

Passed locally: **56 automated tests**, TypeScript, **16 desktop/mobile browser tests**, and production web export. Embedded PostgreSQL applies all four migrations and seed and exercises grants/RLS/private storage/accounting/reconciliation. The existing two migrations remain unchanged. New tests exercise backend paid lock and ceilings, pre-download recording limits, reasoning configuration/cache identity, safe pause/reuse of completed transcription, the optional auto-RLS helper restriction and Node function health/401 behaviour without filesystem writes.

Verified against hosted Supabase: migration history, seeded templates, all nine RLS flags, private bucket configuration, explicit role grants and advisory review. The development organisation/settings exist. Vercel development build, module startup, HTTPS/routing and protection were exercised, with expected generic 503 for missing credentials. Still unverified: healthy authenticated backend/database connectivity, actual Auth/admin login, authenticated tenant/storage/sync behaviour, the new hosted verifier, actual model/account availability and paid AI output/accounting, physical-device behaviour and native PDF pagination/sharing. Local 56 automated tests and all 16 browser tests pass, including after the module adaptation; the emitted Node smoke check passes.

Expected current external expenditure: **$0 from this work**. Supabase [Free currently includes two active projects, 500 MB database, 1 GB storage and 5 GB egress, with pausing after one inactive week](https://supabase.com/pricing); evidence storage/retention will be the practical limit. Mock AI is $0. Commercial Vercel hosting would add the owner-approved plan/usage/tax cost described above. The OpenAI $2 application budget would be a lifetime testing cap after explicit approval, not a recurring subscription or purchased credits. Storage, bandwidth, hosting and tax are separate from the AI ledger.
