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
| The journal says `play closed: stopped by a person` | somebody of the list did it. Two of them open it again |
| The journal says `play closed` with another cause, for more than a few minutes | the service has closed itself: look at the bucket, its key, the volume or the list, as the line says. Nothing to undo |
| The volume is full, or came back from an older state | **A**, then `docs/SERVICE_GAMES.md`, at the section of that name |
| The volume is lost | **A**. Before any start on a new volume, a word that was never used in `GAMES_WAY_BACK`, **always**: a last start of which the bucket took nothing leaves no trace there, and a no said then would be forgotten. Then « The volume is lost » in `docs/SERVICE_GAMES.md` |
| `/.release.json` has a `problem` | the last good version is still served. If it lasts ten minutes: see « Who » |

To correct forward is to publish a new version. It is the rule for the service. For the site, B is only for a fault that cannot wait for it.

## A. Close the play at a distance

**One person of the list is enough**, from a phone. Nobody of k8s has to be there.

1. Sign in with Google on the page that stops play, then tap once within the minute. It is always a new sign-in: the one that served to come in and play has ended there. There is no page yet: until then, the call is in `docs/SERVICE_GAMES.md`, « One person stops play, two open it again ».
2. Read the answer.
   - `"kept":true`: it is done, and it holds after a start of the service. The open rounds have ended, and nobody comes in. Go to step 5.
   - `"kept":false`, with the answer `503`: closed, and not written everywhere yet. The service tries again by itself. Look again a minute later. **Nobody starts the service again before it says `true`.**
   - no answer, or anything else: nothing was closed. Sign in and tap again once, then step 3.
3. The service or the sign-in does not answer: k8s stops the service. Do not only close its paths: rounds that are already open would go on.
   ```
   kubectl logs -f deployment/games > journal.txt &
   kubectl scale deployment/games --replicas=0
   kubectl wait --for=delete pod -l app=games --timeout=90s
   ```
   `games` is the name of the installation. The first line keeps the journal, which goes with the pod. Its last line should be `stopped`: keep this file, it is the proof asked for below.
4. After step 3, look: `curl -s -o /dev/null -w '%{http_code}\n' https://games.sent-tech.ca/api/games/v1/me` gives `503`, and the first page of the site still opens. `200` here is the page of the site in the place of the service: tell k8s.
5. Write down the time and the reason. That is all for tonight. A no, an erasure and the end of a device still pass after step 2, not after step 3.

**To open again**: the corrected archive first, if one was needed, after a look at its SHA-256. Then **two different people of the list** sign in and tap, ten minutes apart at most. Whoever closed may be one of them. After step 3 alone, one replica is enough. After a fault of a yes, a no or an erasure, and in any doubt, first give `GAMES_WAY_BACK` a word that was never used: every yes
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

- Close (A), and correct forward. It is the rule. The only other archive allowed on the base of the real families is the one of « Two archives before the opening », below.
- **From the first real family on, the oldest archive allowed is the first one that knows the mark of a stop.** An older one opens play again while it is stopped. stp-games gives k8s the names and the SHA-256 of those that are allowed with each version.
- With made-up people only, see « To go back » in `docs/SERVICE_GAMES.md`.
- **Never an archive from before `006bf5f1`**: it does not read the list of those who were erased, and would bring them back.
- **Never put an older copy of the base back without the proof that no one was erased since.** The proof is in the journal of the service that was stopped: its last line is `stopped`, and the line before is not
  `copy failed`. It has to be the journal of the **last** start: a later one, however short, takes the proof away. (Once the service with the real accounts ends as the trial does, on the signal of the cluster: this is not in the archive yet.) Every erasure is then in `marks/erased/`, and the start erases these people again, if the bucket gives it a whole list: see the limit in `docs/SERVICE_GAMES.md`, « What each start asks meanwhile ». No journal, or another end: there is no proof. Stay closed, and see it with Sentropic in the morning.
- Never empty `marks/`. Never put a snapshot of the volume back.

### Two archives before the opening

Every archive from before the opening is refused on the base of the families. So **two** that are allowed exist before that day: the one that opens, and one to come back to. Both have the real accounts, the mark of a stop,
the check of `marks/least` and the same number of tables. Both are signed and tried **before Thursday 31 December**, in this order, on a volume, a bucket and a key of the trial, never on those of the families:

1. stp-games makes the archive to come back to, then the one that opens, from a later commit. Their numbers are such that `marks/least` allows both (`docs/SERVICE_GAMES.md`, « The oldest version allowed »).
2. Start the one that opens by its entry of the trial (`npm run families`), the only one that takes made-up people, on the volume, the bucket and the key of the trial. This proves the marks and the order of the steps, not the real accounts: those are tried on Monday 28 December. Two made-up families, an agreement, then a no, and somebody erased. The journal says `play open`, and `marks/least` is in the bucket.
3. One person stops play. Stop the program: `stopped` in the journal, no instance left.
4. Put the archive to come back to in its place, after a look at its SHA-256, with a new word in `GAMES_WAY_BACK`. Start.
5. The journal says `every yes withdrawn`, then `play closed: stopped by a person`. Whoever was erased is not there and cannot sign in. A parent who is known can.
6. Two people open play. Then go to the archive that opens again, in the same way.
7. An archive from before both: it says `this version is too old` or `base refused`, and does not start.
8. Write the two lines below, and give them to k8s. Then only, the opening, on the volume, the bucket and the key of the families.

| Archive | Commit | SHA-256 |
| --- | --- | --- |
| the one that opens | to be written | to be written |
| the one to come back to | to be written | to be written |

At night, the way back between them is steps 3 to 6: after step 5 play is still closed, and two people of the list open it. A family then agrees again. A new version that changes a rule of safety raises `marks/least`: one to come back to has to exist again before it goes online.

## What a family sees

| | |
| --- | --- |
| Closed, in a round | « La partie est terminée. » The page never says why |
| Closed, before a round | no friend in the list, and the page can say that an account is needed. Nobody has lost theirs. An adult can still say no, erase somebody and close a device. When k8s has stopped the service, they cannot: they have to ask again after |
| Open again | the same friends. With a new word, the adults sign in, agree and open the devices of the children again |
| The site went back | nothing in the middle of a round: the old version comes like any update, once the round is over. Results stay |

Tell the invited families in one sentence, in the morning: « Le jeu à distance est fermé pour le moment. Tous les autres jeux marchent. » If every yes was withdrawn, say that they have to agree again.

## Who

| Who | Does |
| --- | --- |
| stp-games | decides A or B. Publishes the site and takes it back. Chooses the archive of the service and the word. Corrects. Tells the owner, who tells the families |
| k8s | stops the service when it does not answer, starts it, sets the word and the list of those who can close, the volume and the bucket. Keeps `503` on the three paths. Acts when the bucket, the network or a disk is named in `problem`. Never restores a volume alone |
| Sentropic | the accounts and the rooms, the sign-in, the check of signatures. Acts when `problem` speaks of a signature, a signer or a file. To be called at once if the bucket holds a file that the workflow did not make |

| The people of the list, two at least, of two homes | one of them closes from a phone, two open again |

**Who is on this list, and who stops a service that does not answer when nobody of k8s is there: to be decided before the first real family.**

## Not tried yet

- A from a phone, A by k8s, and the opening again, on the cluster: Monday 28 December.
- The two archives before the opening: they are not made yet.
- B needs the check of signatures, which k8s installs on Saturday 26 December. Until then the tool that publishes keeps the same 24 hours by itself.
- A signature made again for a version that is already published: the job is written, on the branch `sign-again`, and is not on `main`. Until it is, step 6 is a new number.
- What the screens of the families say when the service is closed: they are not here yet.
