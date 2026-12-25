import type { FamilyTexts } from '../../boards/types';
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'La percée',
  summary: 'Traverse le plateau le premier ou prends tous les pions adverses.',
  learning: 'Avancer en groupe, protéger ses pions et repérer une percée décisive.',
  rules: [
    'Chaque camp place deux rangées de pions sur le plateau de huit cases sur huit.',
    'Un pion avance d’une case en avant, tout droit ou en diagonale.',
    'Il ne peut prendre qu’en diagonale, jamais tout droit, et la prise n’est pas obligatoire.',
    'Une case droite occupée bloque l’avancée tout droit.',
    'Le premier pion qui atteint la dernière rangée gagne, ou celui qui prend tous les pions adverses.',
  ],
  reasons: {
    breakthrough: 'dernière rangée atteinte',
    captured: 'tous les pions adverses pris',
  },
  sides: {
    names: ['Noirs', 'Blancs'] as readonly [string, string],
    goals: ['Atteins la rangée du haut.', 'Atteins la rangée du bas.'] as readonly [string, string],
    wins: ['Les Noirs gagnent', 'Les Blancs gagnent'] as readonly [string, string],
  },
  move: 'avance un pion',
  left: (count: number) => `Pions : ${count}`,
  winsMove: 'Ce coup gagne la partie.',
  takes: 'Ce coup prend un pion adverse.',
  pushes: 'Ce pion file vers le but.',
  tutorial: {
    start: ['Touche ce pion pour voir où il peut aller.', 'Vise ce pion avec les flèches, puis Entrée.'],
    advance: 'Avance d’une case tout droit ou en diagonale.',
    capture: 'Prends un pion adverse en diagonale, sans obligation.',
    goal: 'Atteins la dernière rangée pour gagner la partie.',
  },
};

export const en: typeof fr = {
  title: 'Breakthrough',
  summary: 'Reach the far row first or capture every opponent pawn.',
  learning: 'Advancing in pairs, protecting pawns and spotting an unstoppable break.',
  rules: [
    'Each side places two rows of pawns on an eight by eight board.',
    'A pawn moves one square forward, straight or diagonally.',
    'It captures only diagonally, never straight, and capturing is never forced.',
    'A straight square that is occupied blocks moving straight ahead.',
    'The first pawn to reach the last row wins, or whoever takes all opponent pawns.',
  ],
  reasons: {
    breakthrough: 'last row reached',
    captured: 'all opponent pawns captured',
  },
  sides: {
    names: ['Black', 'White'],
    goals: ['Reach the top row.', 'Reach the bottom row.'],
    wins: ['Black wins', 'White wins'],
  },
  move: 'move a pawn',
  left: (count) => `Pawns: ${count}`,
  winsMove: 'This move wins the game.',
  takes: 'This captures an opponent pawn.',
  pushes: 'This pawn heads for the goal.',
  tutorial: {
    start: ['Tap this pawn to see where it can go.', 'Aim at this pawn with the arrows, then Enter.'],
    advance: 'Move one square forward, straight or diagonally.',
    capture: 'Capture an opponent pawn diagonally, never forced.',
    goal: 'Reach the last row to win the game.',
  },
};

export const texts = spoken({ fr, en } satisfies Record<'fr' | 'en', FamilyTexts>);
