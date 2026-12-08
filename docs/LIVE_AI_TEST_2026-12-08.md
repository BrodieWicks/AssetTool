# Live AI testing checkpoint — 8 December 2026

## Credential blocker

Testing is incomplete. OpenAI rejects the backend's saved credential with HTTP
401 `invalid_api_key` for both configured model metadata requests. The diagnostic
uses `GET /v1/models/{model}` and performs **zero inference requests**. The saved
Secret was not retrieved, decrypted, printed or copied to local files. The owner
must replace `OPENAI_API_KEY` privately in the existing Vercel project's Preview
environment. No additional credits, budget increase or subscription change is
needed to fix credential validity. Funding and model entitlement remain unverified.

The first paid-capable text submission returned an uncertain failure. Its original
provider status was discarded by the old adapter, so the later credential diagnosis
does not conclusively reconcile that original request. It was not retried.

## Spending and reservations

| Measure                                        | Observed                                      |
| ---------------------------------------------- | --------------------------------------------- |
| Application recorded expenditure               | USD 0.000000000                               |
| Outstanding uncertain reservation              | USD 0.007839375                               |
| Assignment liability including reservation     | USD 0.007839375                               |
| Remaining assignment allowance after liability | USD 0.992160625                               |
| Paid-capable submissions                       | 1 of maximum 20; no successful paid inference |
| Dedicated test organisation lifetime cap       | USD 1.00                                      |
| Per-inspection cap                             | USD 0.25                                      |
| Existing development organisation lifetime cap | USD 2.00, preserved                           |

OpenAI project Analytics for 2–8 December showed zero tokens, zero requests and
USD 0.00 spend. This is the dashboard's displayed total, not a final invoice or
proof that an uncertain request can be released. The reservation remains held.
No OpenAI usage-reporting administration credential was requested or exported.

Journal: Git-ignored `server-data/live-ai/journal.json`. Job key:
`78fdc8a7a4ee7f3a5770649ffb537971c55d5eca271788793cd1d4d1e95a436c`.
The verifier persists its submission journal before dispatch, locks across
processes, counts reservations against the assignment budget, and blocks further
dispatch on any pending/uncertain submission. A crash leaves the lock for deliberate
review. Do not delete a lock or change journal state to enable a retry without
reconciling the database/provider history.

## Isolated fixtures

- Supabase project: `upijkvzhlxxppnshowdy`, `impulse-inspect-dev`, Sydney. It was
  paused and was restored to `ACTIVE_HEALTHY` without a plan upgrade.
- Test organisation: `134ebc80-9602-4555-b7cd-2372db0237e5`,
  **Impulse live AI acceptance 2026-12-08**. Only this organisation received test
  inspections, evidence, settings and membership changes. The owner's existing
  app administrator can select it with their usual account.
- Inspection: `64c90868-15f1-4fad-b6d3-4fb690d91652`,
  **Live AI acceptance fixture 2026-12-08**.
- Four observations: text only, photograph only, voice only, and mixed notes/photo/voice.
- Photograph: [Rusty Padlock.jpg, Garretttaggs, CC BY-SA 3.0](https://commons.wikimedia.org/wiki/File:Rusty_Padlock.jpg).
  The same public photograph is used twice under separate evidence IDs. Attribution
  and derivative changes are stated in the inspection and report.
- Voice: local Windows speech synthesis of “The door hinge has flaking paint.
  I did not test the door operation. Please arrange a closer inspection of the
  hinge.” Converted locally to AAC/M4A, 10.1481632653 seconds each, two recordings.
  This tests uploaded audio, not a physical microphone or a human accent.
- Original photo and audio SHA-256 digests were verified after downloading from
  the private bucket. Original evidence remains separate from derivatives.

## Required workflow results

| Requirement                          | Actual result                                                                                                                                                                                   |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Authenticated inspection creation | Passed using genuine Supabase password sign-in JWT and application save RPC                                                                                                                     |
| 2. Photo/audio upload and sync       | Passed private upload, duplicate upload/manifest, checksum download and desktop app pull                                                                                                        |
| 3. Image derivatives                 | Browser preparation and subsequent sync passed; hosted estimate also decoded and resized originals                                                                                              |
| 4. Cost estimate                     | Hosted voice estimate USD 0.0087315 for two operations; text quote USD 0.007839375; full-inspection UI quote USD 0.0263 for five new operations with one unresolved existing job                |
| 5. Genuine paid dispatch             | Attempted once; unsuccessful/uncertain. Credential blocker diagnosed without another inference                                                                                                  |
| 6. Visible assets/conditions         | Unverified: no successful model output                                                                                                                                                          |
| 7. Voice transcription               | Unverified: no paid transcription dispatched                                                                                                                                                    |
| 8. Professional AI rewrite           | Unverified: text-only attempt produced no result                                                                                                                                                |
| 9. AI categories/grouping            | Unverified; manual/default grouping renders                                                                                                                                                     |
| 10. Structured editable AI report    | Unverified; manual summary/finding edits passed                                                                                                                                                 |
| 11. Approve/export                   | One manual test finding approved; draft PDF exported through actual Chrome/Microsoft Print to PDF flow. Three other findings correctly remain unverified; full report approval remains disabled |
| 12. Usage/expenditure                | Uncertain job and USD 0.007839375 reservation persist in hosted database; zero usage recorded                                                                                                   |
| 13. Duplicate-charge prevention      | Live UI disables paid confirmation for unresolved job; no second job created. Successful paid-cache reuse remains unverified; automated cache/concurrency tests pass                            |

Missing authentication returns 401. Missing cost confirmation returns 409 without
creating a job. The test account cannot access the existing development
organisation's administrator API (403) or its inspection rows (RLS returns no rows).
The browser displayed a disabled **Confirm paid processing** and an unresolved-job
explanation. The confirmation was cancelled. Ordinary-user explicit confirmation
remains mandatory.

## Bugs resolved and deployment

The old provider adapter discarded rejection diagnostics, making billing-sensitive
failures difficult to investigate. It now logs a closed-vocabulary error code,
HTTP status and validated request ID only. Provider messages, evidence, headers
and credentials are never logged. Future uncertain jobs retain this safe diagnostic.
The existing uncertain job is preserved unchanged.

An administrator-only `POST /admin/:organisationId/provider-check` now checks model
metadata without running inference or creating billing jobs. Missing sessions and
non-administrators are denied. The route is explicit, never called during readiness,
capture, sync, estimate or export.

The live verifier initially used the Auth client's default global sign-out during
parallel free checks, invalidating other test sessions and producing intermittent
401s. It now signs out only its own session. This was a test-harness defect, not an
established application defect. The checks subsequently passed.

Linux CI also exposed a browser-test race: an initial asynchronous camera permission
read briefly rendered **Allow camera** despite the test pre-granting camera access.
The control could disappear between the test's visibility check and click, causing
two mobile tests to time out. Those tests now wait for the granted camera/video
state. This fixes test synchronisation; it does not claim physical iPhone coverage.

- Fix commit: [ee3497610748cea1608363427ae7685030f12477](https://github.com/BrodieWicks/AssetTool/commit/ee3497610748cea1608363427ae7685030f12477).
- Branch: `codex/cloud-development-setup`; `main` unchanged.
- [Development deployment](https://vercel.com/brodies-projects-42b5a416/impulse-inspect-dev/52kbDu7M5XE4DpkjThKW1xUNuF5F):
  `dpl_52kbDu7M5XE4DpkjThKW1xUNuF5F`, READY, explicit staging target,
  Preview secrets, Node 24, Sydney. Build phase approximately 21.8 seconds.
- [Stable API](https://impulse-inspect-dev-brodies-projects-42b5a416.vercel.app).
- The deployed first-paid-test flag was already true when readiness was checked,
  despite the older handover saying false. No budget or approval bypass was added.

Local verification: 79 automated tests, 16 synthetic desktop/mobile browser tests and
12 intercepted authenticated browser tests pass. TypeScript, emitted Node backend
smoke checks and web export pass. These automated providers are fake and do not
establish real AI quality. Actual desktop sign-in, cloud evidence, preparation,
uncertain confirmation and manual export were additionally exercised against the
development resources.

The first Linux run passed `npm run check` but timed out in those two mobile tests
(14 of 16 browser cases passed), so its later Auth suite/export were skipped.
The camera-race correction is recorded separately from the deployed backend fix.

## Example finding and report

There are **no AI-generated findings or AI-generated report examples** to provide
yet. They must not be fabricated. The exported three-page PDF is an explicit manual
fallback test, labelled DRAFT, with one manually approved finding:

> Manual test finding from inspector notes: flaking paint was recorded on the door
> hinge. Door operation was not tested. A closer inspection was requested.

The summary says live AI was blocked by an invalid credential. The photograph,
voice and mixed findings retain their evidence IDs and remain unverified. No
measurements, condition rating or compliance conclusion was added. The saved PDF
is local, outside Git history, at `server-data/live-ai/manual-fallback.pdf`.

## Measured timings and limits

- First text processing HTTP response: 1.528 seconds; failed, not model generation latency.
- Successful free voice estimate: 0.773 seconds.
- Deployed credential diagnostic: 1.077 seconds for both metadata checks.
- Unit/integration test run: 6.73 seconds; browser suites: approximately 60 and 47 seconds.
- Capture, image preparation and manual export were observed but not precisely timed.
- Successful AI processing/transcription latencies cannot be reported yet.

Physical iPhone camera/microphone capture, native playback, interrupted native
networking, native sharing, model entitlement, funded inference, visual accuracy,
transcription accuracy and successful live caching all remain unverified. Existing
Supabase advisor findings include leaked-password protection disabled, intentional
membership-checked security-definer RPCs, and performance advisories. No unrelated
auth, RLS, schema, budget or hosting changes were made.

## Resume and final physical iPhone acceptance test

First replace the existing **Preview-only Secret** `OPENAI_API_KEY` privately in
[the development Vercel settings](https://vercel.com/brodies-projects-42b5a416/impulse-inspect-dev/settings/environment-variables).
Do not paste any key into chat, source, Expo `.env`, screenshots or GitHub. Tell the
agent when it is saved. The agent must redeploy staging, repeat the free model check,
review the uncertain reservation and continue the remaining authorised live cases.
Do not use the held inspection to force a retry or increment generation blindly.

The final paid iPhone acceptance remains **pending those desktop live tests**.
When the backend has passed and the assignment ledger has remaining allowance:

1. Keep the existing Expo Go app data and original phone history. In Windows CMD,
   stop the original port-8083 Metro process with Ctrl+C, then run:

   ```bat
   cd /d "%USERPROFILE%\AssetTool"
   git switch codex/cloud-development-setup
   git pull --ff-only origin codex/cloud-development-setup
   npx expo start --lan --port 8083 --clear
   ```

2. Keep PC and iPhone on the same private Wi-Fi. Reopen the original port-8083
   Expo Go entry or scan its fresh QR. Do not uninstall Expo Go or clear app storage.
3. Sign in with the existing app account; select **Impulse live AI acceptance
   2026-12-08**. Create a **new** inspection named `iPhone acceptance YYYY-MM-DD`.
4. Capture four observations: one photo without notes; one short voice recording
   without text/photos; one rough text note; and one photo plus short voice and rough
   notes. Use harmless objects and no people or private details. Keep within three
   photos and 60 total audio seconds. Speak a known sentence and retain it for comparison.
5. In airplane mode, close/reopen the inspection. Verify text, original photo
   previews and audio playback persist. Restore networking, finish, synchronise,
   then download that inspection on the desktop and compare evidence.
6. Tap **Request AI processing**. Check preparation/sync succeeds and the cost popup
   appears. First choose **Cancel processing** and verify no new job/usage is recorded.
7. Request a fresh estimate. Confirm only if estimate plus prior inspection usage
   is at most USD 0.25, assignment liability stays at most USD 1.00, and the total
   authorised paid submissions stays below 20. Otherwise stop; do not raise limits.
8. Tap **Confirm paid processing** once. Keep the app open. If a failure has an
   uncertain outcome, stop and report its stage; do not repeatedly tap or regenerate.
9. Compare photo asset/visible-condition descriptions to originals and transcripts
   to the spoken sentences. Check rough notes are preserved, references are correct,
   groupings make sense and no unsupported measurements/conclusions appear.
10. Edit each finding, approve it deliberately, edit the report summary, mark the
    report reviewed, export and use the native Share sheet to save the PDF to Files.
    Open the saved file and inspect every page, photo and approval label.
11. Explicitly process unchanged inputs again only after reviewing a zero-new-operation
    quote; verify cached results and unchanged hosted job count/expenditure. Do not
    use Regenerate for this duplicate test.
12. Reopen and synchronise once more. Verify approved edits appear on desktop and
    originals/audio are still present. Record phone/iOS/Expo versions, stage messages,
    elapsed times and the final application usage totals without sharing credentials.
