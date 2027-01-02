# Storybook Pinball first Google Play release

Package `ca.senttech.games.flipper`. The release branch started at the checked-out
`origin/main`. Use [PURCHASE.md](PURCHASE.md), [STORE.md](STORE.md), [FORMS.md](FORMS.md)
and the build and signing instructions in [android/README.md](../../android/README.md).

| Order | Who | Remaining work | Owner’s yes |
| --- | --- | --- | --- |
| 1 | Owner | Confirm the permanent package, both names, intended audiences, launch countries, content rating answers, paid distribution rights for the game and all audio, publisher identity and privacy contact. Confirm production account and hosting/logging facts for Data safety. | Yes |
| 2 | Owner | Choose the first public build: all ten free with the switch off (recommended), or purchases on after the checks below. For the paid option, confirm the two free tables, CAD, both prices, the manual sales threshold and the client-only limits. Confirm the parent code setup and actual target audience alongside the Families requirements. | Yes |
| 3 | Saved-data team and owner | Approve the new browser storage record described below before release. | Yes |
| 4 | Owner | In Play Console, create the free Flipper app and complete developer and merchant setup as applicable. Provide the upload signing material in the protected GitHub environment as documented. Set up Play App Signing and retrieve the **app signing** fingerprint. If Console first requires an uploaded bundle, do steps 7–8 for the internal upload, then finish step 5 before device testing. | Yes |
| 5 | Conductor | Record the fingerprint in `android/fingerprints.json`, verify the public privacy pages with the owner’s contact and release the site. For billing, coordinate the live privacy policy update from the bilingual drafts. Deploy the nginx app-shell payment header before building the billing trial and verify the shell serves `payment=(self)` on HTTPS. Verify public HTTPS responses for both policies and `/.well-known/assetlinks.json`, which must authorize the Play app signature. Keep the web version live at least two weeks before public promotion, per the existing release runbook. | Yes for the deployment and live policy |
| 6 | Owner | For internal billing trials, in Monetize with Play → Products → One-time products, create `flipper_all_tables` as one permanent Buy option using the bilingual metadata in [STORE.md](STORE.md). Leave multiple quantities disabled. Set the approved regional availability and verify the proposed prices in Console. Use license testers and a test payment method. | Yes before activation |
| 7 | Conductor | Dispatch the Android workflow on the pushed branch for the unsigned bundle and permission audit. Merge via the usual release process. For an approved billing trial or release, explicitly select `flipper_play_billing` on the manual Android and Release dispatches. The enabled Android wrapper adds `billing=play` to its verified launcher URL and needs the matching hosted build. Leave the input off for a regular release. Use the Flipper billing proof on the PR for built-file checks, browser checks and phone captures. Bump `flipper`’s `code` in `android/games.json` above the last uploaded code if applicable, dispatch Android from main, and verify the signed AAB and permission audit. Supply listing assets and correct language text for the selected build. | Yes to enable billing and authorize signing |
| 8 | Owner | Complete listings and App content in Console, including Data safety, content rating, target audience, ads, privacy policy and other declarations shown there. Upload only the Flipper signed AAB to Internal testing and add testers. | Yes before sending to Play |
| 9 | Google | Re-sign with the Play app signing key, distribute internally and process any declarations or reviews required by the account. | — |
| 10 | Conductor | Run the signed-device checks below. Save the bilingual paid chooser screenshots for the paid listing. Capture the six gameplay pictures for each language using the Android workflow. Compare published copy, price, screenshots and the installed variant. | Yes to accept results and scope any fixes |
| 11 | Owner and Google | If the account is a personal developer account created after 13 November 2023, run the required closed test with 12 testers opted in for 14 consecutive days, then apply for production access. Google decides access and reviews the app. The owner confirms the final listing and approves public promotion. [Play testing requirements, checked 2027-01-01](https://support.google.com/googleplay/android-developer/answer/14151465) | Yes before requesting access or promoting |
| 12 | Owner | If billing goes public, reconcile estimated sales near 1,000 orders and edit the Canadian price on the existing Buy option after confirming the count. Compare the subsequent Play price in app. | Yes before changing the live price |

## Signed-device acceptance

- Install through Play using a license tester. Cold-launch and verify verified fullscreen Flipper,
  settings navigation, system Back and privacy links. Test ordinary browser, installed PWA and
  copied launcher URL. All ten must play in the browser. Confirm both other Android games stay free.
- With billing on and a fresh Play account, verify Treasure Island and Twenty Thousand Leagues
  play and the other eight are visibly locked. Check launch with Play absent, slow and offline,
  plus a remembered locked table from an earlier browser visit. Verify the original two can play
  once downloaded.
- Verify that no purchase controls or price appear before the configured parent code succeeds.
  Exercise wrong code, no code, settings access by arithmetic without the option to create a PIN,
  and a code configured on the regular site before relaunch. Exercise cancellation, Play approvals
  for supervised accounts, pending approval, decline, a successful purchase and a repeated attempt.
  Verify that a pending payment keeps a second payment unavailable until a fresh ownership check succeeds. Check Play shows one order for the same SKU.
- Verify acknowledgement on Play against the documented deadline. Confirm all ten tables unlock.
  Open the paid tables to download their files, force-stop, switch to airplane mode and cold-launch
  to play. Restore on a second device or after clearing Chrome site data with the same Play account.
- Refund and revoke a test order in Console. Verify that it remains playable while offline and
  relocks after Play no longer reports the purchase. Check account switching and stale or missing
  replies separately. Record device, Android, Chrome, track and actual observed behaviour.
- For a public off build, verify ten free tables in the installed app and paste the off copy.
  For public paid release, verify accepted Canadian prices and Families review. The signed-device
  purchase, restore and refund flow remains unverified before those tests.

## Saved-data record for review

Browser localStorage key `stp-games.flipper.play-entitlement.v1`, schema version **1** in
the key. The only stored value is the literal string `true`, meaning Play returned an owned
and acknowledged unlock at the last successful check. Absence means there is no offline grant.
It stores no SKU, purchase token, order, price, Play account or date. A successful online
negative check removes the key. Clearing the origin’s site data clears it with the game data.
The Flipper Play build is the only consumer. The record is registered at device scope in
`src/core/storage.ts`. The key and its storage access live in `src/shell/flipperPurchase.ts`,
and `src/games/flipper/memory.ts` writes the record. The release agreement must name the
changed protected files and cover the exact pair of release versions.
