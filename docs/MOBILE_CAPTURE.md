# Mobile capture improvements

The existing Expo, SQLite/IndexedDB, immutable evidence, upload queue and AI processing architecture is retained. No inspection/evidence schema or database migration is required for this change.

## Capture workflow

- The inspection workspace has a docked Add observation action, secondary Finish inspection, observation count and local saving status. The dock occupies layout space outside the scrolling content, inside the application's safe area.
- Selecting an observation opens an evidence-first editor with large Photo and Voice controls and Save & Next Observation / Save & Return actions. Optional area, room, asset and notes appear after the evidence gallery. Area/room carry forward; asset, text and evidence start empty.
- A new observation is an in-memory draft until it has text or evidence. Labels alone do not insert an inspection record. Saving/returning from an empty draft does not create an empty observation. Clearing all content removes the empty observation from the editable document. Draft-only labels are temporary until content is captured.
- Camera capture stays open for repeated photographs. Saving feedback begins at shutter press; Photo attached, a thumbnail, a session count and best-effort haptics appear after local persistence succeeds. GPS permission/timeout behaviour remains unchanged. The editor shows the total photograph and voice-note counts.
- Photo previews show original evidence. Remove detaches an accidental capture from the observation, invalidates its AI suggestion and persists the change. It does not delete or overwrite original files or immutable cloud evidence. There is no physical evidence deletion in this change.
- Microphone preparation, recording elapsed time, Stop, saving and successful attachment have distinct feedback. Navigation and Save actions are blocked until recording is stopped and saved. Failed attachment retains the recording in memory/cache for an explicit Stop retry; already attached evidence IDs are reused on save retry.
- The native keyboard uses KeyboardAvoidingView on iOS and resize mode on Android. Mobile navigation/header chrome hides while the native keyboard is visible. The toolbar stays in the available layout. Keyboard focus/viewport resizing is covered in Chromium, not an iOS keyboard simulator.
- Capture, manual edits and report export still make no AI calls. Existing explicit mock/live processing actions remain on the workspace.

## Automated coverage

Run npm run check, npm run test:e2e and npm run export:web. Tests cover continuous offline capture, label carry-forward, no empty drafts, persistent dock geometry with focused inputs and a reduced viewport, repeated photo attachment/confirmation, original preview/removal, recording elapsed state and navigation locks, multiple voice notes, playback controls, existing report generation/export and offline restoration. Browser media uses Chromium fake camera/microphone and synthetic GPS.

## Physical iPhone follow-up

The user has verified the previous core workflow on a physical iPhone. These new interactions need another device pass:

1. Check the dock, camera and preview on a home-indicator iPhone, in portrait and landscape, with large text and VoiceOver. Verify content can scroll fully above the dock.
2. Focus long optional notes with the iOS keyboard, dismiss/reopen it, and use Photo/Voice and Save actions one-handed. Check Android gesture/navigation insets and its keyboard separately.
3. Capture several photos with GPS enabled, denied and slow; verify attachment feedback/haptics, thumbnails, original preview and removal. Haptics may be unavailable in browser/low-power modes and never gate saving.
4. Record multiple real notes; test speaker/headphone playback, permission denial, stopping immediately, long recordings and retry after a local storage error. Confirm navigation stays blocked until attachment succeeds.
5. Test phone lock, app backgrounding, incoming calls, microphone interruptions and OS termination. The navigation guards do not guarantee recovery of an unfinished recording after OS termination. Stop and persist recordings before leaving the app.
6. Run a long airplane-mode inspection, Save & Next repeatedly, close/reopen after attachments are saved, reconnect and synchronise. Verify detached originals remain retained and AI is invoked only when requested.

No paid OpenAI call or hosted Supabase deployment is needed for these local capture checks. Live synchronisation and provider integration retain their previously documented testing limitations.
