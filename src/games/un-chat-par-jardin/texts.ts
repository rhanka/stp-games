/** Every text of the game, in French and in English. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

type Line = 'row' | 'column';

export const fr = {
  title: 'Un chat par jardin',
  summary: 'Trouve la place de chaque chat : un par jardin, un par rangée, et jamais deux qui se touchent, même par un coin.',
  learning: 'Raisonner par élimination : une place impossible après l’autre, jusqu’à la seule qui reste.',
  rules: [
    'Chaque jardin a un seul chat. Chaque rangée et chaque colonne aussi.',
    'Deux chats ne se touchent jamais, même par un coin.',
    'Touche une case pour y mettre un chat, encore une fois pour noter « pas ici », et une troisième fois pour l’effacer.',
    'Reste appuyé, ou choisis « Pas ici », pour noter tout de suite une case sans chat. Glisse pour en noter toute une ligne.',
    'Les cases qu’un chat interdit portent ses pas : tu n’as pas à les noter.',
    'La lanterne d’un jardin s’allume quand il a son chat. L’indice montre où regarder, et explique pourquoi.',
    'Chaque village se trouve sans deviner. Tous les cinq villages finis, un nouveau chat s’installe sur le muret.',
    ['', 'Au clavier : flèches pour viser, Entrée met un chat, X note une case sans chat. En bas de la grille, la flèche du bas mène aux boutons.'],
    'En 3D, fais glisser l’herbe autour du village pour en faire le tour. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ] as Words[],
  brushes: ['Pas ici', 'Chat'],
  start: ['Un chat par jardin, par rangée et par colonne.', 'Entrée met un chat, X note une case sans chat.'] as Words,
  right: 'Un chat de plus chez lui.',
  /** In the order of gardens.ts, by what grows there. */
  gardens: ['de marguerites', 'de lavande', 'de galets', 'de roses', 'de dalles', 'de citrouilles', 'de salades', 'de neige'],
  cell(value: number, seen: boolean, row: number, column: number, garden: number, home: boolean): string {
    return `${value > 0 ? 'Chat' : `${value < 0 ? 'Case libre' : 'Case notée sans chat'}${seen ? ', un chat l’interdit' : ''}`}. Rangée ${row}, colonne ${column}. Jardin ${this.gardens[garden]}${home ? ', qui a son chat' : ''}.`;
  },
  won: () => 'Tous les chats sont chez eux !',
  gifts: ['Caramel s’installe sur le muret.', 'Réglisse s’installe sur le muret.', 'Flocon s’installe sur le muret.', 'Brume s’installe sur le muret.', 'Moustache s’installe sur le muret.', 'Pépite s’installe sur le muret.'],
  tutorial: [
    { text: 'Ce jardin n’a qu’une case : mets-y son chat.', keys: 'Ce jardin n’a qu’une case : Entrée y met son chat.' },
    { text: 'Choisis « Pas ici » pour noter une case sans chat.', keys: 'La touche X note une case sans chat.' },
    { text: 'Un jardin prend cette colonne : glisse pour noter le bas.', keys: 'Un jardin prend cette colonne : note le bas avec X.' },
    { text: 'Quand tu bloques, l’indice montre où regarder.', keys: 'Flèche du bas jusqu’à l’indice, puis Entrée.' },
    { text: 'Une seule place reste : mets le dernier chat.', keys: 'Une seule place reste : Entrée y met le dernier chat.' },
  ],
  why: {
    last: { garden: 'Ce jardin n’a plus qu’une place : son chat est là.', row: 'Cette rangée n’a plus qu’une place : son chat est là.', column: 'Cette colonne n’a plus qu’une place : son chat est là.' },
    inLine: { row: 'Le chat de ce jardin est dans cette rangée : les autres n’y sont pas.', column: 'Le chat de ce jardin est dans cette colonne : les autres n’y sont pas.' } as Record<Line, string>,
    inGarden: { row: 'Le chat de cette rangée est dans ce jardin : le reste du jardin est vide.', column: 'Le chat de cette colonne est dans ce jardin : le reste du jardin est vide.' } as Record<Line, string>,
    blocks: { garden: 'Un chat ici ne laisserait aucune place à ce jardin.', row: 'Un chat ici ne laisserait aucune place à cette rangée.', column: 'Un chat ici ne laisserait aucune place à cette colonne.' },
    share: {
      rows: (count: number) => `${count} jardins se partagent ${count} rangées : les autres n’y ont pas de chat.`,
      columns: (count: number) => `${count} jardins se partagent ${count} colonnes : les autres n’y ont pas de chat.`,
      gardens: (count: number, column: boolean) => `Ces ${count} ${column ? 'colonnes' : 'rangées'} se partagent ${count} jardins : ailleurs, ils sont vides.`,
    },
  },
  bad: {
    row: 'Deux chats dans la même rangée.', column: 'Deux chats dans la même colonne.', garden: 'Deux chats dans le même jardin.', touch: 'Ces deux chats se touchent.',
    none: { garden: 'Ce jardin n’a plus de place pour son chat.', row: 'Cette rangée n’a plus de place pour son chat.', column: 'Cette colonne n’a plus de place pour son chat.' },
  },
};

export const en: typeof fr = {
  title: 'One Cat per Garden',
  summary: 'Find the place of each cat: one per garden, one per row, and never two that touch, even at a corner.',
  learning: 'Reasoning by elimination: one impossible place after the other, until a single one is left.',
  rules: [
    'Each garden has a single cat. So does each row, and each column.',
    'Two cats never touch, not even by a corner.',
    'Tap a cell to put a cat there, tap it again to note “not here”, and a third time to clear it.',
    'Hold your finger down, or choose “Not here”, to note at once a cell without a cat. Slide to note a whole line of them.',
    'The cells that a cat rules out show its steps: you do not have to note them.',
    'The lantern of a garden lights up when it has its cat. The hint shows where to look, and explains why.',
    'Every village can be solved without guessing. After every five villages, a new cat settles on the wall.',
    ['', 'With the keyboard: arrow keys to aim, Enter puts a cat, X notes a cell without a cat. Under the grid, the down arrow leads to the buttons.'],
    'In 3D, drag the grass around the village to walk around it. With two fingers, you can start anywhere.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
  ],
  brushes: ['Not here', 'Cat'],
  start: ['One cat per garden, per row and per column.', 'Enter puts a cat, X notes a cell without a cat.'],
  right: 'One more cat is home.',
  gardens: ['of daisies', 'of lavender', 'of pebbles', 'of roses', 'of slabs', 'of pumpkins', 'of lettuces', 'of snow'],
  cell(value, seen, row, column, garden, home) {
    return `${value > 0 ? 'Cat' : `${value < 0 ? 'Free cell' : 'Cell noted without a cat'}${seen ? ', ruled out by a cat' : ''}`}. Row ${row}, column ${column}. Garden ${this.gardens[garden]}${home ? ', which has its cat' : ''}.`;
  },
  won: () => 'All the cats are home!',
  gifts: ['Caramel settles on the wall.', 'Liquorice settles on the wall.', 'Snowflake settles on the wall.', 'Misty settles on the wall.', 'Whiskers settles on the wall.', 'Nugget settles on the wall.'],
  tutorial: [
    { text: 'This garden has one cell only: put its cat there.', keys: 'This garden has one cell only: Enter puts its cat there.' },
    { text: 'Choose “Not here” to note a cell without a cat.', keys: 'The X key notes a cell without a cat.' },
    { text: 'A garden owns this column: slide to note the rest.', keys: 'A garden owns this column: note the rest with X.' },
    { text: 'When you are stuck, the hint shows where to look.', keys: 'Down arrow as far as the hint, then press Enter.' },
    { text: 'One place is left: put the last cat there.', keys: 'One place is left: Enter puts the last cat there.' },
  ],
  why: {
    last: { garden: 'This garden has one place left: its cat is there.', row: 'This row has one place left: its cat is there.', column: 'This column has one place left: its cat is there.' },
    inLine: { row: 'The cat of this garden is in this row: no other cat is.', column: 'The cat of this garden is in this column: no other cat is.' },
    inGarden: { row: 'The cat of this row is in this garden: the rest of the garden is empty.', column: 'The cat of this column is in this garden: the rest of it is empty.' },
    blocks: { garden: 'A cat here would leave no place for this garden.', row: 'A cat here would leave no place for this row.', column: 'A cat here would leave no place for this column.' },
    share: {
      rows: (count) => `${count} gardens share ${count} rows: the others have no cat there.`,
      columns: (count) => `${count} gardens share ${count} columns: the others have no cat there.`,
      gardens: (count, column) => `These ${count} ${column ? 'columns' : 'rows'} share ${count} gardens: elsewhere, they are empty.`,
    },
  },
  bad: {
    row: 'Two cats in the same row.', column: 'Two cats in the same column.', garden: 'Two cats in the same garden.', touch: 'These two cats touch.',
    none: { garden: 'This garden has no place left for its cat.', row: 'This row has no place left for its cat.', column: 'This column has no place left for its cat.' },
  },
};

export const texts = spoken({ fr, en });
