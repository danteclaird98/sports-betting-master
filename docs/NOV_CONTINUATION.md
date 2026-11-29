# EdgeBoard continuation — November29,2026

Base: sports-betting-master3d069e2c79a98a84f8edc02444ad6ad15869f93f.
SportsBettingApp now points to this canonical repository. Its preserved history and
private ignored data were not reset, read, copied into this repository or migrated.

| Work | Owner | Result | Evidence |
|---|---|---|---|
| Source and ledger regression audit | nov_ledger_audit | Restored revision receipts in canonical runtime; kept IDs/seq and immutable captures |12 focused tests |
| Workflow audit and ticket evidence | nov_feature_audit | Private manual screenshot/structured-leg captures, source hashes and replay | Isolated SQLite tests |
| Current hosting identity | nov_hosting_audit | Fly responds but image/source unknown; CLI has no access token | NOV_HOSTING_CHECK.md |
| API/navigation/client/package integration | coordinator | Existing app, private routes, rejection recovery and release marker wiring | Built gateway/CI browser/container checks |

## Baseline and validation boundaries

Node157 checks passed with Python3.12 on PATH before implementation; that count
included5 added reproductions documenting the existing ledger gaps (repository
baseline152 plus5 reproductions). The first run used system Python3.9 and failed
only its tomllib-dependent Fly fixture; it was not counted as passing. Python
unittest baseline54 cases included1 build-dependent skip; EdgeOdds146 passed.
After changes, Node165 checks pass, including built HTTPS/session/origin behavior,
private ticket replay/image bytes, explicit rejected-input recovery, owner checks,
ledger revision/reconciliation, and source commit propagation. All8 preserved
source repositories /995 source hashes still verify. Full pytest, frozen models,
CI browser and current Docker results are recorded separately when actually run.

## Delivered scope

- The PR31-style ledger repair is ported into the existing canonical EDGEBOARD_DB,
  adapting to its seq schema and preserving existing append-only capture triggers.
  Receipt update/delete/replacement are refused. Old unversioned clients must reload
  or supply the current revision-bound request envelope. Ambiguous old heads are
  retained for explicit recovery rather than silently merged.
- Ticket evidence uses private, append-only storage in that same research database.
  Captures retain exact optional image bytes, hash, structured manual legs, amounts,
  payout/source terms, source time and mode. Unknowns force REVIEW_REQUIRED.
  USER_REPORTED and false execution/EV flags are explicit; manual review is not
  venue verification. Validation failures are explicitly rejected, while ambiguous
  outcomes retain the unchanged pending request. Draft images are not persisted in
  browser storage. Supported images are PNG/JPEG, maximum300KiB.
- The prepared Fly deployment command now carries the reviewed SOURCE_COMMIT into
  the image and minimal health output; the image also has an OCI revision label.
  No deployment command was executed.

## Still open

Actual hosted cutover requires authenticated ownership/image/volume inventory and
backup/rollback for the reachable Fly service. No token is available. Existing
AppDeploy release ai9jat remains v1792966364427; older shared kshzox is not an
owned deployment in these connectors. No production replacement was attempted.

Licensed vendor coverage, screenshot OCR, current-stat ticket rechecks, correction
chains, cashout offer/model comparison, verified event-contract matching and alert
transport remain separate, unverified work. No new scan, paid request, resource,
background monitor, model promotion or financial action was authorized or executed.
