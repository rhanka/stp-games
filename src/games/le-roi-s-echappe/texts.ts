import type { FamilyTexts } from '../../boards/types';
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'Le roi s’échappe',
  summary: 'Mène le roi vers une porte de coin, ou prends-le entre deux ennemis en ligne ou en colonne (un coin ou le milieu vide compte comme un ennemi).',
  learning: 'Anticiper les lignes de fuite, coordonner un siège et fermer les issues.',
  rules: [
    'Les assiégeants commencent : ils sont huit contre le roi et ses quatre gardes.',
    'Chaque pièce glisse en ligne ou en colonne d’autant de cases libres qu’elle veut, sans jamais sauter.',
    'Seul le roi peut s’arrêter sur la case du milieu ou sur un coin ; les autres traversent le milieu vide sans s’y poser.',
    'Toute pièce, le roi compris, est prise quand un adversaire l’enferme entre deux ennemis, en ligne ou en colonne, partout sur le plateau. Le roi ne prend jamais et n’aide pas à prendre.',
    'Les coins et le milieu vide comptent comme un ennemi pour les deux camps, même contre le roi. Passer volontairement entre deux ennemis ne fait rien.',
    'Le roi gagne en atteignant un coin. Un camp qui ne peut plus jouer perd. Reproduire une même position une troisième fois est interdit ; sans autre coup, la partie est nulle. Après cent coups chacun, la partie est nulle.',
  ],
  reasons: {
    escaped: 'un coin est atteint',
    captured: 'le roi est pris entre deux ennemis',
    blocked: 'plus aucun coup possible',
    repetition: 'troisième répétition impossible',
    limit: 'cent coups joués de chaque côté',
  },
  sides: {
    names: ['Les assiégeants', 'Le roi'] as readonly [string, string],
    choose: 'Ton camp',
    goals: ['Prends le roi entre deux ennemis !', 'Atteins un coin !'] as readonly [string, string],
    wins: ['Les assiégeants gagnent', 'Le roi gagne'] as readonly [string, string],
  },
  pick: 'choisis une pièce',
  land: 'vise une case',
  left: (count: number) => `Pièces : ${count}`,
  escapes: 'Ce coup atteint un coin.',
  takesKing: 'Ce coup prend le roi entre deux ennemis.',
  takes: 'Ce coup prend une pièce.',
  blocks: 'Ce coup ferme un coin.',
  threatens: 'Ce coup menace le roi.',
  tutorial: {
    start: ['Touche cet assiégeant pour voir ses cases libres.', 'Vise cet assiégeant avec les flèches, puis Entrée.'],
    slide: 'Glisse en ligne droite sans traverser de pièce.',
    capture: 'Prends le garde en l’enfermant entre deux pièces.',
    cornerCapture: 'Un coin compte comme un ennemi : prends le garde !',
    kingCapture: 'Le roi est pris comme un garde, entre deux assiégeants.',
    escape: 'Amène le roi sur une porte de coin pour gagner !',
  },
};

export const en: typeof fr = {
  title: 'The King Escapes',
  summary: 'Lead the king to a corner gate, or trap him between two enemies on a row or column (a corner or the empty middle counts as an enemy).',
  learning: 'Reading escape lanes, coordinating a siege and closing every exit.',
  rules: [
    'The besiegers start: eight pieces against the king and his four guards.',
    'Every piece slides along a row or column any number of free cells, never through a piece.',
    'Only the king may stop on the middle cell or on a corner; the others may cross the empty middle without stopping there.',
    'Every piece, the king included, is captured when trapped between two enemies on a row or column, anywhere on the board. The king never captures and does not help to capture.',
    'Corners and the empty middle count as an enemy for both sides, even against the king. Moving between two enemies is safe.',
    'The king wins by reaching a corner. A side that cannot move loses. Repeating the same position a third time is forbidden; with no other move, it is a draw. After one hundred moves each, it is a draw.',
  ],
  reasons: {
    escaped: 'a corner is reached',
    captured: 'the king is trapped between two enemies',
    blocked: 'no move left',
    repetition: 'third repetition not allowed',
    limit: 'one hundred moves each side',
  },
  sides: {
    names: ['The besiegers', 'The king'],
    choose: 'Your side',
    goals: ['Trap the king between two enemies!', 'Reach a corner!'],
    wins: ['The besiegers win', 'The king wins'],
  },
  pick: 'pick a piece',
  land: 'pick where to go',
  left: (count) => `Pieces: ${count}`,
  escapes: 'This move reaches a corner.',
  takesKing: 'This move traps the king between two enemies.',
  takes: 'This move captures a piece.',
  blocks: 'This move closes a corner.',
  threatens: 'This move threatens the king.',
  tutorial: {
    start: ['Tap this besieger to see where it can slide.', 'Aim at this besieger with the arrows, then Enter.'],
    slide: 'Slide in a straight line without jumping a piece.',
    capture: 'Capture the guard between two of your pieces.',
    cornerCapture: 'A corner counts as an enemy: take the guard!',
    kingCapture: 'The king is taken like a guard, between two besiegers.',
    escape: 'Bring the king to a corner gate to win!',
  },
};

export const texts = spoken({ fr, en } satisfies Record<'fr' | 'en', FamilyTexts>);
