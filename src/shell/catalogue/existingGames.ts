/**
 * Categories and pictures of the games written before the contract had them, in one place, so that their directories
 * do not change. A newer game declares both itself; what a game declares always wins over this file.
 */
import type { Action, Category, CoverRound, GameCover } from '../../core/contract';

interface ExistingGame {
  categories: readonly Category[];
  cover: GameCover;
}

const press = (round: CoverRound, action: Action, times = 1) => {
  for (let i = 0; i < times; i++) round.press(action);
};

/** Turns of the snake, with the number of steps of 1/60 s before the next one. It eats nine fruits. */
const SNAKE_ROUTE: readonly (readonly [Action, number])[] = [
  ['right', 23], ['up', 68], ['left', 22], ['down', 75], ['right', 38], ['down', 52], ['right', 15],
  ['up', 135], ['left', 98], ['down', 105], ['right', 90], ['up', 30], ['left', 40],
];

/** Columns to move each piece by, negative to the left. */
const CASCADE_SHIFTS = [-4, 3, 0, -2, 4, -4, 2];

export const existingGames: Readonly<Record<string, ExistingGame>> = {
  'aligne-4': {
    categories: ['reflexion'],
    cover: {
      options: { mode: 'duo' },
      area: { x: 0, y: 8, size: 336 },
      play({ tap, wait }) {
        for (const column of [3, 3, 2, 4, 4, 2, 3, 1, 5, 3, 2, 5, 1]) {
          tap((column + 0.5) * 48, 200);
          wait(0.8);
        }
      },
    },
  },
  briques: {
    categories: ['adresse'],
    cover: {
      area: { x: 0, y: 56, size: 360 },
      play({ press, wait }) {
        press('primary');
        wait(0.8);
      },
    },
  },
  cascade: {
    categories: ['reflexion', 'adresse'],
    cover: {
      options: { pace: 'calm' },
      area: { x: 8, y: 188, size: 240 },
      play(round) {
        for (const shift of CASCADE_SHIFTS) {
          press(round, shift < 0 ? 'left' : 'right', Math.abs(shift));
          round.press('primary');
          round.wait(1);
        }
      },
    },
  },
  'jardin-des-nombres': {
    categories: ['calcul', 'reflexion'],
    cover: {
      area: { x: 8, y: 100, size: 344 },
      play({ tap, wait }) {
        // 1 + 1 + 2 + 3 reaches the first target, 7: the four tiles are shown while they flower.
        for (const [column, row] of [[2, 3], [2, 4], [1, 4], [0, 4]]) tap(16 + (column + 0.5) * 65.6, 108 + (row + 0.5) * 65.6);
        wait(0.3);
      },
    },
  },
  paires: {
    categories: ['memoire', 'cartes'],
    cover: {
      seed: 2,
      area: { x: 0, y: 74, size: 360 },
      play({ tap, wait }) {
        // Three pairs, then a single card.
        for (const card of [1, 3, 4, 6, 7, 8, 0]) tap(67 + (card % 3) * 113, 142 + Math.floor(card / 3) * 137);
        wait(1);
      },
    },
  },
  'petit-saut': {
    categories: ['adresse'],
    cover: {
      seed: 5,
      area: { x: 0, y: 90, size: 360 },
      play(round) {
        for (let hop = 0; hop < 5; hop++) {
          round.press('up');
          round.wait(0.3);
        }
      },
    },
  },
  reversi: {
    categories: ['reflexion'],
    cover: {
      options: { mode: 'duo' },
      area: { x: 0, y: 80, size: 360 },
      play(round) {
        for (let move = 0; move < 16; move++) {
          press(round, 'secondary', (move % 3) + 1); // goes to the next legal square
          round.press('primary');
          round.wait(1);
        }
      },
    },
  },
  serpent: {
    categories: ['adresse', 'reflexion'],
    cover: {
      seed: 12,
      area: { x: 130, y: 190, size: 200 },
      play({ press, wait }) {
        for (const [direction, steps] of SNAKE_ROUTE) {
          press(direction);
          wait(steps / 60);
        }
      },
    },
  },
};
