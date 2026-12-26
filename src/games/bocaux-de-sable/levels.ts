import beach from './beach';

export const modes = ['plage', 'hauts', 'secrets'] as const;
export const intros = ['aaab/bbba//', '+aaaab/bbba/cccd/dddc//*', '+aaAba/bbbc/ccca/ddde/eeEd/ffff//*'];

// Old slots, grouped by mode and interleaved by the shortest solver path.
// Keep these orders stable, as both the map and legacy round migration use them.
const order = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
  [0, 15, 1, 16, 2, 17, 18, 3, 4, 19, 20, 21, 22, 5, 6, 7, 8, 23, 24, 25, 9, 26, 10, 27, 11, 12, 28, 29, 13, 14],
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 15, 16, 10, 17, 18, 11, 19, 20, 21, 12, 13, 22, 23, 24, 25, 26, 27, 28, 29, 14],
] as const;
const offsets = [0, 15, 45];
export const fixed = order.map(list => list.length + 1);
export const modeOf = (value: string) => Math.max(0, modes.findIndex(mode => mode === value));
export const legacySlot = (mode: number, level: number) => offsets[mode] + order[mode][level - 2];

export function listedBoard(mode: number, level: number, part: unknown) {
  if (level === 1) return intros[mode];
  const slot = order[mode][level - 2];
  if (mode === 0) return beach[slot];
  const boards = part as readonly (readonly string[])[] | undefined;
  const board = boards?.[Math.floor(slot / 15)]?.[slot % 15];
  if (!board) throw new Error(`Missing sand boards for ${modes[mode]}`);
  return board;
}

export function oldRound(position: string) {
  const saved = /^([0-4])\/(\d{1,2})\/([012])\/([\s\S]*)$/.exec(position);
  if (!saved || Number(saved[2]) >= 15) return;
  const chapter = Number(saved[1]);
  const mode = chapter === 0 ? 0 : chapter <= 2 ? 1 : 2;
  const slot = 15 * chapter + Number(saved[2]) - offsets[mode];
  const level = order[mode].findIndex(value => value === slot) + 2;
  return { mode, level, priorWins: Number(saved[3]), log: saved[4] };
}
