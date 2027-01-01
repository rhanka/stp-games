# Games service

The Games host is private. The port adds no public Duo entry, API request or room connection. Release 0.2.208 already uses a separate account probe in the ratings section. The real command refuses to start until the published accounts and rooms adapter exists. The loopback trial uses invented profiles, Node 24.18 and a folder bucket. It needs no runtime package.

## Workstation trial

From the repository root:

```sh
node services/games/trial/build.ts
node tmp/service/trial/service/main.js --trial tmp/service/trial --here 4175
```

Open `http://127.0.0.1:4175/trial` in independent browser profiles. Enter the ephemeral code from the private `tmp/service/trial/secret.txt` file. Open one invented adult in each profile. A guardian can prepare a player’s device. A player has no sign-in, and the device speaks for only that player. Use adult windows to approve the same request or to refuse it while play is open. If two players have the same nickname, their guardians can use **Connect by code** in the adult windows. One guardian reads out six digits, the other accepts for their own player and reads back two digits, and the first confirms. The trial provider closes a refused pair until a guardian reopens it. Trial sessions expire after two hours and the session-end route closes one device.

The board accepts only binary game actions. Players see fixed-list nicknames. The browser learns a room reference. The short-lived admission ticket is signed, verified and superseded inside the server. A cut pauses play, a return checks the original agreement, and a committed refusal closes both seats when the host receives the change notification. The trial binds only to IPv4 loopback. Stop the process with SIGTERM by its PID and wait for it to exit.

## Restore drill

Run `npm --prefix services/games run drill`. The drill uses temporary files, a folder bucket and in-process room links. It plays, takes the bucket away, withdraws consent, erases invented players, checks the pending replies and restores after volume loss. It checks both a 16-character ID containing `-` and `_` and a longer ID. A damaged mark, a withheld mark, an earlier volume image and a killed writer each leave ingress closed. The drill then rehearses reopening with a reviewed copy and fresh approval.

When the base accepts the write, a withdrawal or erasure applies locally right away. The host answers `202 Pending` until it can confirm the far mark. If the base cannot write the change, the host answers `503`, closes play, and the guardian must ask again for the erasure. A clean stop binds the latest copy by digest and start identifier. Every recovery withdraws sessions and approvals, including a recovery with clean-stop proof.

The folder bucket syncs temporary files, renames them and syncs the directory. It compares erasure marks with an inventory in the same folder. It detects a withheld mark when the inventory still names it. In the drill's disposable clone, deleting a mark and its inventory entry together allows an older copy to restore the corresponding profile. Real enrolment requires independent evidence of listing completeness. The SQLite page-limit step produces `SQLITE_FULL`. The drill also checks a process kill during a SQLite transaction. Filesystem ENOSPC and power-loss durability remain unverified.

### Recover after missing proof

1. Keep ingress closed. `/healthz` proves the local database can be queried. Use the journal's `play open` entry and a functional check for readiness. Stop the host by its PID and wait for it to exit before touching files.
2. Preserve the original bucket and quarantine the working SQLite file with its sidecars. Review the last known good far copy and all confirmed withdrawals and erasures. Reconcile any locally pending erasure in the quarantined volume with durable far evidence before proceeding. Investigate malformed or missing marks against trusted evidence. An unreconciled loss keeps ingress closed. In the folder trial, keep and compare an intact bucket copy from the drill.
3. Review and calculate the SHA-256 of the latest far SQLite copy. For a stopped loopback trial with an independently reviewed bucket and its original trial folder, the following commands quarantine the volume and start recovery. Choose the exact latest reviewed copy for `copy`.

   ```sh
   trial=tmp/service/trial
   copy="$trial/copies/copies/<reviewed-copy>.sqlite"
   quarantine=$(mktemp -d "$trial/quarantine.XXXXXX")
   mv -- "$trial"/families.sqlite* "$quarantine"/
   digest=$(sha256sum -- "$copy" | cut -d ' ' -f 1)
   GAMES_REVIEWED_COPY="$digest" node "$trial/service/main.js" --trial "$trial" --here 4175
   ```

4. The reviewed digest must match the latest listed copy and the destination must be fresh. A mismatched or damaged copy is refused. The host replays every readable erasure mark and waits for its new far mark before opening ingress. An unreadable erasure mark keeps ingress closed. Check that surviving profiles are present, erased profiles are absent, old sessions fail and there are no old agreements. A guardian opens a fresh device and gives fresh approval before play. Use the ordinary command on later starts, with `GAMES_REVIEWED_COPY` unset.

Erasure names use a versioned, reversible encoding of opaque UTF-8 text. Older trial buckets with unencoded marks need an operator to reconcile and migrate their mark names and inventory against the original evidence. They fail closed on replay. If all far evidence of a pending erasure was lost with the working volume, a restore cannot infer that erasure. Resolve it during the review in step 2.

## What cluster-mesh must provide

`GamesProvider` in `services/games/provider.ts` is the integration door. The trial supplies `accountsOn` and `roomsOn`. The Games host owns the Aligne 4 referee and route boundary. The real adapter will call the published library.

- **Accounts.** Supply `who` and `isLive` for verified sessions. Supply `pair` with the provider's committed decision, the two participant kinds in request order, a same-family boolean and an opaque agreement ID that changes after fresh approval. Games checks the kinds itself. Two children need both guardian approvals. A mixed pair may play only when the adult is that child's parent. Two adults are refused. Games receives no parent or family ID. The new pair reader is pending from Accounts, and missing evidence refuses admission.
- **Connections.** Use the provider's withdrawn links to keep a refused pair closed until a guardian reopens it. Apply the request pace per pair, and notify the host after committed permission or session changes. Games owns the screen for the provider's `/connections/digits`, `/connections/accept` and `/connections/confirm` exchange. The provider issues, binds, expires and consumes the codes. The loopback screen uses the invented provider. Without notifications the host polls every four seconds and allows no message based on a check older than six seconds.
- **Sessions.** Require adult-only sign-in, issuer verification, fresh parent proof, consent and guardian verification, and pairing bound to one device and player. Choose explicit maximum session lifetimes and test expiry and individual device removal through the host before real enrolment. A child profile has no sign-in.
- **Rooms.** Ask `ticketOf` on entry and return, check `mayPass` on traffic, and support immediate `endRoom` and scoped `endSeat`. Package and run the Games referee from the same release with bounded, isolated execution. Keep tickets inside the service. A return refers to the original agreement.
- **Recovery.** Supply a transactional local stop and retry record, durable far acknowledgements, an ordered account of withdrawals and erasures, and independently verifiable evidence of listing completeness. An inventory with an independently retained generation or digest can detect changes to both the marks and the list. Confirm the object store's listing and recovery behaviour independently. Replay before ingress and keep ingress closed if proof is missing.
- **Later writes.** Shared saves and scores need a transaction that checks current permission and commits the protected write together, with revision checks after withdrawal and rollback. Family scores also require a profile lock, tested single-device removal and a policy for old scores on restored volumes. Only coarse values may leave the family. The trial has no shared scores or saves.

## Source inventory

The release inventory in `SPLIT.md` travels verbatim with the public site. These private additions use its default STP Games Free Play Licence 1.0 assignment.

| Private source paths | Tracked paths |
| --- | ---: |
| Games service, Duo, network code, online referee and this document | 88 |
