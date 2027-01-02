# Google Play store listings — the three apps

Draft texts for the three apps of `android/games.json`, in both languages. The owner pastes them
into the Play Console; the character counts are verified below each limit. All three downloads are free, with no ads or game account. Storybook Pinball’s purchase-enabled
copy is below. Confirm the target audience in [FORMS.md](FORMS.md) and use the text for the build
being submitted.

The Android workflow's `android-store-pictures` artifact contains the icon, feature graphics
and phone pictures for each listing. Chromium renders the icon from the game's 3D models and
captures the scenes for the feature graphics and phone pictures.

---

## Flipper des histoires / Storybook Pinball — `ca.senttech.games.flipper`

### Français

**Titre (30 max — 21) :** Flipper des histoires

**Description courte (80 max) :** Deux tables gratuites, huit avec un achat unique. Sans publicité.

**Description longue :**

Flipper des histoires est un flipper qui raconte des histoires : dix tables, deux flippers, une
balle puis plusieurs. Visez, attendez le bon moment, suivez l'histoire jusqu'au bout.

L’Île au trésor et Vingt mille lieues sous les mers sont gratuites. Un achat unique dans
l’application ouvre les huit autres tables sans limite de durée. Sans publicité ni compte de jeu.
Les dix tables sont gratuites sur games.sent-tech.ca.

- Dix tables et leurs histoires, en français et en anglais.
- Se joue hors connexion une fois le premier téléchargement terminé ; chaque table ouverte une fois
  est ensuite gardée sur l’appareil.
- Au doigt, sur téléphone ou tablette.
- L'application ouvre directement le jeu. Le bouton retour ramène des réglages au jeu, puis quitte l'application.
- Les réglages des parents (mode éducatif, limites de temps) restent accessibles, désactivés par
  défaut.
- Les données du jeu restent sur l'appareil : scores, parties en cours, réglages.
- Comme tout site, l'hébergeur voit les données de connexion habituelles (adresse IP, en-têtes du
  navigateur) ; à l'ouverture du panneau de notation, la page lui demande si un service de comptes
  existe — les comptes sont fermés en ligne aujourd'hui.

### English

**Title (30 max — 17) :** Storybook Pinball

**Short description (80 max) :** Two free tables, eight with a one-time purchase. No ads.

**Long description :**

Storybook Pinball is a pinball that tells stories: ten tables, two flippers, one ball then
several. Aim, wait for the right moment, follow the story to its end.

Treasure Island and Twenty Thousand Leagues Under the Seas are free. One in-app purchase
unlocks the other eight tables for life. No ads or game account. All ten tables are free on
games.sent-tech.ca.

- Ten tables and their stories, in French and in English.
- Playable offline once the first download has finished; each table opened once is then kept on the
  device.
- By touch, on phone or tablet.
- The app opens straight to the game. Back returns from settings to the game, then leaves the app.
- Parent settings (learning mode, time limits) stay reachable, off by default.
- Game data stays on the device: scores, rounds in progress, settings.
- Like any site, the host sees ordinary connection data (IP address, browser headers); when the
  rating panel opens, the page asks the host whether an account service exists — accounts are
  closed online today.

---

### If the first public build ships with purchases off

Use the same titles, count and offline wording. Replace the short descriptions and the
purchase paragraphs above with these texts.

- **FR court** Dix tables de flipper inspirées des livres. Gratuit, sans publicité.
- **FR long** Les dix tables sont gratuites dans l’application et sur games.sent-tech.ca.
  Sans publicité ni compte de jeu.
- **EN short** Ten pinball tables inspired by books. Free, with no ads.
- **EN long** All ten tables are free in the app and on games.sent-tech.ca. No ads or game account.

### One-time product when purchases are enabled

Product ID `flipper_all_tables`. Use one backward-compatible **Buy** option. Set the price in Play Console.

| Language | Product name | Product description |
| --- | --- | --- |
| Français | Toutes les tables | Un achat unique ouvre les huit autres tables dans l’application, sans limite de durée. |
| English | All tables | One purchase unlocks the other eight tables in the app for life. |

---

## Gomme brûlée / Burnt Rubber — `ca.senttech.games.gommebrulee`

### Français

**Titre (30 max — 12) :** Gomme brûlée

**Description courte (80 max — 63) :** Quatre circuits de kart à glisser, gratuit, sans pub ni compte.

**Description longue :**

Gomme brûlée est une course de kart : quatre circuits — Paris, la plage, la jungle et le col au
coucher du soleil. Glissez, lancez vos gadgets et esquivez les coups des autres.

Gratuit, sans publicité, sans achat intégré et sans compte. L'application ouvre ce jeu sur
games.sent-tech.ca, le site de jeux gratuits de l'éditeur.

- Quatre circuits et plusieurs pilotes et bolides, en français et en anglais.
- Se joue hors connexion une fois le premier téléchargement terminé ; chaque circuit ouvert une fois
  est ensuite gardé sur l’appareil.
- Au doigt (un ou deux pouces) ou au clavier.
- L'application ouvre directement le jeu. Le bouton retour ramène des réglages au jeu, puis quitte l'application.
- Les réglages des parents (mode éducatif, limites de temps) restent accessibles, désactivés par
  défaut.
- Les données du jeu restent sur l'appareil : meilleurs temps, parties en cours, réglages.
- Comme tout site, l'hébergeur voit les données de connexion habituelles (adresse IP, en-têtes du
  navigateur) ; à l'ouverture du panneau de notation, la page lui demande si un service de comptes
  existe — les comptes sont fermés en ligne aujourd'hui.
- Crédit de la carte de Paris : IGN, BD TOPO®, licence ouverte 2.0, données modifiées, parcours
  adapté.

### English

**Title (30 max — 12) :** Burnt Rubber

**Short description (80 max — 51) :** Four kart tracks to drift, free, no ads or account.

**Long description :**

Burnt Rubber is a kart race: four tracks — Paris, the beach, the jungle and the mountain pass at
sunset. Drift, use your gadgets and dodge your rivals' tricks.

Free, with no ads, no in-app purchases and no account. The app opens this game on
games.sent-tech.ca, the publisher's free games site.

- Four tracks, several drivers and karts, in French and in English.
- Playable offline once the first download has finished; each track opened once is then kept on the
  device.
- By touch (one or two thumbs) or by keyboard.
- The app opens straight to the game. Back returns from settings to the game, then leaves the app.
- Parent settings (learning mode, time limits) stay reachable, off by default.
- Game data stays on the device: best times, rounds in progress, settings.
- Like any site, the host sees ordinary connection data (IP address, browser headers); when the
  rating panel opens, the page asks the host whether an account service exists — accounts are
  closed online today.
- Credit for the Paris map: IGN, BD TOPO®, Open Licence 2.0, data changed, route adapted.

---

## La barque coincée / The Stuck Boat — `ca.senttech.games.barque`

### Français

**Titre (30 max — 17) :** La barque coincée

**Description courte (80 max — 63) :** Un puzzle de bateaux dans le port, gratuit, sans pub ni compte.

**Description longue :**

La barque coincée est un puzzle : les bateaux se serrent dans le port. Faites une place à la
barque à voile pour qu'elle rejoigne la mer. Prévoyez où chaque bateau pourra passer et dans quel
ordre les déplacer.

Gratuit, sans publicité, sans achat intégré et sans compte. L'application ouvre ce jeu sur
games.sent-tech.ca, le site de jeux gratuits de l'éditeur.

- Des niveaux qui apprennent à prévoir, en français et en anglais.
- Se joue hors connexion une fois le premier téléchargement terminé ; les niveaux déjà ouverts sont
  ensuite gardés sur l’appareil.
- Au doigt, sur téléphone ou tablette.
- L'application ouvre directement le jeu. Le bouton retour ramène des réglages au jeu, puis quitte l'application.
- Les réglages des parents (mode éducatif, limites de temps) restent accessibles, désactivés par
  défaut.
- Les données du jeu restent sur l'appareil : progression, parties en cours, réglages.
- Comme tout site, l'hébergeur voit les données de connexion habituelles (adresse IP, en-têtes du
  navigateur) ; à l'ouverture du panneau de notation, la page lui demande si un service de comptes
  existe — les comptes sont fermés en ligne aujourd'hui.

### English

**Title (30 max — 14) :** The Stuck Boat

**Short description (80 max — 47) :** A harbour boat puzzle, free, no ads or account.

**Long description :**

The Stuck Boat is a puzzle: the harbour is packed. Make room for the little sailboat to reach the
sea. Plan where each boat can go and which one to move first.

Free, with no ads, no in-app purchases and no account. The app opens this game on
games.sent-tech.ca, the publisher's free games site.

- Levels that teach planning, in French and in English.
- Playable offline once the first download has finished; the levels already opened are then kept on
  the device.
- By touch, on phone or tablet.
- The app opens straight to the game. Back returns from settings to the game, then leaves the app.
- Parent settings (learning mode, time limits) stay reachable, off by default.
- Game data stays on the device: progress, rounds in progress, settings.
- Like any site, the host sees ordinary connection data (IP address, browser headers); when the
  rating panel opens, the page asks the host whether an account service exists — accounts are
  closed online today.

---

## Pictures checklist (per app)

From the `android-store-pictures` artifact of the Android workflow, in `android/store/<id>/`:

- [ ] App icon: `icon-512.png` (512 × 512 PNG).
- [ ] Feature graphics: `feature-1024x500-fr.png` and `feature-1024x500-en.png` (1024 × 500 PNG).
- [ ] Phone screenshots: `phone-1-fr.png` … `phone-6-fr.png` and `phone-1-en.png` … `phone-6-en.png`
      (1080 × 1920 PNG) — real captures of the games in play from `scripts/android-shots.mjs`, six
      per game in each language.
- [ ] Short description, long description, title: the texts above. For the purchase-enabled
      Flipper listing, review the phone images against the description and add a locked chooser
      capture from the Play-signed build. Several gameplay images show tables from the unlock.
- [ ] Privacy policy: the URL of `privacy.html` / `confidentialite.html` on the site (see
      `PRIVACY.en.md` / `PRIVACY.fr.md`), once `CONTACT_EMAIL` is set and the web build is deployed.
