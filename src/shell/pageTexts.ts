/** The texts of the page around the games, of the tutorial and of the views, in French and in English. startTexts.test.ts compares both. */
import { spoken } from '../core/i18n';

export const fr = {
  description: 'Des jeux libres et gratuits pour toute la famille, sans publicité.',
  // Versions and installation
  newVersion: 'Une nouvelle version est prête. Elle s’appliquera au plus tard au prochain démarrage.',
  update: 'Mettre à jour maintenant',
  install: 'Installer',
  installThere: 'Installer sur iPhone ou iPad',
  installSteps: [
    'Dans Safari, ouvrez le menu Partager.',
    'Choisissez « Sur l’écran d’accueil », puis « Ajouter ».',
    'Ouvrez l’application une première fois avec une connexion. Les petits jeux fonctionnent ensuite sans.',
  ],
  unknown: 'Jeu introuvable',
  showAll: 'Voir tous les jeux',
  backToGame: 'Retour au jeu',

  // Language
  notKept: 'Ce navigateur ne garde pas ce choix : la langue reste la même.',

  // How to play
  howTo: (game: string) => `${game} : comment jouer`,
  close: 'Fermer',
  stepOf: (step: number, count: number) => `Étape ${step} sur ${count}`,
  allDone: 'C’est tout. Place au jeu !',
  rightStep: 'C’est bien ça !',
  over: 'La partie est finie : refaire l’étape, ou continuer ?',
  retry: 'Refaire',
  finish: 'Terminer',
  next: 'Suivant',

  // Views
  noStart: 'Pas de 3D sur cet appareil : le jeu passe en 2D.',
  noReturn: 'La 3D s’est interrompue : le jeu passe en 2D.',
  simple: 'Lumières simplifiées sur cet appareil. Le jeu reste le même.',
  noView: 'Ce navigateur ne peut pas afficher le jeu : WebGL2 n’est pas disponible.',
  noLook: 'Ce décor n’est pas encore là : voici le premier.',
  lost: 'L’affichage du jeu a été interrompu. La partie est en pause jusqu’à son retour.',
  failed3D: 'La vue 3D n’a pas pu s’afficher sur cet appareil : choisis 3D pour réessayer.',
};

export const en: typeof fr = {
  description: 'Free games for the whole family, with no ads.',
  newVersion: 'A new version is ready. It will apply by your next visit, at the latest.',
  update: 'Update now',
  install: 'Install',
  installThere: 'Install on iPhone or iPad',
  installSteps: [
    'In Safari, open the Share menu.',
    'Choose “Add to Home Screen”, then “Add”.',
    'Open the app once with a connection. After that, the small games work without one.',
  ],
  unknown: 'Game not found',
  showAll: 'See all the games',
  backToGame: 'Back to the game',

  notKept: 'This browser does not keep this choice: the language stays the same.',

  howTo: (game) => `${game}: how to play`,
  close: 'Close',
  stepOf: (step, count) => `Step ${step} of ${count}`,
  allDone: 'That’s all. Time to play!',
  rightStep: 'That’s it!',
  over: 'The round is over: do the step again, or go on?',
  retry: 'Do it again',
  finish: 'Finish',
  next: 'Next',

  noStart: 'No 3D on this device: the game goes on in 2D.',
  noReturn: 'The 3D view has stopped: the game goes on in 2D.',
  simple: 'Simpler lights on this device. The game stays the same.',
  noView: 'This browser cannot show the game: WebGL2 is not available.',
  noLook: 'This look is not here yet: here is the first one.',
  lost: 'The game cannot be shown for now. The round is paused until it comes back.',
  failed3D: 'The 3D view could not be shown on this device: choose 3D to try again.',
};

export const texts = spoken({ fr, en });
