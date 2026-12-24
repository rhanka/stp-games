/** Every text of the game, in French and in English. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

const roofs = (count: number) => `${count} toit${count > 1 ? 's' : ''} en vue`;
const seen = (count: number) => `${count} roof${count > 1 ? 's' : ''} in view`;

/** "1, 2 et 4 étages". */
const floorsOf = (heights: readonly number[], and: string, floor: string) => {
  const last = heights.at(-1)!;
  return `${heights.length > 1 ? `${heights.slice(0, -1).join(', ')} ${and} ` : ''}${last} ${floor}${last > 1 ? 's' : ''}`;
};
/** What the two birds of a line see; 0 where there is none. */
const ends = ([first, last]: readonly [number, number], names: readonly [string, string], none: string) =>
  [first && `${first} ${names[0]}`, last && `${last} ${names[1]}`].filter(Boolean).join(', ') || none;

export const fr = {
  title: 'Les toits en vue',
  summary: 'Bâtis la ville : chaque oiseau dit combien de toits il voit dans sa rue.',
  learning: 'Se mettre à la place d’un autre : ce qu’il voit de là, et ce qui lui est caché.',
  rules: [
    'Bâtis une maison sur chaque terrain. Dans chaque rangée et dans chaque colonne, chaque hauteur vient une seule fois.',
    'Un oiseau au bout d’une rue dit combien de toits il voit : une maison cache toutes celles de derrière qui ne sont pas plus hautes.',
    'Avec 2, 1, 4, 3, l’oiseau de gauche voit 2 toits : le 2 et le 4. Celui de droite en voit 2 aussi : le 3 et le 4.',
    'Choisis une maison en bas, puis touche un terrain. Touche-la encore pour l’enlever.',
    'La croix sert à noter : touche-la, choisis une hauteur, puis touche les terrains où elle ne va pas. Un appui long fait pareil.',
    'Quand une rue est juste, ses fenêtres s’allument. Toutes les cinq villes, une surprise arrive.',
    'Chaque ville se trouve sans deviner. Au niveau facile, une partie réunit trois villes. Si tu bloques, l’indice montre la rue à regarder et explique pourquoi.',
    ['', 'Au clavier : flèches pour aller d’un terrain à l’autre, Entrée bâtit, X note. Flèche du bas, sous la ville, pour choisir la hauteur.'],
    'En 3D, fais glisser la place autour de la ville pour en faire le tour. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ] as Words[],
  brushes: ['1 étage', '2 étages', '3 étages', '4 étages', '5 étages', '6 étages'],
  start: ['Choisis une hauteur, puis touche un terrain.', 'Flèches et Entrée. Tout en bas : les hauteurs.'] as Words,
  right: 'Les fenêtres de cette rue s’allument.',
  cell: (floors: number, row: number, across: readonly [number, number], column: number, down: readonly [number, number], out: readonly number[] = []) =>
    `${floors ? `Maison de ${floors} étage${floors > 1 ? 's' : ''}` : 'Terrain libre'}.${out.length ? ` Hauteurs écartées : ${floorsOf(out, 'et', 'étage')}.` : ''} Toits en vue, rangée ${row} : ${ends(across, ['à gauche', 'à droite'], 'aucun oiseau')}. Colonne ${column} : ${ends(down, ['en haut', 'en bas'], 'aucun oiseau')}.`,
  won: () => 'Toute la ville s’allume !',
  gifts: ['Une fontaine coule sur la place.', 'Un tramway passe derrière la ville.', 'Une tour à horloge se dresse sur la place.', 'Un moulin tourne sur la colline.', 'Une grande roue s’installe derrière la ville.', 'Une montgolfière s’envole.'],
  tutorial: [
    { text: 'Un seul toit en vue : choisis la maison la plus haute.', keys: 'Un seul toit en vue ici : flèche du bas, choisis le 4.' },
    { text: 'Touche ce terrain pour le bâtir.', keys: 'Remonte sur ce terrain, puis Entrée.' },
    { text: 'Quand tu bloques, l’indice montre la rue à regarder.', keys: 'Flèche du bas jusqu’à l’indice, puis Entrée.' },
    { text: 'Bâtis la dernière maison : la ville s’allume.', keys: 'Bâtis la dernière maison avec Entrée.' },
  ],
  bad: {
    twice: (height: number) => `Il y a deux maisons de hauteur ${height} dans la même rue.`,
    view: (asked: number, now: number) => `Cet oiseau doit voir ${asked} toit${asked > 1 ? 's' : ''}, et il en voit ${now}.`,
  },
  why: {
    first: '1 toit en vue : la première maison cache toutes les autres, c’est la plus haute.',
    stairs: (count: number) => `${roofs(count)} : aucun n’est caché, la rue monte comme un escalier.`,
    place: (height: number) => `Dans cette rue, la hauteur ${height} n’a plus qu’une place.`,
    slope: (count: number) => `${roofs(count)} : une maison trop haute si près en cacherait trop.`,
    end: (count: number) => `Peu de maisons manquent dans cette rue : ${roofs(count)}, voici ce qui reste.`,
    endBoth: 'Peu de maisons manquent dans cette rue : les deux oiseaux disent ce qui reste.',
    orders: (count: number) => `Essaie les ordres de cette rue : avec ${roofs(count)}, voici ce qui reste.`,
    ordersBoth: (first: number, last: number) => `Essaie les ordres de cette rue, ${first} vus d’ici et ${last} de là : voici ce qui reste.`,
  },
};

export const en: typeof fr = {
  title: 'Rooftops in View',
  summary: 'Build the town: each bird says how many roofs it sees in its street.',
  learning: 'Taking the place of someone else: what they see from there, and what is hidden from them.',
  rules: [
    'Build a house on every plot. In each row and in each column, each height comes once.',
    'A bird at the end of a street says how many roofs it sees: a house hides all those behind it that are not taller.',
    'With 2, 1, 4, 3, the bird on the left sees 2 roofs: the 2 and the 4. The one on the right sees 2 as well: the 3 and the 4.',
    'Choose a house below, then tap a plot. Tap it again to take it off.',
    'The cross is for notes: tap it, choose a height, then tap the plots where it does not go. A long press does the same.',
    'When a street is right, its windows light up. After every five towns, a surprise comes.',
    'Every town can be found without guessing. At the easy level, a round has three towns. If you are stuck, the hint shows the street to look at and explains why.',
    ['', 'With the keyboard: arrow keys to go from plot to plot, Enter builds, X makes a note. Down arrow, below the town, to choose the height.'],
    'In 3D, drag the square around the town to walk around it. With two fingers, you can start anywhere.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
  ],
  brushes: ['1 floor', '2 floors', '3 floors', '4 floors', '5 floors', '6 floors'],
  start: ['Choose a height, then tap a plot.', 'Arrow keys and Enter. At the bottom: the heights.'],
  right: 'The windows of this street light up.',
  cell: (floors, row, across, column, down, out = []) =>
    `${floors ? `House of ${floors} floor${floors > 1 ? 's' : ''}` : 'Free plot'}.${out.length ? ` Heights ruled out: ${floorsOf(out, 'and', 'floor')}.` : ''} Roofs in view, row ${row}: ${ends(across, ['on the left', 'on the right'], 'no bird')}. Column ${column}: ${ends(down, ['at the top', 'at the bottom'], 'no bird')}.`,
  won: () => 'The whole town lights up!',
  gifts: ['A fountain runs on the square.', 'A tram goes by behind the town.', 'A clock tower stands on the square.', 'A windmill turns on the hill.', 'A big wheel settles behind the town.', 'A hot-air balloon takes off.'],
  tutorial: [
    { text: 'Only one roof in view: choose the tallest house.', keys: 'Only one roof in view here: down arrow, choose the 4.' },
    { text: 'Tap this plot to build it.', keys: 'Go up to this plot, then press Enter.' },
    { text: 'When you are stuck, the hint shows which street to look at.', keys: 'Down arrow as far as the hint, then press Enter.' },
    { text: 'Build the last house: the town lights up.', keys: 'Build the last house with Enter.' },
  ],
  bad: {
    twice: (height) => `There are two houses of height ${height} in the same street.`,
    view: (asked, now) => `This bird must see ${asked} roof${asked > 1 ? 's' : ''}, and it sees ${now}.`,
  },
  why: {
    first: '1 roof in view: the first house hides all the others, it is the tallest.',
    stairs: (count) => `${seen(count)}: none is hidden, the street goes up like stairs.`,
    place: (height) => `In this street, height ${height} has one place left.`,
    slope: (count) => `${seen(count)}: a house that is too tall so near would hide too many.`,
    end: (count) => `Few houses are missing in this street: ${seen(count)}, this is what is left.`,
    endBoth: 'Few houses are missing in this street: the two birds say what is left.',
    orders: (count) => `Try the orders of this street: with ${seen(count)}, this is what is left.`,
    ordersBoth: (first, last) => `Try the orders of this street, ${first} seen from here and ${last} from there: this is left.`,
  },
};

export const texts = spoken({ fr, en });
