import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

const countWord = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

export const fr = {
  title: 'Le labyrinthe de mémoire',
  summary: 'Mémorise les murs, les dalles et les faisceaux éclairés, puis traverse la voûte obscure.',
  learning: 'Exercer sa mémoire spatiale, anticiper un ordre d’interrupteurs et suivre une cadence lumineuse.',
  rules: [
    'Chaque voûte s’éclaire un instant pour montrer les murs, les dalles numérotées et les faisceaux.',
    'Active les dalles dans l’ordre (1 puis 2) pour ouvrir la sortie étoilée.',
    'Touche ta propre case pour laisser passer un battement devant un faisceau.',
    'Utilise un silex pour rallumer la lanterne (2 par voûte) ou une craie pour marquer un repère.',
    ['Touche une case voisine pour avancer ou un bouton en bas.', 'Au clavier, déplace le curseur avec les flèches, Entrée agit et X annule.'],
  ] as Words[],

  levelLabel: 'Niveau',
  levels: ['Facile', 'Moyen', 'Difficile'] as readonly [string, string, string],
  viewLabel: 'Vue',
  views: ['2D', '3D'] as readonly [string, string],

  stageNames: [
    'Voûte du cadran',
    'Couloir boréal',
    'Salle du pendule',
    'Nef des miroirs',
    'Tour des équinoxes',
    'Chambre du solstice',
    'Galerie des astres',
    'Coupole d’ambre',
    'Voûte du zénith',
    'Rotonde des éclipses',
    'Crypte des méridiens',
    'Observatoire noir',
  ] as readonly string[],
  stageCount: (index: number, total: number): string => `${index}/${total}`,

  btn: {
    flint: (left: number): string => `Silex ${left}`,
    chalk: (left: number): string => `Craie ${left}`,
    hint: 'Indice',
    undo: 'Annuler',
  },
  hud: {
    flints: (left: number): string => `Silex : ${left}`,
    chalks: (left: number): string => `Craie : ${left}`,
    switches: (done: number, total: number): string => `Dalles : ${done}/${total}`,
    stars: (total: number): string => `Étoiles : ${total}`,
    phaseOne: 'I',
    phaseTwo: 'II',
  },

  hint: {
    flash: 'Observe bien les murs et les dalles numérotées.',
    walk: 'Rejoins la dalle suivante, puis la sortie.',
    exitOpen: 'Sortie ouverte : rejoins l’étoile !',
    waitBeat: 'Touche ta case pour passer un battement.',
    followArrow: 'Suis la marque lumineuse.',
  },

  status: {
    flashStart: 'Mémorise avant le noir !',
    walkStart: 'Avance vers la dalle.',
    moved: (done: number, total: number): string => `Dalles : ${done}/${total}.`,
    waited: 'Battement passé : faisceaux tournés.',
    wallBump: 'Mur ici : essaie ailleurs.',
    beamBump: 'Faisceau ! Retour sûr.',
    switchHit: (num: number, total: number): string =>
      num >= total ? 'Sortie ouverte !' : `Dalle ${num} ! Cherche la ${num + 1}.`,
    switchOrder: (need: number): string => `Active d’abord la dalle ${need}.`,
    exitLocked: (need: number): string => `Sortie close : dalle ${need}.`,
    farTap: 'Touche une case voisine.',
    flintUsed: (left: number): string => `Lanterne rallumée (${left} silex).`,
    flintEmpty: 'Plus de silex.',
    chalkPlaced: (left: number): string => `Repère posé (${left} craie${left > 1 ? 's' : ''}).`,
    chalkCleared: 'Repère effacé.',
    chalkEmpty: 'Plus de craie.',
    hintShown: 'Marque ambre : pas suivant.',
    undone: 'Pas annulé.',
    resumed: 'Partie reprise.',
    damaged: 'Nouvelle voûte.',
    stageClear: (_name: string, stars: number): string => `Passage réussi ! +${countWord(stars, 'étoile', 'étoiles')}.`,
  },

  outcomeWon: (stars: string, steps: string): string => `Voûtes franchies ! ${stars} étoiles en ${steps} pas.`,
  kept: (best: string): string => `Record : ${best} étoiles.`,

  tutorial: [
    {
      text: 'Touche la case éclairée à droite pour avancer.',
      keys: 'Va à droite puis appuie sur Entrée pour avancer.',
    },
    {
      text: 'Touche Silex pour rallumer brièvement la voûte.',
      keys: 'Choisis Silex puis Entrée pour éclairer la voûte.',
    },
    {
      text: 'Touche Craie pour poser un repère sur ta case.',
      keys: 'Choisis Craie puis Entrée pour poser un repère.',
    },
    {
      text: 'Touche Annuler pour revenir d’un pas.',
      keys: 'Appuie sur X pour annuler ton dernier pas.',
    },
  ] as readonly { text: string; keys: string }[],
};

export const en: typeof fr = {
  title: 'The Memory Maze',
  summary: 'Remember the walls, numbered plates and beams after a brief flash, then cross the dark vault.',
  learning: 'Train spatial memory, switch order planning and beat-based beam timing.',
  rules: [
    'Each vault lights up briefly to show its walls, numbered plates and sweeping beams.',
    'Step on the plates in order (1 then 2) to open the star gate.',
    'Tap your own square to let one beat pass in front of a beam.',
    'Use a flint to relight the lantern (2 per vault) or chalk to mark a helpful spot.',
    ['Tap a neighbour square to walk, or a button below.', 'With the keyboard, move with the arrow keys, Enter acts and X undoes.'],
  ],

  levelLabel: 'Level',
  levels: ['Easy', 'Medium', 'Hard'],
  viewLabel: 'View',
  views: ['2D', '3D'],

  stageNames: [
    'Sundial Vault',
    'North Passage',
    'Pendulum Hall',
    'Mirror Nave',
    'Equinox Tower',
    'Solstice Chamber',
    'Star Gallery',
    'Amber Dome',
    'Zenith Vault',
    'Eclipse Rotunda',
    'Meridian Crypt',
    'Dark Observatory',
  ],
  stageCount: (index, total) => `${index}/${total}`,

  btn: {
    flint: (left) => `Flint ${left}`,
    chalk: (left) => `Chalk ${left}`,
    hint: 'Hint',
    undo: 'Undo',
  },
  hud: {
    flints: (left) => `Flint: ${left}`,
    chalks: (left) => `Chalk: ${left}`,
    switches: (done, total) => `Plates: ${done}/${total}`,
    stars: (total) => `Stars: ${total}`,
    phaseOne: 'I',
    phaseTwo: 'II',
  },

  hint: {
    flash: 'Study the walls and numbered plates.',
    walk: 'Reach the next plate, then the gate.',
    exitOpen: 'Gate open: head for the star!',
    waitBeat: 'Tap your square to wait one beat.',
    followArrow: 'Follow the glowing mark.',
  },

  status: {
    flashStart: 'Remember before dusk!',
    walkStart: 'Step toward the plate.',
    moved: (done, total) => `Plates: ${done}/${total}.`,
    waited: 'Beat passed: beams shifted.',
    wallBump: 'Wall here: try another.',
    beamBump: 'Beam! Back to safety.',
    switchHit: (num, total) =>
      num >= total ? 'Gate open!' : `Plate ${num}! Find plate ${num + 1}.`,
    switchOrder: (need) => `Light plate ${need} first.`,
    exitLocked: (need) => `Gate shut: plate ${need}.`,
    farTap: 'Tap a neighbour square.',
    flintUsed: (left) => `Lantern relit (${left} flint).`,
    flintEmpty: 'No flint left.',
    chalkPlaced: (left) => `Beacon marked (${left} chalk).`,
    chalkCleared: 'Beacon cleared.',
    chalkEmpty: 'No chalk left.',
    hintShown: 'Amber mark: next step.',
    undone: 'Step undone.',
    resumed: 'Round resumed.',
    damaged: 'Fresh vault.',
    stageClear: (_name, stars) => `Stage cleared! +${countWord(stars, 'star', 'stars')}.`,
  },

  outcomeWon: (stars, steps) => `Vaults cleared! ${stars} stars in ${steps} steps.`,
  kept: (best) => `Best: ${best} stars.`,

  tutorial: [
    {
      text: 'Tap the lit square on the right to step.',
      keys: 'Go right and press Enter to step.',
    },
    {
      text: 'Tap Flint to briefly relight the vault.',
      keys: 'Pick Flint then press Enter to relight.',
    },
    {
      text: 'Tap Chalk to mark your square.',
      keys: 'Pick Chalk then press Enter to mark.',
    },
    {
      text: 'Tap Undo to step back once.',
      keys: 'Press X to undo your last step.',
    },
  ],
};

export const texts = spoken({ fr, en });
