import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  levelLabel: string;
  levels: [string, string, string];
  viewLabel: string;
  views: [string, string];
  vehicles: { epingle: string; grande: string; bourrasque: string };
  stageNames: string[];
  buttons: {
    left: string;
    right: string;
    reverse: string;
    forward: string;
    hint: string;
    reset: string;
  };
  hud: {
    moves: string;
    scrapes: string;
    movesWord: (n: number) => string;
    scrapesWord: (n: number) => string;
    angle: string;
    reverseMark: string;
    driveMark: string;
    neutralMark: string;
    stageWord: (i: number, total: number) => string;
  };
  status: {
    ready: (vehicle: string, reverseOnly: boolean) => string;
    reverseNeeded: string;
    locking: string;
    kerbBrush: string;
    bumpFree: string;
    bumpStrict: string;
    stageClear: (name: string) => string;
    hintShown: string;
    undone: string;
    resumed: string;
    damaged: string;
  };
  hintMsg: {
    guide: (reverseOnly: boolean) => string;
    strict: string;
  };
  outcomeWon: (stars: string, moves: string, scrapes: string) => string;
  kept: (stars: string) => string;
  tutorial: { text: string; keys: string }[];
}

export const fr: Texts = {
  title: 'Le créneau',
  summary: 'Gare un coupé sur un quai de granit en suivant la vraie géométrie des roues.',
  learning: 'Anticiper l’angle de braquage, le pivot sur l’essieu arrière et le déport avant en marche arrière.',
  rules: [
    'Amène les quatre roues dans l’emplacement tracé au sol, dans le bon sens et à l’arrêt.',
    'La voiture ne tourne qu’en roulant : règle d’abord les roues avant, puis avance ou recule.',
    [
      'Maintiens les deux gros boutons de gauche pour braquer et ceux de droite pour avancer ou reculer. Un appui bref donne une impulsion précise.',
      'Au clavier, les touches gauche et droite braquent, haut et bas avancent ou reculent. Entrée valide, X reprend le rapport précédent.',
    ],
    [
      'Chaque changement entre marche avant et marche arrière compte une manœuvre.',
      'Au clavier, X ramène la voiture au début du rapport précédent.',
    ],
    'En Facile, des arcs en laiton tracent la trajectoire des roues. En Difficile, zéro rayure autorisée !',
    'Trois emplacements forment une partie et rapportent jusqu’à trois étoiles chacun.',
  ],
  levelLabel: 'Niveau',
  levels: ['Facile', 'Moyen', 'Difficile'],
  viewLabel: 'Vue',
  views: ['2D', '3D'],
  vehicles: {
    epingle: 'Épingle',
    grande: 'Grande Route',
    bourrasque: 'Bourrasque',
  },
  stageNames: [
    'Alignement du quai',
    'Créneau simple',
    'Bataille arrière',
    'Quai en équerre',
    'Couloir pavé',
    'Demi-tour trois temps',
    'Équerre serrée',
    'Chicane du port',
    'Au millimètre',
    'Double équerre',
    'Retournement complet',
    'Le grand créneau',
  ],
  buttons: {
    left: 'Gauche',
    right: 'Droite',
    reverse: 'Reculer',
    forward: 'Avancer',
    hint: 'Indice',
    reset: 'Refaire',
  },
  hud: {
    moves: 'Manœuvres',
    scrapes: 'Chocs',
    movesWord: (n) => `Manœuvres : ${n}`,
    scrapesWord: (n) => `Chocs : ${n}`,
    angle: 'Braquage',
    reverseMark: 'R',
    driveMark: 'A',
    neutralMark: 'N',
    stageWord: (i, total) => `${i}/${total}`,
  },
  status: {
    ready: (vehicle, reverseOnly) =>
      reverseOnly ? `${vehicle} : recule dans la place.` : `${vehicle} : gare-toi entre les lignes.`,
    reverseNeeded: 'Aligne la voiture dans le sens du chevron.',
    locking: 'Immobilise…',
    kerbBrush: 'Bordure frottée !',
    bumpFree: 'Choc ! Recule pour te dégager.',
    bumpStrict: 'Rayure ! Touche Annuler ou Refaire.',
    stageClear: (name) => `${name} réussi !`,
    hintShown: 'Suis le fantôme doré.',
    undone: 'Rapport repris.',
    resumed: 'Partie reprise.',
    damaged: 'Nouvelle partie.',
  },
  hintMsg: {
    guide: (reverseOnly) =>
      reverseOnly ? 'Garde l’avant vers le chevron.' : 'Tourne les roues avant de bouger.',
    strict: 'Zéro choc toléré sur ce niveau.',
  },
  outcomeWon: (stars, moves, scrapes) =>
    `Gagné ! ${stars} étoiles, ${moves} manœuvres, ${scrapes} chocs.`,
  kept: (stars) => `Meilleur total : ${stars} étoiles.`,
  tutorial: [
    { text: 'Touche le bouton Droite pour braquer les roues.', keys: 'Appuie sur la droite pour braquer les roues.' },
    { text: 'Touche Avancer pour faire une courte impulsion.', keys: 'Appuie sur haut pour avancer.' },
    { text: 'Touche Reculer pour repartir en arrière.', keys: 'Appuie sur bas pour reculer.' },
    { text: 'Touche Annuler pour revenir au départ.', keys: 'Appuie sur X pour annuler.' },
  ],
};

export const en: Texts = {
  title: 'Tight Berth',
  summary: 'Park a sculpted coupe on a granite quay using real front-wheel steering geometry.',
  learning: 'Reading steering lock, the rear-axle pivot point, and front-bumper swing when reversing.',
  rules: [
    'Bring all four wheels inside the painted bay, lined up with the chevron and stopped.',
    'The car turns only while rolling: set the front wheels first, then drive or reverse.',
    [
      'Hold the two large left buttons to steer and the right buttons to drive or reverse. A quick tap gives a crisp short pulse.',
      'With the keyboard, left and right arrows steer, up and down drive or reverse. Enter confirms, X rewinds the last gear leg.',
    ],
    [
      'Each shift between forward and reverse counts as one move.',
      'With the keyboard, X rewinds the car to the start of the previous gear leg.',
    ],
    'On Easy, brass arcs trace your wheel path. On Hard, zero scrapes are allowed!',
    'Three berths make one round and earn up to three stars each.',
  ],
  levelLabel: 'Level',
  levels: ['Easy', 'Medium', 'Hard'],
  viewLabel: 'View',
  views: ['2D', '3D'],
  vehicles: {
    epingle: 'Hairpin',
    grande: 'Grand Tour',
    bourrasque: 'Squall',
  },
  stageNames: [
    'Quay Line-Up',
    'Parallel Slip',
    'Reverse Bay',
    'Corner Quay',
    'Cobbled Alley',
    'Three-Point Turn',
    'Tight Bay',
    'Harbour Chicane',
    'Hairline Berth',
    'Double Corner',
    'Quay Reversal',
    'Master Berth',
  ],
  buttons: {
    left: 'Left',
    right: 'Right',
    reverse: 'Reverse',
    forward: 'Drive',
    hint: 'Hint',
    reset: 'Retry',
  },
  hud: {
    moves: 'Moves',
    scrapes: 'Bumps',
    movesWord: (n) => `Moves: ${n}`,
    scrapesWord: (n) => `Bumps: ${n}`,
    angle: 'Steer',
    reverseMark: 'R',
    driveMark: 'D',
    neutralMark: 'N',
    stageWord: (i, total) => `${i}/${total}`,
  },
  status: {
    ready: (vehicle, reverseOnly) =>
      reverseOnly ? `${vehicle}: back into the bay.` : `${vehicle}: park inside the lines.`,
    reverseNeeded: 'Line up with the painted chevron.',
    locking: 'Holding…',
    kerbBrush: 'Kerb grazed!',
    bumpFree: 'Bump! Back away to clear it.',
    bumpStrict: 'Scrape! Tap Undo or Retry.',
    stageClear: (name) => `${name} cleared!`,
    hintShown: 'Follow the brass ghost car.',
    undone: 'Rewound one leg.',
    resumed: 'Round resumed.',
    damaged: 'Fresh round.',
  },
  hintMsg: {
    guide: (reverseOnly) =>
      reverseOnly ? 'Keep the front facing the chevron.' : 'Set steering before moving.',
    strict: 'Zero bumps allowed on this level.',
  },
  outcomeWon: (stars, moves, scrapes) =>
    `Well done! ${stars} stars, ${moves} moves, ${scrapes} bumps.`,
  kept: (stars) => `Best total: ${stars} stars.`,
  tutorial: [
    { text: 'Tap the Right button to turn the wheels.', keys: 'Press right to turn the wheels.' },
    { text: 'Tap Drive for a short forward pulse.', keys: 'Press up to drive forward.' },
    { text: 'Tap Reverse to roll back.', keys: 'Press down to roll back.' },
    { text: 'Tap Undo to jump back to start.', keys: 'Press X to undo.' },
  ],
};

export const texts = spoken({ fr, en });
