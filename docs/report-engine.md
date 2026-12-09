# Report engine handover — 8 December 2026

## Report layout v2 — 9 December 2026

New reports use the redesigned finding bars, shaded action and limitation panels, and compact photo rows. In Report review, mark a photograph for full width when it needs more detail. Long finding text retains its reference at continuation blocks. Word and browser PDF both repeat overview headers across page breaks. The two formats paginate independently.

Administrators can upload, align, size, crop, restore or remove the logo, header and footer independently. Each image can repeat or appear only on page one. Branding images retain their aspect ratio and stay in the private organisation bucket. Crops are stored alongside immutable originals. Drafts and new issued revisions refer to those immutable files. Issued v1 revisions still use their original layout.

Migration `20261208052511_report_layout_v2.sql` applies the new template version to newly issued revisions. The supplied test PNG was uploaded in the dedicated test organisation, where byte-for-byte retrieval, crop and restore, anonymous read denial, foreign organisation write denial, and snapshotting both image references were verified. Revised examples are generated in `server-data/report-engine/examples` with `npx tsx scripts/report-examples.ts`; pass the logo path as the first argument, or use the private-storage verification script to populate its default PNG fixture. Original source records and paid AI processing are unaffected by formatting.

The report engine uses deterministic approved content, without provider calls. Original evidence and unverified AI drafts remain separate from client reports. The attached master template informed the A4 layout, green palette, metadata, overview table, detailed findings and review sections.

## Architecture

- `reportSettings.ts`: validated branding and explicit report/finding fields, template registry and future Basic/Professional/Business capability definitions. No payments or active subscription paywalls.
- `reportModel.ts`: approved-content projection. Customer/site map to client/site. Location uses inspector-entered area/room. Date, inspector and reference are explicit; missing values remain unspecified. Summary, scope and limitations require report-level approval.
- `report.ts`: client HTML/PDF plus a separate detailed HTML audit renderer. UI audit export is JSON with original notes, AI drafts, evidence identifiers and hashes.
- `reportDocx.ts`: genuine editable OOXML using docx 9.16.2, with paragraphs, headings, tables, embedded images, headers, footers and PAGE/NUMPAGES fields.
- `reportPdf.ts`: native PDF page-number stamping after Expo print, since WebKit lacks reliable CSS margin boxes. Full custom footer appears after native report content; short references/page numbers repeat. Desktop PDF uses margin boxes.
- `ReportControls.tsx`: explicit approvals, grouping, exports and issued revision history. Edits invalidate report approval. Historical evidence downloads validate organisation/path and original checksum.
- `ReportBranding.tsx`: administrator screen, private immutable logo/header uploads, colours, three font families, ABN/contact/title/footer/disclaimers and live sample preview. Database RLS enforces administrator writes.

Finding approval confirms edited asset, category, actions, limitations and captions alongside verifiedText. AI suggestions never automatically populate approved metadata. Original evidence is unchanged.

## Historical reports

Development migrations `20261208034430_report_engine` and `20261208035531_snapshot_reviewed_branding` were applied to `upijkvzhlxxppnshowdy` only. Issued records snapshot source document, reviewed branding, template version, issuer, source revision and issue time. They have no client update/delete grants. Issuance locks the source, checks membership/revision/approval and reuses an existing issue for the same source revision. Private branding assets have no overwrite/delete policies. Future renderers must retain version 1 when adding new template versions.

## Verification

- 89 unit/database tests passed, with type checking and emitted server/auth smoke checks.
- 16 desktop/mobile workflow tests passed, including offline Word download and PDF export without processing requests. Two additional desktop/mobile branding preview checks passed. Twelve intercepted authenticated workflow tests passed.
- Zero, one, ten and 100 observations generated editable DOCX and PDF stress documents. PDF page counts were 2/2/9/44; generation times approximately 347/245/288/357 ms. The larger cases include long descriptions spanning pages. Stress files were structurally checked, not manually reviewed on every page.
- Industrial/residential examples use synthetic approved content and a previously authorised public padlock photograph. Scenarios cover photo-only, voice-only, text-only and mixed input, with multiple landscape/portrait images. Rotation is labelled as a demonstration. All example PDF and Word-rendered pages were visually inspected. Final Word versions have four pages and browser PDFs five; pagination is content-dependent.
- Microsoft Word opened, rendered, edited, saved and reopened generated DOCX successfully. ZIP/XML checks confirm editable paragraphs/tables/page fields without document protection.
- Real authenticated development Supabase save/issue/read/reissue/update-denial passed. Latest synthetic inspection: `c1bce695-34b7-4829-97b9-f36f863bd363`; issued record: `35a84d7d-4c44-4407-88d8-ecd086c69aa9`. Branding matched the reviewed snapshot. PostgreSQL tests cover foreign-organisation isolation and branding changes leaving issued content unchanged.
- Web export and iOS Hermes bundle compiled. Native PDF stamping was tested against a two-page PDF. Physical iPhone execution remains untested.
- Additional paid AI calls: **0**. Additional AI expenditure: **USD 0.00**. Existing limits and outstanding reservations were not modified.

Fixed during verification: AI drafts leaking into client output, absent metadata approval controls, CSS footer spill/overlap, Metro/Node module resolution mismatch, title font inconsistency, orphan headings and empty optional header text.

The first report deployment exposed a further Vercel runtime import failure despite a successful build. Shared validation schemas were moved into the dependency-free domain module, and a regression check now rejects TypeScript runtime import specifiers there. The replacement deployment must pass live health and unauthenticated processing checks before handover.

Example finding: “Surface corrosion is visible on the padlock shackle. Lock operation was not tested.” Another example explicitly distinguishes the photographed padlock from a separate hinge voice note.

Examples are in `docs/report-examples/`. Photograph: Rusty Padlock, Garretttaggs, CC BY-SA 3.0, https://commons.wikimedia.org/wiki/File:Rusty_Padlock.jpg . No new AI analysis was used. Client/site/inspector values are explicitly synthetic.

## Remaining limitations

- Direct Google Docs opening has not been exercised in a signed-in Google account. Standard DOCX constructs are used; fonts and pagination can vary. Google Docs API integration and uploaded templates remain future work.
- Only the versioned master template exists. Plan capabilities are architecture definitions, not active paywalls.
- Branding upload/edit and issuance require connectivity. Cached inspection content and hydrated branding export offline in a loaded browser session/native app. Cold browser startup is not an installed offline PWA; historical issue lists are fetched online.
- Preview is a sample branding card, not a paginated Word preview. Fonts are Arial, Calibri and Times New Roman, with device substitution possible. PDF and Word share content/palette, not identical pagination.
- New fields are optional for backward compatibility. Existing approvals do not silently approve AI metadata or missing report-level fields. No inspector identity is inferred.
- Issued snapshots preserve source content/assets, not a digitally signed binary. Native repeated footer uses a compact reference and simplifies unsupported WinAnsi characters; full footer remains in the native report body.
- Native sharing, physical iPhone branding upload and native PDF visuals need acceptance. Bundled LibreOffice was absent; installed Microsoft Word rendered DOCX instead.
- The pre-existing Supabase leaked-password protection advisory remains unrelated. No critical project issues were reported after migration.

## Physical iPhone acceptance — no paid processing

1. In PowerShell, open this checkout at `C:\Users\Brodie\Documents\5. Projects\Impulse Engineering\App\Asset Management Inspection`. Run `npm ci`, then `npx expo start --lan --port 8082`. Scan the QR code using a development client/Expo Go compatible with this Expo SDK, on the same Wi-Fi. Avoid an older checkout serving port 8083.
2. Sign in, select the dedicated test organisation and open **Report branding** as administrator. Enter synthetic branding, upload a PNG logo/JPEG header from Files, check preview, save and reopen.
3. Create a new dedicated test inspection. Capture landscape and portrait photos in one finding, plus separate voice-only, text-only and mixed observations. Finish, synchronise and prepare evidence. Do not request/regenerate AI drafts for this report test.
4. In **Report review**, manually edit verified text, asset, category, action, limitation and captions. Approve included findings. Leave another pending, export a draft and confirm exclusion/draft status; reject that observation when ready.
5. Enter reference, actual inspector/date, scope, limitations and edited summary. Load branding for the draft. Tap **Approve report summary and scope**. Export Word/PDF through native sharing. Open PDF in Files and DOCX in Word, or import into Google Docs. Check every page, photo aspect ratio, captions, footer/page fields and absence of UUIDs/hashes/drafts. Edit a sentence/table cell in Word, save and reopen.
6. With inspection/photos/branding loaded, enable airplane mode and export both formats. Confirm retained content. Restore connectivity and synchronise; issuing requires online access.
7. Issue an immutable revision. Change organisation branding and re-export that issued revision; its old branding must remain. Edit current report content and confirm approval clears. Reapprove, synchronise and issue the next revision.
8. Check non-admin branding access and organisation switching. Export audit JSON and confirm original identifiers/hashes remain there.
9. Compare AI expenditure before/after: reporting must add no jobs, costs or reservations. Record iOS/app versions and any failing acceptance step.
