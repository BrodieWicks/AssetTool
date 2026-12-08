# Live AI validation report — 8 December 2026

Desktop and hosted development testing passed all thirteen requested workflow stages with genuine OpenAI processing. Physical iPhone acceptance remains pending the checklist below. The scope is a small controlled fixture, not field accuracy validation.

## Expenditure and reservations

| Record                                                        |                                            USD / count |
| ------------------------------------------------------------- | -----------------------------------------------------: |
| Application recorded cost at configured conservative rates    |                                          0.00326222449 |
| Outstanding reservation from the original invalid-key attempt |                                            0.007839375 |
| Assignment liability including that reservation               |                                          0.01110159949 |
| Remaining USD 1 assignment allowance after liability          |                                          0.98889840051 |
| Latest OpenAI Spend dashboard display                         |                                                 0.0024 |
| Earlier downloaded OpenAI cost CSV snapshot                   |                                                0.00165 |
| Processing submissions counted conservatively                 |                                                11 / 20 |
| Provider operations, including the uncertain attempt          |                                                     11 |
| Job states                                                    | 9 succeeded, 1 failed with reported usage, 1 uncertain |

The application value is `usage.estimatedUsd`, computed from provider-reported tokens and server-measured audio duration using the configured conservative price schedule. It is not a provider invoice. The OpenAI dashboard and exported CSV are separate provider-side snapshots taken at different times; they have not been reconciled into a final invoice. Neither snapshot replaces the held reservation or justifies treating an uncertain outcome as free.

All testing stayed within USD 1 cumulative, USD 0.25 per inspection and 20 submissions. The dedicated test organisation is capped at USD 1; the existing development organisation retains its USD 2 lifetime cap. No credits were purchased, budgets increased, subscriptions upgraded or unrelated projects changed.

Four of the eleven counted submissions were cache-only and created no new provider operation. The eleven provider operations comprise ten settled operations plus the original uncertain attempt. The settled ledger records 5,476 reported input tokens, 2,111 reported output tokens and 20.2963265306 measured audio seconds. The transcription endpoint did not report token counts; those entries explicitly say `tokenReporting: unavailable`.

The held original job is `78fdc8a7a4ee7f3a5770649ffb537971c55d5eca271788793cd1d4d1e95a436c`. It was never retried or released. Its original provider status was discarded by the old adapter, so its billing outcome remains unresolved despite the later invalid-key diagnosis. Successful tests used a separate inspection after the owner replaced the key; all liabilities remain counted together.

The Git-ignored `server-data/live-ai/journal.json` records every submission before dispatch. The verifier locks across processes, blocks unacknowledged submissions, rejects retries of uncertain inspections and counts existing reservations against the cumulative ceiling. A fresh independent inspection does not reset the assignment journal or budget. The backend retains its own transactional reservations, operation limits and organisation isolation.

## Test resources and evidence

- Supabase: `impulse-inspect-dev`, `upijkvzhlxxppnshowdy`, Sydney. Restored from paused to healthy without changing plan.
- Vercel: `impulse-inspect-dev`, `prj_RNPyW2VPL0e4UuAm1CBMwOqMVgoG`; explicit **staging** target with Preview secrets, Node 24, Sydney.
- Test organisation: **Impulse live AI acceptance 2026-12-08**, `134ebc80-9602-4555-b7cd-2372db0237e5`. The owner's usual app account has access.
- Successful inspection: **Live AI acceptance — replacement key 2026-12-08**, `e1eacac5-b325-4f6a-8684-2899e2ba5b3a`. Revision 13, approved, four approved findings.
- Original held inspection: `64c90868-15f1-4fad-b6d3-4fb690d91652`, preserved with its manual fallback report.
- Existing development organisation: `f2a13e3d-a82e-496d-bd01-6239635c6e8c`. Its seven existing inspections and USD 2 setting were preserved; test writes were restricted to the dedicated organisation.

The photograph is [Rusty Padlock.jpg by Garretttaggs, CC BY-SA 3.0](https://commons.wikimedia.org/wiki/File:Rusty_Padlock.jpg). It is reused under separate evidence IDs in the photo-only and mixed observations. Attribution and resizing/metadata-removal changes appear in the inspection and exported report. Original SHA-256 checksums were verified after private upload and download.

The two 10.1481632653-second AAC/M4A files contain locally synthesised speech: “The door hinge has flaking paint. I did not test the door operation. Please arrange a closer inspection of the hinge.” This tests real transcription of uploaded audio, not a physical microphone or a human accent. No private photographs, personal speech, precise locations or existing inspection evidence were used.

## Required end-to-end checks

| Requested stage                        | Tested result                                                                                                                                                                                                                                                                                 |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Authenticated inspection            | Genuine Supabase password sign-in, signed JWT and application save RPC created the dedicated inspections.                                                                                                                                                                                     |
| 2. Upload and synchronise photos/audio | Private Storage upload, duplicate upload, immutable manifests, checksum download and desktop app pull passed.                                                                                                                                                                                 |
| 3. Image derivatives                   | Browser preparation/sync passed; hosted estimates decoded verified originals and prepared resized AI copies. Originals remained separate.                                                                                                                                                     |
| 4. Cost estimate                       | Free estimates created no jobs. In-app final quote was USD 0.024004625 for three new operations plus three cached operations; actual recorded increment was USD 0.000594. Bounds, remaining allowances and measured audio were used.                                                          |
| 5. Confirm and execute paid processing | The actual app cost popup was cancelled once with no new jobs, then explicitly confirmed once. Genuine OpenAI results appeared in the app.                                                                                                                                                    |
| 6. Image asset/condition recognition   | Photo-only output identified a padlock and metal grille, described visible surface discoloration/apparent corrosion and cited the correct photo ID. Compared with the source image.                                                                                                           |
| 7. Voice transcription                 | Voice-only transcript matched the supplied sentence. Mixed transcription also passed and was reused during regeneration.                                                                                                                                                                      |
| 8. Professional rewrite                | Rough shelf notes were rewritten professionally while the original notes/source quote remained intact.                                                                                                                                                                                        |
| 9. Categorise/group                    | Live outputs produced `asset` and `workmanship` categories, section/group labels, summaries, limitations and cautious follow-ups. The report structure rendered them. Each observation was its own group in this fixture; multi-observation semantic merging is not established by this test. |
| 10. Structured editable report         | All four live suggestions passed the structured contract; the actual app copied AI drafts into editable fields. Findings and summary were edited before approval.                                                                                                                             |
| 11. Approve/export                     | All four findings were explicitly approved and the report marked reviewed. Approved state and edits synchronised to Supabase revision 13. Actual browser export produced a five-page PDF; all pages were rendered and visually inspected.                                                     |
| 12. Usage/expenditure                  | Hosted jobs, reported tokens, measured audio, conservative cost and held reservation were checked through API, database and administrator UI. Provider spend was independently inspected.                                                                                                     |
| 13. Duplicate charges                  | Individual text/photo/voice requests returned cached results with unchanged cost. Final unchanged full-inspection request returned all four cached, zero new operations and unchanged job count, expenditure and approved revision.                                                           |

Missing authentication returned 401, missing cost confirmation returned 409 and foreign-organisation admin access returned 403. RLS hid the existing organisation's inspection rows from the isolated account. The unresolved original inspection showed a disabled paid-confirmation button. Ordinary users still must explicitly confirm a current estimate; saving, capture, sync, image preparation and export do not trigger paid AI.

## Failures, fixes and safe recovery

1. **Invalid saved API credential.** The first paid-capable request failed without usable diagnostic details. A subsequent no-inference model metadata check returned 401 `invalid_api_key` for both models. The owner privately replaced the Preview Secret. After redeployment, both models authenticated successfully. No key was retrieved from Vercel or put in source/client configuration.
2. **Discarded HTTP diagnostics.** Commit `ee34976` added an admin-only model-access check and safe provider error diagnostics. Only a recognised error code, HTTP status and validated request ID are exposed; provider messages, evidence and credentials are excluded. Reservations remain held on uncertain outcomes.
3. **Rejected mixed-input draft.** One completed mixed analysis failed output validation. Its reported cost USD 0.000263375 was recorded and not erased. The old generic handler did not retain which validation rule rejected it, so the exact original cause cannot now be established. Commit `a6387fc` added stable validation reason codes and clarified exact source-quote copying, photo-only visibility references and separation of photo versus spoken assets. One explicit new generation then passed, reused the paid transcript, and correctly distinguished the pictured padlock from a hinge mentioned only in audio. This is a successful retest, not proof that probabilistic model output can never be invalid.
4. **Test-session sign-out race.** The verifier's initial global sign-out invalidated parallel free-check sessions. It now signs out only its own session. Subsequent authentication/isolation checks passed.
5. **Mobile browser-test permission race.** A briefly rendered Allow camera control could disappear before the test clicked it despite pre-granted permission. Commit `ebde988` made tests wait for the granted camera/video state. The two affected cases passed three consecutive local repetitions and full Linux CI.
6. **Verifier persistence.** The final cache-only check verifies data without resetting the approved report. The test journal retains all inspections, failed costs and reservations when continuing with independent fixtures; it never resets the cumulative allowance.

No automatic retry was made after the unknown billing outcome. The mixed generation retry was explicit only after its failed result had known reported usage. Its audio was cached, so it was not transcribed or charged twice.

## Example generated findings

These excerpts are actual model output, before the separate controlled-test edits/approvals:

- **Photo only:** “A padlock is visibly secured through a metal grate. The padlock body and nearby metal components show surface discoloration and apparent corrosion; the image does not establish their condition beyond what is visible.” Category `asset`; photo visibility `clear`; photo evidence ID retained.
- **Voice only:** “The unverified transcript reports flaking paint on a door hinge. Door operation was not tested.” Category `workmanship`; audio evidence ID retained.
- **Text only:** “Inspector notes report scuffing to the shelf finish along the front edge. The shelf was not load tested, and the notes request an inspector check of the finish.” Source quote preserves the original rough note.
- **Mixed:** “The transcript separately reports flaking paint on a door hinge and that door operation was not tested, but the image does not show a hinge.” Both relevant photo/audio IDs are cited; the draft does not infer that the pictured lock is the spoken hinge.

Every AI suggestion still has `reviewRequired: true`. No dimensions, structural capacity, condition ratings, compliance conclusions or tenant liability were inferred.

## Example report artifacts

- `server-data/live-ai/ai-assisted-report.pdf`: actual five-page app export, controlled test findings approved after editing, with unverified AI sections/transcripts separately labelled. All five rendered pages passed visual inspection.
- `server-data/live-ai/ai-assisted-report.html`: editable HTML using the application's report renderer and checksum-matched photograph copies.
- `server-data/live-ai/ai-assisted-report.json`: editable structured snapshot of the approved cloud inspection, without local evidence URIs or credentials.
- `server-data/live-ai/manual-fallback.pdf`: earlier three-page manual fallback, retained rather than overwritten.
- `server-data/live-ai/provider-cost-snapshot.csv`: earlier provider cost export; not a final invoice.

The report is clearly labelled as a controlled acceptance test. Its manual summary says the drafts were checked against supplied notes, the public reference photograph and known synthesised speech, and that no real-site engineering assessment was performed.

## Processing times

| Request                                                  | Measured HTTP time |
| -------------------------------------------------------- | -----------------: |
| Original invalid-key/uncertain text attempt              |             1.53 s |
| Successful text-only processing                          |             4.16 s |
| Successful photo-only processing                         |             4.38 s |
| Successful voice-only transcription + analysis           |             3.98 s |
| Mixed attempt whose draft was rejected                   |             6.99 s |
| Successful explicit mixed generation, reusing transcript |             5.00 s |
| Cached individual requests                               |        0.43–0.69 s |
| Cached full inspection, all four results                 |             1.48 s |

The final in-app request succeeded, but its HTTP latency was not measured independently. Journal arm/settle timestamps include tool and review time and must not be presented as processing latency. Capture, preparation, download and PDF export were observed but not precisely timed.

## Commits, deployment and verification

- Branch: `codex/cloud-development-setup`; `main` unchanged.
- [ee34976](https://github.com/BrodieWicks/AssetTool/commit/ee3497610748cea1608363427ae7685030f12477): safe provider diagnostics and initial budget journal.
- [5785237](https://github.com/BrodieWicks/AssetTool/commit/5785237): initial credential-blocker checkpoint.
- [ebde988](https://github.com/BrodieWicks/AssetTool/commit/ebde98845d378848f2538267f0522965234406fe): mobile camera-test race correction.
- [a6387fc](https://github.com/BrodieWicks/AssetTool/commit/a6387fcbca5bbe17c0e9bc9b5ef3511cad8b3dbd): mixed-source prompt, safe validation diagnostics and cumulative reservation guards.
- Executable backend: `a6387fc`, [deployment dpl_7aLefzRtbjpbjPxFENfRJCZgu1xF](https://vercel.com/brodies-projects-42b5a416/impulse-inspect-dev/7aLefzRtbjpbjPxFENfRJCZgu1xF), READY, explicit staging, Sydney. Build phase approximately 26.9 s.
- New-key deployment before that fix: `dpl_6mhHu5HThBP856WHG1jkrEFgPoBW`, READY, executable `ebde988`.
- [Stable development API](https://impulse-inspect-dev-brodies-projects-42b5a416.vercel.app).
- [Linux CI for a6387fc](https://github.com/BrodieWicks/AssetTool/actions/runs/47964895707) passed the complete pipeline.

Local verification passes: 83 automated tests, 16 synthetic desktop/mobile browser tests and 12 intercepted authenticated browser tests, TypeScript, emitted Node smoke checks and web export. The authenticated browser suite was repeated after live processing changes. Fake-provider tests establish regressions only; the independent live cases above establish the reported OpenAI behaviour.

## Remaining limitations

Physical iPhone camera/microphone capture, native playback, real accent/noise transcription, interrupted native networking, native share/export and phone-to-desktop-to-phone round trips remain unverified in this assignment. Only one distinct public photograph and one distinct synthesised sentence were used. Broader asset types, poor lighting, damaged images, accents, long audio, large/concurrent inspections and load behaviour need further testing.

The first uncertain request still needs a billing-supported reconciliation before that inspection can process again. The original mixed rejection's exact rule was not recorded. Provider invoice reconciliation remains outstanding. Successful inspection processing has reached its configured ten-operation allowance; use a fresh inspection for the phone test, not further generations of this one.

The automated grouping result validates category/section/group fields and report rendering, not semantic merging across several observations. AI accuracy is probabilistic and all ordinary findings require human review. Existing Supabase advisor findings (including leaked-password protection disabled, intentional membership-checked security-definer RPCs and performance advisories) were not expanded into unrelated auth/schema work.

## Exact final physical iPhone acceptance test

1. Keep the original Expo Go app data and inspection history. On Windows CMD, stop the original port-8083 Metro process with Ctrl+C, then run:

   ```bat
   cd /d "%USERPROFILE%\AssetTool"
   git switch codex/cloud-development-setup
   git pull --ff-only origin codex/cloud-development-setup
   npx expo start --lan --port 8083 --clear
   ```

2. Put PC and iPhone on the same private Wi-Fi. Reopen the original port-8083 Expo Go entry or scan its fresh QR. Do not uninstall Expo Go or clear storage. Sign in with the usual app account and select **Impulse live AI acceptance 2026-12-08**.
3. Synchronise and open **Live AI acceptance — replacement key 2026-12-08**. Verify its four approved findings, two photo references, two audio recordings, original previews/playback, edited summary and reviewed report arrive on the phone. Do not regenerate it.
4. Create a new inspection called `iPhone acceptance YYYY-MM-DD`. Add four observations: photo only; short voice only; rough text only; photo plus short voice and rough text. Use harmless objects, no people/private details, at most three photographs and at most sixty audio seconds total. Retain the exact spoken words for comparison.
5. Enable airplane mode, close/reopen the inspection and verify notes/photos/audio persist and play. Restore networking, finish and synchronise. Download it on desktop and compare evidence before paid processing.
6. Tap **Request AI processing**. Verify native preparation, duplicate evidence verification, sync and cost-review popup. Select **Cancel processing** once and verify the administrator job count/cost do not increase.
7. Request a fresh estimate. The assignment starts this phone phase at **11 of 20 counted submissions**, USD **0.01110159949** liability including the old held reservation. Record every confirmation from number 12 onward. Confirm only if the quote plus prior inspection cost is at most USD 0.25, assignment liability plus the quote stays at most USD 1 and the twenty-submission ceiling is respected. The existing organisation lifetime limit stays USD 2; do not raise any limit. If another test has since run, refresh the accounting first.
8. Tap **Confirm paid processing** once and keep the app open. If any response is uncertain, stop and report the stage; do not repeat taps, force regeneration or clear its reservation.
9. Compare photo asset/condition descriptions against originals and transcripts against spoken words. Check original notes, evidence IDs, categories/groups, limitations and the separation of visual versus spoken information. Reject unsupported claims.
10. Copy/edit drafts into inspector findings, approve deliberately, edit the report summary and mark the report reviewed. Export, use the native Share sheet to save to Files, open the saved PDF and inspect every page/photo/approval label.
11. For duplicate-charge acceptance, request processing again with unchanged input. Review a zero-new-operation quote and explicitly confirm it, counting that submission too. Verify all results cached and unchanged job count/cost. Do not use **Regenerate** for this check.
12. Reopen, synchronise and confirm approved edits appear on desktop. Make one harmless report-summary edit on desktop, synchronise, then refresh/synchronise on the phone and verify it arrives without losing originals. Record iPhone/iOS/Expo versions, stage errors, elapsed times and final usage totals without sharing credentials.
