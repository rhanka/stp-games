# The service of the games, for its operator

One program in Node: the accounts of the families, the requests to play, and the rooms. It has no library of its own and starts nothing else.
**Today it has made-up people only**: the program without `--trial` refuses to start until the real accounts are there.

## What to install

The job `service` of the CI builds and tests the files with Node 26. Its artifact `games-service` holds `games-service.tgz`, and its summary the SHA-256 of this archive.
The rest of the repository uses Node 22 (`.nvmrc`); this service needs 24 at least, and is tested with 26.
No image to build: the Node 26 image that the cluster already has, by its digest, with the archive unpacked in a folder that is read only, `/app` below.

| In the archive | What it is |
| --- | --- |
| `service/main.js` | the program |
| `rooms.js` | the rules of the rooms, from the same commit |
| `site/` | the pages for the trial, given by the program itself. They are not those of the public site, which has no button to play with a friend |

```
node /app/service/main.js --trial /app
```

The trial takes a whole address of its own, `/` included. Later, on the address of the site, the service has only `/auth`, `/api/games` and `/rooms`.

**The rooms are simulated ones**, in this program (`src/core/net/service.ts`), until those of cluster-mesh are published, expected on 27 December. They keep the same contract,
and the trial of Saturday 26 runs with them. The rules of the games then run in this program, and not in a process of their own.

## Settings

Everything is asked: when one is missing, the program does not start, and names the variable, never its value.

| Variable | Secret | What it is |
| --- | --- | --- |
| `GAMES_ORIGIN` | | the public address, exactly: `https://` and the name, no `/` at the end; `http` is refused. A page of any other address can neither write nor open a room |
| `GAMES_HOST` | | can be left out: `0.0.0.0` |
| `GAMES_PORT` | | can be left out: `8080` |
| `GAMES_FOLDER` | | the folder of the volume, `/data` for instance |
| `GAMES_S3_ENDPOINT`, `GAMES_S3_REGION`, `GAMES_S3_BUCKET` | | the bucket of the copies. The endpoint is without the bucket |
| `GAMES_S3_KEY_ID`, `GAMES_S3_KEY` | yes | a key that writes, reads and lists in this bucket. It needs no right to delete |
| `GAMES_TRIAL_SECRET` | yes | 32 characters at least. One types it on `/trial`, then becomes a made-up person. It is never in an address, a page or the journal |
| `GAMES_WAY_BACK` | | nothing, or a word: see « To go back » |

`--here` after the folder is for a workstation alone: it listens to that machine, keeps its copies in a folder, and reads none of these variables but the last one. Never on line.

## One instance

**Two instances must never hold the same base.** One replica, the old one stopped before the new one starts (`Recreate`), a volume for one program. A second program on the
same machine does not start; nothing can see one on another machine.

The volume holds `families.sqlite`, its journal, `families.sqlite.lock`, and for a moment `.copy` or `.part`. 1 GB is far more than it needs. Its files are for the user of the program alone (`0600`).
After **any** return of this volume to an older state: see « The volume comes back from an older state », before the start.

## Health, start and stop

- `GET /healthz`: `200` and `ok` when the program answers and its base can be read, `503` otherwise. It does not look at the bucket: when the bucket is away, the service goes on.
  It answers in a few milliseconds; a copy of the base can hold it for less than a second. Limit 10 s, every 10 s, three failures.
- The port opens only once the base is ready. Each answer of the bucket can take up to 9 s before the start, less than a minute in all, plus 9 s for each damaged
  copy: leave 120 s to the first `200`.
- Stop: `SIGTERM`. Rounds end, then the last mark, the last copy and its token leave, and only then the journal says `stopped`. Less than a second as a rule, **50 s at most**, everything
  added up, when each answer of the bucket takes all its time: `terminationGracePeriodSeconds: 60`. After a hard stop nothing that was answered is lost.
  A hard stop on the living base withdraws nothing, unless it falls in the middle of a writing, between the two writings of a mark, or while the store is away: then every agreement is asked again.
- `/rooms/ws` is a WebSocket that stays open for hours. The server sends a ping every 20 s, and ends a connection that has not answered the next time: any proxy that waits 60 s
  is right. After a cut the page comes back by itself, and finds its
  round again within ten minutes. The rounds are in memory: a start of the program ends those of before.
- The journal has five lines and no others: `started`, `stopped`, `request failed`, `copy failed`, `every yes withdrawn`. No person, address or room is ever in it. `copy failed` more
  than a few minutes in a row: look at the bucket and its key.

## What 503 means

From the program: the base or the accounts have failed, or a request broke. Nothing was opened, and the page says that it did not work. From the entry in front of it: the
service is not there. On `/auth`, `/api/games` and `/rooms` the entry must then answer `503` without a page, never the first page of the site.
The others are ordinary: `401` nobody holds this device, `403` another address or too many rooms, `404` every refusal, `413` too long, `429` too many writes.
Each device has three limits on its writes, and none of them uses up another: a no and what closes (refuse, cancel, detach, sign out, leave a round), 30 at once, then one every two
seconds; to erase somebody, which tries the code of the parent, 10 at once, then one every six minutes; all the rest, 30 at once, then one every two seconds.

`connect-src` of the pages where two devices play: `'self' wss://<address>`. Older iPads (iPadOS 15) do not take `wss:` for `'self'`. The trial sends it by itself. On line, the server of
the site has to, on the day when these pages open. Not verified on such a device.

## The bucket

| Prefix | What is there | Expires |
| --- | --- | --- |
| `copies/` | `copies/<13 digits>.sqlite`: the whole base. Two seconds after a change, one minute apart at least, and at least once a day | yes, before seven days. Versions of the files too, if the bucket keeps any |
| `marks/` | `marks/living`, the mark of the last change, and `marks/last-copy`, which says once that a stop was an ordinary one. No person in them | **never** |

The program deletes nothing in the bucket. It needs no copy to start while its base is there. Without a base it takes the last copy; without either, it starts empty.
While the service runs and the bucket does not answer, a no always applies at once. Nine seconds after the first change that the bucket has not had, whatever this change is, no
agreement is in force: the rounds end with « La partie est terminée. », a friend who is asked cannot play for the moment, and
what would write waits (`503`: a yes, a new request, a sign-in, a new device or player). Only a no and what closes are taken: refuse, cancel, erase, detach, sign out. To look goes on.
It tries again every five seconds. Once the bucket has the changes, the agreements are in force again by themselves; a round that ended stays ended, and the players begin another one.
If the base itself takes nothing (its volume is full, read only or broken), a no answers `503` with its own words, and the journal says `request failed`. From then on every round ends, no
agreement is in force and no yes is taken, for anybody. The service keeps this no in memory, tries it again every five seconds, and all opens again once each one is written. To erase
somebody has to be asked again: the code of the parent is not kept. If the program stops before that,
its next start asks every agreement again. Give the volume some room.
If the bucket does not answer at the start: with a base, the service starts, and every yes and every device is withdrawn; without one, it refuses to start.

If the journal says `base refused` and the program ends with the code 1, the base cannot be opened: a later version has written it, its tables are others, or its file is damaged. Nothing was
taken out of it. Put back the archive that wrote it, or see « To go back ». A new archive opens the bases of the one before: each change of a table brings its own step.
One exception: the made-up people have tables of their own, and the real accounts never start on them.

## From the made-up people to the real accounts

Once, before the first real family. Nothing of the trial is kept. The journal says `base refused` as long as the base of the made-up people or one of its copies is there, even with a new word.
Deleting the base alone is not enough: the service takes its last copy back from the bucket. The key of the service cannot delete: k8s does steps 2 and 3, when stp-games asks.

1. Stop the service and wait for its end: the first two commands of « The volume comes back from an older state ». Its last copy leaves at the stop, so nothing is emptied before.
2. k8s empties `copies/` in the bucket. `marks/` may stay: without a base and without a copy, a mark proves nothing.
3. k8s gives a new, empty volume on `/data`. The one of the trial is not used again.
4. Put the archive with the real accounts in place, with its own command and settings, after a look at its SHA-256.
5. Put a word that was never used in `GAMES_WAY_BACK`, and start.
6. The journal says `started`, without `every yes withdrawn` and without `base refused`, and `/healthz` answers `200`. There is nobody and no agreement.

If it says one of these two, something of before was still there. Stop, and do steps 2 and 3 again, **both**: this start may have put the old copy on the new volume.
The refusals and the start with the marks alone are tested on each push. These steps were not tried yet on a cluster.

## The volume comes back from an older state

A snapshot, a restore, a volume copied from another one: the base can then be older than a no, and nothing in it says so. **Never start on it.** The service
sees most of these returns by the mark, and withdraws everything. One it **cannot** see: a volume that returns to a moment whose mark the bucket still has, when a no was said since while
the bucket was away. **Only deleting the base first covers it.** So delete the base first, always; the service then
starts on its last copy. The names below, `games` and `<claim>`, are those of the installation. The image
is the toolbox: the command needs `sh` and `rm`, which the image of Node does not have. These commands were not tried yet: Monday 28 December.

```
kubectl scale deployment/games --replicas=0
kubectl wait --for=delete pod -l app=games --timeout=90s
kubectl run games-base --rm -i --restart=Never --image=ghcr.io/rhanka/base/toolbox:1 --overrides='{"spec":{"volumes":[{"name":"data","persistentVolumeClaim":{"claimName":"<claim>"}}],"containers":[{"name":"games-base","image":"ghcr.io/rhanka/base/toolbox:1","command":["sh","-c","rm -v /data/families.sqlite*; ls -la /data"],"volumeMounts":[{"name":"data","mountPath":"/data"}]}]}}'
kubectl set env deployment/games GAMES_WAY_BACK=<a word that was never used>
kubectl scale deployment/games --replicas=1
kubectl logs deployment/games
```

Never put a file of the base back alone, and never take away what stands beside it (`-journal`, `.doubt`): the service sees them, and asks everything again.
The list must show no `families.sqlite`. The journal must say `every yes withdrawn`, then `started`. The word is needed: without it, the last copy of an ordinary stop comes back whole.
If a program has already started on the older volume, do the same at once: its rounds and its yes are not safe until then.

## The volume is lost

The base is gone, and the service will start on its last copy. Start with a new word, unless the last line of the journal is `stopped` **and** the line before it
is not `copy failed`: this copy can be older than a no. Read these two lines **before** the pod is deleted, since its journal goes with it:

```
kubectl logs deployment/games --tail=2              # the pod is there, and its program has not started again
kubectl logs deployment/games --previous --tail=2   # its program has started again in the same pod: the journal of before
```

The pod is already gone: read the last two lines of the program in the place where the cluster keeps the journals. These lines cannot be found: start with a new word.

```
kubectl scale deployment/games --replicas=0
kubectl wait --for=delete pod -l app=games --timeout=90s
kubectl set env deployment/games GAMES_WAY_BACK=<a word that was never used>
kubectl scale deployment/games --replicas=1         # once an empty volume has taken the place of the lost one, under the same claim
kubectl logs deployment/games
```

The journal must say `every yes withdrawn`, then `started`. The people are those of the last copy. A new word never harms: at worst the adults agree again once more.
These commands were not tried yet: Monday 28 December.

## To go back

Rule: a way back withdraws every yes and every device. The people stay; the adults sign in and agree again.

1. Stop the service and wait for its end: `stopped` in the journal, no instance left.
2. Put the archive of the older version in the place of the new one, after a look at its SHA-256.
3. Give `GAMES_WAY_BACK` a word that was never used, the date for instance. It can stay: a word serves once.
4. Start. The journal says `every yes withdrawn`, then `started`, and `/healthz` answers `200`.
5. Open `/trial`, give the secret, open the device as `ann`: the list of friends is empty.

The older version must be one that knows `GAMES_WAY_BACK`: every archive of the CI does. If it does not start because a later version has written the base, delete
`families.sqlite` with the service stopped, and put there, under this name, a copy from before the change. Only the base changes hands, never `marks/`.
The same steps serve for damaged data. A copy withdraws everything by itself, but do step 3 all the same: the last copy of an ordinary stop comes back whole.

What proves it here, on each push and with Node 26: `services/games/trial/main.test.ts` starts the program as it is built, says a no, kills it right after the answer, starts it again,
then does steps 1, 3 and 4. `services/games/copies.test.ts` has every other case of a copy, an older file and a bucket that is away; `copies.disk.test.ts` the order of what reaches the disk. An older archive on the real volume is not
tried yet: Monday 28 December.
