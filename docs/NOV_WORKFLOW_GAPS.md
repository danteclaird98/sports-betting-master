# November workflow gap audit

Read-only code audit of canonical main base `3d069e2`, 2026-11-29. No private database, provider requests, paid calls, deployments or execution were used. Findings are source-level observations, not browser or live-service verification.

## Recommended next slice: exact-ticket intake and saved manual rechecks

Build an owner-scoped, credential-free exact-ticket workspace within the existing EdgeBoard app. Start with explicit manual transcription and source references; do not describe this as OCR. This connects a real current gap between account-slip research and durable ticket records without inventing models or monitoring.

Observed anchors:

- `apps/edgeboard/src/AccountSlipWorkspace.tsx`: a two-to-four-leg account comparison draft is held in sessionStorage (`STORAGE_KEY`, load/save around lines 93–160). It preserves changed public references, but has no durable exact-ticket or wager-ledger handoff.
- `apps/edgeboard/src/WagerTracker.tsx`: durable authenticated journal exists; `Wager` has externalId, mode, stake, payout, settlement flags and audit history. Legs are `legsText`, a free-text value, without exact per-leg identity, source references, capture time or remaining-stat snapshots.
- `apps/edgeboard/backend/wagerLedger.ts`, `shared/ledgerInput.ts`, backend `index.ts` routes `/api/wager-ledger`: reusable owner-authenticated persistence and validation exist. Preserve the existing ledger protocol/recovery work; do not bypass it with a second ledger.
- `src/CaesarsEvidence.tsx` and `backend/executionEvidence.ts`: accepted Caesars receipt claims already have an owner-scoped archive at `/api/execution-evidence`. This is useful existing work, but it records a selection signature and accepted price/stake rather than structured multi-leg tickets, screenshot attachment or ongoing rechecks. Claims correctly remain `providerAuthenticated:false`.

Minimum useful contract:

1. A ticket has stable internal ID and explicit venue/product/ticket ID, mode (`paper` or `user_reported_actual`), currency, source reference and capture UTC. Each leg has explicit event/native IDs where supplied, participant/statistic/side/threshold/period/rules; unknown values remain null and prevent verified-equivalence claims. Store declared gross return separately from net profit and stake. Preserve boost/flex/void terms as explicit user claims.
2. Draft transcription requires review before saving; missing or unreadable fields are visibly unknown. A source reference alone is not source verification. Bounded JSON/manual intake is feasible; image upload requires separate size/type/storage/retention implementation and should not be implied by a filename field.
3. Save uses an authenticated owner-scoped transaction, stable request ID and payload identity. Replay returns the original receipt; changed payload with the same request ID conflicts. Ticket corrections append revisions and retain original source/recheck links. Existing actual and paper records are not silently migrated or merged.
4. A manual recheck saves one coherent captured/source-clock snapshot, explicit leg status and observed stat (or unknown), grading claim and final-state flag. A live under remains pending. Display remaining threshold deterministically only for supported statistic semantics; incomplete rules force unknown. No automatic settlement or provider-confirmed status.
5. Keep cashout offers as observed user claims with amount/currency/source/capture clock. Without a validated conditional joint model display `MODEL_UNAVAILABLE`, offer amount and missing inputs, with no hold/cash recommendation. Recording an offer never accepts it.

Acceptance: isolated-owner reload persistence; owner isolation; malformed input rollback; stable-request replay and conflict; corrections retain prior revision; unknown rules remain unknown; live-under pending; integer versus continuous threshold boundaries; no financial or external request from save/recheck; user-reported actual remains distinct from venue verified. Add a real UI exercise after API tests.

## Cashout workflow

Canonical WagerTracker supports `cashout` as a settlement status and actual payout entry. `backend/settlementSupport.ts` provides deterministic joint-scenario settlement math, including special handling of same-game void/push branches. Neither establishes a current observed cashout offer, per-ticket unresolved-leg state, offer history, conditional model provenance or a saved comparison UI. Reusing settlement math does not supply a joint remaining model. The old continuation `next_app/web/app.js` explicitly states these inputs are unavailable in its Cashout review panel; that panel is explanation, not an implemented comparator.

## Alerts and monitoring

Root `web/index.html` and provider-import UI expose historical significant movement; they explicitly distinguish observations from live alerts/CLV. No configured delivery worker, subscription management, transport receipt or operational alert workflow was found in the inspected canonical routes/components. A bounded future local saved-watchlist/evaluate-on-demand feature could reuse immutable quote snapshots, but must label itself manual evaluation. Do not claim unattended monitoring or enable outbound messaging in this slice.

## Event contracts

There is existing Kalshi discovery/reference code: `backend/engine.ts::kalshiReferences` fetches sports milestones and related events, then returns ticker/title, a bid/ask-derived `yesProbability` and closeTime. This is contextual discovery, not an exact saved market recheck: its reference return omits source quote clock, full settlement rules, depth, currency, venue/account identity and durable per-request evidence receipt. `gameLines.ts`/`freeUnderdog.ts` have empty live Kalshi arrays in paths inspected; demo cards are not live source proof. No dedicated exact-contract intake/recheck workspace or tested US/international Polymarket separation was found. CSS `kalshiRefs` is not evidence of an event-contract workflow.

A future bounded contract intake should require venue plus exact native market ticker (never a broad event URL), store explicit rules/source clock/evidence and preserve failures and receipts. Public fetch requires permitted-use configuration; no calls were made in this audit. Missing source clocks must remain null and probability/EV authority unavailable. Keep US and international Polymarket separate.

## Comparison and claims

Recovered continuation `next_app/research_runtime` contains the same AccountSlipWorkspace, WagerTracker and CaesarsEvidence approach inspected above. Its root manual journal rejects duplicate actual sportsbook ticket IDs (`next_app/server.py`) and its standalone Live/Cashout panel is an unavailable state. `FLOWS.md` in canonical main verifies board/import/manual-journal/full-workspace navigation; it does not document screenshot intake, conditional cashout comparison, delivered alerts or exact event-contract rechecks. `docs/MASTER_VALIDATION.md` states outbound alerts were not activated. Preserve those honest boundaries.

Priority: (1) durable exact tickets and coherent manual rechecks, (2) recorded cashout offers with explicit unavailable-model state, (3) manual saved watches, (4) exact event-contract evidence intake. None authorizes an executor, OCR claim, model promotion or live provider activation.

## Implemented bounded continuation slice

`backend/ticketCaptures.ts`, `src/TicketCaptures.tsx` and `tests/node/ticketCaptures.test.ts` add private manual ticket captures with structured legs and optional exact PNG/JPEG evidence (300 KiB raw maximum). The dedicated append-only `ticket_captures` table shares `EDGEBOARD_DB` without merging ledgers. Stable owner/request/payload identity supports replay, conflicts and recovery. Full image bytes are returned only by the owner-scoped detail method; list receipts contain image metadata and SHA-256. MIME/signature and bounded canonical base64 are checked; this is not image decoding, OCR or a guarantee an image transcription is accurate.

Capture status is `REVIEW_REQUIRED` for unknown fields, otherwise `MANUALLY_REVIEWED`; every capture remains `USER_REPORTED`, `evEligible:false`, `executionEnabled:false`, `ocrPerformed:false`. Manual-review confirmation is mandatory. Source capture clocks are validated and normalized to UTC, with null preserved. Database mode is 0600; schema setup errors close their connection.

The UI keeps source/image drafts and pending writes in tab memory only, clears private draft/detail state when owner changes, invalidates late reads/files, shows exact saved-image/hash receipts and provides unchanged explicit retry and receipt reload. Known prewrite rejection is a typed server error (`TicketInputError`); wiring must retain its explicit `rejected:true` flag to permit draft correction. Other failures remain uncertain and retain the pending identity. A browser refresh discards the unsaved in-memory draft; saved history remains reloadable.

Observed verification: `node --test tests/node/ticketCaptures.test.ts` passes one substantial test covering isolated temporary SQLite persistence, replay/conflict, cross-owner protection, exact image/hash metadata separation, unknown fields, strict calendar validation, invalid/oversized image rollback, immutable update/delete/replace/rowid guards and a synthetic post-validation insertion failure. `node node_modules/esbuild/bin/esbuild apps/edgeboard/src/TicketCaptures.tsx --bundle --platform=browser --outfile=/private/tmp/ticket-captures-ui-check.js` passes. Root integration owns authenticated routes/navigation and browser validation. This slice does not yet implement saved stat rechecks, correction chains, ledger linking, cashout offers, OCR, alert workers or full event-contract evidence.
