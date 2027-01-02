# Storybook Pinball purchase design

Package `ca.senttech.games.flipper`. Play download is free. Treasure Island teaches the
launcher and flippers on the opening table. Twenty Thousand Leagues Under the Seas gives
a second setting and different shots without starting at a later tale. The other eight
current tables share one lifetime unlock. All ten are free in a regular browser.

The TWA runs the hosted site, so a billing-enabled Android bundle needs a matching hosted
build that carries the Play integration. Ordinary and tag releases compile it out.
For an approved trial or release, the conductor selects `flipper_play_billing` explicitly
on the manual Release dispatch and on the separate Android dispatch. The hosted release
checks its emitted files and runs a Chromium billing simulation before packaging. Even on
that hosted build, only the verified Flipper launcher loads the Play integration.

## Rules and decisions

- **Billing in a Trusted Web Activity.** Use authenticated Digital Asset Links and Android
  Browser Helper Billing. Digital Goods gets the Play product and its localized price and
  lists current purchases. Payment Request uses `https://play.google.com/billing` and the SKU
  `flipper_all_tables`. Play controls the amount charged. A regular browser, including one
  with the solo URL, remains free. Check the Flipper Android app referrer, standalone display
  and the enabled launcher query together. An unverified Custom Tab stays free.
  [Chrome TWA guide, updated 2026-10-15, checked 2027-01-01](https://developer.chrome.com/docs/android/trusted-web-activity/receive-payments-play-billing) · [Play Payments policy, checked 2027-01-01](https://support.google.com/googleplay/android-developer/answer/9858738) · [Google’s TWA detection example, checked 2027-01-01](https://web.dev/learn/pwa/detection)
- **Acknowledge within three days after a purchase becomes PURCHASED.** Pending payments
  grant nothing. Play refunds and revokes unacknowledged payments. Digital Goods has no
  JavaScript acknowledgement method. Google’s TWA guide uses a backend. Play’s integration
  guide also documents native `BillingClient.acknowledgePurchase` for client-only apps.
  For the internal trial, native code queries the exact product, checks PURCHASED, and
  acknowledges it before exposing ownership to the page. The unlock is never consumed.
  After a pending checkout, another payment requires a fresh successful ownership check.
  [Play Billing integration, checked 2027-01-01](https://developer.android.com/google/play/billing/integrate#process) · [Android Browser Helper Billing 1.2.0, checked 2027-01-01](https://github.com/GoogleChrome/android-browser-helper/tree/billing-1.2.0/playbilling) · [Chromium Digital Goods IDL, checked 2027-01-01](https://github.com/chromium/chromium/blob/main/third_party/blink/renderer/modules/payments/goods/digital_goods_service.idl)
- **Restore, offline and refunds.** Query current ownership on launch, return to the app,
  reconnect and manual restore. Use the same Play account after clearing site data or moving
  to another device. A word from the payment sheet alone grants nothing. Keep a local boolean
  record after Play confirms ownership. Keep it on a failed or missing answer. A successful
  online query with no such purchase clears it. A round already in play can finish, and
  the next round checks access again. Offline play also requires the existing
  downloads for the tables. A refund or account change may take time to show in a device
  query. An offline device cannot see either, and clearing the browser’s site data removes
  its offline access until it restores online. [One-time purchase lifecycle, checked 2027-01-01](https://developer.android.com/google/play/billing/lifecycle/one-time) · [Play Billing integration, checked 2027-01-01](https://developer.android.com/google/play/billing/integrate#detect)
- **Families and the adult gate.** The owner must declare the actual intended audience.
  Including children brings the Families rules and their requirements for monetization.
  Keep the locked card informational. Put checkout and price behind the existing four-digit
  parent code, with its retry limits. The billing app offers checkout only with a code
  already configured at startup and removes access for that visit if the code changes.
  Its arithmetic gate can open the other parent settings but cannot create the first PIN
  there. An adult sets the code on the regular site before relaunching the app.
  The PIN protects the local path, and Google Play provides the final purchase confirmation.
  Verify Play purchase approvals on supervised accounts with the owner and in Play review.
  [Families policy, checked 2027-01-01](https://support.google.com/googleplay/android-developer/answer/9893335#ads_and_monetization) · [Play purchase approvals, checked 2027-01-01](https://support.google.com/googleplay/answer/7039872)
- **Two prices, one product.** In Play Console → Monetize with Play → Products → One-time
  products, the owner creates a single **Buy** option and keeps its backward-compatible
  designation for the browser helper. Confirm Canada and the CAD 0.20 and
  0.50 entries in Console before launch. Check at least daily near the threshold using
  estimated sales for this product. Reconcile charged production orders by order ID and
  exclude tests and refunds. This counts orders and approximates distinct buyers. At about
  1,000, the owner edits the Canadian price on the same Buy option to CAD 0.50. Existing
  purchases retain the unlock. Reports and price propagation can lag. Keep the threshold
  out of the listing and app. An exact cap, Canadian price acceptance and a way to count
  unique buyers are unverified. The owner must approve the manual approximation or revise
  the offer before activation. [One-time product pricing, checked 2027-01-01](https://support.google.com/googleplay/android-developer/answer/16430488) · [Backward-compatible Buy options, checked 2027-01-01](https://developer.android.com/google/play/billing/one-time-product-multi-purchase-options-offers) · [Play sales reports, checked 2027-01-01](https://support.google.com/googleplay/android-developer/answer/6135870)

## First release recommendation

Keep purchases off for the first public build. Use an internal Play track to validate the
native client first. With no purchase server, the app can query Play on the device, read
the purchase state, acknowledge and restore. It cannot independently validate tokens
against the Play Developer API, enforce a global buyer cap, prevent local tampering, or
receive immediate refund notifications and enforce them offline. Never include developer
credentials in a browser build. A client-only launch is suitable only if the owner accepts
those limits for content already free on the web. Signed device behaviour, account and
refund propagation, the actual checkout and the Families review remain unverified until
the release checks are run.
[Google’s billing security guidance, checked 2027-01-01](https://developer.android.com/google/play/billing/security)
