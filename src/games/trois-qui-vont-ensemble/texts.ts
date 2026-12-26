import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { BestScores, FeatureIndex, LevelId, Mismatch, PlayMode, ValueIndex } from './rules';

const twoFr: readonly (readonly string[])[] = [
  ['Deux gouttes', 'Deux disques', 'Deux boucliers'],
  ['Deux en laiton', 'Deux en argent', 'Deux en acier bleui'],
  ['Deux étoiles', 'Deux croissants', 'Deux soleils'],
  ['Deux anneaux', 'Deux nœuds', 'Deux maillons'],
];
const oneFr: readonly (readonly string[])[] = [
  ['une goutte', 'un disque', 'un bouclier'],
  ['un en laiton', 'un en argent', 'un en acier bleui'],
  ['une étoile', 'un croissant', 'un soleil'],
  ['un anneau', 'un nœud', 'un maillon'],
];
const featFr: readonly string[] = ['la forme ne va pas.', 'le métal ne va pas.', 'l’émail ne va pas.', 'l’attache ne va pas.'];

const twoEn: readonly (readonly string[])[] = [
  ['Two drops', 'Two discs', 'Two shields'],
  ['Two brass', 'Two silver', 'Two blued steel'],
  ['Two stars', 'Two crescents', 'Two suns'],
  ['Two rings', 'Two bows', 'Two links'],
];
const oneEn: readonly (readonly string[])[] = [
  ['one drop', 'one disc', 'one shield'],
  ['one brass', 'one silver', 'one blued steel'],
  ['one star', 'one crescent', 'one sun'],
  ['one ring', 'one bow', 'one link'],
];
const featEn: readonly string[] = [
  'the shape does not match.',
  'the metal does not match.',
  'the enamel does not match.',
  'the hanger does not match.',
];

export const fr = {
  title: 'Trois qui vont ensemble',
  summary: 'Trouve trois pendentifs : pour chaque détail, tous pareils ou tous différents.',
  learning: 'Classer des objets selon plusieurs critères et repérer ce qui cloche.',
  rules: [
    'Choisis trois pendentifs : pour chaque détail, ils doivent être tous pareils ou tous différents.',
    'Les détails sont la forme, le métal (et son bord), et l’émail au centre.',
    'En Difficile, l’attache en haut compte aussi : anneau, nœud ou maillon.',
    [
      'Touche un pendentif pour le placer dans un nid, ou touche-le encore pour le rendre.',
      'Déplace le curseur avec les flèches, choisis avec Entrée et rends le dernier avec X.',
    ],
    'Trois indices sont offerts par partie. En mode Du jour, tout le monde a le même plateau.',
  ] as Words[],
  level: { label: 'Niveau', facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' } satisfies Record<'label' | LevelId, string>,
  mode: { label: 'Mode', libre: 'Libre', jour: 'Du jour' } satisfies Record<'label' | PlayMode, string>,
  view: 'Vue',
  hintBtn: 'Indice',
  start: 'Trouve trois pendentifs qui vont ensemble.',
  startDaily: 'Plateau du jour prêt : trouve les trios.',
  resumed: 'Partie reprise là où tu t’étais arrêté.',
  progress: (found: number, target: number, streak: number): string =>
    streak >= 2 ? `${found}/${target} trios · série de ${streak} !` : `${found}/${target} trios trouvés.`,
  goodTrio: (found: number, target: number, pts: number, streak: number): string =>
    streak >= 2 ? `Bravo ! +${pts} points (${found}/${target}, série ${streak}).` : `Bravo ! +${pts} points (${found}/${target}).`,
  mismatch: (m: Mismatch): string => `${twoFr[m.feature][m.majority]} et ${oneFr[m.feature][m.odd]} : ${featFr[m.feature]}`,
  hintStep: (shown: 1 | 2 | 3, left: number): string =>
    shown === 1 ? `Premier pendentif éclairé (${left} restants).`
      : shown === 2 ? `Deuxième pendentif éclairé (${left} restants).`
        : `Voici le troisième pendentif du trio.`,
  noHints: 'Plus d’indice pour cette partie.',
  returned: 'Pendentif remis sur le plateau.',
  kept: (best: BestScores): string => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => `${fr.level[k]} ${best[k]}`);
    return parts.length > 0 ? `Meilleur score : ${parts.join(', ')}.` : '';
  },
  won: (score: number, hintsUsed: number, best: boolean): string =>
    `Bravo ! ${score} points, ${hintsUsed} ${hintsUsed > 1 ? 'indices' : 'indice'}${best ? ', nouveau record !' : '.'}`,
  featureName: (f: FeatureIndex): string => featFr[f],
  pairWords: (f: FeatureIndex, v: ValueIndex): string => `${twoFr[f][v]} / ${oneFr[f][v]}`,
  tutorial: [
    { text: 'Touche cette goutte pour faire un trio pareil.', keys: 'Va sur la goutte et appuie sur Entrée.' },
    { text: 'Touche ce bouclier : trois pièces toutes différentes.', keys: 'Va sur le bouclier et appuie sur Entrée.' },
    { text: 'Touche ce bouclier pour voir une erreur.', keys: 'Choisis le bouclier avec Entrée.' },
    { text: 'Touche Indice pour éclairer un objet d’un trio.', keys: 'Choisis le bouton Indice avec Entrée.' },
  ],
};

export const en: typeof fr = {
  title: 'Three Together',
  summary: 'Find three pendants: on each feature, all alike or all different.',
  learning: 'Sorting objects by several features and spotting what fails to match.',
  rules: [
    'Pick three pendants: for each feature, they must be all alike or all different.',
    'The features are the shape, the metal (and its edge), and the enamel cut.',
    'On Hard, the top hanger counts too: ring, bow or chain link.',
    [
      'Tap a pendant to place it in a nest, or tap it again to put it back.',
      'Move the cursor with the arrows, pick with Enter and return the last one with X.',
    ],
    'You get three hints per round. Daily mode gives everyone the same tray.',
  ],
  level: { label: 'Level', facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  mode: { label: 'Mode', libre: 'Free', jour: 'Daily' },
  view: 'View',
  hintBtn: 'Hint',
  start: 'Find three pendants that go together.',
  startDaily: 'Daily tray ready: find the trios.',
  resumed: 'Round resumed where you left off.',
  progress: (found, target, streak) =>
    streak >= 2 ? `${found}/${target} trios · streak of ${streak}!` : `${found}/${target} trios found.`,
  goodTrio: (found, target, pts, streak) =>
    streak >= 2 ? `Well done! +${pts} points (${found}/${target}, streak ${streak}).` : `Well done! +${pts} points (${found}/${target}).`,
  mismatch: (m) => `${twoEn[m.feature][m.majority]} and ${oneEn[m.feature][m.odd]}: ${featEn[m.feature]}`,
  hintStep: (shown, left) =>
    shown === 1 ? `First pendant lit (${left} left).`
      : shown === 2 ? `Second pendant lit (${left} left).`
        : 'Here is the third pendant of the trio.',
  noHints: 'No hints left for this round.',
  returned: 'Pendant returned to the tray.',
  kept: (best) => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => `${en.level[k]} ${best[k]}`);
    return parts.length > 0 ? `Best score: ${parts.join(', ')}.` : '';
  },
  won: (score, hintsUsed, best) =>
    `Well done! ${score} points, ${hintsUsed} ${hintsUsed > 1 ? 'hints' : 'hint'}${best ? ', new record!' : '.'}`,
  featureName: (f) => featEn[f],
  pairWords: (f, v) => `${twoEn[f][v]} / ${oneEn[f][v]}`,
  tutorial: [
    { text: 'Tap this drop to complete a matching trio.', keys: 'Move to the drop and press Enter.' },
    { text: 'Tap this shield: three all-different pieces.', keys: 'Move to the shield and press Enter.' },
    { text: 'Tap this shield to see a wrong trio.', keys: 'Pick the shield with Enter.' },
    { text: 'Tap Hint to light one piece of a trio.', keys: 'Choose the Hint button with Enter.' },
  ],
};

export const texts = spoken({ fr, en });
