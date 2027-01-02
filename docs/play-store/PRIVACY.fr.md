# Politique de confidentialité — les trois applications (français)

Texte pour le champ « Règles de confidentialité » de la Play Console pour
`ca.senttech.games.flipper`, `ca.senttech.games.gommebrulee` et
`ca.senttech.games.barque`. La même politique est publiée sur le site dans
`confidentialite.html` (anglais : `privacy.html`). Vérifiez que le texte publié correspond à
la version soumise avant de donner son URL à la Play Console. Publiez le paragraphe sur l’achat
avant d’activer les achats. Le propriétaire confirme le responsable.

---

# Politique de confidentialité — Flipper des histoires, Gomme brûlée, La barque coincée

Publié par 16987231 Canada Inc., Montréal, Québec, Canada.
Contact : contact@sent-tech.ca

La présente politique couvre le site games.sent-tech.ca et ses trois applications Android, chacune
une fenêtre sur un jeu : `ca.senttech.games.flipper` (Flipper des histoires),
`ca.senttech.games.gommebrulee` (Gomme brûlée) et `ca.senttech.games.barque`
(La barque coincée). Une application ouvre le site par le navigateur de l'appareil (Trusted Web
Activity, ou Custom Tab si aucun navigateur ne fait confiance à l’origine). Elle retire la
permission d’identifiant publicitaire et désactive la sauvegarde Android.

## Ce qui reste sur cet appareil

Le site utilise le stockage local du navigateur pour conserver les données suivantes :

- La langue, la tranche d'âge choisie pour trouver des jeux, l'ordre du catalogue, les jeux
  épinglés et la dernière fois que chaque jeu a été joué. La tranche d'âge est une préférence de
  catalogue ; aucune date de naissance n'est demandée.
- Les parties et les coups sauvegardés, les scores, les résultats, la progression, les niveaux
  débloqués et les choix de jeu.
- Les notes en étoiles, les commentaires que vous y ajoutez et les jeux que vous avez choisi de ne
  pas noter. L'éditeur demande de n'y écrire aucune information personnelle.
- Les réglages de son, de voix et d'affichage, le nombre de fois où la voix a présenté un jeu et
  les durées locales de rendu utilisées pour choisir la qualité graphique en 3D.
- Le contrôle parental et les réglages du mode éducatif, dont les horaires, les limites de temps,
  le code d'accès parental local, le temps gagné ou utilisé et les tentatives de déverrouillage
  échouées.

Le stockage de session permet de retrouver la recherche, le filtre et la position dans le catalogue
après un rechargement lié à une mise à jour, et évite de recharger la page plusieurs fois pour la
même mise à jour. La marque d'une application d'un seul jeu (`?app=<id>`) reste dans l'adresse : la
page la lit à chaque chargement. Le service worker utilise le cache du navigateur pour conserver
les fichiers du site et les jeux téléchargés afin de jouer hors ligne.

Toute personne ayant accès à l'appareil peut lire, modifier ou supprimer ces données dans le
navigateur.

Lorsque les achats sont activés dans Flipper des histoires sur Google Play, Google Play traite l’achat unique. L’application vérifie auprès de Google Play si les tables sont débloquées et garde la réponse sur l’appareil pour le jeu hors ligne. Le site de l’éditeur ne reçoit ni jeton d’achat ni renseignements de paiement. Effacer les données du site supprime la copie sur l’appareil. Vous pouvez restaurer l’achat en ligne avec le compte Google Play utilisé pour l’achat.

## Ce qui passe par le réseau

Votre navigateur envoie des requêtes HTTPS à games.sent-tech.ca pour obtenir les pages, scripts,
styles, polices, images et fichiers de jeu, et pour vérifier les mises à jour. L'hébergeur reçoit
l'URL demandée et les renseignements habituels de connexion et de requête, comme votre adresse IP
et les en-têtes du navigateur. Les fichiers demandés peuvent indiquer quels jeux ou quelles langues
votre navigateur charge.

Lorsque la page d'un jeu s'ouvre, et donc au lancement de chaque application, le site envoie aussi
une requête GET à
`/api/games/v1/me`, sur le même site, pour vérifier si un service de comptes est disponible. La
requête n'a pas de corps et peut inclure les témoins déjà présents pour cette adresse. Le site
actuel ne crée aucun témoin de compte et garde les écrans de connexion et de compte masqués tant
que le service de comptes est indisponible.

Le site ne transmet pas les parties sauvegardées, les scores, les réglages, les notes ni les
commentaires. Il n'utilise aucun outil de mesure d'audience, traceur publicitaire ni script de
tiers. Les instructions vocales utilisent les voix de votre appareil ou des voix de
synthèse enregistrées, téléchargées depuis ce site.

## Journaux du serveur

Le serveur du site et l'entrée de l'hébergement n'enregistrent pas les visites : ni l'adresse, ni
la page demandée, ni le navigateur (réglages vérifiés le 25 décembre 2026). Les messages d'erreur
de l'entrée sont conservés jusqu'à 366 jours chez l'hébergeur (OVH, Québec), avec un accès réservé
aux administrateurs ; l'un d'eux peut mentionner une demande qui a échoué. Ce que l'hébergeur OVH
enregistre pour son propre service n'est pas connu.

## Comment effacer les données

- Sur la page de chaque jeu, chaque note et son commentaire peuvent être supprimés séparément.
- Dans « Réglages des parents », « Tout effacer » désactive le mode éducatif et les limites de
  temps et supprime les données d'apprentissage (minutes, temps de jeu, réglages et code).
- Pour tout effacer (y compris les scores, parties en cours, notes, réglages du son, de la voix,
  de la langue et de la vue, et le cache hors ligne) : effacez les données du site
  games.sent-tech.ca dans les réglages du navigateur. Les applications Android affichent le site
  par le navigateur : les désinstaller seules n'efface pas ces données.
