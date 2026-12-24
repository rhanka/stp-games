# The service of the games, for its operator

One program in Node: the accounts of the families, the requests to play, and the rooms. It has no library of its own and starts nothing else.
**Today it has made-up people only**: the program without `--trial` refuses to start until the real accounts are there.

## What to install

The job `service` of the CI builds and tests the files with Node 26. Its artifact `games-service` holds `games-service.tgz`, and its summary the SHA-256 of this archive.
No image to build: the Node 26 image already in use, by its digest, with the archive unpacked in a folder that is read only, `/app` below.

| In the archive | What it is |
| --- | --- |
| `service/main.js` | the program |
| `rooms.js` | the rules of the rooms, from the same commit |
| `site/` | the pages for the trial, given by the program itself. They are not those of the public site, which has no button to play with a friend |

```
node /app/service/main.js --trial /app
```

The trial takes a whole address of its own, `/` included. Later, on the address of the site, the service has only `/auth`, `/api/games` and `/rooms`.

## Settings

An error at the start names the variable, never its value.

| Variable | Secret | What it is |
| --- | --- | --- |
| `GAMES_ORIGIN` | | the public address, exactly: `https://` and the name, no `/` at the end. A page of any other address can neither write nor open a room |
| `GAMES_HOST` | | `0.0.0.0`. Without it, the machine itself alone |
| `GAMES_PORT` | | `8080` |
| `GAMES_FOLDER` | | the folder of the volume, `/data` for instance |
| `GAMES_S3_ENDPOINT`, `GAMES_S3_REGION`, `GAMES_S3_BUCKET` | | the bucket of the copies. The endpoint is without the bucket |
| `GAMES_S3_KEY_ID`, `GAMES_S3_KEY` | yes | a key that writes, reads and lists in this bucket. It needs no right to delete |
| `GAMES_TRIAL_SECRET` | yes | 32 characters at least: it opens `/trial`, where one becomes a made-up person. Change it after each trial |
| `GAMES_WAY_BACK` | | nothing, or a word: see « To go back » |

`--trial <folder> [port]` also gives the port of a workstation, 4175; set `GAMES_PORT` on line.

## One instance

**Two instances must never hold the same base.** One replica, the old one stopped before the new one starts (`Recreate`), a volume for one program. A second program on the
same machine does not start; nothing can see one on another machine.

The volume holds `families.sqlite`, its journal, `families.sqlite.lock`, and for a moment `.copy` or `.part`. 1 GB is far more than it needs.
Never put back a snapshot of the volume, whatever made it: see « To go back ».

## Health, start and stop

- `GET /healthz`: `200` and `ok` when the program answers and its base can be read, `503` otherwise. It does not look at the bucket: when the bucket is away, the service goes on.
  It answers in a few milliseconds; a copy of the base can hold it for less than a second. Take 5 s for the delay, every 10 s, three failures.
- The port opens only once the base is ready. Each answer of the bucket can take up to 10 s before the start: leave 120 s to the first `200`.
- Stop: `SIGTERM`. Rounds end, then the last copy and its token leave. Less than a second as a rule, 40 s at most when the bucket is silent: leave 60 s. After a hard stop nothing
  that was answered is lost.
- `/rooms/ws` is a WebSocket that stays open for hours. The server sends a ping every 20 s, and ends a connection that has not answered the next time: any proxy that waits 60 s
  is right. After a cut the page comes back by itself, and finds its
  round again within ten minutes. The rounds are in memory: a start of the program ends those of before.
- The journal has five lines and no others: `started`, `stopped`, `request failed`, `copy failed`, `every yes withdrawn`. No person, address or room is ever in it. `copy failed` more
  than a few minutes in a row: look at the bucket and its key.

## What 503 means

From the program: the base or the accounts have failed, or a request broke. Nothing was opened, and the page says that it did not work. From the entry in front of it: the
service is not there. On `/auth`, `/api/games` and `/rooms` the entry must then answer `503` without a page, never the first page of the site.
The others are ordinary: `401` nobody holds this device, `403` another address or too many rooms, `404` every refusal, `413` too long, `429` too many writes.

## The bucket

| Prefix | What is there | Expires |
| --- | --- | --- |
| `copies/` | `copies/<13 digits>.sqlite`: the whole base. Two seconds after a change, one minute apart at least, and at least once a day | yes, before seven days. Versions of the files too, if the bucket keeps any |
| `marks/` | `marks/living`, the mark of the last change, and `marks/last-copy`, which says once that a stop was an ordinary one. No person in them | **never** |

The program deletes nothing in the bucket. It needs no copy to start while its base is there. Without a base it takes the last copy; without either, it starts empty.
If the bucket does not answer: with a base, the service starts, and every yes and every device is withdrawn; without one, it refuses to start.

## To go back

Rule: a way back withdraws every yes and every device. The people stay; the adults sign in and agree again.

1. Stop the service and wait for its end: `stopped` in the journal, no instance left.
2. Put the archive of the older version in the place of the new one, after a look at its SHA-256.
3. Give `GAMES_WAY_BACK` a word that was never used, the date for instance. It can stay: a word serves once.
4. Start. The journal says `every yes withdrawn`, then `started`, and `/healthz` answers `200`.
5. Open `/trial?secret=…` as `ann`: the list of friends is empty.

The older version must be one that knows `GAMES_WAY_BACK`: every archive of the CI does. If it does not start because a later version has written the base, delete
`families.sqlite` with the service stopped, and put there, under this name, a copy from before the change. Only the base changes hands, never `marks/`.
The same steps serve for damaged data. A copy withdraws everything by itself, but do step 3 all the same: the last copy of an ordinary stop comes back whole.

What proves it here, on each push and with Node 26: `services/games/trial/main.test.ts` starts the program as it is built, says a no, kills it right after the answer, starts it again,
then does steps 1, 3 and 4. `services/games/copies.test.ts` has every other case of a copy, an older file and a bucket that is away. An older archive on the real volume is not
tried yet: Monday 28 December.
