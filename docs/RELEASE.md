# Releases

One version is one GitHub release, built by [`release.yml`](../.github/workflows/release.yml) from a commit of `main`:

| File | Content |
| --- | --- |
| `stp-games-<version>.tar.gz` | The site: the content of `dist/`, with `index.html` at the top level |
| `stp-games-<version>.manifest.json` | Version, commit, and the path, size, SHA-256 and cache class of each file |
| `SHA256SUMS` | SHA-256 of the two files above |

## Publish a version

A small delivery is one game, one pull request, one release. The merge into `main` puts nothing online: the host serves a release.

1. On a branch from the last `main`, change the game, in `src/games/<id>/` only.
2. On the same branch, run `npm version 0.2.9 --no-git-tag-version`, with a new unused number, and write the three lines of `docs/releases/0.2.9.md`, below.
3. Run `npm run check`, then open the pull request. The browser plays this game and the witness only. Merge it when `check` and `browser` are green: `browser` waits for the unit tests too.
4. Merge with a merge commit, never a squash or a rebase: the release finds the run of the pull request through the second parent of the merge.
5. At once, in Actions, run **Release** on `main`: it creates the tag. `gh workflow run release.yml --ref main`, or pushing the tag `v0.2.9` on that commit, does the same.
6. **Deploy** verifies the release, serves it in preproduction and waits for production approval. The reviewer checks what the second line asks to see. [Deploy the games](DEPLOY.md)

Numbers are 0.2.z from 0.2.1 on, after a series that went up to 0.24.5: the newest version is the one with the latest date, never the highest number. The second number changes only for a true evolution of the site.
The number of the version is the only line that two deliveries share. When two are open, the second one merges `main` after the first, then takes the next number and renames its file.
A branch that waits for others has no number yet: it leaves `package.json` as it is and writes its three lines in `docs/releases/next-<name>.md`, under the same rules: the id of a new game, a directory of `src/shell/` such as `sound`, or another name when the first line names the game that changes. The one who delivers it gives the number to both: step 2 renames the file.
Several games can also be merged first, and released together by one last pull request with the version and its three lines: its browser check plays the witness only, so the release plays every game itself.

`docs/releases/<version>.md` is for the host. It has three lines, in this order, and nothing else:

1. what changes;
2. what must be seen in the browser once the version is served;
3. whether the data saved on the devices changes form.

They come first in the notes of the release, as they are written. One new file for each version, never a shared one. A unit test fails when the version of `package.json` has no such file, and the
release stops before the build when it is missing or does not have three lines.

Every release builds the site, tests what makes the archive (`npm run test:archive`), checks its sums, opens that archive in a browser and starts one game
(`npm run e2e:archive`). The types, the unit tests and the games in the browser are checked in one of two ways:

- The pull request that this commit merges already did it **on the same tree**. A tree is the exact content of all the files, whatever the commit. `e2e/proof.ts` looks for its run of CI, and the summary of the job
  `proof` names it: run, commit tested, commit released, tree, build. The release then takes about 3 minutes, an estimate.
- Otherwise, or on any doubt, the release does it all itself, from the archive, in parallel jobs, with **every game of the catalogue** and every unit test. This takes about 10 minutes, an estimate.

That run must have played what can have changed **since the last published version**, whole or by the short check, and the witness. `e2e/published.ts` finds that version: the one with the latest date of publication, never the highest number, among those
before this commit whose own release workflow succeeded. The rule is the one of the pull requests ([VISUAL_QA.md](VISUAL_QA.md)); a version that cannot be found asks for every game.
The notes of the release name the games that were played. Each release is marked as the latest by the workflow itself, since GitHub alone would go by the number.

No proof is an answer, and the release then plays everything. A job `proof` that fails, or reaches its limit of 5 minutes, is none: the release stops, and must be started again. In the run of `main`, the same failure only means that everything is played.

A part that fails, is cancelled or is missing stops the release before the signature. An existing release is never changed.

### What a release does not check any more, and what catches it

With a proof, a game is not played whole again when no file that it uses has changed since the last published version: it was played for that version, or for one before it. When a file behind every game has changed, such as the shell, four games are
played whole. In both cases, all the others get the short check. So a slow or red test of one game does not hold another one. What is not seen before such a release:

- a game that breaks another one without any import, in its unit tests, or in the browser in a way that the short check does not see;
- a change of a file behind every game that breaks one of the others late in its round, on a desktop or with the keyboard: the short check only opens it by touch and tries some gestures, with the pictures in 3D at the level *Fluide*;
- the end of a round in a browser for the games without a full-round script, which [VISUAL_QA.md](VISUAL_QA.md) names;
- a test that fails only from time to time, a new version of the browser.

What catches it:

1. the run of every game and of every unit test on `main`, every day at 07:23 UTC and on demand: a red one names the games first in its summary;
2. the short check of the archive, for a site that does not open;
3. the previous version, which the host can serve again at once ([Roll back](#roll-back)).

A red run of `main` does not stop the release of another game by itself: look at it.

### What a proof is

GitHub tests a pull request on a merge that it makes itself, not on the commit that `main` receives. So the trees are compared, never the commits. All of this is required:

| Required | So this is refused |
| --- | --- |
| The commit to release is the merge of one pull request into `main`, from a branch of this repository | a squash, a rebase, a push, a fork |
| No other pull request ever had the same branch and commit | another target, which could run another workflow |
| It changes only the site (`src/`, `public/`, `index.html`), documents, unit tests and the version of the project | a change of the workflows, of `e2e/`, `scripts/`, a configuration or a package: such a run would judge itself. The proof reads this with the files of the commit to release: it stops a mistake, not someone who can merge a change of `e2e/proof.ts` itself |
| A run of `ci.yml` for that pull request, by the event `pull_request` | another workflow, a run on `main` or on demand, which may play some games only |
| Finished, green, first attempt, each job a success; no other red or repeated run for it, or on `main` for this commit, nor a job or a step that has already failed in one that goes on or was cancelled | a partial run, a red run that was started again until it passed |
| The commit and the pull request that every job took, read in the first lines that the checkout writes, before any code of the repository runs, in a log that goes in its order to its last line | a log that is missing, cut or expired, jobs that differ |
| This commit is a merge signed by GitHub, of that head, with **the same tree** as the commit to release. A branch can hold another one that was merged before it | `main` received something else after the test, a merge finished by hand |
| Every part of the unit tests, each on that commit, and those of every game that changed since the last published version: the run reached all these games by itself, from the commit of `main` that it compared with | a part that is missing, several games merged since the last version |
| Each game to play in a job that succeeded | a pull request on one game when several were merged since the last version |
| The same build: every job that plays writes the SHA-256 of the site, whatever its commit (`scripts/site.mjs`), and the release has the same one | another version of Node or of a dependency |
| Whole answers of the API of GitHub, each asked three times at most | an error, which the summary of the job `proof` gives in the words of GitHub, a list that is cut |

The games to play are chosen after this decision, never before: without a proof, there is no short list.

The run of `main` after a merge asks for the same proof, for what the merge changes, without the line on the build, since it publishes nothing. With it, the run only names the one of the pull request, and is green in
less than a minute. Without it, everything is played.

The build is reproducible: two computers give the same files. With another commit, only `index.html`, which holds it, and `sw.js`, which holds the hash of the page, change; `scripts/site.mjs` leaves
out these values and nothing else. So the archive itself cannot have the same sum as a file of CI, but its site has.

What is trusted, and not checked:

- **The people who can push a branch here**, today the owner alone. A log is text that the workflow of a run writes. A pull request whose target was changed, or a branch that was removed and made again to hide a run, is not looked for.
- **The content of `main`**: the unit tests and the scripts `play.e2e.ts` of a game change with that game, and a review reads them.
- **GitHub**: its API, its logs and its signature of the merges.

To try the decision on a past commit, with Node 22.18 or later and a recent `gh` (2.107 does, 2.46 cannot read the logs), after `git switch --detach` on this commit: `COMMIT=$(git rev-parse v0.24.5) node e2e/proof.ts`,
and `node e2e/published.ts` in the same way.

There is no secret to manage: GitHub issues short-lived tokens to each job.
In the settings of the repository, turn on immutable releases, and protect `main` and the `v*` tags: the workflow cannot stop
a person with write access from editing a release by hand or from tagging another commit.

## Verify a version (host)

Use a recent GitHub CLI, signed in or with `GH_TOKEN`. Set `REPOSITORY`
to the current GitHub address and `SIGNED_REPOSITORY` to the address at
the time of signing. Use the same address for both before the transfer.
After the transfer, use `stp-platform/stp-games` for downloads and
`rhanka/stp-games` for a version signed before the move.

```sh
(
  set -e
  VERSION=0.2.0
  REPOSITORY=stp-platform/stp-games  # Before the transfer, use rhanka/stp-games.
  SIGNED_REPOSITORY=rhanka/stp-games  # For a new signature, use stp-platform/stp-games.
  SIGNED_REF=refs/heads/main  # For a tag-triggered release, use "refs/tags/v$VERSION".
  mkdir "stp-games-$VERSION"
  cd "stp-games-$VERSION"
  gh release download "v$VERSION" --repo "$REPOSITORY"
  sha256sum --check SHA256SUMS
  COMMIT=$(gh api "repos/$REPOSITORY/commits/v$VERSION" --jq .sha)
  for FILE in "stp-games-$VERSION.tar.gz" "stp-games-$VERSION.manifest.json"; do
    HASH=$(sha256sum "$FILE" | cut -d ' ' -f 1)
    gh api --paginate "repos/$REPOSITORY/attestations/sha256:$HASH" \
      --jq '.attestations[].bundle' > "$FILE.sigstore.jsonl"
    gh attestation verify "$FILE" --bundle "$FILE.sigstore.jsonl" --repo "$SIGNED_REPOSITORY" \
      --cert-identity "https://github.com/$SIGNED_REPOSITORY/.github/workflows/release.yml@$SIGNED_REF" \
      --source-digest "$COMMIT" --deny-self-hosted-runners
  done
  echo "Verified: $PWD"
)
```

Use the files only if the command prints `Verified:`. It needs a new directory
for each attempt. The sums detect damage to the download. The attestation
checks the exact Release workflow, ref and source commit.

## Which version is on a device

The last line of the catalogue shows the short commit and the time of that commit, never the time of the build: the same commit
gives the same bytes. The build asks git, or reads `STP_VERSION="<commit> <seconds since the epoch>"`, and writes them in `index.html`.

## Serve it

Serve the bytes unchanged (compression in transit is fine). The service worker checks the SHA-256 of the files it installs, and an edited
file blocks the update. Switch to a new version in one step, or copy `assets/` first and `index.html` then `sw.js` last.
Keep the `assets/` of the version before, at least: a page left open can then still download what it has not asked for yet. Their names never clash. Without them, that page asks the player
to load the new version ([LOADING.md](LOADING.md)). A missing file under `assets/` answers 404, never `index.html`, and without the `Cache-Control` of the table: a browser would keep the wrong answer for a year,
and the page would stay out of reach.

| Cache class | Files | `Cache-Control` |
| --- | --- | --- |
| `immutable` | Hashed files in `assets/` and the versioned voice bank | `public, max-age=31536000, immutable` |
| `no-cache` | All others, including `index.html`, `sw.js` and `manifest.webmanifest` | `no-cache` |

The production host follows this table for `assets/`, `index.html`, `sw.js` and `manifest.webmanifest` (measured on 27 December 2026). Its team states a five-minute cache for other files outside `assets/`.
If the server derives its ETag from the date and size of a file, keep the dates of the archive: they change with the version.
Serve HTTPS only, `.webmanifest` as `application/manifest+json`, and these headers on every file, `sw.js` included:

```
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; media-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
Permissions-Policy: camera=(), geolocation=(), microphone=(), payment=(self)
```

The app needs its own scripts, styles, icons, fonts, manifest and service worker, and `connect-src` for the downloads of that worker and of the games.
It needs no inline code, `eval`, `data:` or `blob:` URL or other origin. Without `font-src 'self'`, the names of the games are shown in Georgia. The browser check runs under these headers.
Do not add `require-trusted-types-for 'script'`: it blocks the registration of the worker. Add `Strict-Transport-Security` as
your domain allows. Installed players get a changed header with the next version only, since the page comes from their cache.

The release archive includes the 476 French MP3s of Écris, et hop ! and their inventory at `assets/voice/ecris-et-hop/fr/v1/`.
Julien and Léa are synthetic voices generated with Mistral AI’s `voxtral-mini-tts-3-1` speech API. Section 3.1 of Mistral’s
Commercial Terms assigns Mistral’s rights, if any, in the output to the customer, to the extent permitted by law. Use of the
service is also subject to Mistral’s Usage Policy.
[Commercial Terms of Service](https://legal.mistral.ai/terms/commercial-terms-of-service/) · [Usage Policy](https://legal.mistral.ai/terms/usage-policy/)

Serve MP3s as `audio/mpeg` with HTTP byte-range support, the immutable cache header above, and a 404 for missing clips.
The page requests a French clip when the player presses Écouter. If the clip is unavailable, it uses the device voice when available and shows the words. The inventory stays beside the MP3s for release verification. When the recordings grow beyond about 20 MB, move them to a separate data folder on the host.

A file published under `v1` must keep the same bytes permanently. The tests check the bank against `scripts/voice/v1.sha256`.
For corrections, publish the complete bank under `v2`, update `servedPath` in `src/voice/hop.ts` and the release allowlist,
and keep older URLs available to older builds. The generator writes flat filenames and records `servedPath` in its manifest.
Copy its output into `public/<servedPath>/` for a new bank. Use only unaccented letters, digits and `.`, `_`, `~`, `@`, `-` in filenames.

## Roll back

- Dispatch **Deploy** with the previous version. Browsers install it as an ordinary update. A version from before the separate loading of the
  games deletes the large games of the device, never the results. [Agreements and return](DEPLOY.md#agreements-and-return)
- **Repository**: revert on `main` and publish a new version. Never move a tag or replace a file of a release.
- If the service worker itself is the problem, see `RETIRED` in [`src/pwa/sw.js`](../src/pwa/sw.js). Never remove `sw.js`.
