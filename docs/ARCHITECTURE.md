# Architecture

## Data flow

```mermaid
flowchart LR
  A[Camera / text / voice / GPS] --> B[SQLite records and durable upload queue]
  B -->|Explicit synchronise| C[Supabase Auth + RLS + private evidence]
  C -->|Explicit processing request| D[Authenticated processing service]
  D --> E[Atomic budget reservation + job cache]
  E --> F[AIProvider interface]
  F --> G[Mock / OpenAI adapter]
  G --> H[Schema and evidence-reference validation]
  H --> I[Unverified draft suggestions]
  I --> J[Inspector edits and approval]
  B --> J
  J --> K[Local branded PDF export]
```

## Local capture and synchronisation

The capture reliability revision is detailed in [CAPTURE_RELIABILITY.md](CAPTURE_RELIABILITY.md), including the awaited SDK operations, capture-intent journal, stable native URIs and deferred derivatives.

Native `src/storage.ts` creates a versioned SQLite database per authenticated user and organisation; the web implementation uses IndexedDB. Previously authenticated native users retain cached organisation context for offline capture after reopening the app; synchronisation still requires server-validated membership. Every save increments a local version and sets a durable dirty flag. Records retain remote revision, attempts, error and next eligible background retry time. V1 drains the queue on explicit synchronisation; a manual retry intentionally overrides backoff. No background AI or background upload scheduler runs.

`syncInspection` creates the parent inspection, acknowledges its remote revision, uploads immutable originals/AI derivatives to deterministic paths, inserts evidence manifests, then revision-checks the final document. Retrying an interrupted upload checks existing bytes rather than overwriting them. An acknowledgement clears the queue only if no local edits occurred during upload. A revision conflict retains local changes and surfaces an error; V1 does not automatically merge conflicting devices. The remote is never silently overwritten.

Historical synchronisation downloads private evidence, checks original SHA-256 values, and retains local copies. Original files are immutable in private storage: client storage policies have no UPDATE or DELETE permission. GPS denial/timeouts are represented by a null location, never an invented coordinate. Reported accuracy is stored separately from coordinates. Native originals use the app document directory, not the camera cache. Device AI/preview derivatives are JPEGs bounded to 1280 pixels on the longest edge. The backend verifies each original checksum and independently builds a bounded, metadata-stripped provider copy, so a modified preview cannot substitute unrelated evidence. Original photographs are never sent to the AI provider.

The current schema stores the editable inspection as a versioned JSON document, with relational immutable evidence manifests and tenant-qualified foreign keys. This keeps local/remote snapshots consistent while allowing future normalisation of observations and report revisions. Inspector attribution currently consists of inspection creator, membership and approval timestamps; a tamper-evident inspector-signature/audit system is not implemented.

## AI service

`AIProvider` exposes image/category analysis and audio transcription independently of OpenAI. Add an adapter implementing these methods and select it in the backend provider factory; no mobile provider SDK is required. Future spatial processors can consume `spatial_assets` through a separate capability interface. V1 deliberately does not read 3D assets.

The OpenAI REST adapter uses Responses with strict JSON Schema and a bounded output, and Transcriptions for speech. All secrets are server-only environment/deployment secrets. Provider response storage is disabled for Responses requests. These request settings do not replace the operator's provider data-retention agreement. Provider errors and evidence bodies are not returned to the client or logged by the default HTTP logger.

Structured suggestions retain the exact source quote and add evidence-linked professional descriptions, likely asset types, categories, proposed groups/sections, summaries and follow-ups. All remain unverified drafts. Original text, audio and unverified transcripts remain separate. The server validates JSON/schema, source quotes and evidence IDs, rejects unsupported measurements/restricted conclusions, and treats context as untrusted data. Schema validation cannot establish visual truth; inspectors must verify and explicitly approve findings. Transcripts never become approved findings automatically.

Paid processing is an explicit estimate followed by confirmation of the snapshot/settings/target fingerprint. Every processing call is an explicit POST with an inspection ID; request payloads cannot contain credentials, model overrides or uploaded file URLs. The service authenticates the JWT with Supabase and verifies organisation membership, loads the persisted snapshot itself, validates it, verifies manifests, and downloads private evidence using server credentials. Viewer roles cannot process, edit or administer.

## Idempotency, reservations and costs

- A job key hashes tenant, inspection/observation IDs, original text, labels, evidence identities/content, template, generation, provider, model, and prompt/schema versions.
- Transcription jobs hash the audio bytes and model separately. They do not include observation generation, so regeneration reuses unchanged transcripts.
- Before dispatch, a transaction reserves a conservative maximum estimated cost under the organisation and inspection limits. Low-detail image inputs, text byte bounds plus framing allowance, and output token caps bound the estimate for supported models. An operator must verify these assumptions and prices when selecting a new model.
- PostgreSQL locks the organisation settings row to serialise all reservations across workers and inspections. Development SQLite uses `BEGIN IMMEDIATE`. Cached jobs are checked before allowance checks and cost no new operations.
- The per-inspection maximum counts all reserved provider operations, including failed attempts and transcription. Photograph/audio limits apply across the inspection; backend audio duration is parsed from uploaded media before reservation. A single audio note is limited to ten minutes. Original file downloads are limited to 25 MiB and photo decoding to 40 million pixels.
- Success records actual reported tokens, measured audio seconds, configured-price cost and validated JSON. Invalid output still records its known usage. Prices are estimates in USD, excluding tax, storage, hosting and bandwidth. Audio estimates use configured per-minute pricing; reported transcription tokens are recorded when available and not double-charged in the estimate.
- Timeouts, unreadable bodies, missing usage or HTTP provider failures are conservatively uncertain. The maximum reservation stays held. A process crash leaves a running job held. Both states block additional processing for that inspection, even a new generation, until reconciled. There is no automatic provider retry, lease expiry, failover or timeout-based redispatch.
- Exactly-once charging across an external provider and a database cannot be guaranteed transactionally. The service prevents automatic duplicate dispatch by retaining uncertain reservations. See the reconciliation procedure in SETUP.md.

Organisation limits are lifetime limits, with all failed and successful cost included; there is no implicit monthly reset. The admin view displays estimates and held reservations separately and groups tokens, seconds and estimated cost per inspection. Raising a limit never clears uncertain jobs. Current production adapter reads all usage pages; very large deployments should add a server-side aggregate view and paginated detail UI.

## Tenant security

RLS protects organisations, inspections, templates, manifests, settings and jobs. Membership is provisioned through a trusted administrative operation; no client can grant itself a role. `member_role` is a tightly scoped security-definer helper. Revision-safe document writes are a dedicated RPC. Only `service_role` can reserve, settle or reconcile processing jobs. Service credentials must never be distributed in Expo builds.

Private object paths follow `organisation/inspection/evidence/file`. Storage policies verify both the organisation and inspection, not just a user-supplied folder name. There are no public signed URLs in reports. Native sessions use secure OS storage; browser sessions are memory-only. Inspection files/databases are app-private but not additionally encrypted by this app. Device encryption, backups, retention, remote wipe, region selection and access review remain deployment responsibilities.

## Future extension points

`spatial_assets` reserves references for models, point clouds, camera poses, coordinate systems, transforms and sensor metadata. It does not implement scanning, calibration, navigation or robotics. Templates have versioned JSON configuration, organisation scope and report-brand snapshots. Custom layout renderers, richer field schemas, signed report revision history, background upload scheduling, and collaborative conflict resolution can be added without giving providers access to original evidence storage or verified findings.
