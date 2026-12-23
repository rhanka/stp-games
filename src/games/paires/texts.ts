/** Every text of the game, in French and in English. A word that needs another letter for the 3D cards: see letters.ts. */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

const some = (count: number, one: string, many: string): string => `${count} ${count > 1 ? many : one}`;
const capitalised = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const faces = {
  pomme: 'pomme', poire: 'poire', fleur: 'fleur', arbre: 'arbre', feuille: 'feuille', raisin: 'raisin',
  chat: 'chat', chien: 'chien', oiseau: 'oiseau', poisson: 'poisson', lapin: 'lapin', papillon: 'papillon',
  maison: 'maison', bateau: 'bateau', cle: 'clé', etoile: 'étoile', ballon: 'ballon', parapluie: 'parapluie',
};
const FEMININE = [faces.pomme, faces.poire, faces.fleur, faces.feuille, faces.maison, faces.cle];
/** "de la pomme", "du chat", "de l’étoile". */
const of = (name: string): string => (/^[aeiouâéèêàh]/i.test(name) ? `de l’${name}` : FEMININE.includes(name) ? `de la ${name}` : `du ${name}`);

export const fr = {
  title: 'Paires',
  summary: 'Retourne les cartes et trouve toutes les paires identiques en lisant les mots.',
  learning: 'Apprendre les mots des plantes, des animaux et des objets, et exercer sa mémoire visuelle.',
  rules: [
    'Retourne deux cartes à la fois pour trouver les paires identiques.',
    'Si les cartes sont identiques, tu gagnes la paire et tu rejoues.',
    'Sinon, les cartes se retournent ; à deux joueurs, c’est au tour de l’autre joueur.',
    ['', 'Au clavier, déplace le curseur avec les flèches et appuie sur Entrée pour retourner une carte.'],
    'En 3D, fais glisser la table ou une carte déjà retournée pour tourner autour du plateau. Avec deux doigts, tu peux partir de n’importe où.',
    ['', 'La vue au clavier : Maj et les flèches la tournent, la touche Début (Home) la ramène à sa place, V passe de la 3D à la 2D.'],
  ] as Words[],
  grid: 'Grille',
  cards: (count: number) => `${count} cartes`,
  players: { label: 'Joueurs', one: '1 joueur', two: '2 joueurs' },
  view: 'Vue',

  /** The words on the cards, read to learn them. */
  faces,

  start: 'Retourne une carte pour commencer.',
  goOn: 'Retourne une carte pour continuer.',
  turn: (player: number) => `Joueur ${player}, retourne une carte.`,
  seen: (name: string) => `${capitalised(name)} ! Trouve la même carte.`,
  seenBy: (name: string, player: number) => `${capitalised(name)} ! Joueur ${player} : même carte.`,
  different: (first: string, second: string) => `Pas pareil : ${first} et ${second}.`,
  found: (name: string) => `Bravo, paire ${of(name)} trouvée !`,
  foundBy: (name: string, player: number) => `Paire ${of(name)} ! Joueur ${player} rejoue.`,

  all: (attempts: number) => `Bravo, toutes les paires en ${some(attempts, 'essai', 'essais')}.`,
  draw: (each: number) => `Égalité : ${some(each, 'paire', 'paires')} partout !`,
  wins: (player: number, first: number, second: number) => `Joueur ${player} gagne : ${first} contre ${second} !`,

  // On the canvas
  count: (attempts: number, found: number, of: number) => `Essais : ${attempts} · Paires : ${found}/${of}`,
  player: (player: number) => `Joueur ${player}`,
  pairs: (count: number) => some(count, 'paire', 'paires'),
  help: 'Glisse la table pour tourner autour.',
};

export const en: typeof fr = {
  title: 'Pairs',
  summary: 'Turn over the cards, read the words and find every pair.',
  learning: 'Learning the words for plants, animals and things, and training your visual memory.',
  rules: [
    'Turn over two cards at a time to find the ones that match.',
    'If the cards match, you win the pair and play again.',
    'If not, the cards turn back. With two players, it is the other player’s turn.',
    ['', 'With the keyboard, move the cursor with the arrow keys and press Enter to turn over a card.'],
    'In 3D, drag the table or a card that is face up to turn around the board. With two fingers, you can start anywhere.',
    ['', 'The view with the keyboard: Shift and the arrow keys turn it, the Home key puts it back, V switches between 3D and 2D.'],
  ],
  grid: 'Grid',
  cards: (count) => `${count} cards`,
  players: { label: 'Players', one: '1 player', two: '2 players' },
  view: 'View',

  faces: {
    pomme: 'apple', poire: 'pear', fleur: 'flower', arbre: 'tree', feuille: 'leaf', raisin: 'grapes',
    chat: 'cat', chien: 'dog', oiseau: 'bird', poisson: 'fish', lapin: 'rabbit', papillon: 'butterfly',
    maison: 'house', bateau: 'boat', cle: 'key', etoile: 'star', ballon: 'ball', parapluie: 'umbrella',
  },

  start: 'Turn over a card to start.',
  goOn: 'Turn over a card to go on.',
  turn: (player) => `Player ${player}, turn over a card.`,
  seen: (name) => `${capitalised(name)}! Find the same card.`,
  seenBy: (name, player) => `${capitalised(name)}! Player ${player}: same card.`,
  different: (first, second) => `Not the same: ${first} and ${second}.`,
  found: (name) => `Well done, a pair: ${name}!`,
  foundBy: (name, player) => `A pair: ${name}! Player ${player} plays again.`,

  all: (attempts) => `Well done! All the pairs in ${some(attempts, 'try', 'tries')}.`,
  draw: (each) => `A draw: ${some(each, 'pair', 'pairs')} each!`,
  wins: (player, first, second) => `Player ${player} wins: ${first} to ${second}!`,

  count: (attempts, found, of) => `Tries: ${attempts} · Pairs: ${found}/${of}`,
  player: (player) => `Player ${player}`,
  pairs: (count) => some(count, 'pair', 'pairs'),
  help: 'Drag the table to turn around it.',
};

export const texts = spoken({ fr, en });
