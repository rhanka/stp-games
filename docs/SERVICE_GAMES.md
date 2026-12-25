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
| `GAMES_STOP_LIST` | | the path of the file with the ids of those who can stop play: see « One person stops play, two open it again » |
| `GAMES_TRACE_DAYS` | | can be left out: `365`, the most. How long the line of an act of these people is kept |
| `GAMES_WAY_BACK` | | nothing, or a word: see « To go back » |

`--here` after the folder is for a workstation alone: it listens to that machine, keeps its copies in a folder, and reads none of these variables but the last one. There `kay` and `sam` can stop play. Never on line.

## One instance

**Two instances must never hold the same base.** One replica, the old one stopped before the new one starts (`Recreate`), a volume for one program. A second program on the
same machine does not start; nothing can see one on another machine.

The volume holds `families.sqlite`, its journal, `families.sqlite.sure` (see « The volume takes no write »), `families.sqlite.lock`, and for a moment `.copy` or `.part`. 1 GB is far more than it needs. Its files are for the user of the program alone (`0600`).
After **any** return of this volume to an older state: see « The volume comes back from an older state », before the start.

## Health, start and stop

- `GET /healthz`: `200` and `ok` when the program answers and its base can be read, `503` otherwise. It does not look at the bucket: when the bucket is away, the service goes on.
  It answers in a few milliseconds; a copy of the base can hold it for less than a second. Limit 10 s, every 10 s, three failures.
- The port opens only once the base is ready. Each answer of the bucket can take up to 9 s before the start, less than a minute and a half in all, plus 9 s for each damaged
  copy: leave 120 s to the first `200`.
- Stop: `SIGTERM`. Rounds end, then the last mark, the last copy and its token leave, and only then the journal says `stopped`. Less than a second as a rule, **50 s at most**, everything
  added up, when each answer of the bucket takes all its time: `terminationGracePeriodSeconds: 60`. After a hard stop nothing that was answered is lost.
  A hard stop on the living base withdraws nothing, unless it falls in the middle of a writing, between the two writings of a mark, or while the store is away: then every agreement is asked again.
- `/rooms/ws` is a WebSocket that stays open for hours. The server sends a ping every 20 s, and ends a connection that has not answered the next time: any proxy that waits 60 s
  is right. After a cut the page comes back by itself, and finds its
  round again within ten minutes. The rounds are in memory: a start of the program ends those of before.
- The journal has these lines and no others. No person, address or room is ever in it.

| Line | What it says |
| --- | --- |
| `started, play closed until the list of the erased is read` | the port is open. Playing alone goes on. Every start says it |
| `play open` | people can play at a distance: the whole list is read, whoever is in it is erased, and nothing waits to be withdrawn. On an ordinary start it comes right after. **Look for this line.** If it does not come, look at the bucket, its key and the volume |
| `play closed: ` and the cause | nobody plays at a distance until the next `play open`. The last of these lines says how it is now |
| … `the bucket lacks the last changes` | look at the bucket and its key |
| … `a no is not written` | see « The volume takes no write » |
| … `stopped by a person` | it stays so after a start, until two people open it |
| `the list of GAMES_STOP_LIST has nobody` | at a start: the file has the one word `nobody`. Play is closed, whatever the next lines say. See « The list is gone » |
| … `this version is too old`, … `the oldest version allowed cannot be read`; also `this version is too old` alone, and no start | see « The oldest version allowed » |
| … `nobody can stop it` | the list has less than two people, or its file cannot be read |
| `a stop is not kept`, `a stop is kept` | a person has stopped play, and the base or the bucket has not taken it yet. The second line comes once both have it |
| `stopped` | an ordinary stop is over |
| `request failed` | an answer was `503`: the base or the accounts have failed |
| `the bucket does not list yet what it has taken` | the list of the bucket lacks a file that this start has just put there. It is not believed: play stays closed, and the list is asked again every five seconds. Said once for each start, with a `copy failed` for each try. More than a few minutes: look at the bucket |
| `files in marks/listed/: …` | the bucket has more than a thousand empty files there, one for each start. Nothing is wrong; the operator can take away those that are older than a day, with their own key. No rule of the bucket may make a file of `marks/` expire |
| `this version has wrong numbers` | no start, and the code 1: the two numbers of `services/games/least.ts` cannot be used. Nothing was touched. Take the archive before |
| `the oldest version allowed: marks/least/…` | the file that keeps this archive from playing: see « The oldest version allowed » |
| `copy failed` | the bucket has not taken a mark or a copy, or has not given its list. More than a few minutes in a row: look at the bucket and its key |
| `every yes withdrawn` | every agreement has to be given again, and every device opened again |
| `base refused` | no start: see « The bucket » |
| `a no is not kept` | see « The volume takes no write » |
| `strange name in the bucket` | at a start, `marks/erased/` has a name that is not an id: a console has written the folder itself, for instance. It is left alone, and the others are read. Take it away when you can |
| `strange name in the bucket: marks/play/…` or `marks/least/…` | this name is not of the service (what looks like an id is cut after six signs), and play is closed at each start until the operator takes it away, with their own key |
| `play closed: the volume was lost, two people of GAMES_STOP_LIST have to open it` | the base comes from a copy. Look first at « The volume is lost », then two people of the list sign in and open play |
| `sign-in refused: ` and a code | somebody came back from the central server, or was on the way there, and was not signed in. The code is a word of `site-login`, or of jose, which reads its tokens: `acr_mismatch` or `amr_mismatch` is another way to sign in than Google; `state_mismatch` alone is nothing (a page that was loaded again, or a stranger); `discovery_failed`, `jwks_failed`, `oidc_timeout`, `token_exchange_failed`: look at the central server. `other`: a code that is not in our list. Each code once a minute at most |
| `too many noes` | one device has said more noes than its limit: those were refused with `429`. Once a minute at most |

## What 503 means

From the program: the base or the accounts have failed, or a request broke. Nothing was opened, and the page says that it did not work. From the entry in front of it: the
service is not there. On `/auth`, `/api/games` and `/rooms` the entry must then answer `503` without a page, never the first page of the site.
The others are ordinary: `401` nobody holds this device, `403` another address or too many rooms, `404` every refusal, `413` too long, `429` too many writes.
Whoever holds no device has one limit with all the others who hold none, 60 at once, then one every second: no address is kept, so it cannot be one for each. To come in, to end a first visit and to sign out are not under it, so that nobody can use it up for them.
**Known limit**: whoever goes on with such writes takes all the places for new devices that wait for an adult (the accounts have 100, for ten minutes each). A new device of a child then gets no digits, and can wait up to ten minutes after the last of them. The cure is a limit by address at the entry in front of the service, **before any real family**.
`POST /trial` has a limit of its own for all who hold no device, 30 at once, then one every two seconds. To come in through it is not left out, on purpose: that limit paces the tries of its secret.
`401` and `429` have no words in them. The pages say them: for `429`, « Réessaie dans un moment. » to a child and « Réessayez dans quelques minutes. » to an adult; for `401`, to sign in again.

For the others there are three limits on writes, and none of them uses up another. Two are of the device, and that of the erasures is of the person, on all their devices: a no and what closes (refuse, cancel, detach, sign out, leave a round), 30 at once, then one every two
seconds; to erase somebody, which tries the code of the parent, 10 at once, then one every six minutes, and the same again for their own erasure alone; all the rest, 30 at once, then one every two seconds.

`connect-src` of the pages where two devices play: `'self' wss://<address>`. Older iPads (iPadOS 15) do not take `wss:` for `'self'`. The trial sends it by itself. On line, the server of
the site has to, on the day when these pages open. Not verified on such a device.

## The bucket

| Prefix | What is there | Expires |
| --- | --- | --- |
| `copies/` | `copies/<13 digits>.sqlite`: the whole base. At each start, two seconds after a change, one minute apart at least, and at least once a day | yes, before seven days. Versions of the files too, if the bucket keeps any |
| `marks/` | `marks/living`, the mark of the last change, and `marks/last-copy`, which says that the last stop was an ordinary one; `marks/start`, a name drawn at each start; `marks/play/`, an empty file for each stop and each opening, whose highest number says how it is; `marks/least/`, the same for the oldest version allowed; `marks/listed/`, an empty file for each start, which its list must have before play opens. No person in them | **never** |
| `marks/erased/` | an empty file for each person who was erased. Its name is an id that was drawn: it says nothing of anyone | **never** |

The program deletes nothing in the bucket. It needs no copy to start while its base is there. Without a base it takes the last copy; without either, it starts empty.
While the service runs and the bucket does not answer, a no always applies at once. Nine seconds after the first change that the bucket has not had, whatever this change is, no
agreement is in force: the rounds end with « La partie est terminée. », a friend who is asked cannot play for the moment, and
what would write waits (`503`: a yes, a new request, a sign-in, a new device or player). Only a no and what closes are taken: refuse, cancel, erase, detach, sign out. To look goes on.
It tries again every five seconds. Once the bucket has the changes, the agreements are in force again by themselves; a round that ended stays ended, and the players begin another one.
If the bucket does not answer at the start: with a base, the service starts, and every yes and every device is withdrawn; without one, it refuses to start. Nobody plays at a distance
before the whole list of `marks/erased/` was read, page after page.

If the journal says `base refused` and the program ends with the code 1, the base cannot be opened: a later version has written it, its tables are others, its file is damaged, or its volume takes no write. It is also said when the volume has no base and the bucket is silent: wait for the bucket. Nothing was
taken out of it. If the volume is full or read only, put that right first. Otherwise put back the archive that wrote it. A new archive opens the bases of the one before: each change of a table brings its own step.
One exception: the made-up people have tables of their own, and the real accounts never start on them.

## One person stops play, two open it again

1. The operator keeps a list: a file, `GAMES_STOP_LIST`, one id a line, 43 signs each. An id is the one of a central account, and says nothing of anyone. No family is needed here. It is read again at each question.
2. One of them alone stops play for everybody: a **new sign-in**, a minute old at most, then one tap, `POST /api/games/stop`, on a phone for instance. The device of a family proves nothing here (`401`), and somebody else gets `404`.
3. In this order: nobody comes in any more, every open round ends (`4000`), `closed` is written in the base, then as a file of `marks/play/` in the bucket, and only then the answer (`200`) says that it is kept.
4. If one of the two does not take it within five seconds, the answer is `503`: stopped, and **not kept yet**. Play stays closed, and the service tries again every five seconds. The mark is also written beside the base, in `families.sqlite.sure`, which a full volume still takes.
5. Each start reads these three places before play opens. If one of them says `closed`, play is closed, and the service writes it again where it is missing. In the bucket the highest number counts, and `closed` when two files have the same one: a write that a slow bucket takes long after has a lower one, and changes nothing. A name in `marks/play/` that is not of the service closes too, and the journal says which one the operator has to take away. A list that does not come, or not to its end, is asked again, and play waits.
6. `POST /api/games/open`, ten minutes apart at most, by two different people who are both on the list at that moment. Whoever closed may be one of them. The first yes is in memory alone: a new stop, or a start of the program, forgets it.
7. Then `open` is written in the bucket first, and in the base last, in one go with its trace. Whatever fails or is cut in between, play stays closed. An opening that the bucket has not confirmed is none, and can still arrive: the service first puts a `closed` of a higher number, confirmed, before it takes another yes (`503` until then).
8. Each act leaves a line in the base for a year (`GAMES_TRACE_DAYS`), then the service erases it by itself: the id, the time, the act, and a reason of a closed list (`trial`, `fault`, `safety`, `attack`, `maintenance`, `mistake`, `repaired`, `unsaid`). Nothing of it in the journal or in `marks/`, which name nobody.
9. While play is stopped, a no, an erasure and the end of a device pass. So does the sign-in of cluster-mesh, without which nobody could open: a new sign-in is `GET /auth/login`, then `GET /auth/callback`, and `POST /auth/logout` leaves. See « What is served under `/auth` ». Every other write waits, but for one: an adult who has an account already signs in, to refuse or to erase, and reads that play at a distance is closed. Only once the stop is written, the erased are erased again, and no no waits: until then, and while the bucket is silent, `POST /api/games/v1/session` is `503` for everybody, or an erased person could come in. It works again by itself. Whoever has no account, was erased, or is a child reads one same answer (`404`), and nobody is made. It opens no round and gives no agreement. The base has a line of it, which leaves with the person when they are erased.
10. `GET /api/games/stop` gives whoever has just signed in their own id, to send to the operator who writes the list. To a person of the list it also says whether play is closed (`stopped`) and why (`cause`, the words of the journal), whatever closes it; whether a stop is kept, whether a first yes waits, and the last acts, as « you » or somebody else. Nobody reads the id of another person here, or whether the list has them, and no cache or journal keeps the answer. The device of a child, or of an adult who has not just signed in, reads nothing (`401`).

**While the bucket is silent**, both gestures are still within reach: they need the central sign-in and the list alone. A stop closes play at once and answers `503`, not kept yet. An opening is refused (`503`, `kept: false`), since the bucket cannot confirm its mark; once it answers, two people open, without a new start.

**What the page says** to whoever acts, or signs in while play is stopped (`told` in `stops.ts`): « What you do here is kept for 365 days: your id, the time, what you did and why. Then it is erased. » « Ce que vous faites ici est gardé 365 jours : votre identifiant, l’heure, ce que vous avez fait et pourquoi. C’est effacé ensuite. »

**Before an id goes on the list, check the person** by voice, or by another way than the one that brought the id. 43 signs in a message do not prove who sends them, and whoever has two ids on the list opens play alone.

**The list.** Two different ids at least, or the program does not start, and names the variable, never what is in the file. Before the first two people have an id, the file has the one word `nobody`, and nothing else: play at a distance then stays closed
(`play closed: nobody can stop it`). It can only close, so it is taken at any start; with an id beside it, the program does not start. When the list has less than two people while the service runs, or cannot be read, play closes, and opens again by itself with a right list.
One line for each human: nothing here sees that two accounts are one person. Take two people of **two homes**, who do not leave their phones with the same child: a Google session that is open on a phone can sign in again without a password.
**So a new sign-in does not prove that the adult is in front of the phone.** Accepted for a stop, which only closes. For an opening, the two different people are what counts: never one person with two phones.

**Change the list in one go**: write the new one to a file beside it, then rename that file over the old one (`mv`). Never write in the file itself: cut in the middle while the program starts again, it looks like a list that is lost.

**The list is gone.** Keep a copy of the file where the operator keeps the settings, never in a repository, and put it back. Without any copy, write the one word `nobody`: the program starts at any time with it, says `the list of GAMES_STOP_LIST has nobody`, and play is closed. Then two people sign in and send their ids, as below.

**`a stop is not kept` in the journal, without `a stop is kept` after it**: do not start the program again. Put the bucket or the volume right, or leave the service at zero (`kubectl scale`). If none of the three places has taken the stop and the program ends, the next start does not know of it.

**After a lost volume play is closed** (`play closed: the volume was lost, two people of GAMES_STOP_LIST have to open it`): the last stop can have been on that volume alone. Two starts without a base are not closed by this: the very first one, when the bucket has no copy, and the one on the last copy of an ordinary stop.
A volume that is made again after the first start, even before anybody has played, is a lost one: the first start has put a copy in the bucket.
Families read « The game is closed for a check. » « Le jeu est fermé pour vérification. », and nothing of the cause.

**Nobody of the list can sign in any more** (a lost account, people who have left): the way out is the list, and nothing opens without two people. Two other people sign in and look at `GET /api/games/stop`, which gives each one their own id, also while play is closed. They send it to the operator, who checks each person by voice or by another way, then writes both ids in `GAMES_STOP_LIST`. It is read again at once, without a start, and
these two open. They need a central account, not an account of the games: no copy, erasure or stop changes that, and nobody is made in the base. When the sign-in server itself is away, nobody opens before it is back.

An older state of the volume that is put back **by hand** can hide such a stop as well. Follow « The volume comes back from an older state »: without the base, the service is in the case above.

**Unknown: whether the bucket of OVH lists at once a file that it has just confirmed.** All this rests on its list, at each start. Not measured. To measure it on the bucket of the trial, before the first real family, with the key of the service: put an empty file under a new name of
`marks/measure/`, ask the list of this prefix as soon as the put has answered, a thousand times, from the pod; then the same with two calls at once, and with more than 1000 names. One name missing once: say so before anything opens, since a start right after a stop could then miss it.
**What each start asks meanwhile**: it puts a new empty file in `marks/listed/`, then reads the list, and believes it only if this file is there; otherwise it asks again, and opens by itself once the bucket lists it. This proves that the list is not from before this start. **It does not prove that the list is whole**: a bucket that lists the last file and
lacks an older one is not seen. An erasure is not looked for in the next list either: only the next start reads one, and the base has then forgotten the id.
**The plan, if the measure on the real bucket shows one list that lacks a name**: before anything opens to a family, the service asks for the next numbers of `marks/play/` and `marks/least/` one by one, by their names, instead of believing the list. Not written: the measure comes first (Saturday 26 December).

**An archive from before this one does not know the mark, and opens play again**: see « The oldest version allowed ». A service that does not answer cannot be stopped this way: k8s stops it. So does it when the sign-in server is away.
A copy of the base that was made while play was stopped comes back closed, even if play has been open since: two people open it.

What proves it: `services/games/stops.test.ts`, on each push, with a kill at each place in between. **Made up until the accounts of cluster-mesh are here**: the sign-in and the list (`services/games/trial/list.ts`), where `kay` and `sam` stop play on `/trial`. Not tried: the real sign-in server, a phone, the cluster.

**A program that was held** (a machine that stands still, a process without its turn): each message, before it is played and before it is sent, needs a good answer of the accounts whose question began less than six seconds ago. When there is none, the accounts are asked first, once for all that waits. A no ends the round at once. No answer is not a no: nothing is played or sent, the device is cut (`4012`) and comes back by itself.
The accounts are asked again a second later, then every four seconds, and the round goes on at their first good answer. Sixty seconds after the first question without an answer it ends, and in any case ten minutes after the last device has left. A no at any moment ends it at once.
**From the first question without an answer, nothing passes**, even if the last good answer is less than six seconds old, and nobody reads that a friend waits. What is not seen: accounts that have begun to fail and that nothing has asked yet, for four seconds at most; and, when a device is found without its right while the rooms ask for a ticket, what it had already sent in that same turn. The six seconds hold for a ticket and for the right to go on too: an answer that took longer gives neither.
The time is the longer of two: the clock that never goes back, which stands still while Linux sleeps, and the clock of the day, which can be set. Not covered: a sleep during which the clock of the day does not go on either, or is set back by as much. What proves it: `services/games/rounds.test.ts`.

**What the pages are told**: while nobody can play, each answer under `/api/games/` has `x-play`. It is `later`, or `closed` for whoever is signed in when a person has stopped play, or when nobody can. No header: play is open.

**Not tried: the rooms of cluster-mesh**, which are not published. Our side of the plug is there (`presence` and `mayPass` in `rounds.ts`). It is tested alone, in `services/games/rounds.test.ts`: no program calls `mayPass` yet. Expected on Monday 28 December.

In the trial, with the cookie of `Sign in as kay`, less than a minute old:

```
curl -X POST -H 'Origin: <GAMES_ORIGIN>' -H 'Cookie: games-just-here=<…>' -d '{"why":"trial"}' <GAMES_ORIGIN>/api/games/stop
```

## What is served under `/auth`

Of the six routes of `site-login` (auth-hono 0.19.3), three are served, whether play is open or not: `GET /auth/login`, `GET /auth/callback` and `POST /auth/logout`. Any other address there answers `404`: `GET /auth/session`, which would give an e-mail to the page, `GET /auth/logout`, and
`POST /auth/step-up`, which nothing here needs. The sign-in that is less than a minute old, for a stop or an opening, is the first two: `site-login` asks the server for a new one each time (`prompt: 'login'`).
The minute counts from the sign-in at the central server (`authTime` of the session, `services/games/fresh.ts`), not from the way back: to come in, up to five minutes are accepted, and this is not enough to stop or to open. In fact `site-login` keeps a sign-in for sixty seconds from the arrival on the site, so **the page asks to come in at once**, without a press; when it was too slow, the answer is `401` too, and the page has one sentence and one button to sign in again, not an error. Older than that, the answer is `401`, the page will say « Connectez-vous de nouveau pour confirmer. », and the person signs in, comes back and presses again.
**A refusal of `GET /auth/login` or `GET /auth/callback`** is a page in both languages, with a link to begin again and one to the games. `site-login` answers a code in JSON, that nobody would understand: it is replaced, and its status is kept.
**A sign-in serves once to come in.** Used again, it would open the device again after a sign-out, and make a new person after an erasure. So `POST /api/games/v1/session` ends it itself (`signedIn` in `services/games/fresh.ts`): it reads the sign-in, calls `POST /auth/logout` of
`site-login` in the same process, and only then are the accounts asked. The answer takes both cookies: ours, and theirs, which goes. The page has nothing to do, and may lose the answer or close. When the sign-in cannot be ended, or takes more than five seconds to end, the answer is `503`: nobody has come in, and nobody was made. The origin of that call is the one that `site-login` was given (`policy.publicOrigin`): there is no second value to keep equal. When the base fails right after, or on the second of two taps, the person signs in again.
`site-login` keeps in memory which sign-ins have ended, so after a start their cookies would be good again. **A sign-in from before the start of the program, or of its first five seconds, counts for nothing**, to come in, to stop or to open (five seconds because the clock of the central server is not ours): the person signs in again.
**A sign-in that has not served yet** ends with a sign-out on the same device. After an erasure, of anybody and on any device, a sign-in from before it opens nothing, one that is coming in at that very moment neither. An erasure that fails or has not answered after five seconds counts as done here, since it can have been written; only a refusal (`4xx`) that comes within the five seconds counts for nothing, and one from nobody is refused before all this (`401`): which one was that of the person is not known here, on purpose, so whoever was signing in at that moment does it again. One account erases ten people at once at most, then one every six minutes, on all their devices together; their own erasure counts apart, so what they erased before does not keep them here. To stop or to open is not concerned.
All this counts on the clock of the machine. Moved forward, it refuses sign-ins until it is right again; moved back by a lot at a start, it can take one from before an erasure, for its sixty seconds. Once the hour is right again, start the program again.

What `site-login` is told (`policyFor` in `services/games/fresh.ts`; the rest is secrets and names, from the configuration):

| | | Why |
| --- | --- | --- |
| `sessionTtlSeconds` | 60 | the least it allows, from the arrival on the site. Eight hours by default. The page calls `POST /api/games/v1/session` as soon as it is back from Google; whoever looks at the page of a stop for longer signs in again to act |
| `maxAuthAgeSeconds` | 300 | from the central sign-in to the arrival. The service refuses an older one by itself too, whatever is written here |
| `clockSkewSeconds` | 5 | the default, written because the refusals after a start count on it |
| `requiredAcr`, `requiredAmr` | `urn:sentropic:loa:bearer`, `['pwd']` | what the central server says of a sign-in with Google, compared to the letter. Without them it wants a passkey, and refuses everybody who comes from Google. **Whoever signs in there with a passkey is refused until 0.19.4.** From 0.19.4 on, `requiredAcr` means « at least » and `requiredAmr` has to be removed, never before; `fresh.test.ts` fails when the version and the setting do not go together |
| `requireAllowlist` | `false` | with `true`, the default, it wants a list of users. Here the accounts decide, by the numbers of those who are invited |
| `publicOrigin`, `redirectUri` | `GAMES_ORIGIN`, then `/auth/callback` after it | an origin with nothing behind it: otherwise the program does not start |

To stop, to open or to look ends nothing: the same sign-in reads the state, then acts, within its minute. Whoever has just come in to play has no sign-in left, and signs in again to stop.
**None of the six writes in the base of the games.** Sentropic has run them with this service, the real `site-login`, the accounts of cluster-mesh and a stand-in for the sign-in server, and has compared the base before and after each call, with play open and stopped. `POST /api/games/v1/session` alone writes, in one go that is undone if a part of it fails.
**Not tried by anybody**: the real sign-in server, with real Google accounts. **Not plugged yet**: on line, these three addresses answer `404` too.

## The oldest version allowed

An archive from before a rule of safety does not follow it. The files of `marks/least/` in the bucket are numbers, and the highest one is the lowest archive that may run; and each archive has its own number (`services/games/least.ts`). It is read before the base is
touched: an archive with a lower number names this file (`the oldest version allowed: marks/least/…`), says `this version is too old`, changes nothing, and ends with the code 1.
If the bucket is silent at that moment, the archive cannot know it yet. It starts closed and, as every start that the bucket does not confirm, **withdraws every yes and every device**: the people stay. Once the bucket answers **with a whole list**, play stays closed (`play closed: this version is too old`).
A list that has the file of this start and lacks the one of `marks/least/` would open play: it is the limit of « What each start asks meanwhile », above.

- The number only goes up: nothing is written over or taken away, and a write that a slow bucket takes long after changes nothing. The service writes it when an archive asks for more: first on the day of the opening to the families, then with each version that changes a rule of safety, never with every version.
- A name there that is no number: `play closed: the oldest version allowed cannot be read`. The rest goes on. The operator takes away the name that the journal gives, with their own key. They are also the only one who can lower the number: see « To go back ».
- An archive from before this chapter does not read it. So the very first archive with the real accounts has it, and its tables have a number that the older ones refuse.
- **Two archives that have it exist before the opening**: the one that opens, and one to come back to. The way back between them is in `docs/WAY_BACK.md`.

Today no archive asks for a number, and the bucket has none. What proves it: `services/games/least.test.ts`.

## Whoever was erased does not come back

An erasure writes the id of the person in the base, in the same go. The service then puts the empty file `marks/erased/<id>` in the bucket, and tries again every five seconds until it is
there; only then the base forgets the id. The adult reads that it is done (`204`) once it has arrived. After five seconds, or at once if the bucket refuses, the answer is `202`: « C’est effacé du jeu. Le service finit le reste dès
qu’il peut. » Each start reads all these names and erases these people again, before `play open`, whatever base or copy it has found. Then it makes a new copy at once; none leaves before.
If the bucket is silent at the start, the port opens all the same and `/healthz` answers `200`: until the list is read, somebody who was erased can still be in the base, without any agreement in force, and what would write waits (`503`).
**Whoever can write in `marks/erased/` can erase anybody**: only the key of the service writes there.
**Never empty `marks/erased/`.**
The made-up people of the trial cannot be erased: these marks are read there, and nobody is taken out. A real person never enters the trial.

**To erase is not to forbid.** Once play is open, an adult who was erased can sign in again as somebody new, without the nickname, the children, the friends or the ratings of the old account. This account has a new number, and does nothing until the owner has put
that number on the list of the invited. To keep somebody out, do not add it, and take the old one off the list.

What it does not cover: the volume is lost while the bucket is away, before the file has arrived. Nothing outside the volume knows of the erasure, and the person is there again, without
any agreement. The adult has then read `202`, never `204`: they have to erase again.

## The volume takes no write

It is full, read only or broken, or another program keeps the base busy for more than two seconds, and somebody says no, detaches a device, signs out, or erases a person. The answer is `503`, and the journal says `request failed`. From then on every round ends, no
agreement is in force and no yes is taken, for anybody. The service tries the base every five seconds. As soon as it takes a write, **every** yes and every device is withdrawn, the journal
says `every yes withdrawn`, and all opens again. An erasure has to be asked again. Give the volume some room.

If the program stops before that, its next start withdraws everything. It knows it from one of three places: `families.sqlite.sure`, a small file beside the base that is there beforehand and
is written over, which a full volume still takes; the base itself; the bucket, with a mark that the base has not. Whoever says no reads that it counts only once one of them has it. Before
that, an adult reads « Réessayez dans quelques minutes. », and a child « Réessaie dans un moment. ». **Do not open the base by hand while the service runs: read a copy.**
Known limit: while the program waits for a busy base, up to these two seconds each time, it does nothing else. Every page of the service, `/healthz` and the open rounds wait with it.

The file `families.sqlite.sure` names its base, and says `sure` while this base has all that was asked of it. A `!` after this word is the mark of a stop. At a start, if it is not there, is empty, was cut, says `doubt`, or names
another base, every yes and every device is withdrawn, and the journal says `every yes withdrawn`. Never delete it alone.

**What is left**: none of the three takes it, the journal says `a no is not kept`, and the program stops before `every yes withdrawn` comes after this line. The next start is refused as long as the
volume takes no write. Once it does, this start would bring back the agreement that was refused. So read the journal of before **before the volume is put right**, and if this line is there without `every yes
withdrawn` after it, start with a word that was never used in `GAMES_WAY_BACK`.

What proves it: `services/games/failures.test.ts`, on each push, has each place that takes nothing, with a no and with an erasure, then what a kill leaves; there a full volume is imitated. Tried once by hand,
on 24 December 2026: the built program with the made-up people, its base and its copies on a volume of 1 MB in memory that was really full, a no, a kill right after the answer, a start that is
refused, then some room and a start that withdraws everything. Not tried: the volume of the cluster when it is full, one that is really read only, a power cut.

## From the made-up people to the real accounts

**The real families have their own volume, their own bucket and their own key.** Those of the trial are never used for them, not even emptied: nothing of the trial can then come back. The program refuses the base of the
made-up people and its copies in any case (`base refused`), even with a new word.

1. Stop the service of the trial and wait for its end: the first two commands of « The volume comes back from an older state ».
2. A new, empty volume on `/data`, a new, empty bucket, and a key for this bucket alone. The key of the trial is withdrawn.
3. Put the archive with the real accounts in place, with its own command and settings, after a look at its SHA-256. `GAMES_STOP_LIST` has the one word `nobody`.
4. Start. The journal says `the list of GAMES_STOP_LIST has nobody`, then `started`, then `play closed: nobody can stop it`, without `every yes withdrawn` and without `base refused`, and `/healthz` answers `200`. There is nobody and no agreement.
5. Two people at least sign in, read their id, and send it to the operator, who checks each person by voice or by another way, then writes the list. The journal says `play open` at the next question, or at the next start.

If step 4 says one of the two other lines, something of before was still there: stop, and look at which volume and which bucket the service has.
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

Never put a file of the base back alone, and never take away what stands beside it (`-journal`, `.sure`): the service looks at them, and in doubt it asks everything again.
The list must show no `families.sqlite`. The journal must say `every yes withdrawn`, then `play closed: the volume was lost…` if the copy is not the one of an ordinary stop: two people open play. The word is needed: without it, the last copy of an ordinary stop comes back whole.
If a program has already started on the older volume, do the same at once: its rounds and its yes are not safe until then.

## The volume is lost

**First of all: does the journal go on after the last `stopped`?** Then a new word in `GAMES_WAY_BACK`, always. A start of which the bucket has taken nothing, then a lost volume, then the mark of the stop before it that a slow bucket takes late: this last copy would come back whole, and the service cannot see it. The word covers it.

The base is gone, and the service will start on its last copy. Start with a new word, unless the last line of the journal is `stopped` **and** the line before it
is not `copy failed`: this copy can be older than a no. Read these two lines **before** the pod is deleted, since its journal goes with it:

```
kubectl logs deployment/games --tail=2              # the pod is there, and its program has not started again
kubectl logs deployment/games --previous --tail=2   # its program has started again in the same pod: the journal of before
```

The pod is already gone: read the last two lines of the program in the place where the cluster keeps the journals. These lines cannot be found: start with a new word.

The service sees most of it by itself. The mark of an ordinary stop, `marks/last-copy`, names the start that made it, and counts for nothing once a later start has written its name in `marks/start`, even when a slow bucket takes it long after the service
gave it up. Each start writes this name before it believes anything of before. As long as the bucket has not taken it, the start withdraws everything and nobody plays; if the volume is lost just then, the bucket knows nothing of this start: the last line of the journal decides, and the word alone withdraws everything.

```
kubectl scale deployment/games --replicas=0
kubectl wait --for=delete pod -l app=games --timeout=90s
kubectl set env deployment/games GAMES_WAY_BACK=<a word that was never used>
kubectl scale deployment/games --replicas=1         # once an empty volume has taken the place of the lost one, under the same claim
kubectl logs deployment/games
```

The journal must say `every yes withdrawn`, then `play closed: the volume was lost…`: two people open play. After the last copy of an ordinary stop it says `play open` by itself. The people are those of the last copy. A new word never harms: at worst the adults agree again once more.
These commands were not tried yet: Monday 28 December.

## To go back

**Never go back to an older archive on the same base once a newer one has changed its tables**: the older one refuses it, on purpose (`base refused`). Copies from before that change are the only way, and
they give back older people without the last ones.

**An archive that is older than `marks/least/` allows does not start**: `the oldest version allowed: marks/least/…`, then `this version is too old`, and the code 1. Neither the base nor a copy has a part in it. The way back is then the archive kept for that, whose number is high enough: `docs/WAY_BACK.md`.
The operator can take the highest file of `marks/least/` away, with their own key and never with that of the service: the older archive then starts. **This is allowed only while no real family has been in**, or once stp-games and Sentropic have both written that the older archive follows every rule of safety since. In doubt, stay closed and correct forward. The next start of the newer archive puts the file back.

Rule: a way back withdraws every yes and every device. The people stay; the adults sign in and agree again.

1. Stop the service and wait for its end: `stopped` in the journal, no instance left.
2. Put the archive of the older version in the place of the new one, after a look at its SHA-256.
3. Give `GAMES_WAY_BACK` a word that was never used, the date for instance. It can stay: a word serves once.
4. Start. The journal says `every yes withdrawn`, then `play open`, and `/healthz` answers `200`.
5. Open `/trial`, give the secret, open the device as `ann`: the list of friends is empty.

The older version must be one that knows `GAMES_WAY_BACK`: every archive of the CI does. With real families it must also know the mark of a stop: see « One person stops play, two open it again ». If it does not start because a later version has written the base, delete
`families.sqlite` with the service stopped, and put there, under this name, a copy from before the change. Only the base changes hands, never `marks/`.
The same steps serve for damaged data. Whoever was erased since is erased again at the start. A copy withdraws everything by itself, but do step 3 all the same: the last copy of an ordinary stop comes back whole.

What proves it here, on each push and with Node 26: `services/games/trial/main.test.ts` starts the program as it is built, says a no, kills it right after the answer, starts it again,
then does steps 1, 3 and 4. `services/games/copies.test.ts` has every other case of a copy, an older file and a bucket that is away; `copies.disk.test.ts` the order of what reaches the disk. An older archive on the real volume is not
tried yet: Monday 28 December.
