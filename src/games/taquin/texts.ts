import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { LevelId, ModeId, PicId } from './rules';

export const fr = {
  title: 'Taquin',
  summary: 'Fais glisser les tuiles en bois pour reconstituer le dessin ou l’ordre des nombres.',
  learning: 'Anticiper une suite de déplacements et repérer la position finale de chaque pièce.',
  rules: [
    ['Touche une tuile alignée avec le trou pour la glisser.', 'Appuie sur les flèches ou WASD pour glisser une tuile.'],
    'Plusieurs tuiles entre elle et le trou glissent d’un seul coup.',
    'Trois tailles : 3 × 3 (facile), 4 × 4 (moyen), 5 × 5 (difficile).',
    'Les numéros dans le coin aident même sans regarder le dessin.',
    'Indice montre une tuile à bouger. Un second appui la joue.',
    'Maintiens Image pour revoir le dessin entier.',
  ] as Words[],
  level: { label: 'Niveau', facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' } satisfies Record<'label' | LevelId, string>,
  mode: { label: 'Affichage', image: 'Image', nombres: 'Nombres' } satisfies Record<'label' | ModeId, string>,
  pic: { label: 'Dessin', phare: 'Phare en mer', ballon: 'Montgolfière', jardin: 'Brouette au jardin', train: 'Train de nuit' } satisfies Record<'label' | PicId, string>,
  view: 'Vue',
  buttons: { undo: 'Annuler', hint: 'Indice', peek: 'Image', reset: 'Refaire' },
  movesLabel: 'Coups',
  timeLabel: 'Temps',
  moves: (n: number) => `Coups : ${n}`,
  time: (t: string) => `Temps : ${t}`,
  clock: (seconds: number): string => {
    const total = Math.max(0, Math.floor(seconds));
    const min = Math.floor(total / 60);
    const sec = total % 60;
    return min > 0 ? `${min} min ${sec < 10 ? '0' : ''}${sec}` : `${sec} s`;
  },
  undoLeft: (n: number) => `Annul. : ${n}`,
  startImage: 'Reconstitue le dessin dans l’ordre.',
  startNumbers: 'Remets les nombres dans l’ordre.',
  slidOne: (v: number) => `Tuile ${v} glissée.`,
  slidMany: (k: number) => `${k} tuiles glissées.`,
  blocked: 'Cette tuile ne peut pas glisser.',
  undone: (left: number | null) => (left === null ? 'Coup annulé.' : `Coup annulé (${left} restant${left > 1 ? 's' : ''}).`),
  noUndo: 'Rien à annuler.',
  undoCap: 'Plus d’annulation.',
  hint: (v: number) => `Glisse la tuile ${v}.`,
  peeking: 'Voici le dessin entier.',
  reset: 'Nouveau départ.',
  won: (moves: number, time: string, stars: number) => `Bravo ! ${moves} coups en ${time} (${stars} ★).`,
  kept: (parts: string) => `Meilleurs coups : ${parts}.`,
  keptNames: { facile: 'facile', moyen: 'moyen', difficile: 'difficile' } satisfies Record<LevelId, string>,
  tutorial: [
    { text: 'Touche une tuile alignée pour en glisser plusieurs.', keys: 'Appuie sur une flèche ou WASD pour glisser.' },
    { text: 'Touche Annuler pour revenir d’un coup en arrière.', keys: 'Avec X, annule ton dernier coup.' },
    { text: 'Touche Indice pour voir quelle tuile glisser.', keys: 'Descends sur Indice pour voir quoi glisser.' },
    { text: 'Maintiens Image pour revoir le dessin entier.', keys: 'Maintiens Image pour revoir le dessin.' },
  ],
};

export const en: typeof fr = {
  title: 'Sliding Tiles',
  summary: 'Slide the wooden tiles back into place to rebuild the picture or number order.',
  learning: 'Planning a sequence of slides and picturing where each piece belongs.',
  rules: [
    ['Tap a tile lined up with the gap to slide it.', 'Press the arrows or WASD to slide a tile.'],
    'Several tiles between it and the gap slide together in one move.',
    'Three sizes: 3 × 3 (easy), 4 × 4 (medium), 5 × 5 (hard).',
    'Corner numbers let you play even without the picture.',
    'Hint highlights one tile to slide. Tap it again to play it.',
    'Hold Peek to see the whole picture.',
  ],
  level: { label: 'Level', facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  mode: { label: 'Display', image: 'Picture', nombres: 'Numbers' },
  pic: { label: 'Scene', phare: 'Lighthouse', ballon: 'Balloon', jardin: 'Garden', train: 'Night train' },
  view: 'View',
  buttons: { undo: 'Undo', hint: 'Hint', peek: 'Peek', reset: 'Reset' },
  movesLabel: 'Moves',
  timeLabel: 'Time',
  moves: (n) => `Moves: ${n}`,
  time: (t) => `Time: ${t}`,
  clock: (seconds) => {
    const total = Math.max(0, Math.floor(seconds));
    const min = Math.floor(total / 60);
    const sec = total % 60;
    return `${min}:${sec < 10 ? '0' : ''}${sec}`;
  },
  undoLeft: (n) => `Undo: ${n}`,
  startImage: 'Rebuild the picture in order.',
  startNumbers: 'Put the numbers back in order.',
  slidOne: (v) => `Slid tile ${v}.`,
  slidMany: (k) => `Slid ${k} tiles.`,
  blocked: 'That tile cannot slide.',
  undone: (left) => (left === null ? 'Move undone.' : `Move undone (${left} left).`),
  noUndo: 'Nothing to undo.',
  undoCap: 'No undos left.',
  hint: (v) => `Slide tile ${v}.`,
  peeking: 'Here is the whole picture.',
  reset: 'Fresh start.',
  won: (moves, time, stars) => `Well done! ${moves} moves in ${time} (${stars} ★).`,
  kept: (parts) => `Best moves: ${parts}.`,
  keptNames: { facile: 'easy', moyen: 'medium', difficile: 'hard' },
  tutorial: [
    { text: 'Tap a lined-up tile to slide several at once.', keys: 'Press an arrow or WASD to slide a tile.' },
    { text: 'Tap Undo to step back one move.', keys: 'Press X to undo your last move.' },
    { text: 'Tap Hint to see which tile to slide.', keys: 'Go down to Hint to see what to slide.' },
    { text: 'Hold Peek to look at the whole picture.', keys: 'Hold Peek to look at the picture.' },
  ],
};

export const texts = spoken({ fr, en });
