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
2. On the same branch, run `npm version 0.5.0 --no-git-tag-version` (the next free number) and write the three lines of `docs/releases/0.5.0.md`, below.
3. Run `npm run check`, then open the pull request. The browser plays this game and the witness only. Merge it when `check` and `browser` are green.
4. Wait until the CI run of `main` for the merge is green: it plays every game, and is the proof that the release looks for.
5. In Actions, run **Release** on `main`: it creates the tag. `gh workflow run release.yml --ref main`, or pushing the tag `v0.5.0` on that commit, does the same.
6. The host verifies the release and serves it, at <https://games.sent-tech.ca>, then looks at what the second line asks to see.

Numbers are 0.2.z from 0.2.1 on, after a series that went up to 0.24.5: the newest version is the one with the latest date, never the highest number. The second number changes only for a true evolution of the site.
The number of the version is the only line that two deliveries share. When two are open, the second one merges `main` after the first, then takes the next number and renames its file.
A branch that waits for others has no number yet: it leaves `package.json` as it is and writes its three lines in `docs/releases/next-<name>.md`, under the same rules: the id of a new game, a directory of `src/shell/` such as `sound`, or another name when the first line names the game that changes. The one who delivers it gives the number to both: step 2 renames the file.
Several games can also be merged first, and released together by one last pull request with the version and its three lines: the browser then plays the witness only.

`docs/releases/<version>.md` is for the host. It has three lines, in this order, and nothing else:

1. what changes;
2. what must be seen in the browser once the version is served;
3. whether the data saved on the devices changes form.

They come first in the notes of the release, as they are written. One new file for each version, never a shared one. A unit test fails when the version of `package.json` has no such file, and the
release stops before the build when it is missing or does not have three lines.

Types, unit tests and the build always run first. Then every game must have been played in a browser, in one of two ways:

- The CI run of `main` for the same commit already played them all with success. `e2e/proof.ts` asks the API of GitHub: same commit, same repository, workflow CI, branch
  `main`, conclusion `success`, each game in a job that succeeded, and no failed run for this commit. The release goes on, and its notes and its summary name that run.
- Otherwise (no such run, a red one, one that is not over, an answer that cannot be read), the release plays every game itself, from the archive, in parallel jobs.

A part that fails, is cancelled or is missing stops the release before the signature. An existing release is never changed. In the first way, the games were played on the build that CI
made from the same commit, not on the bytes of the archive. To save about 8 minutes, wait for the run of CI on `main` to end before you start the release.
There is no secret to manage: GitHub issues short-lived tokens to each job.
In the settings of the repository, turn on immutable releases, and protect `main` and the `v*` tags: the workflow cannot stop
a person with write access from editing a release by hand or from tagging another commit.

## Verify a version (host)

Use a recent GitHub CLI, signed in or with `GH_TOKEN`. Some Linux packages, such as 2.46 of Ubuntu, lack this command.

```sh
(
  set -e
  VERSION=0.2.0
  mkdir "stp-games-$VERSION"
  cd "stp-games-$VERSION"
  gh release download "v$VERSION" --repo rhanka/stp-games
  sha256sum --check SHA256SUMS
  COMMIT=$(gh api "repos/rhanka/stp-games/commits/v$VERSION" --jq .sha)
  for FILE in "stp-games-$VERSION.tar.gz" "stp-games-$VERSION.manifest.json"; do
    gh attestation verify "$FILE" --repo rhanka/stp-games \
      --cert-identity-regex '^https://github\.com/rhanka/stp-games/\.github/workflows/release\.yml@refs/(heads/main|tags/v[0-9]+\.[0-9]+\.[0-9]+)$' \
      --source-digest "$COMMIT" --deny-self-hosted-runners
  done
  echo "Verified: $PWD"
)
```

The snippet stops at the first failure: use the files only if it ends with `Verified:`. It needs a new directory, so delete the
one of a failed attempt before you try again. The sums only detect a damaged download; the attestation proves the origin: this workflow, this commit.

## Which version is on a device

The last line of the catalogue shows the short commit and the time of that commit, never the time of the build: the same commit
gives the same bytes. The build asks git, or reads `STP_VERSION="<commit> <seconds since the epoch>"`, and writes them in `index.html`.

## Serve it

Serve the bytes unchanged (compression in transit is fine): the service worker checks the SHA-256 of every file, and an edited
file blocks the update. Switch to a new version in one step, or copy `assets/` first and `index.html` then `sw.js` last.
Keep the `assets/` of the previous version too if you can, for a week for example: a page left open can then still download a large game of its version.
Their names never clash. Without them, that page asks the player to load the new version ([LOADING.md](LOADING.md)).

| Cache class | Files | `Cache-Control` |
| --- | --- | --- |
| `immutable` | `assets/*`, whose names hold a hash | `public, max-age=31536000, immutable` |
| `no-cache` | All others, including `index.html`, `sw.js` and `manifest.webmanifest` | `no-cache` |

If the server derives its ETag from the date and size of a file, keep the dates of the archive: they change with the version.
Serve HTTPS only, `.webmanifest` as `application/manifest+json`, and these headers on every file, `sw.js` included:

```
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
Permissions-Policy: camera=(), geolocation=(), microphone=()
```

The app needs its own scripts, styles, icons, fonts, manifest and service worker, and `connect-src` for the downloads of that worker and of the games.
It needs no inline code, `eval`, `data:` or `blob:` URL or other origin. Without `font-src 'self'`, the names of the games are shown in Georgia. The browser check runs under these headers.
Do not add `require-trusted-types-for 'script'`: it blocks the registration of the worker. Add `Strict-Transport-Security` as
your domain allows. Installed players get a changed header with the next version only, since the page comes from their cache.

## Roll back

- **Host**: verify and serve the previous version again. Browsers install it as an ordinary update. A version from before the separate loading of the
  games deletes the large games of the device, never the results.
- **Repository**: revert on `main` and publish a new version. Never move a tag or replace a file of a release.
- If the service worker itself is the problem, see `RETIRED` in [`src/pwa/sw.js`](../src/pwa/sw.js). Never remove `sw.js`.
