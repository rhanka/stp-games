/** Every text of the game, in French and in English. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

type Line = 'row' | 'column';
const cells = (count: number) => `${count} case${count > 1 ? 's' : ''}`;
/** After "ne veut plus": "qu’une seule", "que 3". */
const only = (count: number) => (count > 1 ? `que ${count}` : 'qu’une seule');

export const fr = {
  title: 'Les bassins',
  summary: 'Fais monter l’eau dans chaque bassin du jardin, étage par étage, jusqu’à ce que tous les nombres soient justes.',
  learning: 'Raisonner sur des quantités : ce qui déborde, ce qui manque, et ce qui est donc sûr.',
  rules: [
    'Les murets partagent le jardin en bassins. L’eau y monte par le bas, un étage entier à la fois.',
    'Les nombres disent combien de cases ont de l’eau dans chaque rangée et dans chaque colonne.',
    'Glisse le doigt vers le haut dans un bassin : l’eau le suit. Glisse vers le bas, elle redescend.',
    'Touche une case pour amener l’eau jusqu’à elle, et touche-la encore pour la vider.',
    'Reste appuyé, ou choisis « À sec », pour noter un étage qui n’aura pas d’eau. Ceux du dessus restent secs aussi.',
    'La lanterne d’un nombre s’allume quand il est juste. L’indice montre où regarder, et explique pourquoi.',
    'Chaque jardin se trouve sans deviner. Tous les cinq jardins finis, il y a du nouveau au bord de l’eau.',
    ['', 'Au clavier : flèches pour viser, Entrée amène l’eau ou la retire, X note un étage à sec. En bas de la grille, la flèche du bas mène aux boutons.'],
    'En 3D, fais glisser l’herbe autour des bassins pour en faire le tour. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ] as Words[],
  brushes: ['À sec', 'Eau'],
  start: ['Glisse vers le haut dans un bassin : l’eau monte.', 'Entrée amène l’eau jusqu’à la case, X la note à sec.'] as Words,
  right: 'Ce nombre est juste.',
  /** `size`: cells of the layer. `wet`: cells with water in the line, then what its number asks. */
  cell: (value: number, basin: number, size: number, row: readonly [number, number], column: readonly [number, number], place: readonly [number, number]): string =>
    `${value > 0 ? 'Eau' : value === 0 ? 'Noté à sec' : 'Vide'}. Bassin ${basin}, étage de ${cells(size)}. Rangée ${place[0]} : ${row[0]} sur ${row[1]}. Colonne ${place[1]} : ${column[0]} sur ${column[1]}.`,
  won: () => 'L’eau est au bon niveau partout !',
  gifts: ['Des nénuphars fleurissent au bord du jardin.', 'Une grenouille s’installe sur sa pierre.', 'Un petit pont passe derrière les bassins.', 'Une famille de canards arrive.', 'Un moulin à eau se met à tourner.', 'Un héron se pose près de l’eau.'],
  tutorial: [
    { text: 'Glisse vers le haut dans ce bassin : l’eau suit.', keys: 'Entrée amène l’eau jusqu’à cette case.' },
    { text: 'Touche cette case : l’eau vient jusqu’à elle.', keys: 'Va sur cette case, puis Entrée : l’eau y vient.' },
    { text: 'Quand tu bloques, l’indice montre où regarder.', keys: 'Flèche du bas jusqu’à l’indice, puis Entrée.' },
    { text: 'Il manque un étage : amène l’eau jusqu’ici.', keys: 'Il manque un étage : Entrée y amène l’eau.' },
  ],
  why: {
    none: { row: 'Zéro : aucune case de cette rangée n’a d’eau.', column: 'Zéro : aucune case de cette colonne n’a d’eau.' } as Record<Line, string>,
    full: { row: 'Cette rangée a déjà toute son eau : le reste est à sec.', column: 'Cette colonne a déjà toute son eau : le reste est à sec.' } as Record<Line, string>,
    rest: { row: 'Cette rangée a besoin de toutes les cases qui restent.', column: 'Cette colonne a besoin de toutes les cases qui restent.' } as Record<Line, string>,
    big: (size: number, left: number): string => `Cet étage prend ${cells(size)}, et la rangée n’en veut plus ${only(left)} : il est à sec.`,
    needed: 'Sans cet étage, la rangée n’arriverait pas à son nombre : il a de l’eau.',
    least: 'Les autres bassins ne suffisent pas à la colonne : il faut de l’eau jusqu’ici.',
    most: (left: number): string => `Cette colonne ne veut plus ${only(left)} case${left > 1 ? 's' : ''} : ce bassin ne monte pas plus haut.`,
    sums: (left: number): string => `La rangée veut encore ${cells(left)}. Essaie les étages entiers : voici ce qui est sûr.`,
    flood: { row: 'Avec de l’eau ici, cette rangée n’aurait plus son nombre : c’est à sec.', column: 'Avec de l’eau ici, cette colonne n’aurait plus son nombre : c’est à sec.' } as Record<Line, string>,
    drought: { row: 'Sans eau ici, cette rangée n’aurait plus son nombre : il en faut.', column: 'Sans eau ici, cette colonne n’aurait plus son nombre : il en faut.' } as Record<Line, string>,
  },
  bad: {
    row: 'Trop d’eau dans cette rangée.', column: 'Trop d’eau dans cette colonne.',
    dryRow: 'Trop de cases à sec dans cette rangée.', dryColumn: 'Trop de cases à sec dans cette colonne.',
  },
};

const units = (count: number) => `${count} cell${count > 1 ? 's' : ''}`;
export const en: typeof fr = {
  title: 'The Ponds',
  summary: 'Raise the water in each pond of the garden, one layer after the other, until every number is right.',
  learning: 'Reasoning about amounts: what is too much, what is missing, and so what is certain.',
  rules: [
    'Low walls share the garden into ponds. Water fills them from the bottom, a whole layer at a time.',
    'The numbers say how many cells hold water in each row and in each column.',
    'Slide your finger up in a pond: the water follows it. Slide down, and it goes down.',
    'Tap a cell to bring the water up to it, and tap it again to empty it.',
    'Hold your finger down, or choose “Dry”, to note a layer that will have no water. Those above it stay dry too.',
    'The lantern of a number lights up when it is right. The hint shows where to look, and explains why.',
    'Every garden can be found without guessing. After every five gardens, something new comes to the water’s edge.',
    ['', 'With the keyboard: arrow keys to aim, Enter brings the water or takes it away, X notes a dry layer. At the foot of the grid, the down arrow goes to the buttons.'],
    'In 3D, drag the grass around the ponds to walk around them. With two fingers, you can start anywhere.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
  ],
  brushes: ['Dry', 'Water'],
  start: ['Slide up in a pond: the water rises.', 'Enter brings the water up to the cell, X notes it dry.'],
  right: 'This number is right.',
  cell: (value, basin, size, row, column, place) =>
    `${value > 0 ? 'Water' : value === 0 ? 'Noted dry' : 'Empty'}. Pond ${basin}, layer of ${units(size)}. Row ${place[0]}: ${row[0]} of ${row[1]}. Column ${place[1]}: ${column[0]} of ${column[1]}.`,
  won: () => 'The water is at the right level everywhere!',
  gifts: ['Water lilies bloom at the edge of the garden.', 'A frog settles on its stone.', 'A small bridge crosses behind the ponds.', 'A family of ducks arrives.', 'A water mill starts to turn.', 'A heron lands near the water.'],
  tutorial: [
    { text: 'Slide up in this pond: the water follows.', keys: 'Enter brings the water up to this cell.' },
    { text: 'Tap this cell: the water comes up to it.', keys: 'Go to this cell, then press Enter: the water comes.' },
    { text: 'When you are stuck, the hint shows where to look.', keys: 'Down arrow as far as the hint, then press Enter.' },
    { text: 'One layer is missing: bring the water up to here.', keys: 'One layer is missing: Enter brings the water.' },
  ],
  why: {
    none: { row: 'Zero: no cell of this row has water.', column: 'Zero: no cell of this column has water.' },
    full: { row: 'This row has all its water already: the rest is dry.', column: 'This column has all its water already: the rest is dry.' },
    rest: { row: 'This row needs every cell that is left.', column: 'This column needs every cell that is left.' },
    big: (size, left) => `This layer takes ${units(size)}, and the row wants only ${left} more: it is dry.`,
    needed: 'Without this layer, the row could not reach its number: it has water.',
    least: 'The other ponds are not enough for this column: it needs water up to here.',
    most: (left) => `This column wants only ${left} more cell${left > 1 ? 's' : ''}: this pond goes no higher.`,
    sums: (left) => `The row still wants ${units(left)}. Try the whole layers: this much is certain.`,
    flood: { row: 'With water here, this row could not have its number: it is dry.', column: 'With water here, this column could not have its number: it is dry.' },
    drought: { row: 'Without water here, this row could not have its number: it needs some.', column: 'Without water here, this column could not have its number: it needs some.' },
  },
  bad: { row: 'Too much water in this row.', column: 'Too much water in this column.', dryRow: 'Too many dry cells in this row.', dryColumn: 'Too many dry cells in this column.' },
};

export const texts = spoken({ fr, en });
