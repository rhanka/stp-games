/** The letters of the signs, drawn by hand: lines on a grid 4 wide and 6 high. Only those that the words need. */
import type { Mason, Paint, V } from './mason';

const LINES: Readonly<Record<string, string>> = {
  A: '002640,1333', B: '0006364533034241300,0333', C: '4536160501103041', D: '00062644422000', E: '46060040,0333', F: '460600,0333', G: '453616050110304143,4323', H: '0006,4046,0343', I: '2026',
  J: '46411001', K: '0006,4603,1340', L: '060040', M: '0006234640', N: '00064046', O: '100105163645413010', P: '00063645443303', Q: '100105163645413010,2240', R: '00063645443303,2340', S: '453616050413334241301001',
  T: '0646,2620', U: '060110304146', V: '062046', W: '0610233046', X: '0046,0640', Y: '062346,2320', Z: '06460040', É: '46060040,0333,1728', Ô: '100105163645413010,172837',
};
const STROKES = Object.fromEntries(Object.entries(LINES).map(([letter, lines]) => [letter, lines.split(',').map((line) => [...line].map(Number))]));

const STEP = 0.95;
/** Whether every letter of a word can be drawn. */
export const canWrite = (word: string): boolean => [...word].every((letter) => letter in STROKES);
/** Metres from the first line to the last one. */
export const widthOf = (word: string, size: number): number => (word.length * STEP - 0.28) * size;
/** `at` places a point of the word: to the right of its start, and above its foot. `down` writes one letter under the other. */
export function write(m: Mason, word: string, size: number, thick: number, paint: Paint, out: V, at: (u: number, v: number) => V, down = false): void {
  const grid = size / 6;
  for (const [i, letter] of [...word].entries()) for (const line of STROKES[letter] ?? []) for (let k = 0; k + 3 < line.length; k += 2) {
    const [ou, ov] = down ? [0, -i * size * 1.35] : [i * size * STEP, 0];
    const [ax, ay, bx, by] = [line[k] * grid + ou, line[k + 1] * grid + ov, line[k + 2] * grid + ou, line[k + 3] * grid + ov];
    const far = Math.hypot(bx - ax, by - ay);
    const [dx, dy] = [(((bx - ax) / far) * thick) / 2, (((by - ay) / far) * thick) / 2];
    m.face(paint, out, at(ax - dx - dy, ay - dy + dx), at(ax - dx + dy, ay - dy - dx), at(bx + dx + dy, by + dy - dx), at(bx + dx - dy, by + dy + dx));
  }
}
