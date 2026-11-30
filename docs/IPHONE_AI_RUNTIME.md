# iPhone processing runtime investigation — 30 November 2026

The owner clarified that the exception occurred after **Request AI**, before a
new estimate/paid-confirmation popup. No paid request was issued during debugging.

## Reproduced failure and scope

`processInspection` first flushes local writes, prepares derivatives from saved
originals, synchronises evidence, requests `/estimate`, and displays expenditure
confirmation. Only explicit confirmation can subsequently call `/process`.

Preparation marks the local inspection dirty. Synchronising an already-uploaded
original receives a duplicate response and downloads the existing immutable
object to compare checksums. This path called `Blob.arrayBuffer()` unconditionally.
The installed React Native 0.88.1 native Blob implementation does not implement
that method. A native-shaped Blob reproduces the TypeError. Historical evidence
downloads contained the same unsupported call.

Both paths now use `blobBytes`: native `FileReader.readAsDataURL` plus a local
base64 decoder, with a feature-detected browser Blob fast path. Existing objects
are still never overwritten; differing checksums still reject synchronisation.

`AbortSignal.timeout(240000)` was also unconditional. The installed React Native
runtime does implement it, so it is **not established as the cause on this phone**.
It has nevertheless been replaced with `AbortController`, a cleared timer and
caller-cancellation forwarding. The deadline covers response body parsing as well
as sending the request. No failed request is automatically resent.

Vercel Request Logs showed `/estimate` HTTP 200 at **12:03:40 AEDT** on the stable
development API, and no `/process` request in the inspected 30-minute window.
Application logs were empty because the previous server did not log these routes.
The original phone exception stack was unavailable; the reproduced native Blob
defect is a concrete pre-confirmation failure, while the precise device call site
still requires the refreshed phone test below.

The audit checked native file reads/writes, image manipulation and release calls,
sync, API dispatch, confirmation and report persistence. Browser globals are behind
web guards or platform files; Node-only dependencies remain in the backend.
Image preparation failures now stop processing before sync/estimate, retaining
originals and their recoverable local preparation state.

## Diagnostics and financial protection

Errors identify local saving, photograph preparation, synchronisation, estimate,
paid dispatch, applying results or report persistence. Console diagnostics contain
only stage, a controlled error code/type, HTTP status, request-outcome uncertainty,
runtime capability booleans and whitelisted source basenames/line numbers. Original
exception messages, absolute paths, URLs, credentials and evidence are not logged.

Cloud `/estimate` and `/process` completion logs contain only fixed route, method,
status and a server-generated request ID. They omit request bodies, headers,
query strings and inspection/customer identifiers.

The processing lock prevents concurrent taps. Existing fingerprints, durable jobs,
cached results, reservations and explicit expenditure confirmation remain in place.
Timeouts do not establish that a server request failed before dispatch; the UI
does not automatically retry. An uncertain provider outcome continues to require
accounting reconciliation. Failed local operations retain inspection/evidence data.

The USD 2 organisation lifetime / USD 0.25 inspection budgets, three-photo and
60-second audio ceilings are unchanged. `AI_FIRST_PAID_TEST_APPROVED=false`
remains enforced independently of the live provider configuration. No migration,
credential change, evidence deletion or paid API call is part of this fix.

Post-deployment verification initially found the first-test runtime flag set to
`true`, contrary to the earlier configuration record. Its existing Preview
environment variable was explicitly reset to `false` and the development backend
redeployed. No paid request was made during that interval. The application ledger
still contained zero jobs, zero expenditure and zero held reservations.

Final development deployment `dpl_C5Cpe48J9vLSYEgMBT1noTBtGx9V` runs executable
commit `06e5260`. Its stable `/ready` endpoint confirms key presence only, a closed
first-paid-test gate and the unchanged limits. An unauthenticated synthetic
`/estimate` probe returns 401 and produces the expected sanitised route log.
The subsequent log window also contains a `/process` 403; the ledger remains zero.
[Linux CI](https://github.com/BrodieWicks/AssetTool/actions/runs/46335124580)
passed for the fix. The original `C:\Users\Brodie\AssetTool` checkout was updated
and its port-8083 Metro server restarted with the cache cleared; the served iOS
bundle contains the new helpers and correct Supabase project configuration.

## Verification and physical iPhone refresh

Regression tests cover native Blob bytes and duplicate checksums, deadlines without
static AbortSignal methods, caller cancellation, response parsing, uncertain network
failures, redacted diagnostics and request-log privacy. Intercepted synthetic
desktop/mobile browser tests check estimate failure, explicit confirmation, no
automatic retry and retained records after reload. No real provider is contacted.

Run both browser suites sequentially: they share Playwright's output directory.
`npm run check`, `npm run test:e2e`, `npm run test:auth`, `npm run export:web`, and
`npx expo export --platform ios --platform android --output-dir dist-native`
verify the implementation. Hermes bundle compilation is not a physical device test.

On Windows **CMD**, stop the existing port-8083 Expo process with Ctrl+C, then:

```bat
cd /d "%USERPROFILE%\AssetTool"
git switch codex/cloud-development-setup
git pull --ff-only origin codex/cloud-development-setup
npx expo start --lan --port 8083 --clear
```

Keep the iPhone on the PC's Wi-Fi. Reopen the original port-8083 Expo Go entry or
scan its refreshed QR. Do not uninstall Expo Go or clear its application storage.
`--clear` resets Metro's bundle cache, not the phone's SQLite database or evidence.

1. Confirm SUPABASE mode and the existing inspections/photos/audio remain present.
2. Open a finished inspection within the configured allowances and tap Request AI.
3. Verify the cost-review popup appears; choose **Cancel processing**. This checks
   native preparation, duplicate evidence verification, sync and the free estimate.
4. If it fails, record the new stage-specific message. Sanitised diagnostic frames
   appear in the Metro console; never send tokens, private media or credentials.
5. Reopen the app and verify original photos and recordings still preview/play.

Physical Expo Go execution of the fix, interrupted native networking and actual
OpenAI responses remain unverified until those device checks and a separately
approved paid test. No automatic request is sent on app launch or reload.
