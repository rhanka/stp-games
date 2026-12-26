/**
 * Every sentence of the game, in French and in English.
 * A status fits on one line at 360 px: MAX_STATUS characters at most, with the longest name in it.
 */
import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { Button } from './board';
import type { LayoutId } from './layouts';
import type { Digit, Kind, SetId } from './tiles';

export const MAX_STATUS = 38;

type Named = Exclude<Kind, `${string}-${Digit}`>;

export interface Texts {
  title: string;
  summary: string;
  learning: string;
  rules: Words[];
  options: { layout: string; tiles: string; decor: string; view: string };
  layouts: Record<LayoutId, string>;
  sets: Record<SetId, string>;
  decors: Record<'salon' | 'laque' | 'doux', string>;
  size: (name: string, tiles: number) => string;
  buttons: Record<Button, string>;
  names: Record<Named, string>;
  pebbles: (count: Digit) => string;
  reeds: (count: Digit) => string;
  number: (digit: Digit) => string;
  start: string;
  /** Shown by the shell under the status until the first pair is gone. */
  help: { free: string; twin: string };
  picked: (name: string) => string;
  dropped: string;
  covered: string;
  squeezed: string;
  left: (pairs: number) => string;
  last: string;
  returned: string;
  shuffled: string;
  unshuffled: string;
  sureHint: string;
  unsureHint: string;
  table: string;
  nothingToUndo: string;
  stuck: string;
  won: string;
  outcome: (pairs: number, hints: number, shuffles: number) => string;
}

export const fr: Texts = {
  title: 'Tuiles jumelles',
  summary: 'Un mahjong en solitaire : retire les tuiles deux par deux jusqu’à vider la table.',
  learning: 'Observer, comparer des dessins et prévoir l’effet de chaque choix sur la suite.',
  rules: [
    'Touche deux tuiles au dessin identique pour les retirer.',
    'Une tuile est libre si rien n’est posé dessus et si son côté gauche ou droit est dégagé. Les tuiles libres sont claires et encadrées.',
    'Chaque partie peut être gagnée. S’il ne reste plus de paire, mélange les tuiles ou reviens en arrière, autant que tu veux.',
    'L’indice montre une paire. Quand il la dit sûre, elle mène à la fin.',
    'Avec les images et 24 ou 36 tuiles, chaque dessin n’est là que deux fois : aucun choix ne peut bloquer la partie.',
    ['', 'Au clavier : flèches pour choisir, Entrée pour jouer, Retour arrière pour reposer la tuile ou annuler.'],
  ],
  options: { layout: 'Plateau', tiles: 'Tuiles', decor: 'Décor', view: 'Vue' },
  layouts: {
    nid: 'Nid', escargot: 'Escargot', papillon: 'Papillon', pont: 'Pont', volcan: 'Volcan', sapin: 'Sapin', moulin: 'Moulin',
    citadelle: 'Citadelle', montagne: 'Montagne',
  },
  sets: { images: 'Images faciles', familles: 'Grandes familles' },
  decors: { salon: 'Salon classique', laque: 'Laque & ardoise', doux: 'Bois tendre' },
  size: (name, tiles) => `${name}, ${tiles} tuiles`,
  buttons: { undo: 'Annuler', hint: 'Indice', shuffle: 'Mélanger' },
  names: {
    nord: 'Vent du nord', est: 'Vent d’est', sud: 'Vent du sud', ouest: 'Vent d’ouest', soleil: 'Soleil', lune: 'Lune', etoile: 'Étoile',
    tulipe: 'Tulipe', marguerite: 'Marguerite', coquelicot: 'Coquelicot', clochette: 'Clochette',
    chat: 'Chat', lapin: 'Lapin', ours: 'Ours', poisson: 'Poisson', poussin: 'Poussin', grenouille: 'Grenouille',
    pomme: 'Pomme', poire: 'Poire', cerises: 'Cerises', banane: 'Banane', raisin: 'Raisin', fraise: 'Fraise',
    rond: 'Rond', carre: 'Carré', triangle: 'Triangle', losange: 'Losange', coeur: 'Cœur',
  },
  pebbles: (count) => (count === 1 ? '1 galet' : `${count} galets`),
  reeds: (count) => (count === 1 ? '1 roseau' : `${count} roseaux`),
  number: (digit) => `Nombre ${digit}`,
  start: 'Trouve deux tuiles claires identiques.',
  help: { free: 'Une tuile claire a un côté dégagé et rien au-dessus.', twin: 'Touche la même image, sur une autre tuile claire.' },
  picked: (name) => `${name} : où est son double ?`,
  dropped: 'Tuile reposée.',
  covered: 'Bloquée : une tuile est posée dessus.',
  squeezed: 'Bloquée à gauche et à droite.',
  left: (pairs) => `Bravo ! Encore ${pairs} paires.`,
  last: 'Bravo ! Plus qu’une paire.',
  returned: 'Les deux tuiles sont revenues.',
  shuffled: 'Tuiles mélangées : c’est reparti !',
  unshuffled: 'Les tuiles reprennent leur place.',
  sureHint: 'Paire sûre : ses coins sont marqués.',
  unsureHint: 'Une paire libre, mais pas sûre.',
  table: 'Touche une tuile claire.',
  nothingToUndo: 'Rien à annuler pour l’instant.',
  stuck: 'Plus de paire : mélange ou annule.',
  won: 'La table est vide, bravo !',
  outcome: (pairs, hints, shuffles) => {
    const help = [
      ...(hints > 0 ? [`${hints} indice${hints > 1 ? 's' : ''}`] : []),
      ...(shuffles > 0 ? [`${shuffles} mélange${shuffles > 1 ? 's' : ''}`] : []),
    ];
    return `Bravo, tu as réuni les ${pairs} paires, ${help.length > 0 ? `avec ${help.join(' et ')}` : 'sans aucune aide'} !`;
  },
};

export const en: Texts = {
  title: 'Twin Tiles',
  summary: 'Mahjong solitaire: take the tiles away two by two until the table is empty.',
  learning: 'Observe, compare drawings and foresee what each choice does to the rest.',
  rules: [
    'Touch two tiles with the same drawing to take them away.',
    'A tile is free when nothing lies on it and its left or right side is open. Free tiles are bright and framed.',
    'Every game can be won. When no pair is left, shuffle the tiles or go back, as often as you like.',
    'The hint shows a pair. When it calls it safe, it leads to the end.',
    'With the pictures and 24 or 36 tiles, each drawing is there only twice: no choice can block the game.',
    ['', 'On a keyboard: arrows to choose, Enter to play, Backspace to put the tile back or undo.'],
  ],
  options: { layout: 'Board', tiles: 'Tiles', decor: 'Style', view: 'View' },
  layouts: {
    nid: 'Nest', escargot: 'Snail', papillon: 'Butterfly', pont: 'Bridge', volcan: 'Volcano', sapin: 'Fir tree', moulin: 'Windmill',
    citadelle: 'Citadel', montagne: 'Mountain',
  },
  sets: { images: 'Easy pictures', familles: 'Great families' },
  decors: { salon: 'Classic parlour', laque: 'Lacquer & slate', doux: 'Soft wood' },
  size: (name, tiles) => `${name}, ${tiles} tiles`,
  buttons: { undo: 'Undo', hint: 'Hint', shuffle: 'Shuffle' },
  names: {
    nord: 'North wind', est: 'East wind', sud: 'South wind', ouest: 'West wind', soleil: 'Sun', lune: 'Moon', etoile: 'Star',
    tulipe: 'Tulip', marguerite: 'Daisy', coquelicot: 'Poppy', clochette: 'Bluebell',
    chat: 'Cat', lapin: 'Rabbit', ours: 'Bear', poisson: 'Fish', poussin: 'Chick', grenouille: 'Frog',
    pomme: 'Apple', poire: 'Pear', cerises: 'Cherries', banane: 'Banana', raisin: 'Grapes', fraise: 'Strawberry',
    rond: 'Circle', carre: 'Square', triangle: 'Triangle', losange: 'Diamond', coeur: 'Heart',
  },
  pebbles: (count) => (count === 1 ? '1 pebble' : `${count} pebbles`),
  reeds: (count) => (count === 1 ? '1 reed' : `${count} reeds`),
  number: (digit) => `Number ${digit}`,
  start: 'Find two bright tiles that match.',
  help: { free: 'A bright tile has an open side and nothing on top.', twin: 'Touch the same drawing on another bright tile.' },
  picked: (name) => `${name}: where is its twin?`,
  dropped: 'Tile put back.',
  covered: 'Blocked: a tile lies on it.',
  squeezed: 'Blocked: open its left or right side.',
  left: (pairs) => `Well done! ${pairs} pairs to go.`,
  last: 'Well done! One pair to go.',
  returned: 'Both tiles are back.',
  shuffled: 'Tiles shuffled: off we go again!',
  unshuffled: 'The tiles are back in their places.',
  sureHint: 'A safe pair: its corners are marked.',
  unsureHint: 'A free pair, but not a safe one.',
  table: 'Touch a bright tile.',
  nothingToUndo: 'Nothing to undo yet.',
  stuck: 'No pair left: shuffle or undo.',
  won: 'The table is empty, well done!',
  outcome: (pairs, hints, shuffles) => {
    const help = [
      ...(hints > 0 ? [`${hints} hint${hints > 1 ? 's' : ''}`] : []),
      ...(shuffles > 0 ? [`${shuffles} shuffle${shuffles > 1 ? 's' : ''}`] : []),
    ];
    return `Well done, you matched all ${pairs} pairs, ${help.length > 0 ? `with ${help.join(' and ')}` : 'without any help'}!`;
  },
};

export function nameOf(texts: Texts, kind: Kind): string {
  const [family, digit] = kind.split('-');
  if (digit === undefined) return texts.names[kind as Named];
  const count = Number(digit) as Digit;
  return (family === 'galet' ? texts.pebbles : family === 'roseau' ? texts.reeds : texts.number)(count);
}

export const texts = spoken({ fr, en });
