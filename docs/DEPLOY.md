# Deploy the games

Use **Actions → Deploy** for preproduction and production. A successful **Release** starts **Deploy** automatically. To deploy an existing release, run **Deploy** from `main` and enter its version without the `v`. Eligible triggers from `rhanka/stp-games` share one concurrency group. Filtered runs get individual groups named with their run IDs. A running deployment is allowed to finish. The queue holds up to 100 pending deployments. Review the queued runs before an urgent return.

> `concurrency` | `github, inputs, vars` | `None`

The context table lists those contexts for workflow-level `concurrency`. The group expression uses `github`. [GitHub Actions contexts reference](https://docs.github.com/en/actions/reference/workflows-and-actions/contexts#context-availability)

> With `queue: max`, up to 100 jobs or workflow runs can wait in the concurrency group; once the queue is full, any additional runs are canceled.

[GitHub Actions concurrency documentation](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency#example-queueing-multiple-pending-runs)

## What runs

1. **prepare** checks both GitHub environments and resolves the production home page to its published version. It verifies the SHA-256 sums, GitHub release digests, cosign attestations, successful Release run and reviewed tree for both versions. It matches every archive file to its signed manifest and checks the public home page against the signed baseline. For an automatic deployment it ties the candidate to the triggering Release run, including attestations from earlier attempts. It runs the publisher against the production bucket using public reads, including the release order and immutable assets.
2. Three **check** jobs run in parallel on those bytes. **conditions** checks the service worker, cache names, saved data and shared immutable assets. **transition** plays an interrupted update and a return in Chromium with offline play, open tabs and saved rounds. **trials** plays the applicable pack-list trial and the extra cases in `trials.json`. Each version needs an entry. Use `[]` when there are no extra trials. Version 0.2.183 requires `spaces-back` against 0.2.182. It checks the saved round, stars, earned and used minutes, daily limits and parent code after each switch with spaces disabled. [Trial list](../scripts/deploy/trials.json)
3. For an update, **preprod** publishes the checked archive and reads every file from its public address. **preprod-browser** starts Sudoku in Chromium on that address and verifies the candidate build. A return, or a new publication of the version still served, skips both preproduction jobs and starts Sudoku directly from the verified archive.
4. The required reviewer for `games-production` checks the logs and approves **production**. The job confirms the public baseline and the bucket's release pointer before publishing the same archive and manifest digests, then reads every file again. Both publication jobs use Node built-ins and the pinned publisher and cosign.

Each check uploads its own log. A normal deployment runs seven runner jobs, and a return runs five. Allow roughly 6–15 minutes after Release, excluding runner queues and approval. Timing is estimated until both environments have run. Each Chromium trial has an eight-minute limit.

## GitHub environments

| Environment | Variables | Secrets |
| --- | --- | --- |
| `games-preprod` | `SPA_SITE_URL`, `SPA_SITE_FOLDER`, `SPA_S3_ENDPOINT`, `SPA_S3_REGION`, `SPA_S3_BUCKET` | `SPA_S3_ACCESS_KEY_ID`, `SPA_S3_SECRET_ACCESS_KEY` |
| `games-production` | `SPA_SITE_URL`, `SPA_SITE_FOLDER`, `SPA_S3_ENDPOINT`, `SPA_S3_REGION`, `SPA_S3_BUCKET` | `SPA_S3_ACCESS_KEY_ID`, `SPA_S3_SECRET_ACCESS_KEY` |

Set the owner as a required reviewer on `games-production`. Give each environment exactly one deployment branch policy, of type Branch, for `main`, and scope each key to its own site. The workflow checks both policies and the reviewer before the publish steps receive their keys. Preproduction needs its own server-side site and its own `stp-games-preprod` entry in the upstream `sites.json` with a separate host and folder. The workflow builds the matching publisher entry from the environment and validates it alongside production. Both servers must accept the Release workflow signer for the refs their deployment receives.

Set the repository variable `SPA_PRODUCTION_PUBLIC_BUCKET_URL` to the HTTPS base for anonymous object reads from the production bucket. An HTTP 403 can mean a private object or an absent one. The dry run logs the affected checks as unknown. Receipts stay private. Production checks the return window, signing order and immutable assets with authenticated bucket reads before its first write. Both publication steps stop immediately if any required setting is empty and identify the setting by name.

The workflow supplies `SPA_GITHUB_READ_TOKEN` from the runner's short-lived read token. The publisher sends it only on the original request to `api.github.com`. It follows asset redirects without authorization and leaves signed download URLs out of logs.

## Agreements and return

When the files protected by `conditions` change, record the exact candidate version, actual production baseline, sorted file paths, approver and date. Add `"back": true` if the approver agrees to both directions between those versions. Require pull request reviews on `main` so agreement changes are reviewed before they can be used. The saved-data rule covers device storage writers, format modules and the service worker. Pull request CI checks that source files using browser storage are covered. A game introduced in the newer version is exempt for its own files. Changes to the cache names and changed bytes under an existing immutable asset name block deployment. [Saved-data rule](../scripts/deploy/decision.mjs) · [Agreement records](../scripts/deploy/agreements.json)

To go back within the publisher’s 24-hour window, dispatch **Deploy** from `main` with the previously served version. The candidate must have a published GitHub release and a digest that the production pointer identifies as the previous release. Production approval still applies. If the last publication was cut before it wrote its receipt, the return stays open, and the server decides from its own date. After the window, revert the change through a pull request and publish a new version number. [Release verification](RELEASE.md#verify-a-version-host)

If `release.txt` already names a newer release and the home page still matches its second entry, dispatch the pending release again, a newer release, or the version still served. The publisher checks the order again before any write.

Final reading retries a network fault up to five times at 30-second intervals and stops on the first file with different bytes. On failure, the publication log shows the digests in `release.txt`, the build served by the home page and how many files match each checked version. The publisher leaves a failed publication's lock to expire. Check the public site and its server-side release status before deciding whether to run a new deployment.

## Publisher pin

The installer downloads the public Sentropic Apps publisher and its release-order module by source commit and SHA-256. It verifies cosign and the patched publisher by SHA-256 as well. [install-tools.sh](../scripts/deploy/install-tools.sh)

Apply the two proposed patches to `apps/spa/` in the source repository for review. The guards bind publication to the checked manifest, let CI run final read-back under the lock, and keep the lock on a fault. [API read-token patch and tests](../scripts/deploy/github-read-token.patch) · [Publication guards patch](../scripts/deploy/publication-guards.patch)
