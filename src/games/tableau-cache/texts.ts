/** Every text of the game, in French and in English. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

const list = (numbers: readonly number[], and: string) => (numbers.length > 1 ? `${numbers.slice(0, -1).join(', ')} ${and} ${numbers.at(-1)}` : String(numbers[0] ?? 0));

export const fr = {
  title: 'Tableau caché',
  summary: 'Suis les nombres du bord, pose les bons carreaux et découvre l’image.',
  learning: 'Raisonner par déduction : croiser les nombres d’une rangée et d’une colonne, sans jamais deviner.',
  rules: [
    'Chaque nombre du bord dit combien de carreaux se suivent dans sa rangée ou dans sa colonne.',
    'S’il y a plusieurs nombres, ils sont dans l’ordre, avec au moins une case vide entre deux groupes. Un 0 : la ligne reste vide.',
    'Touche une case pour poser un carreau, encore une fois pour la noter vide, et une troisième fois pour l’effacer. Glisse pour poser toute une ligne.',
    'Reste appuyé, ou choisis « Vide », pour noter tout de suite une case sans carreau.',
    'Une rangée ou une colonne qui suit ses nombres devient dorée. L’indice montre où regarder, et explique pourquoi.',
    'Chaque image se trouve sans deviner. Au niveau facile, une partie réunit trois images. Tous les cinq tableaux finis, l’atelier reçoit un nouvel objet.',
    ['', 'Au clavier : flèches pour viser, Entrée pose un carreau, X note une case vide. En bas de la grille, la flèche du bas mène aux boutons.'],
    'En 3D, fais glisser l’établi pour tourner autour du tableau. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ] as Words[],
  brushes: ['Vide', 'Carreau'],
  start: ['Touche ou glisse : les nombres comptent les carreaux.', 'Entrée pose un carreau, X note une case vide.'] as Words,
  right: 'Cette ligne suit ses nombres.',
  gap: (clue: readonly number[]) => (clue.length === 2 ? `${clue[0]}, un vide au moins, puis ${clue[1]}.` : 'Entre deux nombres, laisse au moins une case vide.'),
  cell: (value: number, row: number, across: readonly number[], column: number, down: readonly number[]) =>
    `${value < 0 ? 'Case à trouver' : value ? 'Carreau' : 'Case notée vide'}. Rangée ${row} : ${list(across, 'et')}. Colonne ${column} : ${list(down, 'et')}.`,
  won: (name: string) => `C’était ${name} !`,
  gifts: ['L’atelier a maintenant un pot de pinceaux.', 'L’atelier a maintenant une plante.', 'L’atelier a maintenant une tasse de thé.', 'L’atelier a maintenant une pile de livres.', 'L’atelier a maintenant une lampe.', 'L’atelier a maintenant un oiseau en bois.'],
  tutorial: [
    { text: 'Cette rangée vaut 5 : glisse d’un bout à l’autre.', keys: 'Cette rangée vaut 5 : pose ses carreaux avec Entrée.' },
    { text: 'Touche cette case : la colonne veut encore un carreau.', keys: 'Entrée pose un carreau sur la case choisie.' },
    { text: 'Choisis « Vide » pour noter une case sans carreau.', keys: 'La touche X note une case sans carreau.' },
    { text: 'Quand tu bloques, l’indice montre où regarder.', keys: 'Flèche du bas jusqu’à l’indice, puis Entrée.' },
    { text: 'Pose le dernier carreau pour voir l’image.', keys: 'Entrée pose le dernier carreau : voici l’image.' },
  ],
  why: {
    complete: 'Cette ligne a tous ses carreaux : le reste est vide.',
    fits: (clue: readonly number[]) => `${list(clue, 'et')}, séparés d’une case : la ligne est juste assez longue.`,
    whole: 'Ce nombre est aussi long que la ligne : elle est toute remplie.',
    middle: (run: number, length: number) => `Un ${run} dans ${length} cases : qu’il parte d’un bord ou de l’autre, il passe par là.`,
    begun: (run: number) => `Le ${run} contient ce qui est posé : il passe ici, et n’ira pas plus loin.`,
    pushed: (clue: readonly number[]) => `Pousse ${list(clue, 'et')} d’un côté, puis de l’autre : ces cases restent prises.`,
    reach: (clue: readonly number[]) => `${clue.length > 1 ? `Avec ${list(clue, 'et')}` : `Avec ${clue[0]}`} et ce qui est posé, ces cases sont décidées.`,
    common: (clue: readonly number[]) => `Essaie toutes les places de ${list(clue, 'et')} : ces cases ne changent pas.`,
  },
  badRow: 'Une rangée ne peut plus suivre ses nombres.',
  badColumn: 'Une colonne ne peut plus suivre ses nombres.',
  badCross: 'Une croix empêche cette ligne de suivre ses nombres.',
  /** Of the pictures, in the order of pictures.ts. */
  small: 'un cœur|une maison|un voilier|un arbre|un poisson|un chat|une fleur|un champignon|une clé|un bol de fraises|un parapluie|une couronne|la lune|une pomme|une voiture|un fantôme|un papillon|une bougie|un marteau|une ancre|un canard|une cloche|un cadeau|une glace|un cactus|un chapeau|une botte|un cerf-volant|une fusée|une chaise|une lampe|une carotte|une baleine|un lapin|un hibou|une tulipe|une coccinelle|un bonhomme|un cadenas|un drapeau'.split('|'),
  large: 'un chat assis|une maison|un bateau à voile|un croissant de lune|un champignon|un poisson|une pomme|une violette|un lapin|une fusée|un sapin de Noël|un masque|un poussin|un papillon|un parapluie|une voiture|une bougie|une tasse bien chaude|une ancre|un canard|une cloche|un cadeau|une glace|un cactus|une coupe|une botte|une montgolfière|une montre|une chaise|une carotte|une baleine|une tortue|un hibou|une goutte d’eau|une coccinelle|un garçon à casquette|un cadenas|une fraise|une tulipe|un ordinateur|un monsieur à lunettes|un petit ours|une grenouille|un singe|un poney|un mouton|une cabane|un bonhomme de neige|un palmier|une étoile|un escargot|un poisson rayé|un bouclier de chevalier|un appareil photo|une guitare|un serpent|un arbre à toit rouge|un ballon|un petit robot|un cochon|un dinosaure|une citrouille|un miroir|un avion|un perroquet|un champignon de nuit|une clé à molette|un nuage de pluie|une abeille|un renard|une noisette|des ciseaux|une méduse|un hérisson|le soleil|une étoile de mer|un château|un phare|un pingouin|un éléphant|une théière|une poire|un maillot|une ampoule|un pot de miel|un crayon|une toupie|un gant de cuisine|un œuf décoré'.split('|'),
};

export const en: typeof fr = {
  title: 'Hidden Picture',
  summary: 'Follow the numbers on the edge, lay the right tiles and find the picture.',
  learning: 'Reasoning by deduction: cross the numbers of a row and a column, and never guess.',
  rules: [
    'Each number on the edge tells how many tiles follow one another in its row or in its column.',
    'When there are several numbers, they are in order, with at least one empty cell between two groups. A 0: the line stays empty.',
    'Tap a cell to lay a tile, tap it again to note it empty, and a third time to clear it. Slide to lay a whole line.',
    'Hold your finger down, or choose “Empty”, to note at once a cell without a tile.',
    'A row or a column that follows its numbers turns gold. The hint shows where to look, and explains why.',
    'Every picture can be found without guessing. At the easy level, a round has three pictures. After every five pictures, the workshop gets a new object.',
    ['', 'With the keyboard: arrow keys to aim, Enter lays a tile, X notes an empty cell. Under the grid, the down arrow leads to the buttons.'],
    'In 3D, drag the workbench to turn around the picture. With two fingers, you can start anywhere.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
  ],
  brushes: ['Empty', 'Tile'],
  start: ['Tap or slide: the numbers count the tiles.', 'Enter lays a tile, X notes an empty cell.'],
  right: 'This line follows its numbers.',
  gap: (clue) => (clue.length === 2 ? `${clue[0]}, at least one gap, then ${clue[1]}.` : 'Leave at least one gap between two numbers.'),
  cell: (value, row, across, column, down) =>
    `${value < 0 ? 'Cell to find' : value ? 'Tile' : 'Cell noted empty'}. Row ${row}: ${list(across, 'and')}. Column ${column}: ${list(down, 'and')}.`,
  won: (name) => `It was ${name}!`,
  gifts: ['The workshop now has a pot of brushes.', 'The workshop now has a plant.', 'The workshop now has a cup of tea.', 'The workshop now has a pile of books.', 'The workshop now has a lamp.', 'The workshop now has a wooden bird.'],
  tutorial: [
    { text: 'This row is worth 5: slide from one end to the other.', keys: 'This row is worth 5: lay its tiles with Enter.' },
    { text: 'Tap this cell: the column needs one more tile.', keys: 'Enter lays a tile on the chosen cell.' },
    { text: 'Choose “Empty” to note a cell without a tile.', keys: 'The X key notes a cell without a tile.' },
    { text: 'When you are stuck, the hint shows where to look.', keys: 'Down arrow as far as the hint, then press Enter.' },
    { text: 'Lay the last tile to see the picture.', keys: 'Enter lays the last tile: here is the picture.' },
  ],
  why: {
    complete: 'This line has all its tiles: the rest stays empty.',
    fits: (clue) => `${list(clue, 'and')}, one gap between each: the line is just long enough.`,
    whole: 'This number is as long as the line: fill it all.',
    middle: (run, length) => `A ${run} in ${length} cells: from one edge or from the other, it goes through here.`,
    begun: (run) => `The ${run} holds what is already there: it goes here, and no further.`,
    pushed: (clue) => `Push ${list(clue, 'and')} to one side, then the other: these cells stay taken.`,
    reach: (clue) => `With ${list(clue, 'and')} and what is already there, these cells are settled.`,
    common: (clue) => `Try every place for ${list(clue, 'and')}: these cells never change.`,
  },
  badRow: 'A row can no longer follow its numbers.',
  badColumn: 'A column can no longer follow its numbers.',
  badCross: 'A cross keeps this line from following its numbers.',
  small: 'a heart|a house|a sailing boat|a tree|a fish|a cat|a flower|a mushroom|a key|a bowl of strawberries|an umbrella|a crown|the moon|an apple|a car|a ghost|a butterfly|a candle|a hammer|an anchor|a duck|a bell|a present|an ice cream|a cactus|a hat|a boot|a kite|a rocket|a chair|a lamp|a carrot|a whale|a rabbit|an owl|a tulip|a ladybird|a little man|a padlock|a flag'.split('|'),
  large: 'a sitting cat|a house|a sailing boat|a crescent moon|a mushroom|a fish|an apple|a violet|a rabbit|a rocket|a Christmas tree|a mask|a chick|a butterfly|an umbrella|a car|a candle|a hot drink|an anchor|a duck|a bell|a present|an ice cream|a cactus|a trophy|a boot|a hot-air balloon|a watch|a chair|a carrot|a whale|a tortoise|an owl|a drop of water|a ladybird|a boy with a cap|a padlock|a strawberry|a tulip|a computer|a man with glasses|a little bear|a frog|a monkey|a pony|a sheep|a hut|a snowman|a palm tree|a star|a snail|a striped fish|a knight’s shield|a camera|a guitar|a snake|a tree with a red roof|a balloon|a little robot|a pig|a dinosaur|a pumpkin|a mirror|a plane|a parrot|a night mushroom|a spanner|a rain cloud|a bee|a fox|a hazelnut|scissors|a jellyfish|a hedgehog|the sun|a starfish|a castle|a lighthouse|a penguin|an elephant|a teapot|a pear|a shirt|a light bulb|a honey pot|a pencil|a spinning top|an oven glove|a decorated egg'.split('|'),
};

export const texts = spoken({ fr, en });
