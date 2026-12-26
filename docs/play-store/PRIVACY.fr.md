# Politique de confidentialité — Jeux en famille (BROUILLON)

Ce brouillon décrit uniquement le site actuel `https://games.sent-tech.ca` et son application Android `ca.senttech.games`.

## Responsable

`[À CONFIRMER : nom et adresse du responsable]`

## Ce que le site ne fait pas

- Aucun compte à créer.
- Aucune publicité.
- Aucun traceur.
- Aucun envoi de données de jeu : les seuls appels réseau servent à télécharger les fichiers du site lui-même (en-tête CSP `connect-src 'self'`).
- Pour les jeux dotés d'une voix, seules les voix locales de l'appareil sont utilisées (`localService === true`).

## Application Android

L'application Android `ca.senttech.games` ouvre `https://games.sent-tech.ca` via le navigateur de l'appareil (Trusted Web Activity, ou Custom Tab si aucun navigateur ne fait confiance à l'origine).

- La sauvegarde automatique Android est désactivée (`allowBackup="false"`).
- La permission d'identifiant publicitaire (`com.google.android.gms.permission.AD_ID`) est retirée.
- L'application ne collecte aucune donnée par elle-même.

## Données conservées sur l'appareil uniquement

Toutes les données ci-dessous restent dans le stockage local du navigateur (`localStorage`) et le cache hors ligne sur l'appareil. Rien n'est envoyé.

- **Choix du catalogue** (`stp-games.catalogue`) : jeux épinglés, leur ordre, tri choisi et date de début de la dernière partie de chaque jeu (aucun score).
- **Tranche d'âge filtrée** (`stp-games.age`) : filtre « Jeux pour… » choisi dans le catalogue. Aucune date de naissance ni aucun âge déclaré n'est demandé.
- **Scores et résultats** (`stp-games.results`) : meilleur score et indication de victoire par jeu, partie et niveau.
- **Parties en cours et progression** (`stp-games.saved`) : position, options, horodatage de la partie à reprendre et progression conservée par jeu.
- **Notes et commentaires** (`stp-games.ratings`) : note de 1 à 5 étoiles, commentaire facultatif en texte brut (500 caractères maximum) et refus d'invitation à noter. L'éditeur demande de n'y écrire aucune information personnelle.
- **Minutes éducatives et limites de temps** (`stp-games.learning`) : réglages facultatifs du mode éducatif et des limites de temps, réserve de minutes, minutes offertes par un adulte, temps de jeu actifs, compteurs par jour, erreurs récentes à la question pour adultes et éventuel code à 4 chiffres choisi par un adulte (conservé tel quel dans le navigateur).
- **Réglages du son** (`stp-games.sound`) : choix silence, musique, bruitages et voix.
- **Voix** (`stp-games.voice`) : nombre de parties déjà expliquées à voix haute par jeu (jusqu'à trois).
- **Langue** (`stp-games.language`) : langue choisie (`fr` ou `en`).
- **Vue 2D / 3D** (`stp-games.view`) : choix de vue par jeu.
- **Cache hors ligne** (service worker) : fichiers du site, petits jeux, et éventuels jeux lourds ou parties de jeux téléchargés à la demande.
- **Historique de l'onglet** (`history.state`) : compteur d'essais de rechargement si la première page échoue à s'ouvrir.

Toute personne ayant accès à l'appareil peut lire, modifier ou supprimer ces données dans le navigateur.

## Journaux du serveur

`[À CONFIRMER : journaux du serveur]` (adresses enregistrées, contenu et durée de conservation).

## Comment effacer les données

- Dans le catalogue, **« Effacer mes choix »** supprime les choix du catalogue (`stp-games.catalogue`) et la tranche d'âge filtrée (`stp-games.age`). Ce bouton ne supprime pas les notes ni les réglages des parents.
- Sur la page de chaque jeu, chaque note et son commentaire peuvent être supprimés séparément.
- Dans **« Réglages des parents »**, **« Tout effacer »** désactive le mode éducatif et les limites de temps et supprime `stp-games.learning` (minutes, temps de jeu, réglages et code).
- Pour tout effacer (y compris les scores, parties en cours, notes, réglages du son, de la voix, de la langue, de la vue et le cache hors ligne) : effacer les données du site `games.sent-tech.ca` dans les réglages du navigateur. L'application Android affiche le site par le navigateur : la désinstaller seule n'efface pas ces données.
