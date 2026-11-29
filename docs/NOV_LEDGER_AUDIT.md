# November 29 ledger continuation audit

Audited canonical baseline `3d069e2c79a98a84f8edc02444ad6ad15869f93f` in the existing SportsBettingMaster app against SportsBettingApp PR31 research runtime. No private ledger reads, provider calls, migrations or deployments were performed. All runtime reproduction used a newly created synthetic temporary SQLite database.

## Confirmed gaps at baseline

1. **Concurrent first save creates duplicate ledger rows.** `apps/edgeboard/backend/wagerLedger.ts` lists rows then separately adds a random-ID row. Two simultaneous promises both read an empty collection, both report success, and create two rows. GET selects the first row and hides the second accepted update.
2. **Stale snapshots overwrite newer updates.** Save accepts a raw wager array without an expected revision. After reading a snapshot, saving an appended wager, then saving the stale snapshot, the new wager disappears. SQLite WAL and busy timeout do not make this read/update sequence atomic.
3. **Lost acknowledgments cannot be reconciled.** GET has no revision/protocol; save has no durable request identity, payload hash, receipt or atomic audit. `shared/ledgerClientState.ts` contains revision-receipt helpers, but the WagerTracker uses its legacy branch because the backend does not advertise that protocol. The POST route passes only `.wagers`, discarding action/request identity/revision. Sending a revision object directly to the backend fails validation. Replaying a stale array is another overwrite, not receipt lookup.
4. **Malformed enum types are accepted.** Canonical `ledgerInput.ts` coerces `mode/status/betType` through `String`; a one-element array such as `['paper']` passes and is persisted. PR31 requires actual strings.
5. **Duplicate legacy records are silently hidden.** The oldest listed row is used; PR31 blocks ambiguous duplicates for explicit review.

`runtime/sdk.ts` has `BEGIN IMMEDIATE` for batches of write operations, but no transaction-scoped read/CAS operation. Merely replacing separate writes with this helper would leave the revision read outside the critical section.

## What PR31 provides

The research backend validates an owner-bound request, hashes canonical expected revision + wagers, acquires `BEGIN IMMEDIATE`, looks up an append-only owner/request receipt first, rejects reused identities with different payloads, compares current revision, and atomically updates the existing row and inserts receipt/audit. A reconcile action only looks up the original receipt and returns unknown without submitting a new update. A legacy single row is read as revision zero in place; multiple rows block. Its tests cover independent-process contention, lost acknowledgments, receipt rollback and legacy identity preservation.

## Reproduction and validation

`node --test tests/node/ledgerContinuation.test.ts tests/node/ledgerParity.test.ts`: **5 passed, 0 failed** on Node v24.22.3. The new continuation test explicitly asserts the baseline gaps, so passing is evidence of reproduced unsafe behavior, not of corrected guarantees. It bundles the actual canonical backend and uses its actual SQLite runtime; no mocked database.

## Smallest bounded repair

Port PR31's backend protocol and strict enum guards into the existing canonical backend; adapt database selection to `EDGEBOARD_DB` and INSERT to named `(collection,id,body)` columns because canonical records include `seq`. Keep runtime SDK and immutable capture triggers intact. Preserve existing row IDs and sequence values. Route the complete owner-bound request, advertise protocol only after transaction/receipt behavior exists, and retain no-auto-resubmission reconciliation. Expand tests to cover actual multi-process contention, receipt-insertion rollback, lost acknowledgment recovery, malformed input and duplicate-legacy blocking. No private database migration or deployment is needed to test this repair with synthetic data.

## Implemented repair and observed checks

After the baseline audit, the authorized repair ports the PR31 revision/receipt backend into `apps/edgeboard/backend/wagerLedger.ts`, restores strict string enum checks in `apps/edgeboard/shared/ledgerInput.ts`, and passes the complete request through the existing authenticated wager route. Database default and schema match canonical `EDGEBOARD_DB` / `data/edgeboard.sqlite3`, including `seq`; named record columns preserve compatibility and existing IDs/sequence values. `runtime/sdk.ts` and all capture implementations/triggers remain unchanged. Existing WagerTracker revision/pending UI is activated by the now-supported protocol.

Added a receipt replacement guard beyond PR31: a duplicate `(owner,request_id)` INSERT fails before SQLite `INSERT OR REPLACE` can bypass the delete trigger. Update and delete guards remain. These are local tamper safeguards, not externally immutable storage.

`node --test tests/node/ledgerContinuation.test.ts tests/node/ledgerParity.test.ts`: **12 passed, 0 failed**. The former baseline witness test was replaced with positive safety tests against the repaired backend. Coverage includes real independent-process SQLite contention (one saved/one conflict), stale writes, historical replay after newer updates, payload identity rejection, restart-style lost acknowledgment recovery, unknown reconciliation without write, owner mismatch, rollback of ledger/revision/audit when receipt insertion fails, in-place single legacy upgrade, duplicate legacy blocking, malformed enum types, old unversioned request rejection, receipt INSERT OR REPLACE/update/delete rejection, and preserved legacy `seq`/ID. Client receipt validation is checked against the actual backend response. A bundled actual backend route test verifies authentication, full request identity forwarding, owner mismatch rejection, reconcile receipt retrieval, stale conflict, and unversioned request rejection.

No production/private data was opened or migrated, and no deployment or provider call occurred. The original PR31 test command in the separate continuation checkout could not start because that checkout lacks `esbuild`; its ported tests above executed successfully using the canonical installed dependencies. Broader integrated route/build checks are coordinated separately by the parent task.
