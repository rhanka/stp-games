import type { TutorialStep } from '../../core/contract';
import { drop, emptyBoard, type Board } from './rules';

/** Board after the columns played in turn, the Ronds first: '334' is a Rond, a Croix on top of it, then a Rond. */
export function replay(columns: string): Board {
  return [...columns].reduce((board, column, turn) => drop(board, Number(column), turn % 2 === 0 ? 1 : 2), emptyBoard());
}

const options = { mode: 'duo' }; // no move of the computer between two steps

/** Column of the grid with the room above it, in logical units. */
const column = (index: number) => ({ x: index * 48, y: 0, width: 48, height: 344 });

export const tutorial: TutorialStep[] = [
  {
    text: 'Touchez une colonne : le jeton tombe tout en bas.',
    keys: 'Au clavier : flèches gauche et droite, puis Entrée.',
    start: { options },
    target: column(3),
    action: 'drop',
  },
  {
    text: 'Quatre jetons alignés gagnent : complétez la ligne.',
    start: { options, prepared: '162635' },
    target: column(4),
    action: 'align',
  },
  {
    text: 'La diagonale compte aussi, comme la colonne.',
    start: { options, prepared: '0112263323' },
    target: column(3),
    action: 'align',
  },
  {
    text: 'Les Croix en ont trois : bloquez la colonne.',
    start: { options, prepared: '031353' },
    target: column(3),
    action: 'block',
  },
];
