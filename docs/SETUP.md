# Setup and operations

For exact Windows Command Prompt instructions, hosted Supabase, separate backend secrets and Expo Go Wi-Fi setup, use [WINDOWS_LIVE_SETUP.md](WINDOWS_LIVE_SETUP.md). Current account/setup status, preview deployment preparation, plan restrictions and conservative limits are recorded in [CLOUD_DEVELOPMENT_HANDOVER.md](CLOUD_DEVELOPMENT_HANDOVER.md).

## 1. Local development

```sh
npm ci
npm start
```

The app defaults to local mock mode. For optional mock administration run `npm run server` in another terminal. SQLite accounting is created under ignored `server-data/`. The local server refuses paid provider mode and always binds to loopback. Browser preview data uses IndexedDB; real mobile data uses SQLite and the app documents directory. Synthetic evidence and fake-camera browser tests are intentionally separate from real evidence.

`npm run server` does not automatically load `.env`. To use the file explicitly:

```sh
npx tsx --env-file=.env server/index.ts
```

Expo loads `.env` for public build configuration. Restart Expo after changing public mode or URLs. Never prefix server secrets with `EXPO_PUBLIC_`.

## 2. Supabase

Use a hosted Supabase project or the local CLI with Docker installed:

```sh
npx supabase start
npx supabase db reset
```

For a hosted project, link it using the Supabase CLI then `npx supabase db push`. Apply `supabase/seed.sql` separately to seed the four shared templates. Alternatively, run all four numbered migrations in filename order in the SQL editor, then the seed. The third migration declares service/client Data API grants explicitly, including for projects with automatic grants disabled. The fourth restricts execution of the optional platform auto-RLS helper. The foundation migration creates a **private** `inspection-evidence` bucket and RLS policies. Do not change it to public. The dedicated development project is already migrated and seeded; see the handover before repeating setup.

Create an Auth user using the Supabase dashboard (email/password), then provision membership using a server-only environment file:

```sh
npx tsx --env-file=.env scripts/provision-org.ts <existing-auth-user-uuid> "Impulse Engineering"
```

This prints the organisation ID and creates the first admin membership and mock AI settings. There is no public self-service organisation signup or membership administration UI. Add subsequent inspector/viewer memberships through a trusted administrator. Configure Auth email policy, password rules, redirect origins, region, backups and retention for your deployment before real use.

Copy `.env.example` to `.env` and set:

```dotenv
EXPO_PUBLIC_MODE=supabase
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-public-anon-or-publishable-key
EXPO_PUBLIC_API_URL=https://your-backend.example.com

SERVER_MODE=supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=server-only-service-role-key
PORT=8787
HOST=0.0.0.0
ALLOWED_ORIGIN=https://your-web-preview.example.com
```

`SUPABASE_ANON_KEY` is reserved for tooling; the backend validates sessions using `auth.getUser` through its service client. Production settings live in `ai_settings`; `AI_*` environment defaults only initialise the development store. For a real phone on a development LAN, the public backend URL must be reachable from the phone. Use HTTPS for deployed services. Serve `server/index.ts` in a Node 24 container/process behind your HTTPS gateway. No production deployment has been performed by this repository setup.

Sign in in the app, select an organisation, capture an inspection and explicitly synchronise it. Finishing and synchronising do not trigger AI. Historical records and private evidence are pulled during synchronisation. Upload conflicts remain queued with their original evidence; preserve the local copy and compare remote revisions before resolving multi-device conflicts. V1 intentionally has no automatic conflict merge.

## 3. OpenAI

Store `OPENAI_API_KEY` only in the backend deployment's secret manager/environment. Never commit `.env`, paste keys into a report, or put keys in public Expo configuration. The frontend does not accept or send provider credentials.

The backend defaults to `AI_ALLOW_PAID_PROCESSING=false` with deployment ceilings of USD 2 organisation lifetime, USD 0.25 per inspection, 10 operations, 3 photos and 60 audio seconds. Keep mock mode and this lock until infrastructure verification and owner approval. Mobile settings cannot raise the deployment ceilings. See the cloud handover before enabling paid requests.

After approval, in the administrator **AI expenditure** view, choose OpenAI and explicitly configure:

- A current Responses model supporting image input, low-detail images and strict JSON Schema output.
- A current transcription model supporting the Transcriptions endpoint and JSON output.
- Current input/output token prices and a conservative audio USD/minute estimate.
- Organisation lifetime spend limit, per-inspection spend limit, maximum operations, photos, audio seconds and output tokens.

No paid model is preselected and prices are not hard-coded. Verify current capability and pricing using [OpenAI models](https://developers.openai.com/api/docs/models), [pricing](https://developers.openai.com/api/docs/pricing), [structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs) and [speech transcription](https://developers.openai.com/api/docs/guides/speech-to-text). The adapter uses [Responses](https://developers.openai.com/api/reference/resources/responses/methods/create), rather than a provider SDK in the mobile app. Gateway routing is not required for this Supabase/Node deployment.

For new models, validate the conservative image/text reservation assumptions in `budgetUpperBound` and output-token support using a tightly capped test organisation before rollout. Prices are estimates, not a provider invoice. Synthetic image stubs require mock processing and are rejected in paid mode. Use a separately created non-synthetic test inspection when validating actual API integration.

Capture original photo/audio evidence, finish, synchronise, then press **Request AI processing**. An estimate/preparation step invokes the backend without dispatching a provider; a separate paid confirmation is required before OpenAI processing. Each AI suggestion is unverified until the inspector approves a manually editable finding. Audio transcriptions remain labelled unverified. Voice notes can describe customer/site details, but V1 does not automatically fill metadata fields from transcripts; keyboard dictation is available where the OS supports it.

## 4. Templates

The four shared templates are seeded with global read access for authenticated users. To create an organisation template, an admin can insert a row through the Supabase SQL editor/REST client:

```sql
insert into public.inspection_templates(id,organisation_id,name,configuration)
values('your-org-industrial-v1','YOUR_ORG_UUID','Industrial equipment review',
  '{"brand":"YOUR ORGANISATION","reportTitle":"Equipment inspection report"}');
```

IDs are globally unique; prefix organisation-specific IDs. The app loads templates after sign-in. Chosen name/brand/title are snapshotted into the inspection for offline continuity. Brand/title can also be edited on the report screen without AI. The initial category vocabulary is intentionally fixed and validated in `src/domain.ts`; arbitrary industry grading/compliance fields are not supported. A report layout editor and custom field builder are not part of this V1 implementation.

## 5. Unknown provider outcomes

Never clear a running/uncertain job merely because it is old. Inspect the provider's request/billing records and establish whether work was charged. Record the known tokens, audio duration and estimated cost, then run the service-only audited reconciliation command:

```sh
npx tsx --env-file=.env scripts/reconcile-job.ts JOB_KEY INPUT_TOKENS OUTPUT_TOKENS AUDIO_SECONDS USD "Billing verification reference and operator"
```

The job becomes failed and its known cost stays in the ledger. Its original key remains blocked; a new explicit **Regenerate this suggestion** action can create a new generation. The reconciliation does not fabricate a successful result or automatically resend anything. If the billing outcome cannot be determined, retain the reservation and do not redispatch. Backend logs intentionally omit provider bodies and inspection evidence.

## 6. Validation and CI

`npm run check` performs TypeScript checking and synthetic automated tests. `npm run test:e2e` starts its own loopback Expo/backend services, tests desktop/mobile browser layouts, fake camera capture, explicit processing, PDF report HTML, offline editing and admin configuration. `npm run export:web` verifies production web bundling. The CI workflow runs those checks on Node 24 with no cloud credentials. Device hardware, live Supabase integration, PDF pagination on devices and actual paid API calls must be verified separately; see VERIFICATION.md.
