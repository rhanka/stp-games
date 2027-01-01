# Games service

The Games host is private. The port adds no public Duo entry, API request or room connection. Release 0.2.208 already uses a separate account probe in the ratings section. The real command refuses to start until the published accounts and rooms adapter exists. The loopback trial uses invented profiles, Node 24.18 and a folder bucket. It needs no runtime package.

## Workstation trial

From the repository root:

```sh
node services/games/trial/build.ts
node tmp/service/trial/service/main.js --trial tmp/service/trial --here 4175
```

Open `http://127.0.0.1:4175/trial` in independent browser profiles. Enter the ephemeral code from the private `tmp/service/trial/secret.txt` file. Open one invented adult in each profile. A guardian can prepare a player’s device. A player has no sign-in, and the device speaks for only that player. Use adult windows to approve the same request, or to refuse it while play is open.

The board accepts only binary game actions. Players see fixed-list nicknames. The browser learns a room reference. The short-lived admission ticket is signed and consumed inside the server. A cut pauses play, a return checks the original agreement, and a refusal closes both seats. The trial binds only to IPv4 loopback. Stop the process with SIGTERM by its PID and wait for it to exit.

## Restore drill

Run `npm --prefix services/games run drill`. The drill uses temporary files, a folder bucket and in-process room links. It plays a referee move, cuts off the bucket, withdraws consent, erases an invented player and checks the pending response. It reconnects the bucket, checks the erasure mark, stops the host, removes the working volume and restores from the far copy. It also checks an earlier volume image, an interrupted SQLite transaction, SQLite’s full-page error and a missing erasure mark.

A withdrawal or erasure applies locally immediately. A successful response waits for durable far evidence. When that evidence cannot be written promptly, the host answers `202 Pending`. An unrecordable erasure returns `503`. A copy and the mark of a clean stop are bound by their digest and start identifier. The trial discards sessions and agreements on restart, including a clean restore. The bucket checks the complete erasure inventory before ingress opens. A missing mark, missing clean-stop proof or rolled-back volume keeps people and rooms inaccessible. Health only verifies the local database. Treat an unresolved loss as requiring fresh review before admitting participants.

The folder bucket writes files through a temporary file, syncs them, renames them and syncs the directory. It is a local stand-in for a separate failure domain. The drill’s SQLite page limit produces `SQLITE_FULL` without filling a real filesystem.

## What cluster-mesh must provide

`GamesProvider` in `services/games/provider.ts` is the integration door. The trial supplies `accountsOn` and `roomsOn`. The Games host owns the Aligne 4 referee and route boundary. The real adapter will call the published library.

- **Accounts.** Supply the existing `who`, `agreement` and `isLive` checks from verified, bounded sessions and an opaque agreement ID that changes on fresh approval. Supply the account routes with adult-only sign-in, issuer verification, fresh parent proof, consent and guardian verification, pairing bound to one device and player, expiry, decline and individual device revocation. Notify the host after committed permission or session changes. The player profile has no login.
- **Rooms.** Ask `ticketOf` on entry and return, check `mayPass` on traffic, and support immediate `endRoom` and scoped `endSeat`. Package and run the Games referee from the same release with bounded, isolated execution. Keep tickets inside the service. A connection and its return refer to the same original agreement.
- **Recovery.** Supply a transactional local stop and retry record, durable far acknowledgements, a complete ordered account of consent withdrawals and erasures, and proof that the far listing is complete. Replay before ingress, invalidate stale sessions and grants, and keep ingress closed on missing evidence. Confirm the bucket’s listing and recovery behaviour independently before real enrolment.
- **Later writes.** Shared saves and scores need a transaction that checks current permission and commits the protected write together, with generation checks after removal and rollback. The trial has no shared scores or saves.

## Source inventory

The release inventory in `SPLIT.md` travels verbatim with the public site. These private additions use its default STP Games Free Play Licence 1.0 assignment.

| Private source paths | Tracked paths |
| --- | ---: |
| Games service, Duo, network code, online referee and this document | 88 |
