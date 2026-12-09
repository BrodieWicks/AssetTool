# Share inspections between iPhone and desktop

## Configuration and the two histories

The current Expo project must use the same public configuration on web and iOS:

```dotenv
EXPO_PUBLIC_MODE=supabase
EXPO_PUBLIC_SUPABASE_URL=https://upijkvzhlxxppnshowdy.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=THE_ACTIVE_PUBLISHABLE_KEY_IN_THE_LOCAL_ENV_FILE
EXPO_PUBLIC_API_URL=https://impulse-inspect-dev-brodies-projects-42b5a416.vercel.app
```

The exact four values, including the active public key, are already saved in the
Git-ignored repository-root `.env`. This documentation placeholder is not the
key. Only the public/publishable key belongs in that file. No service-role or
OpenAI key belongs in Expo configuration.

The same four public values are also saved in the original checkout at
`C:\Users\Brodie\AssetTool\.env`, which is Git-ignored. Its previously clean
`main` checkout was switched to the development branch without discarding edits.

The Expo frontend currently runs locally; the Vercel development deployment
hosts the API. Web, native and API configuration target the Sydney development
Supabase project `upijkvzhlxxppnshowdy`. The rebuilt iOS bundle was inspected for
that project's URL and the injected `EXPO_PUBLIC_MODE` value `supabase`.

`MOCK · NO API SPEND` means the application is using the local mock workspace,
not the authenticated cloud workspace. Local SQLite databases are scoped by
user/organisation. Existing mock data remains in `impulse-demo-<DEMO_ORG>.db`;
signing in opens another database. Browser storage is separate IndexedDB on
each browser/origin. Signing in alone does not upload or download inspections.
The Supabase connection mode is independent of the AI provider: connected
devices can synchronise while hosted AI remains mock and paid processing locked.

## Reopen on the iPhone without deleting app data

The original working phone entry was identified as port **8083**, served from
the separate checkout **`C:\Users\Brodie\AssetTool`**. It was still on `main` at
`e5ea36d`, had no public `.env`, and its native bundle lacked cloud configuration
and import controls. Port 8082 served the updated Documents checkout. The owner
confirmed that the old Expo Go entry still displayed the original history.
Use the original 8083 entry when checking/importing that history. Both checkout
folders are retained; no device databases or media have been deleted.

Keep Expo Go, this project and its existing data installed. Do not clear Expo Go
storage, delete SQLite/media files or reinstall the app. Preserve the project
slug `impulse-inspect` and its bundle identifier. Save or stop any active
recording before reloading.

In Windows PowerShell, from the existing repository:

```powershell
Set-Location "$env:USERPROFILE\AssetTool"
git switch codex/cloud-development-setup
npx expo start --lan --port 8083 --clear
```

Only run this if Metro is stopped; the original 8083 launch is restarted during setup.
The `--clear` flag clears Metro's bundle cache, not device SQLite or evidence.
Use the new QR/Expo link on the same Wi-Fi. The setup-session LAN link is
`exp://192.168.50.33:8083`; it changes if the PC's address changes. Prefer reopening
the existing 8083 entry in Expo Go. After reopening, expect
**SUPABASE**, sign in with the existing app account, and select organisation
`f2a13e3d-a82e-496d-bd01-6239635c6e8c`.

## Explicit import and upload

1. In the signed-in inspection register choose **Review local mock inspections**.
   This only reads the old workspace on that device. It does not search other
   users' workspaces or upload data.
2. Select one small, non-sensitive inspection for the first test. Synthetic
   inspections remain synthetic; photographs actually taken in mock connection
   mode remain real evidence.
3. Choose **Copy N selected inspection(s)**. Current organisation membership is
   checked online. Every real photo/audio original must exist and match its
   stored SHA-256 before that inspection is copied. Pending capture journals
   block import until explicitly recovered. **Recover interrupted local captures**
   uses the existing capture recovery implementation.
4. Choose **Synchronise queue** to explicitly upload the copied inspections and
   private evidence. No AI request is made. On desktop, sign into the same
   account/organisation and select **Synchronise queue** to download them.

Import never moves, deletes, overwrites or reassigns the original mock records
or evidence. The authenticated snapshot has stable organisation-specific IDs;
its photos/recordings receive stable new manifest IDs and new storage paths.
Original local bytes stay in place and are referenced by the copy. Derivatives
can be prepared again; original derivatives are retained in the old workspace.
Synthetic flags, raw inspector notes, location/timestamps, manual report edits
and review states are preserved. Imported AI suggestions carry mock provenance
in the document, UI and report; import does not verify them.

Re-import skips an existing local/cloud snapshot, preserving edits already made
in the organisation. Later edits to the original mock record are not merged
automatically. An interrupted batch may leave completed copies on the queue;
retrying skips those copies. Resume uploads with **Synchronise queue**. A lost
save response is reconciled only when the cloud document matches exactly;
different revisions preserve local edits and surface a conflict. Existing cloud
evidence is immutable and duplicate upload retries compare checksums.

If the import list is unexpectedly empty on the iPhone, stop before creating
replacement data or resetting storage. It can indicate a different Expo Go
experience/project sandbox. The PC cannot inspect the phone's filesystem;
physical-device diagnosis remains necessary. The app does not erase that data.

**Inspect local history on this device** now reports only existing mock database
names/record counts and the current evidence-file count. Native inspection uses
a separate SQLite connection with `PRAGMA query_only=ON`; it does not migrate
schemas, read inspection contents, open other users' databases or send diagnostics
to the backend. A populated legacy mock database can be explicitly selected for
review. This screen cannot access another Expo experience's sandbox. The browser
variant reads only IndexedDB metadata for its own origin.

## Verify both directions on physical devices

1. Import one selected phone inspection and synchronise. On desktop synchronise
   and confirm the site, observation count, photo preview and voice playback.
2. On desktop change the site's description or an inspector note without AI,
   wait for local saving, and synchronise that inspection.
3. On the phone synchronise again. Confirm the edit and original photo/audio.
4. Revisit import and select the same source: expect **already imported**, with
   one organisation inspection and its unchanged original mock record.

Avoid simultaneous edits for this first test. Sync remains explicit; it does
not run automatically at sign-in or push live updates. Conflicts require manual
resolution and never silently overwrite dirty local records.

## Verification completed and remaining

65 automated tests passed, including read-only local diagnostics, exact-origin
CORS enforcement, import integrity, duplicate/import restart
behaviour, pending captures, lost save responses, corrupt downloads, tenant
scope and a two-store photo/audio/edit round trip. 16 capture/report browser
tests and eight authenticated-flow browser tests passed. The latter include
two isolated signed-in browser contexts importing, uploading/downloading media,
editing on desktop, pulling back, repeat-import prevention and unchanged source
IndexedDB. Those browser services are intercepted synthetic fixtures, not the
hosted Supabase service. TypeScript, emitted server smoke checks and web export
passed. A real desktop browser sign-in and authenticated hosted inspection
upload succeeded; the synthetic inspection `5225f974-c9cd-4bdd-842c-4ff9e697f3c7`
is retained as **Synthetic cloud sync verification**, revision 2. Its synthetic
photo is a labelled stub, not a Storage object. The hosted administrator API
loaded through the signed-in UI and showed the backend paid lock, USD 2/0.25
budgets, three-photo/60-second limits, zero operations and USD 0 expenditure.
The owner reopened the original 8083 entry, confirmed all four original local
inspections were visible, and reported successful copying/synchronisation.
Hosted SQL confirms **four imported inspections with four distinct source IDs,
four photo manifests, five audio manifests and nine private Storage objects**.
The evidence bucket remains private and AI jobs remain zero. Original mock
records/media were not deleted or moved by import. The remaining real-device
check is desktop authenticated media download/preview/playback and a desktop
edit pulled back to the iPhone. A fresh desktop sign-in is required before that
step; neither browser sessions nor private credentials are exported to automate it.

The deployed executable revision also passed [Linux CI](https://github.com/BrodieWicks/AssetTool/actions/runs/46329716348).

The compatible development backend is deployed from `8491637` to Vercel
deployment `dpl_MefPD5nhKqkZGyazQeaVStBDoHH7`, explicit staging target, Sydney.
The stable backend URL is unchanged. No production release was made.

The subsequent 8083/history-diagnostics revision is commit `98c6264`, deployed as
`dpl_HxNMYbu7kTiy7aeedtkBy6hMfoLE`. Preview/Development CORS now explicitly
allows `http://localhost:8082,http://localhost:8083`; other origins receive no
allow-origin header. Supabase JWT and organisation checks remain required.

No SQL migration is needed: optional import provenance is part of the existing
inspection JSON document. Existing schemas/grants/RLS and private storage stay
in force. The backend must use the updated domain schema before explicitly
processing imported snapshots. Capture, import, sync and report editing make
no paid AI calls.

## OpenAI key after sync verification

The supplied key must be entered by the owner directly into Vercel project
**impulse-inspect-dev → Settings → Environment Variables**, named
`OPENAI_API_KEY`, type **Sensitive/Secret**, target **Preview only**. Never send
the key in chat, commit it or put it in an `EXPO_PUBLIC_` variable. No OpenAI key
is currently configured in that project.

Keep `AI_ALLOW_PAID_PROCESSING=false` and organisation provider `mock`. Saving a
key alone does not enable processing. After the physical sync check, a separately
approved live test can enable the Preview backend flag/provider and redeploy,
with the existing USD 2 organisation / USD 0.25 inspection / 3 photos / 60 seconds
audio ceilings and explicit cost confirmation. No live request, purchase,
subscription change or paid processing is authorised by creating the key alone.
