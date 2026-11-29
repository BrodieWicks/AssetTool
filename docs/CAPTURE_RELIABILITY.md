# Capture reliability and deferred processing

## Root cause and file ownership

The installed Expo SDK 58 declares `File.copy`, `File.move` and `File.write` as asynchronous promises. The previous native retain/write helpers did not await copy/write before returning the destination. ImageManipulator could therefore attempt renderAsync on a file that did not yet exist, matching the reported iOS Code 260 failure. The source inspection identified this race; the fix has not yet been verified on a physical iPhone.

The helpers now await copy/write/move, check source/destination existence and size, verify copy SHA-256, validate JPEG markers and native image decoding, and use a staged `.part` file followed by a completed move. Failed stages are removed. Existing non-empty originals are never overwritten with different bytes. Browser capture explicitly requests JPEG: Expo web otherwise defaults to PNG, which must not be stored with a JPEG label.

New native records use `evidence://filename` identifiers. Files are resolved under the current `Paths.document/evidence` directory when read or displayed. Existing absolute `/Documents/evidence/...` URIs are rebased to the current container, avoiding stale iOS sandbox prefixes. Filenames are validated; arbitrary traversal is rejected. This cannot recover files already deleted by an OS/app-data reset or missing from the previous buggy capture.

## Capture journal and recovery

SQLite/IndexedDB schema version 2 adds a separate capture-intent journal without deleting existing records. Before copying, the intent records inspection, observation, capture ID, source URI and evidence metadata. After the original is verified, its stable URI/checksum are checkpointed, then the inspection record is saved and the journal entry completed. Recovery reuses the same observation/evidence IDs and deterministic destination.

There is no transaction spanning SQLite and the filesystem. The journal closes that recovery gap: a copied original remains associated with its pending intent if record persistence fails, and a record committed before journal completion is deduplicated on recovery. Interrupted `.part` writes can be retried. Recovery runs when the workspace opens; Retry captured photos is also available. Failed recovery remains journalled with an error instead of silently dropping evidence. A source lost before any durable copy cannot be reconstructed; attachment success is never shown for that state.

Camera attachment retry retains the shutter ID and cached frame until success. Completed journal entries retain a permanent original-file manifest (capture ID, inspection/observation, stable URI and checksum) and are excluded from pending recovery. Their temporary camera source URI is cleared. Removed attachments are detached from the editable observation; originals and their completed manifests remain intentionally retained. Original retention is not a garbage-collection policy. OS-owned camera caches and intentionally archived originals are not recursively deleted.

## Capture and preparation boundaries

Capture verifies/persists the original and observation only. It never calls ImageManipulator, transcription or a provider. Confirmation and best-effort haptics follow successful persistence. JPEG decode/checksum work remains part of verifying the original; compression is deferred.

Explicit preparation creates a local derivative under the same evidence ID and records pending/ready/failed state. A failed derivative does not remove the original or evidence record. Retry uses a deterministic derivative filename. No automatic paid retry is attached to preparation. New sync manifests upload originals independently of local derivatives; immutable legacy derivative paths remain supported. The backend builds its own metadata-stripped provider copy from checksum-verified original bytes. Reports use a derivative where available, otherwise the original; missing previews retain a visible evidence reference.

## Location

Location permission/watch/last-known access runs separately from shutter persistence. Capture uses a cached device reading no older than two minutes or records no location. It does not wait for a new GPS fix. The stored reading includes accuracy, reading timestamp and provenance. Old records retain their original coordinates with legacy/unknown-time labelling. These coordinates describe the device, not an indoor room or precise asset position. Accuracy limitations remain visible; location failure does not fail attachment.

## AI drafts and expenditure

The structured contract retains the exact original source quote but adds professional descriptions, likely asset type, category, section/group labels, executive-summary text, suggested follow-ups, limitations and supporting evidence IDs. Original notes, audio and returned transcripts are separate from generated prose. Each observation's photo set can be grouped; report structure groups observations by proposed section/group without merging or deleting evidence.

Every generated item remains unverified. Copying an AI draft into the inspector field does not approve it; approval is a separate action. JSON/schema/reference validation, unsupported-measurement checks, restricted-conclusion checks and instructions reduce fabrication risk. They cannot prove image descriptions or inferred asset types are true. Human evidence review is required, and unrestricted engineering/compliance/liability conclusions remain outside the output contract.

Transcription runs only during explicitly requested processing. Its result is passed as an unverified source to the analysis step and persisted separately. Individual regeneration uses observation-specific analysis keys while unchanged successful audio jobs remain cached. After a known/reconciled failed audio attempt, an explicit observation generation permits a new attempt under a new key. Repeating the failed request does not retry it; unknown outcomes remain blocked until reconciliation. Prompt/schema version 2 prevents reusing the older restricted contract as a new rich draft.

`POST /estimate` authenticates, loads/validates the saved snapshot, prepares original media and calculates new versus cached operations without provider dispatch. It returns conservative maximum USD estimates, current model/configuration and remaining allowances. OpenAI processing requires a separate explicit confirmation with the fingerprint of that snapshot/settings/target. Changes invalidate the estimate. The estimate is advisory; atomic reservations still enforce current budgets and operation limits at dispatch. Cached or uncertain jobs are never redispatched automatically. The existing ledger records advance cost reservations plus reported tokens, measured audio seconds and price-based usage estimates; these are not provider invoices.

## Verification limits

Native SDK tests use asynchronous filesystem mocks, including interrupted copy/write and failed render, rather than an iOS filesystem. Journal restart/retry tests reopen a real SQLite database. Chromium tests exercise original-only attachment, offline capture, preparation, recording, review and export. Physical iPhone native decoding, container relocation, low storage, OS termination during a write, native PDF sharing, hosted Supabase and paid OpenAI calls still need testing. Use the [Windows live setup guide](WINDOWS_LIVE_SETUP.md) and keep unsynchronised app data intact.
