# Live AI configuration — 30 November 2026

Historical pre-test configuration. For the authorised paid tests after the owner replaced the expired/invalid key, see [8 December live validation](LIVE_AI_TEST_2026-12-08.md). That report records the currently deployed development behaviour, expenditure and remaining physical iPhone checks.

The owner saved `OPENAI_API_KEY` directly in Vercel. It was initially assigned
to Production; its existing Secret was reassigned to **Preview only** through
the connector without reading, decrypting or replacing its value. No credential
was copied into GitHub, either Expo checkout, client configuration or chat.

The development organisation uses provider **openai** with these candidates,
checked against current official documentation:

| Purpose | Model | Standard published USD rate | Application estimate rate |
| --- | --- | --- | --- |
| Images, categorisation and structured draft | [gpt-6-luna](https://developers.openai.com/api/docs/models/gpt-6-luna), reasoning `none` | $0.10/M input; $0.50/M output; $0.125/M cache writes | $0.125/M input; $0.50/M output |
| File voice transcription | [gpt-transcribe](https://developers.openai.com/api/docs/models/gpt-transcribe) | $0.0045/minute | $0.0045/minute |

Vision uses the existing Responses adapter with low-detail images, strict JSON
and a 1600-output-token cap. Audio uses the file transcription endpoint. No model
request or API-key authentication request was made during configuration. Model
availability for the owner's account, billed usage, quality and actual response
compatibility remain unverified until the approved test.

## Two separate deployment controls

```dotenv
AI_ALLOW_PAID_PROCESSING=true
AI_FIRST_PAID_TEST_APPROVED=false
AI_MAX_ORGANISATION_USD=2
AI_MAX_INSPECTION_USD=0.25
AI_MAX_OPERATIONS=10
AI_MAX_PHOTOS=3
AI_MAX_AUDIO_SECONDS=60
```

These Preview configuration values enable the live provider while independently
blocking the first paid test. Organisation settings match the USD 2 lifetime /
USD 0.25 inspection ceilings, 10 operations, three photos and 60 audio seconds.
The lifetime budget applies to this application organisation, not unrelated
OpenAI account activity or hosting/storage charges. Advance reservations and
uncertain outcomes count against the available application budget.

`/process` returns `first_paid_test_not_approved` before any provider invocation
or accounting reservation until the owner explicitly approves the first paid
inspection test. The mobile/web cost-confirmation action is also disabled while
that gate is closed. Estimates, sync, capture, manual edits and report export
remain available without paid AI. After explicit approval, unlocking requires
changing `AI_FIRST_PAID_TEST_APPROVED` to `true` and redeploying Preview; each paid
request still needs a fresh estimate and explicit confirmation. Neither control
can be changed by the mobile administration settings API.

## Verify without revealing or using the key

Verified on the stable development URL after deployment
`dpl_DqScfu5CPhibY1K5eDy11orz6cSW` reached READY, explicit staging target,
Sydney, executable commit `ba97fb7`. An ordinary HTTPS request to
[`/ready`](https://impulse-inspect-dev-brodies-projects-42b5a416.vercel.app/ready)
returned HTTP 200, `Cache-Control: no-store`, and exactly the configured values
below. Vercel metadata confirms the key is Secret/Preview only. The final hosted
ledger check retains zero jobs, zero held reservations and USD 0 usage.

`GET /ready` performs the bounded Supabase database check, then reports only:

```json
{
  "status": "ready",
  "service": "impulse-inspect",
  "ai": {
    "openAIKeyConfigured": true,
    "liveProcessingEnabled": true,
    "firstPaidTestApproved": false,
    "limits": {
      "organisationBudgetUsd": 2,
      "inspectionBudgetUsd": 0.25,
      "maxOperationsPerInspection": 10,
      "maxPhotosPerInspection": 3,
      "maxAudioSecondsPerInspection": 60
    }
  }
}
```

The key-presence callback checks only a non-empty runtime environment value. It
does not return a prefix, suffix, hash, length or credential, and never contacts
OpenAI. The endpoint is non-cacheable. This proves deployment access to a value,
not API-key validity, account funding or model entitlement.

67 automated tests and 24 browser tests pass, including runtime key-presence
reporting without provider access, first-test rejection with zero reservations,
free estimates and configurable live settings while the gate is locked, existing
cache/usage protections, capture, import, sync and reports. Hosted transactional
checks reject both budget overruns, roll back all temporary changes, and retain
zero AI jobs. TypeScript, emitted Node smoke checks and web export pass. No paid
API requests are authorised until the owner explicitly confirms the first test.

The four imported phone inspections, four photographs and five voice recordings
remain intact. The final desktop download/edit-to-phone check remains pending;
this configuration request does not claim that physical round trip is verified.
