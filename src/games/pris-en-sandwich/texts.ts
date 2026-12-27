import type { FamilyTexts } from '../../boards/types';
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'Pris en sandwich',
  summary: 'Encercle les pierres adverses en ligne droite ou dans un angle jusqu’à réduire le camp opposé à trois pierres.',
  learning: 'Anticiper les alignements, tendre un piège sur deux axes et protéger ses angles.',
  rules: [
    'Chaque camp place dix pierres sur le plateau de huit cases sur huit.',
    'Glisse une de tes pierres en ligne droite, horizontalement ou verticalement, sans sauter.',
    'Encercle une ou plusieurs pierres adverses entre deux des tiennes, ou dans un angle, pour les capturer.',
    'Une pierre qui se glisse elle-même entre deux adversaires est en sécurité et n’est jamais prise.',
    'Tu gagnes en réduisant l’adversaire à trois pierres ou en le bloquant.',
    'La partie est nulle à la troisième position identique.',
    'Après quarante coups sans prise, une avance d’au moins trois pierres gagne ; sinon, elle est nulle.',
  ],
  reasons: {
    captured: 'adversaire réduit à trois pierres',
    blocked: 'plus aucun coup possible',
    repetition: 'position répétée trois fois',
    count: 'au moins trois pierres d’avance après quarante coups sans prise',
    quiet: 'quarante coups sans prise',
  },
  sides: {
    names: ['Obsidienne', 'Albâtre'] as readonly [string, string],
    goals: ['Réduis l’adversaire à trois pierres.', 'Réduis l’adversaire à trois pierres.'] as readonly [string, string],
    wins: ['Obsidienne gagne', 'Albâtre gagne'] as readonly [string, string],
  },
  move: 'glisse une pierre',
  land: 'choisis l’arrivée',
  left: (count: number) => `Pierres : ${count}`,
  winsMove: 'Ce coup gagne la partie.',
  takesOne: 'Ce coup capture une pierre.',
  takesMany: (count: number) => `Ce coup capture ${count} pierres.`,
  cornerTake: 'Coince la pierre dans l’angle.',
  safeBetween: 'Entre deux ennemis : sans danger.',
  pushes: 'Cette pierre contrôle le centre.',
  repositions: 'Cette pierre se déplace sans prise.',
  tutorial: {
    start: ['Touche cette pierre noire pour la préparer.', 'Vise cette pierre noire, puis Entrée.'],
    slide: 'Fais glisser la pierre sur une case libre.',
    capture: 'Encercle la pierre blanche entre deux noires.',
    safe: 'Glisser entre deux adversaires ne te capture pas.',
    corner: 'Coince la pierre blanche dans son angle.',
  },
};

export const en: typeof fr = {
  title: 'Sandwiched',
  summary: 'Trap opposing stones along a line or in a corner until only three remain on the other side.',
  learning: 'Reading straight lines, setting two-axis traps and guarding the four corners.',
  rules: [
    'Each side places ten stones on the eight by eight board.',
    'Slide one of your stones straight along empty squares, horizontally or vertically, without jumping.',
    'Trap one or more enemy stones between two of yours, or in a corner, to capture them.',
    'A stone that moves by itself between two enemy stones is safe and is never captured.',
    'You win by reducing your opponent to three stones or blocking every move.',
    'The game is a draw on the third identical position.',
    'After forty moves without a capture, a lead of at least three stones wins; otherwise it is a draw.',
  ],
  reasons: {
    captured: 'opponent reduced to three stones',
    blocked: 'no legal move left',
    repetition: 'same position repeated three times',
    count: 'at least three stones ahead after forty moves without a capture',
    quiet: 'forty moves without a capture',
  },
  sides: {
    names: ['Obsidian', 'Alabaster'],
    goals: ['Reduce your foe to three stones.', 'Reduce your foe to three stones.'],
    wins: ['Obsidian wins', 'Alabaster wins'],
  },
  move: 'slide a stone',
  land: 'pick a square',
  left: (count) => `Stones: ${count}`,
  winsMove: 'This move wins the game.',
  takesOne: 'This captures one stone.',
  takesMany: (count) => `This captures ${count} stones.`,
  cornerTake: 'Clamps the stone in the corner.',
  safeBetween: 'Between two enemies: safe.',
  pushes: 'This stone controls the centre.',
  repositions: 'This stone moves without a capture.',
  tutorial: {
    start: ['Tap this black stone to pick it up.', 'Aim at this black stone, then Enter.'],
    slide: 'Slide the stone along an empty line.',
    capture: 'Trap the white stone between two black ones.',
    safe: 'Sliding between two enemies never captures you.',
    corner: 'Clamp the white stone in its corner.',
  },
};

export const texts = spoken({ fr, en } satisfies Record<'fr' | 'en', FamilyTexts>);
