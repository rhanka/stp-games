import type { PlayRules, Step } from '../../tiles/game';
import type { Board } from '../../tiles/rules';
import { harbour, type Harbour } from './rules';

export type BoatNames = Record<"rock" | "water" | "sail" | "dinghy" | "barge" | "vertical" | "horizontal" | "held", string>;

export function controls(board: Board, names: BoatNames): Harbour & PlayRules {
  const h = harbour(board);
  const index = (to: string) => h.boats.findIndex(b => to.endsWith(b.letter));
  const step = (state: string, to: string): Step => ({
    to, time: 0.14, counts: !state.endsWith(to.at(-1)!),
    sound: h.isDone(to) ? 'bell' : 'splash',
  });
  return {
    ...h,
    steps: (state, to) => [step(state, to)],
    pointer(state, to) {
      const i = index(to);
      const { cells, length } = h.boats[i];
      const end = +to[i] > +state[i] ? length - 1 : 0;
      return [cells[+state[i] + end], cells[+to[i] + end]];
    },
    nameOf(state, cell, chosen) {
      const i = h.at(state, cell);
      if (i < 0) return i === -1 ? names.rock : names.water;
      const boat = h.boats[i];
      return [i === 0 ? names.sail : boat.length === 2 ? names.dinghy : names.barge, boat.vertical ? names.vertical : names.horizontal,
        ...(i === h.at(state, chosen) ? [names.held] : [])].join(', ');
    },
    tap(state, cell, chosen) {
      const i = h.at(state, chosen);
      const other = h.at(state, cell);
      if (other >= 0) return { chosen: i === other ? -1 : cell };
      if (i < 0 || other === -1) return null;
      const { cells, length } = h.boats[i];
      const target = cells.indexOf(cell);
      if (target < 0) return null;
      const delta = target - +state[i] - (target > +state[i] ? length - 1 : 0);
      const to = h.slide(state, i, delta, delta);
      return to === state ? null : { steps: [step(state, to)] };
    },
    pull(state, cell, dx, dy) {
      const i = h.at(state, cell);
      if (i < 0) return null;
      const { vertical } = h.boats[i];
      const { lo, hi } = h.range(state, i);
      const [along, across] = vertical ? [dy, dx] : [dx, dy];
      const offset = Math.max(lo - +state[i], Math.min(hi - +state[i], along));
      const to = h.slide(state, i, dx, dy);
      return {
        offset, blocked: Math.abs(along - offset) > 0.07 || (Math.abs(along) < 0.12 && Math.abs(across) > 0.4),
        step: to === state ? null : step(state, to),
        destination: cell + (+to[i] - +state[i]) * (vertical ? board.width : 1),
      };
    },
  };
}
