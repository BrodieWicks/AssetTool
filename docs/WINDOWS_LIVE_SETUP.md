# Windows, hosted Supabase and iPhone Expo Go

Use Windows **Command Prompt (cmd.exe)** and Node 24.3 or later. This runs the backend on your PC; it does not deploy a public service. Start with mock processing. The hosted setup and paid API test below still need real-device/cloud verification.

See [current cloud setup status](CLOUD_DEVELOPMENT_HANDOVER.md) before creating resources or selecting a model. Paid processing is now locked off on the backend until explicitly enabled after infrastructure verification and owner approval.

## 1. Open the project

Install Node.js 24 and Git for Windows, then open a new Command Prompt:

```bat
node --version
npm --version
git --version
cd /d "%USERPROFILE%\Documents\5. Projects\Impulse Engineering\App\Asset Management Inspection"
git pull --ff-only
npm ci
```

For a fresh checkout instead:

```bat
cd /d "%USERPROFILE%\Documents"
git clone https://github.com/BrodieWicks/AssetTool.git
cd AssetTool
npm ci
```

First run `npm start` and test the free local mock workflow. Install Expo Go from the iPhone App Store; open Expo's QR code with the iPhone camera. Keep PC and phone on the same non-guest Wi-Fi.

## 2. Create a hosted Supabase test project

In [Supabase Dashboard](https://supabase.com/dashboard), create a dedicated test project, choose a region and save the database password in your password manager. Wait for provisioning. Hosted setup does not require Docker.

Open SQL Editor → New query. Run each numbered migration once, in order, then the seed. These commands display the files for copying into the editor:

```bat
type supabase\migrations\202611290001_inspection_foundation.sql
type supabase\migrations\202611290002_reconciliation.sql
type supabase\migrations\20261129211656_explicit_api_grants.sql
type supabase\migrations\20261129215540_restrict_auto_rls_execution.sql
type supabase\seed.sql
```

An existing project with only the original two migrations needs the third explicit API-grants migration and fourth optional auto-RLS-helper hardening migration. The dedicated development project already has all four applied. New evidence metadata uses validated inspection JSON. SQLite/IndexedDB on the device upgrades automatically to add the capture journal. The seed is idempotent. Verify Storage → inspection-evidence is **private** and retain the RLS policies.

Alternatively, use the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started), link the intended test project and apply pending migrations:

```bat
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

Run the seed separately in SQL Editor. Do not reset the hosted database.

## 3. Create the first user

In Authentication → Users, add a test email/password user and confirm its email for this test. Copy its **Auth user UUID**. There is no public organisation signup flow.

From Project Settings / API obtain the project URL, public anon key and server-only service-role key. The public key belongs in Expo configuration. The service-role secret JWT key belongs only on the backend PC. Do not substitute a service key for a public key.

## 4. Separate public settings from secrets

```bat
copy .env.example .env
copy .env.server.example .env.server
notepad .env
notepad .env.server
```

Replace `.env` contents with only these public settings, substituting your values:

```dotenv
EXPO_PUBLIC_MODE=supabase
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
EXPO_PUBLIC_API_URL=http://YOUR_PC_IPV4:8787
```

Set `.env.server` in Notepad:

```dotenv
SERVER_MODE=supabase
HOST=0.0.0.0
PORT=8787
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVER_ONLY_SERVICE_ROLE_KEY
OPENAI_API_KEY=
AI_ALLOW_PAID_PROCESSING=false
ALLOWED_ORIGIN=http://localhost:8081
```

Keep the OpenAI key blank initially. Both real files are Git-ignored. Never place service-role/OpenAI secrets in an `EXPO_PUBLIC_` variable, app source, SQL seed, URL or GitHub commit. Editing in Notepad avoids putting secrets in command history. A deployed backend should use deployment secret management.

## 5. Provision the organisation and start the backend

Use the actual Auth UUID, without angle brackets:

```bat
npm run provision:org -- YOUR_AUTH_USER_UUID "Impulse Engineering Test"
npm run server:configured
```

Provision once per new organisation. It prints an organisation UUID and creates the admin membership and mock AI settings. If interrupted, inspect organisations, organisation_members and ai_settings before retrying to avoid duplicate organisations.

Keep the backend terminal open. In another Command Prompt:

```bat
curl http://127.0.0.1:8787/health
ipconfig
```

Use the IPv4 address of the PC's Wi-Fi adapter, for example `192.168.1.25`, in EXPO_PUBLIC_API_URL. Do not use the gateway/VPN address. The iPhone's localhost points to the phone, not your PC.

## 6. Connect the iPhone

In the second terminal, from the repository:

```bat
npx expo start --lan --clear
```

Open the QR link in Expo Go. Allow local network, camera, microphone and location access as needed. Sign in using the test account. If the network isolates devices or iOS refuses development HTTP, use a trusted HTTPS development proxy for the backend and update EXPO_PUBLIC_API_URL. An Expo Metro tunnel alone does not tunnel port 8787.

If Windows Firewall blocks private development Wi-Fi, allow Node on private networks. If needed, run these commands in an **Administrator Command Prompt**:

```bat
netsh advfirewall firewall add rule name="Impulse Inspect backend dev" dir=in action=allow protocol=TCP localport=8787 profile=private
netsh advfirewall firewall add rule name="Impulse Inspect Expo dev" dir=in action=allow protocol=TCP localport=8081 profile=private
```

Do not expose these development ports through your router. Test `http://YOUR_PC_IPV4:8787/health` in iPhone Safari. Restart Expo after public configuration changes and restart the backend after `.env.server` changes.

## 7. Test hosted sync in mock mode

Capture a new inspection with one photo and optionally a short voice note. Photo attached confirms original-file and record persistence; compression is deferred. Finish, optionally select **Prepare images / retry**, then synchronise. Verify private original evidence and the inspection document in Supabase.

In AI expenditure keep provider mock and request a draft. Mock mode does not analyse photos or recognise speech and has no API expenditure. Synthetic evidence stubs require mock processing. Capture, saving, editing, export, recovery, preparation and sync never authorise paid calls.

## 8. Create the OpenAI key and configure models

Create a project API key in the [OpenAI dashboard](https://platform.openai.com/api-keys), with the access needed for this test. Configure provider-side project budgets/alerts as an additional control. API billing is separate from a ChatGPT subscription.

Paste the key into OPENAI_API_KEY in `.env.server` using Notepad and restart `npm run server:configured`. Do not paste it into Expo, Supabase client configuration, GitHub or reports.

In AI expenditure choose OpenAI. Select a Responses model with image input/strict JSON Schema and a transcription model supporting JSON. Enter OpenAI model IDs directly, without an `openai/` prefix.

The earlier `gpt-4.1-mini` and `gpt-4o-mini-transcribe` examples are deprecated. As checked on 30 November 2026, candidates are `gpt-6-luna` with reasoning effort **none** and `gpt-transcribe`. The [cloud handover model table](CLOUD_DEVELOPMENT_HANDOVER.md#current-model-candidates-and-costs) links current official prices, capability references and conservative price settings. These remain untested with a real API account and are not automatically enabled.

For the first small test, start with organisation lifetime USD 2, inspection USD 0.25, 10 operations, 3 photos, 60 audio seconds and 1600 output tokens. Conservative reservations can exceed expected actual usage. Reduce evidence/output or consciously raise a limit if blocked. Never clear an uncertain job to bypass a limit. In Supabase mode models, prices and allowances live in organisation ai_settings; AI_* environment defaults do not override them.

These conservative limits are now defaults and deployment ceilings. After owner approval for a specific paid test, set `AI_ALLOW_PAID_PROCESSING=true` only on the backend and restart/redeploy; keep the organisation in mock until ready to configure OpenAI. Raising a deployment ceiling requires an explicit server configuration change. Adding an API key alone does not permit paid processing.

## 9. One small paid test

1. Create a non-synthetic inspection with one ordinary non-sensitive photo and a factual rough note; optionally add 5–10 seconds of speech.
2. Finish and sync. Failed local derivatives retain originals and retry state; server preparation uses checksum-verified originals independently.
3. Request processing. Review provider/model, conservative maximum USD estimate, cached/new operations and remaining budgets. Nothing billable is sent before **Confirm paid processing**.
4. Confirm once. Check descriptions, asset suggestions, grouping, draft sections/summaries and follow-ups against original notes and evidence. Drafts remain unverified; explicitly review/edit/approve the inspector finding.
5. Check the app ledger and provider usage dashboard. App costs are estimates at configured prices, not invoices. Unchanged requests should use cached jobs. Individual regeneration requests a new analysis; unchanged audio stays cached.
6. Edit/export the report without AI. Pending derivatives can use original photo previews.

Unknown provider outcomes retain reservations and block automatic redispatch. Check billing before using the audited reconciliation script described in SETUP.md. A new generation is an explicit action, not an uncontrolled retry.

## Troubleshooting

| Symptom                    | Action                                                                                                                                                                                                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| renderAsync / iOS Code 260 | Update the bundle/dependencies. This revision awaits SDK copy/write and verifies originals. Use Retry captured photos, then explicit image preparation. Previously lost source files cannot be reconstructed. |
| Photo not saved            | Check access/storage. Keep the screen open; Retry photo attachment reuses the same capture ID. Journalled failures remain recoverable.                                                                        |
| Missing file after restart | URIs resolve against the current Documents directory. Keep the same Expo project. Do not uninstall Expo Go, clear app data or change the project/slug with unsynchronised evidence.                           |
| Derivative failed          | Original remains attached. Retry preparation; sync originals or export original previews. Preparation does not call AI.                                                                                       |
| GPS absent / poor accuracy | Non-blocking; readings are timestamped device positions, not precise indoor asset coordinates.                                                                                                                |
| Phone cannot reach backend | Check private Wi-Fi, firewall, PC IPv4, HOST=0.0.0.0, port 8787, VPN/guest isolation; test /health in Safari.                                                                                                 |
| Signed in, no organisation | Check membership uses the exact Auth UUID and ai_settings exists. Sign out/in after provisioning.                                                                                                             |
| 401 / 403                  | Reauthenticate and check role, project URL/public key. Never replace the public key with a service key.                                                                                                       |
| Stale estimate             | Request a new estimate after inspection/model/settings changes, then confirm that version.                                                                                                                    |
| Usage limit                | Reduce evidence/output or consciously change allowances; lifetime spend and held reservations consume budgets.                                                                                                |
| Unknown provider outcome   | Check billing; retain reservation until verified reconciliation. Do not automatically resend.                                                                                                                 |
| Provider error             | Check key/project billing, current model capability/availability. HTTP failures are held conservatively.                                                                                                      |
| Browser CORS               | Set ALLOWED_ORIGIN to the exact browser origin/port and restart. Native Expo Go does not use browser CORS.                                                                                                    |

## Verification and device checklist

```bat
npm ci
npm run check
npx playwright install chromium
npm run test:e2e
npx expo export --platform all --output-dir dist
```

Native operations use asynchronous SDK-contract mocks in tests; capture journal recovery uses real SQLite. Fake browser media does not replace hardware tests. Re-test rapid photo capture, airplane mode, force-close/reopen after attachment, unavailable GPS, low storage, native decoding/preparation and PDF sharing. Hosted Supabase, actual OpenAI charges, real transcription accuracy and this same-Wi-Fi setup remain untested with real credentials in this session.
