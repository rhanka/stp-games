// Defects of the games already online, by game and by check. A listed one stays in every report, marked as known; any other is reported as new.
// Remove a line once the defect is repaired: the report names the lines that a run did not see. The checks are in docs/ERGONOMICS.md.
//
// Sources: the layout reports of the CI runs 51182217416, 51186868947 and 51189046492 (2D views only), the film of the last one, and for `shrink` and
// `canvas-target` a computation from the size of each board and its drawing calls. No report exists yet for the 3D view of Échecs.
import type { KnownDefects } from '../src/ergo/summary';

export const KNOWN: KnownDefects = {
  'aligne-4': {
    duplicate: 'the end panel repeats the status, “Les Ronds ont aligné quatre jetons.”',
  },
  briques: {
    small: 'level name at 10.8 px, message of the end at 11.6 px',
    duplicate: 'score, level name and end message, also shown by the page',
    shrink: 'the board keeps 39 % of its surface at the end',
    'canvas-target': '“Lancer la balle” is 40 px high; the bricks are not to be touched',
  },
  cascade: {
    shrink: 'the board keeps 43 % of its surface at the end',
  },
  dames: {
    small: 'square numbers at 10 px, “?” badge at 11 px',
    padding: 'square numbers and “?” badge against their edge',
    contrast: 'square numbers at 4.23:1',
    shrink: 'the board keeps 51 % of its surface at the end',
    'canvas-target': 'squares of 33 px',
  },
  demineur: {
    padding: 'label “Marquer”, 3.2 px from its edge',
    shrink: 'the board keeps 39 % of its surface at the end',
    'canvas-target': 'squares of 41, 35 and 33 px, by level',
  },
  echecs: {
    small: 'coordinates of the board at 9.2 px',
    padding: 'coordinates and “?” badge against their edge',
    covered: 'coordinates under the keyboard cursor',
    contrast: 'coordinates at 4.18:1 on a marked square',
    shrink: 'the board keeps 50 % of its surface at the end',
    'canvas-target': 'squares of 42 px in 2D; 41 x 34 px in 3D, which the checker does not see (docs/CORE_API.md)',
  },
  'jardin-des-nombres': {
    padding: 'number in the badge of a chosen tile, 3.8 px from its edge',
    shrink: 'the board keeps 41 % of its surface at the end',
  },
  paires: {
    small: 'status at 10 px, names of the pictures and of the players from 9.3 to 11.7 px',
    duplicate: 'the canvas repeats the whole status',
    padding: 'names of the pictures and number of pairs, down to 0.1 px from their edge',
    shrink: 'the board keeps 39 % of its surface at the end',
    'canvas-target': 'the line of the score is 34 px high; it is not to be touched',
  },
  'petit-saut': {
    small: 'signs of the distance at 11 px',
    padding: 'signs of the distance, 1.9 px from their edge',
    shrink: 'the board keeps 39 % of its surface at the end, 28 % with the long message seen on film',
    'canvas-target': 'signs, start message and scenery; they are not to be touched',
  },
  reversi: {
    small: '“Disque point” and “Disque losange” at 11.2 px',
    shrink: 'the board keeps 44 % of its surface at the end',
    'canvas-target': 'squares of 42 px',
  },
  serpent: {
    small: 'fruits, length and messages from 10 to 11.6 px',
    padding: 'messages, 2.8 and 3.5 px from their edge',
    shrink: 'the board keeps 39 % of its surface at the end',
    'canvas-target': 'squares of 15 px; they are not to be touched',
  },
  solitaire: {
    padding: 'number on a card, 2.8 px from its edge',
    shrink: 'the board keeps 41 % of its surface at the end',
  },
  sudoku: {
    shrink: 'the board keeps 40 % of its surface at the end',
    'canvas-target': 'squares and digits of 37 px in 9 x 9',
  },
};
