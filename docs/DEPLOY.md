# Deploy the games

Use **Actions → Deploy** for preproduction and production. A successful **Release** starts **Deploy** automatically. To deploy an existing release, run **Deploy** from `main` and enter its version without the `v`. Both triggers run in `rhanka/stp-games`. Pull requests and forks cannot deploy. Deployments share one concurrency group, and a running deployment is allowed to finish.

## What runs

1. **prepare** reads the build commit from the production home page and resolves it to its published version. It verifies the SHA-256 sums, GitHub release digests, cosign attestations, successful Release run and reviewed tree for both versions. It matches every archive file to its signed manifest and checks the public home page against the signed baseline. For an automatic deployment it also ties the candidate to the Release run that triggered it.
2. Three **check** jobs run in parallel on those bytes. **conditions** checks the service worker, cache names, saved data and shared immutable assets. **transition** plays an interrupted update and a return in Chromium with offline play, open tabs and saved rounds. **trials** plays the applicable pack-list trial and the extra cases in [trials.json](../scripts/deploy/trials.json).
3. **preprod** publishes the checked archive and reads every file from its public address. **preprod-browser** starts Sudoku in Chromium on that address and verifies the candidate build.
4. The required reviewer for `games-production` checks the logs and approves **production**. The job confirms the public baseline before publishing the same archive and manifest digests, then reads every file again. Both publication jobs use Node built-ins and the pinned publisher and cosign.

Each check uploads its own log. The workflow uses seven runner jobs and should take roughly 5–12 minutes after Release, excluding the runner queue and the wait for approval. This is an estimate until both environments have run.

## GitHub environments

| Environment | Variables | Secrets |
| --- | --- | --- |
| `games-preprod` | `SPA_SITE_URL`, `SPA_SITE_FOLDER`, `SPA_S3_ENDPOINT`, `SPA_S3_REGION`, `SPA_S3_BUCKET` | `SPA_S3_ACCESS_KEY_ID`, `SPA_S3_SECRET_ACCESS_KEY` |
| `games-production` | `SPA_SITE_URL`, `SPA_SITE_FOLDER`, `SPA_S3_ENDPOINT`, `SPA_S3_REGION`, `SPA_S3_BUCKET` | `SPA_S3_ACCESS_KEY_ID`, `SPA_S3_SECRET_ACCESS_KEY` |

Set the owner as a required reviewer on `games-production`, restrict deployments in both environments to `main`, and scope each key to its own site. Preproduction needs its own server-side site and its own `stp-games-preprod` entry in the upstream `sites.json` with a separate host and folder. The workflow builds the matching publisher entry from the environment and validates it alongside production. Both servers must accept the Release workflow signer for the refs their deployment receives.

The workflow supplies `SPA_GITHUB_READ_TOKEN` from the runner's short-lived read token. The publisher sends it only on the original request to `api.github.com`. It follows asset redirects without authorization and leaves signed download URLs out of logs.

## Agreements and return

When the files protected by `conditions` change, record the exact candidate version, actual production baseline, sorted file paths, approver and date. Require pull request reviews on `main` so agreement changes are reviewed before they can be used. The protected paths are the service worker, `saved.ts` and `preferences.ts` under `src/`, and `src/shell/results/store.ts`. Changes to the cache names and changed bytes under an existing immutable asset name block deployment. [Agreement records](../scripts/deploy/agreements.json)

To go back, dispatch **Deploy** from `main` with the earlier published version. The same preproduction, browser and approval steps apply. A return that changes protected files needs its own agreement for that direction. The publisher decides whether it can serve the previous digest again within its return window or whether the release needs a newer accepted signature. The site also checks the signature and order. See [Release verification](RELEASE.md#verify-a-version-host).

On failure, read the publication log for the home-page build and file verification. The publisher leaves a failed publication's lock to expire. Check the public site and its server-side release status before deciding whether to run a new deployment.

## Publisher pin

The installer downloads the public Sentropic Apps publisher and its release-order module by source commit and SHA-256. It verifies cosign and the patched publisher by SHA-256 as well. [install-tools.sh](../scripts/deploy/install-tools.sh)

Apply the two proposed patches to `apps/spa/` in the source repository for review. The guards bind publication to the checked manifest, run read-back before releasing the lock, and keep the lock on a fault. [API read-token patch and tests](../scripts/deploy/github-read-token.patch) · [Publication guards patch](../scripts/deploy/publication-guards.patch)
