# The way back, at night

The site and the service of the games share one address, `games.sent-tech.ca`. The site has every page and every game. The service has only `/auth`, `/api/games` and `/rooms`: the accounts, and two devices that play together.
They go back separately. The service can be closed at any time: every game against the computer or on one device goes on.

**In doubt: close the play at a distance (A), and correct in the morning.** Closing loses nobody and nothing that was answered.

The service is not online yet, and `docs/SERVICE_GAMES.md` comes with it. Until then only B can be of use.

## Which one

| What is wrong | Do |
| --- | --- |
| A child could play with somebody without the yes of an adult, a no does not hold, somebody erased is back, an account shows another family | **A at once**, before you look for the cause. Then correct forward |
| Two devices cannot play, or a round breaks. The rest of the site is right | **A**, then correct forward |
| The site does not open, or many games are broken, since the last version | **B** |
| One game is broken | nothing tonight. Correct forward |
| The site is broken and the service too | **A**, then **B** |
| The journal says `play closed`, for more than a few minutes | the service has closed itself: look at the bucket, its key and the volume. Nothing to undo |
| The volume is full, lost, or came back from an older state | **A**, then `docs/SERVICE_GAMES.md`, at the section of that name |
| `/.release.json` has a `problem` | the last good version is still served. If it lasts ten minutes: see « Who » |

To correct forward is to publish a new version. It is the rule for the service. For the site, B is only for a fault that cannot wait for it.

## A. Close the play at a distance

1. Stop the service. Do not only close its paths: rounds that are already open would go on.
   ```
   kubectl logs -f deployment/games > journal.txt &
   kubectl scale deployment/games --replicas=0
   kubectl wait --for=delete pod -l app=games --timeout=90s
   ```
   `games` is the name of the installation. The first line keeps the journal, which goes with the pod. Its last line should be `stopped`: keep this file, it is the proof asked for below.
2. Look: `curl -s -o /dev/null -w '%{http_code}\n' https://games.sent-tech.ca/api/games/v1/me` gives `503`, and the first page of the site still opens. `200` here is the page of the site in the place of the service: tell k8s.
3. Write down the time and the reason. That is all for tonight.

**To open again**: the corrected archive, after a look at its SHA-256, then one replica. After a fault of a yes, a no or an erasure, and in any doubt, first give `GAMES_WAY_BACK` a word that was never used: every yes
and every device is then asked again. The journal says `every yes withdrawn` if you gave a word, then `play open`, and `/healthz` answers `200`. No `play open`, or `play closed` after it: nobody plays at a distance for now. Look at the bucket, its key and the volume.

## B. Put the site back to the version before

Three questions first. One wrong answer: do A if it helps, and correct forward.

- **Is it less than 24 hours since the version online was published?** After that the site refuses the version before. Going back and forth does not open another day.
- **Is it the version just before?** `former` in <https://games.sent-tech.ca/.release.json>. No other one comes back this way.
  No `former`: the version online corrects a fault of security (`"alone": true` in its manifest), and nothing goes back. Or the server has just started: look again a minute later.
  Until Saturday 26 December this address does not exist (`404`): `gh release list --repo rhanka/stp-games --limit 5` gives the last versions, and the last line of the catalogue the commit that is online.
- **Do the saved games keep their form?** The third line of `docs/releases/<version>.md`, for the version that you leave.

Then:

1. If the version before does not have the pages of the families, do **A** first: with the service open, no adult could say no any more.
2. Find the digest of the version before, the old one:
   `gh api repos/rhanka/stp-games/releases/tags/v<version> --jq '.assets[] | select(.name | endswith(".tar.gz")) | .digest'`
3. Publish it with the usual command, the usual keys and this digest: `node scripts/publish.mjs stp-games <digest> --dry-run`, in `apps/spa` of sentropic-apps, then the same without `--dry-run`.
4. Look: a few seconds later `/.release.json` names the old version, without `problem`. Open the site and one game; the last line of the catalogue shows the old commit.
5. If the site refuses and you give it up, publish the version online again. Otherwise a server that starts again could take the older one.
6. Hold every version that is waiting to go online. **The next one must be signed after the one that you left**, whatever its number. One that was built before is refused, `sign it again`: give it a new number, merge it, and make its release: `gh workflow run release.yml --ref main`.

If the rules of Aligne 4 are not the same in the site and in the service, no round opens, and the page says that there is a new version, again and again. Then do A.

## The service does not go back

- **Once real accounts are in, never an older archive on the same base.** Close (A), and correct forward.
- With made-up people only, see « To go back » in `docs/SERVICE_GAMES.md`.
- **Never an archive from before `006bf5f1`**: it does not read the list of those who were erased, and would bring them back.
- **Never put an older copy of the base back without the proof that no one was erased since.** The proof is in the journal of the service that was stopped: its last line is `stopped`, and the line before is not
  `copy failed`. Every erasure is then in `marks/erased/`, and the start erases these people again. No journal, or another end: there is no proof. Stay closed, and see it with Sentropic in the morning.
- Never empty `marks/`. Never put a snapshot of the volume back.

## What a family sees

| | |
| --- | --- |
| Closed, in a round | « La partie est terminée. » The page never says why |
| Closed, before a round | no friend in the list, and the page can say that an account is needed. Nobody has lost theirs. An adult cannot say no or erase anybody while it is closed: nobody plays either, and they have to ask again after |
| Open again | the same friends. With a new word, the adults sign in, agree and open the devices of the children again |
| The site went back | nothing in the middle of a round: the old version comes like any update, once the round is over. Results stay |

Tell the invited families in one sentence, in the morning: « Le jeu à distance est fermé pour le moment. Tous les autres jeux marchent. » If every yes was withdrawn, say that they have to agree again.

## Who

| Who | Does |
| --- | --- |
| stp-games | decides A or B. Publishes the site and takes it back. Chooses the archive of the service and the word. Corrects. Tells the owner, who tells the families |
| k8s | stops and starts the service, sets the word, the volume and the bucket. Keeps `503` on the three paths. Acts when the bucket, the network or a disk is named in `problem`. Never restores a volume alone |
| Sentropic | the accounts and the rooms, the sign-in, the check of signatures. Acts when `problem` speaks of a signature, a signer or a file. To be called at once if the bucket holds a file that the workflow did not make |

**Who can stop the service at night, when nobody of k8s is there: to be decided before the first real family.**

## Not tried yet

- A and the opening again, on the cluster: Monday 28 December.
- B needs the check of signatures, which k8s installs on Saturday 26 December. Until then the tool that publishes keeps the same 24 hours by itself.
- A signature made again for a version that is already published: the job is written, on the branch `sign-again`, and is not on `main`. Until it is, step 6 is a new number.
- What the screens of the families say when the service is closed: they are not here yet.
