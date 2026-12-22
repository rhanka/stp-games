/**
 * Categories, pictures, educational tags and energy of the games written before the contract had them, in one place, so that
 * their directories do not change. A newer game declares them itself; what a game declares always wins over this file.
 */
import type { Action, Category, CoverRound, Energy, GameCover } from '../../core/contract';

interface ExistingGame {
  categories: readonly Category[];
  educational: boolean;
  energy: Energy;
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

/** Opening moves, from one square to the next, in the usual numbering of 1 to 50. The first captures are included. */
const DRAUGHTS_MOVES = [[32, 28], [19, 23], [28, 19], [14, 23], [37, 32], [10, 14], [41, 37], [14, 19], [35, 30], [20, 25]];

/** A calm opening of chess, up to the castling of White. */
const CHESS_MOVES = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'f8c5', 'e1g1', 'g8f6', 'd2d3', 'd7d6'];

/** Columns to move each piece by, negative to the left. */
const CASCADE_SHIFTS = [-4, 3, 0, -2, 4, -4, 2];

export const existingGames: Readonly<Record<string, ExistingGame>> = {
  'aligne-4': {
    categories: ['reflexion'],
    // Seeing the threats of the other player and planning a double one is reasoning, and nothing depends on speed.
    educational: true,
    energy: 'calm',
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
    // Mostly aiming and reflexes: the angles are felt, not worked out.
    educational: false,
    energy: 'lively',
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
    // Turning pieces trains the eye, but the falling pace decides the game more than thinking does.
    educational: false,
    energy: 'very-lively',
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
  dames: {
    categories: ['reflexion'],
    // Every capture has to be calculated several moves ahead, with all the time needed.
    educational: true,
    energy: 'calm',
    cover: {
      options: { opponent: 'duo' },
      area: { x: 0, y: 40, size: 336 },
      play({ tap, wait }) {
        const touch = (square: number) => {
          const row = Math.floor((square - 1) / 5);
          const column = ((square - 1) % 5) * 2 + (row % 2 === 0 ? 1 : 0);
          tap(3 + (column + 0.5) * 33, 43 + (row + 0.5) * 33);
        };
        for (const [from, to] of DRAUGHTS_MOVES) {
          touch(from);
          touch(to);
          wait(0.8);
        }
        touch(33); // shows where this piece can go
      },
    },
  },
  echecs: {
    categories: ['reflexion'],
    // Comparing moves and guessing the plan of the other player is reasoning, with all the time needed.
    educational: true,
    energy: 'calm',
    cover: {
      options: { mode: 'duo' },
      area: { x: 0, y: 46, size: 328 },
      play({ tap, wait }) {
        const touch = (square: string) => tap(('abcdefgh'.indexOf(square[0]) + 0.5) * 41, 46 + (8 - Number(square[1]) + 0.5) * 41);
        for (const move of CHESS_MOVES) {
          touch(move.slice(0, 2));
          touch(move.slice(2));
          wait(0.3);
        }
        touch('c4'); // shows where the bishop can go
      },
    },
  },
  'jardin-des-nombres': {
    categories: ['calcul', 'reflexion'],
    // Every move is an addition or a multiplication.
    educational: true,
    energy: 'calm',
    cover: {
      area: { x: 20, y: 64, size: 321 },
      play({ press, wait }) {
        // 1 + 1 + 2 + 3 reaches the first target, 7: the four tiles are shown while they flower.
        for (const direction of ['down', 'down', 'left', 'left'] as const) {
          press(direction);
          press('primary');
        }
        wait(0.3);
      },
    },
  },
  paires: {
    categories: ['memoire', 'cartes'],
    // Trains the memory, and each card teaches a word to read.
    educational: true,
    energy: 'calm',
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
    // Rhythm and reflexes, played for fun: decided by the owner.
    educational: false,
    energy: 'lively',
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
    // Corners and mobility reward planning, with all the time needed.
    educational: true,
    energy: 'calm',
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
    // Mostly speed and reflexes on a grid.
    educational: false,
    energy: 'lively',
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
