import type { FamilyTexts } from '../../boards/types';
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'Le morpion gigogne',
  summary: 'Ta case choisit dans quelle petite grille l’autre doit jouer.',
  learning: 'Anticiper le coup suivant et garder le choix de la grille.',
  rules: [
    'La grande grille contient neuf petites grilles de trois cases sur trois.',
    'La case où tu joues envoie l’autre dans la petite grille placée au même endroit.',
    'Si cette petite grille est déjà gagnée ou pleine, il choisit n’importe quelle grille ouverte.',
    'Aligne trois petites grilles gagnées pour remporter la partie.',
    'Plus aucune petite grille ouverte et pas d’alignement : celui qui en a le plus gagne. À égalité, partie nulle.',
  ],
  reasons: {
    line: 'trois petites grilles alignées',
    more: 'plus de petites grilles gagnées',
    draw: 'même nombre de petites grilles',
  },
  sides: {
    names: ['Noirs', 'Blancs'] as readonly [string, string],
    goals: ['Aligne trois petites grilles.', 'Aligne trois petites grilles.'] as readonly [string, string],
    wins: ['Les Noirs gagnent', 'Les Blancs gagnent'] as readonly [string, string],
  },
  place: 'pose un pion',
  free: 'choisis une grille libre',
  inPlay: (count: number) => `Grilles : ${count}`,
  winsSub: 'Ce coup gagne la petite grille.',
  blocksSub: 'Ce coup bloque la petite grille.',
  sendsFree: 'Ce coup laisse la grille libre.',
  tutorial: {
    start: ['Touche une case pour poser ton pion.', 'Vise une case avec les flèches, puis Entrée.'],
    forced: 'La place de ta case choisit la petite grille de l’autre.',
    win: 'Gagne cette petite grille en alignant trois pions.',
    free: 'La grille visée est gagnée : joue où tu veux.',
  },
};

export const en: typeof fr = {
  title: 'Nested Noughts',
  summary: 'Your square chooses which small grid the other must play in.',
  learning: 'Thinking one move ahead and keeping control of the active grid.',
  rules: [
    'The big grid holds nine small grids of three by three squares.',
    'The square you play sends the other player to the matching small grid.',
    'If that small grid is already won or full, any open grid can be played.',
    'Line up three won small grids to win the game.',
    'No small grid left open and no line: the player with more of them wins. Equal counts are a draw.',
  ],
  reasons: {
    line: 'three small grids in a line',
    more: 'more small grids won',
    draw: 'same count of small grids',
  },
  sides: {
    names: ['Black', 'White'],
    goals: ['Line up three small grids.', 'Line up three small grids.'],
    wins: ['Black wins', 'White wins'],
  },
  place: 'place a token',
  free: 'pick any open grid',
  inPlay: (count) => `Grids: ${count}`,
  winsSub: 'This move wins the small grid.',
  blocksSub: 'This move blocks the small grid.',
  sendsFree: 'This gives a free grid choice.',
  tutorial: {
    start: ['Tap a square to place your token.', 'Aim with the arrow keys, then press Enter.'],
    forced: 'The place of your square picks the small grid of the other.',
    win: 'Win this small grid by lining up three tokens.',
    free: 'The sent grid is won: play in any open grid.',
  },
};

export const texts = spoken({ fr, en } satisfies Record<'fr' | 'en', FamilyTexts>);
