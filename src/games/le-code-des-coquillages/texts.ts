/** Every text of the game, in French and in English. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

const many = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;
const both = (pearls: number, pearl: string, pebbles: number, pebble: string) => [...(pearls ? [many(pearls, pearl)] : []), ...(pebbles ? [many(pebbles, pebble)] : [])].join(', ');

export const fr = {
  title: 'Le code des coquillages',
  summary: 'La mer a caché une rangée de coquillages : lis ses réponses et retrouve-la.',
  learning: 'Raisonner à partir d’essais : ce que chaque réponse permet, et ce qu’elle interdit.',
  rules: [
    'La mer a choisi une rangée de coquillages, tous différents. À toi de la retrouver.',
    'Des essais sont déjà sur le sable, avec la réponse de la mer.',
    'Une perle : un coquillage est à sa place. Un galet : un coquillage est dans la rangée, mais ailleurs. La réponse ne dit pas lequel.',
    'Touche un coquillage pour le poser dans la case choisie. Touche une case pour la choisir, ou pour la vider.',
    'Quand ta rangée est pleine, la mer répond. Les essais dont la réponse colle avec ta rangée brillent.',
    'La croix sert à écarter : touche-la, puis les coquillages qui ne vont pas dans la case choisie.',
    'Chaque code se trouve du premier coup, sans deviner. Tous les cinq codes trouvés, la plage reçoit une surprise.',
    ['', 'Au clavier : gauche et droite pour choisir la case, flèche du haut pour relire les essais, flèche du bas pour aller aux coquillages, Entrée pose, X écarte.'],
    'En 3D, fais glisser le sable autour du jeu pour en faire le tour. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ] as Words[],
  brushes: ['Coquille', 'Tourelle', 'Étoile', 'Escargot', 'Moule', 'Oursin'],
  start: ['Perle : à sa place. Galet : ailleurs dans la rangée.', 'Flèche du bas pour choisir un coquillage.'] as Words,
  right: 'Cet essai colle avec ta rangée.',
  /** `shells`: of the row that is being filled, or of a try with its answer. */
  row: (shells: readonly number[], place: number, out: readonly number[]): string => {
    const names = shells.map((kind) => (kind < 0 ? 'case vide' : fr.brushes[kind])).join(', ');
    return `Case ${place} choisie. Ta rangée : ${names}.${out.length ? ` Écartés ici : ${out.map((kind) => fr.brushes[kind]).join(', ')}.` : ''}`;
  },
  tried: (row: number, shells: readonly number[], pearls: number, pebbles: number): string =>
    `Essai ${row} : ${shells.map((kind) => fr.brushes[kind]).join(', ')}. ${pearls + pebbles ? both(pearls, 'perle', pebbles, 'galet') : 'Ni perle ni galet'}.`,
  won: () => 'C’est bien la rangée de la mer !',
  told: (pearls: number, pebbles: number) => (pearls + pebbles === 0 ? 'Ni perle ni galet : aucun de ces coquillages.' : `${both(pearls, 'perle', pebbles, 'galet')}. Essaie encore.`),
  /** The first answer of an easy round says what its stones mean. */
  explained: (pearls: number, pebbles: number): string =>
    pearls + pebbles === 0 ? fr.told(0, 0) : [...(pearls ? [`${many(pearls, 'perle')} : bien placée${pearls > 1 ? 's' : ''}.`] : []), ...(pebbles ? [`${many(pebbles, 'galet')} : ailleurs dans la rangée.`] : [])].join(' '),
  washed: 'La mer a effacé ton premier essai.',
  gifts: ['Un cerf-volant danse au-dessus de la plage.', 'Un château de sable se dresse sur la plage.', 'Une tortue se promène sur la plage.', 'Un crabe s’installe sur la plage.', 'Un voilier passe au large.', 'Un phare s’allume au loin.'],
  tutorial: [
    { text: 'Touche ce coquillage : il va dans la case choisie.', keys: 'Flèche du bas, va sur ce coquillage, puis Entrée.' },
    { text: 'Touche la dernière case pour la choisir.', keys: 'Flèche du haut, puis à droite pour choisir la case.' },
    { text: 'Quand tu bloques, l’indice compare les essais pour toi.', keys: 'Flèche du bas jusqu’à l’indice, puis Entrée.' },
    { text: 'Pose le dernier coquillage : la mer répond.', keys: 'Pose le dernier avec Entrée : la mer répond.' },
  ],
  why: {
    absent: 'Ni perle ni galet : aucun de ces coquillages n’est dans la rangée.',
    whole: 'Ils y sont tous : la rangée n’a pas d’autre coquillage que ceux-là.',
    nowhere: 'Pas de perle : aucun de ces coquillages n’est à sa place ici.',
    one: (pearls: number, pebbles: number) => `Avec ${both(pearls, 'perle', pebbles, 'galet')} ici`,
    two: 'Avec les réponses de ces deux essais',
    three: 'Avec les réponses de ces trois essais',
    all: 'Avec toutes les réponses',
    /** `kind`: the only shell that is left for a cell, or -1 when several are. */
    left: (from: string, kind: number): string => (kind < 0 ? `${from}, voici les coquillages encore possibles.` : `${from}, un seul va dans cette case : ${fr.brushes[kind]}.`),
  },
};

export const en: typeof fr = {
  title: 'The Shell Code',
  summary: 'The sea has hidden a row of shells: read its answers and find it.',
  learning: 'Reasoning from tries: what each answer allows, and what it rules out.',
  rules: [
    'The sea has chosen a row of shells, all different. You have to find it.',
    'Some tries are on the sand already, with the answer of the sea.',
    'A pearl: one shell is at its place. A pebble: one shell is in the row, but elsewhere. The answer does not say which one.',
    'Tap a shell to put it in the chosen cell. Tap a cell to choose it, or to empty it.',
    'When your row is full, the sea answers. The tries whose answer agrees with your row shine.',
    'The cross rules out: tap it, then the shells that do not go in the chosen cell.',
    'Every code can be found at the first try, without guessing. After every five codes, the beach gets a surprise.',
    ['', 'With the keyboard: left and right arrows to choose the cell, up arrow to read the tries again, down arrow to go to the shells, Enter puts one, X rules out.'],
    'In 3D, drag the sand around the game to walk around it. With two fingers, you can start anywhere.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
  ],
  brushes: ['Scallop', 'Turret', 'Star', 'Snail', 'Mussel', 'Urchin'],
  start: ['Pearl: at its place. Pebble: elsewhere in the row.', 'Down arrow to choose a shell.'],
  right: 'This try agrees with your row.',
  row: (shells, place, out) => {
    const names = shells.map((kind) => (kind < 0 ? 'empty cell' : en.brushes[kind])).join(', ');
    return `Cell ${place} chosen. Your row: ${names}.${out.length ? ` Ruled out here: ${out.map((kind) => en.brushes[kind]).join(', ')}.` : ''}`;
  },
  tried: (row, shells, pearls, pebbles) =>
    `Try ${row}: ${shells.map((kind) => en.brushes[kind]).join(', ')}. ${pearls + pebbles ? both(pearls, 'pearl', pebbles, 'pebble') : 'No pearl, no pebble'}.`,
  won: () => 'This is the row of the sea!',
  told: (pearls, pebbles) => (pearls + pebbles === 0 ? 'No pearl, no pebble: none of these shells.' : `${both(pearls, 'pearl', pebbles, 'pebble')}. Try again.`),
  explained: (pearls, pebbles) =>
    pearls + pebbles === 0 ? en.told(0, 0) : [...(pearls ? [`${many(pearls, 'pearl')}: at the right place.`] : []), ...(pebbles ? [`${many(pebbles, 'pebble')}: elsewhere in the row.`] : [])].join(' '),
  washed: 'The sea has washed your first try away.',
  gifts: ['A kite dances over the beach.', 'A sandcastle stands on the beach.', 'A turtle walks along the beach.', 'A crab settles on the beach.', 'A sailing boat goes by at sea.', 'A lighthouse lights up far away.'],
  tutorial: [
    { text: 'Tap this shell: it goes in the chosen cell.', keys: 'Down arrow, go to this shell, then press Enter.' },
    { text: 'Tap the last cell to choose it.', keys: 'Up arrow, then right to choose the cell.' },
    { text: 'When you are stuck, the hint compares the tries for you.', keys: 'Down arrow as far as the hint, then press Enter.' },
    { text: 'Put the last one: the sea answers.', keys: 'Enter puts the last one: the sea answers.' },
  ],
  why: {
    absent: 'No pearl, no pebble: none of these shells is in the row.',
    whole: 'They are all there: the row has no other shell than these.',
    nowhere: 'No pearl: none of these shells is at its place here.',
    one: (pearls, pebbles) => `With ${both(pearls, 'pearl', pebbles, 'pebble')} here`,
    two: 'With the answers of these two tries',
    three: 'With the answers of these three tries',
    all: 'With all the answers',
    left: (from, kind) => (kind < 0 ? `${from}, these shells are still possible.` : `${from}, only one fits this cell: ${en.brushes[kind]}.`),
  },
};

export const texts = spoken({ fr, en });
