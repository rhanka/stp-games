/** Every text about loading and keeping games, in French and in English. texts.test.ts compares both. */
import { spoken } from '../../core/i18n';

const sizeIn = (locale: string, [kilo, mega]: readonly [string, string]) => {
  const round = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 });
  const tenth = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  return (bytes: number) => (bytes < 999_500 ? `${round.format(Math.max(1, bytes / 1000))} ${kilo}` : `${tenth.format(bytes / 1_000_000)} ${mega}`);
};
const taille = /* @__PURE__ */ sizeIn('fr-FR', ['ko', 'Mo']);
const size = /* @__PURE__ */ sizeIn('en-GB', ['kB', 'MB']);

export const fr = {
  size: taille,
  // Page of a game
  loading: 'Le jeu se charge…',
  // After some seconds without news
  stillWaiting: 'C’est long, mais on attend encore.',
  // Under the words of a failure, once the page has begun to try again by itself
  trying: 'On réessaie à chaque retour de la connexion.',
  loadingPart: 'Ce choix se charge…',
  progress: (done: number, total: number) => `${taille(done)} sur ${taille(total)}`,
  download: (total: number) => `Télécharger (${taille(total)})`,
  resume: (missing: number) => `Reprendre (${taille(missing)} restants)`,
  stop: 'Arrêter',
  retry: 'Réessayer',
  reload: 'Recharger la page',
  update: 'Mettre à jour maintenant',
  largeGame: 'Ce grand jeu se télécharge une fois. Il se joue ensuite sans connexion, et se retire à la fin de la liste des jeux.',
  notHere: 'Pas de connexion, et ce jeu n’est pas encore sur cet appareil. Reconnecte-toi, ou choisis un autre jeu.',
  partNotHere: 'Pas de connexion, et ce choix n’est pas encore sur cet appareil. Reconnecte-toi, ou fais un autre choix.',
  // The device believes that it is connected
  noAnswer: 'Le site ne répond pas, et ce jeu n’est pas encore sur cet appareil. Appuie sur « Réessayer », ou choisis un autre jeu.',
  partNoAnswer: 'Le site ne répond pas, et ce choix n’est pas encore sur cet appareil. Appuie sur « Réessayer », ou fais un autre choix.',
  offline: 'La connexion s’est interrompue. Ce qui est déjà téléchargé est gardé.',
  replaced: 'Le site a changé depuis l’ouverture de cette page : ce jeu a besoin de la nouvelle version.',
  // The page has been loaded again, and the file is still not there
  stillAbsent: 'Le site n’est pas encore complet : réessaie un peu plus tard.',
  full: (missing: number) => `Il n’y a plus assez de place sur cet appareil : il faut ${taille(missing)}. Tu peux retirer un grand jeu à la fin de la liste des jeux.`,
  broken: 'Ce jeu n’a pas pu démarrer. Réessaie, ou recharge la page.',
  loadingPage: 'La page se charge…',
  brokenPage: 'Cette page n’a pas pu s’ouvrir. Réessaie, ou recharge la page.',
  slowPage: 'Cette page met longtemps à arriver. Tu peux attendre encore, ou recharger la page.',
  stillBroken: 'Cette page ne s’ouvre toujours pas. Recharge la page.',
  oldPage: 'Le site a changé depuis l’ouverture de cette page. Recharge la page.',
  othersMissed: 'Les autres jeux ne sont pas encore arrivés. Réessaie, ou recharge la page.',
  othersStillMissed: 'Les autres jeux n’arrivent toujours pas. Recharge la page.',
  brokenPart: 'Ce choix n’a pas pu s’ouvrir. Réessaie, ou recharge la page.',

  // The flat view of a round, in a file of its own
  loadingView: 'La vue 2D se charge…',
  viewNotCome: 'La vue 2D n’a pas pu se charger. La partie t’attend.',
  stays3D: 'La vue 2D n’a pas pu se charger : le jeu reste en 3D.',

  // Catalogue
  toDownload: (total: number) => `À télécharger : ${taille(total)}`,
  coming: 'Téléchargement en cours',
  here: 'Sur cet appareil',
  title: 'Jeux sur cet appareil',
  small: (count: number, total: number) =>
    `${count === 1 ? 'Le petit jeu se joue' : `Les ${count} petits jeux se jouent`} sans connexion. Ils font partie de l’application : ${taille(total)}.`,
  smallMissing: (ready: number, count: number) =>
    `${ready} ${ready < 2 ? 'petit jeu' : 'petits jeux'} sur ${count} pour le moment. Les autres s’enregistrent pendant une visite avec une connexion.`,
  noLarge: 'Aucun grand jeu n’est gardé.',
  part: (stored: number, total: number) => `${taille(stored)} sur ${taille(total)}`,
  remove: 'Retirer',
  removeGame: (game: string) => `Retirer ${game}`,
  removed: (game: string) => `${game} est retiré de cet appareil. Tes notes et tes réglages restent.`,
};

export type Texts = typeof fr;

export const en: Texts = {
  size,
  loading: 'Loading the game…',
  stillWaiting: 'It is taking a while, but we are still waiting.',
  trying: 'We try again each time the connection is back.',
  loadingPart: 'Loading this choice…',
  progress: (done, total) => `${size(done)} of ${size(total)}`,
  download: (total) => `Download (${size(total)})`,
  resume: (missing) => `Resume (${size(missing)} left)`,
  stop: 'Stop',
  retry: 'Try again',
  reload: 'Reload the page',
  update: 'Update now',
  largeGame: 'This large game is downloaded once. You can then play it offline, and remove it at the end of the list of games.',
  notHere: 'No connection, and this game is not on this device yet. Connect again, or choose another game.',
  partNotHere: 'No connection, and this choice is not on this device yet. Connect again, or make another choice.',
  noAnswer: 'The site does not answer, and this game is not on this device yet. Press “Try again”, or choose another game.',
  partNoAnswer: 'The site does not answer, and this choice is not on this device yet. Press “Try again”, or make another choice.',
  offline: 'The connection was lost. What is already downloaded is kept.',
  replaced: 'The site has changed since this page was opened: this game needs the new version.',
  stillAbsent: 'The site is not complete yet: try again a little later.',
  full: (missing) => `There is not enough room left on this device: ${size(missing)} are needed. You can remove a large game at the end of the list of games.`,
  broken: 'This game could not start. Try again, or reload the page.',
  loadingPage: 'Loading the page…',
  brokenPage: 'This page could not be opened. Try again, or reload the page.',
  slowPage: 'This page is taking a long time. You can keep waiting, or reload the page.',
  stillBroken: 'This page still does not open. Reload the page.',
  oldPage: 'The site has changed since this page was opened. Reload the page.',
  othersMissed: 'The other games have not come yet. Try again, or reload the page.',
  othersStillMissed: 'The other games still do not come. Reload the page.',
  brokenPart: 'This choice could not be opened. Try again, or reload the page.',
  loadingView: 'Loading the 2D view…',
  viewNotCome: 'The 2D view could not be loaded. Your round is waiting for you.',
  stays3D: 'The 2D view could not be loaded: the game stays in 3D.',

  toDownload: (total) => `To download: ${size(total)}`,
  coming: 'Downloading',
  here: 'On this device',
  title: 'Games on this device',
  small: (count, total) => `${count === 1 ? 'The small game works' : `The ${count} small games work`} offline. They are part of the app: ${size(total)}.`,
  smallMissing: (ready, count) => `${ready} of ${count} small games for now. The others are stored during a visit with a connection.`,
  noLarge: 'No large game is kept.',
  part: (stored, total) => `${size(stored)} of ${size(total)}`,
  remove: 'Remove',
  removeGame: (game) => `Remove ${game}`,
  removed: (game) => `${game} is removed from this device. Your ratings and settings stay.`,
};

export const texts = spoken({ fr, en });
