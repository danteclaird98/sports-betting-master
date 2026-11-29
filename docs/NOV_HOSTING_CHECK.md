# November 29 hosting verification

Checked 2026-11-29 22:00:35 UTC (14:00:35 America/Los_Angeles). Read-only inspection against canonical checkout `/private/tmp/edgeboard-master-20261129`, branch `main`, base commit `3d069e2c79a98a84f8edc02444ad6ad15869f93f`.

## Observed public service

Two bounded HTTPS GETs used a 20-second timeout, refused redirects and supplied no credentials or cookies:

| Endpoint | Observed result | What it establishes |
| --- | --- | --- |
| `https://edgeodds-danteclaird.fly.dev/health` | HTTP 200, application/json, exact body `{"status":"ok"}` | Public health endpoint reachable at check time |
| `https://edgeodds-danteclaird.fly.dev/` | HTTP 303, Location `/login` | Anonymous root redirects to sign-in |

No login, private routes, records, providers or paid generation were accessed. Redirects were not followed. The public health body does **not** match this commit's `runtime/server.ts` health body, which includes `runtime:"self-hosted"` and `sourceCommit`. Ownership, current image/commit, actual machine configuration, storage and provider access remain unverified. The hostname and an `ok` response do not identify deployed source; the mismatch does not by itself prove a specific older image or service identity.

## Committed deployment contract

- `fly.toml` targets `edgeodds-danteclaird`; shared CPU, one CPU, 1 GB RAM, port 3000, HTTPS, explicit allowed hostname and secure cookies.
- `Dockerfile` installs Node 24 and Python 3.12, runs `npm ci`, installs provider Python requirements and builds the combined app. Entrypoint is `node dist/server.mjs`.
- The Node gateway starts Python on loopback port 8788. Hosted startup requires a workspace password of at least 16 characters. The session secret should remain stable through deployments.
- Both SQLite files are configured under `/var/data`, mounted from `edgeboard_data`. The configuration alone does not prove that volume exists, is attached, contains the intended records, or survives restarts.
- Immediate strategy and disabled automatic stopping are configured. Exactly one writer remains a manual inventory gate; configuration alone does not remove pre-existing extra machines.
- The Dockerfile accepts `SOURCE_COMMIT` as a build argument; `fly.toml` does not populate it. The reviewed deployment command in `docs/FLY_DEPLOYMENT.md` also does not explicitly pass it. A later authorized release should supply the full reviewed commit and compare it with image/release metadata and health; health's commit is a declared marker, not independent attestation.
- `.dockerignore` excludes `.git`, `node_modules`, `dist`, `data`, `.env` and `.env.*`; local database/private AppDeploy migration is not established.

## Account and release gates

Neither `flyctl` nor `fly` is on PATH, and standard installation paths were empty. The coordinator supplied the existing trusted binary at `/Users/mcginitylawoffice/Documents/Codex/2026-10-09/marketedge-os-start-here-in-codex/SportsBettingApp/.qa/flyctl/bin/flyctl`; it exists and was used for read-only `auth whoami`. It exited 1 with `Error: no access token available. Please login with 'flyctl auth login'`. No Fly connector was available in the tool inventory. Consequently no authenticated app/resource inventory was attempted. No login was started and token files, secret values and private records were not read. This is an authentication blocker, not evidence that the Fly app or account is absent.

Minimal next gate: provide an authenticated Fly CLI for the intended owner/organization with read-only access to this existing app. Then inspect app/status, deployed image/release, effective config, machines, volumes and health checks. Secret **names only** may be checked; never values. Preserve the current image/config and existing volume before any authorized release. Do not initialize a replacement app or deploy over this reachable but unidentified service.

No infrastructure or spending change is needed for that read-only gate. Before any subsequent creation or deployment, confirm the exact owner/organization, app, region, current image, one-writer machine, existing volume, backup/rollback, and explicit budget authorization for the actual machine/volume resources. The committed starting allocation is one shared CPU with 1 GB RAM plus persistent volume; no current price or estimated bill was verified. No resources, credentials, account settings, deployments or provider calls were changed in this check. Financial execution remains disabled.

AppDeploy EdgeBoard Research `ai9jat` at known version `v1792966364427` is separate historical hosting context supplied by the coordinator, not reverified here. No AppDeploy mutation or request to inaccessible legacy `kshzoxun` was made.
