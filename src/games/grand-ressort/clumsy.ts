import { copyState, type Input, type Level, readLevel, type State } from '../../platform';
import { LEVELS } from './levels';
import { nearby, readWay } from './testWays';
import { createToy, feelOf, type Pace, stepToy, woundOf } from './toy';
import ways from './ways.json';

/** A clumsy hand: it looks, thinks, hesitates, then presses too early or too late. What it expects comes from the real rules; what its fingers do is moved at random. */
const DELAY = 15, HESITATE = 18, SHAKE = 5;
type Move = readonly (readonly [Input, number])[];
const LAND = 200;
const r: Input = { x: 1 }, l: Input = { x: -1 }, n: Input = { x: 0 }, rj: Input = { x: 1, jump: true }, lj: Input = { x: -1, jump: true }, nj: Input = { x: 0, jump: true };
const GO: Move[] = [
  [[r, 10]], [[r, 24]], [[r, 45]], [[l, 10]],
  ...[9, 18, 26].map((held): Move => [[rj, held], [r, LAND]]),
  [[r, 8], [rj, 26], [r, LAND]], [[r, 16], [rj, 26], [r, LAND]], [[r, 16], [rj, 12], [r, LAND]], [[r, 30], [rj, 26], [r, LAND]],
  [[rj, 20], [n, LAND]], [[nj, 14], [rj, 12], [r, LAND]], [[nj, 26], [n, LAND]],
];
const BACK: Move[] = [[[l, 24]], [[lj, 9], [l, LAND]], [[lj, 26], [l, LAND]]];
const WAIT: Move[] = [[[n, 30]], [[n, 75]], ...[30, 60, 90, 120, 180].flatMap((time): Move[] => [[[n, time], [rj, 26], [r, LAND]], [[n, time], [r, 12], [rj, 26], [r, LAND]]])];

/** What one tries when nothing has worked for a while: back for a run-up, there and back to wind the spring, a high jump where one stands. */
const ODD: Move[] = [[[l, 40], [r, 34], [rj, 26], [r, LAND]], [[l, 60], [r, 60], [rj, 26], [r, LAND]], [[l, 80], [r, 80], [l, 80], [r, 80]], [[lj, 26], [l, LAND]], [[l, 20], [rj, 26], [r, LAND]], [[l, 12], [rj, 26], [r, LAND]], [[l, 6], [rj, 9], [r, LAND]], [[r, 45], [rj, 26], [r, LAND]], [[nj, 26], [r, LAND]], [[lj, 9], [rj, 26], [r, LAND]]];
export interface Game { won: boolean; time: number; stuck: number; at: string; falls: { lamp: number; name: string; x: number }[] }
export function player(id: string, pace: Pace) {
  const level: Level = readLevel(LEVELS.find((one) => one.id === id)!);
  const feel = feelOf(pace);
  const act = nearby(level, (where, state, input) => stepToy(where, state, input, pace, feel));
  // The way that a player knows: where one stands, one place after the other.
  const trail = new Map<number, { x: number; y: number; at: number }[]>();
  let last = 0;
  { const state = createToy(level, pace, 1); let at = 0;
    const way = (ways as unknown as Record<string, Record<string, string>>)[id][pace];
    for (const [input, count] of readWay(way)) for (let i = 0; i < count; i++) { stepToy(level, state, input, pace, feel); at++; if (state.hero.ground || state.won) { const c = Math.floor(state.hero.x); trail.set(c, [...(trail.get(c) ?? []), { x: state.hero.x, y: state.hero.y, at }]); } if (state.won) last = at; } }
  const far = (state: State, from: number): number => {
    if (state.won) return last + 1000;
    const { x, y } = state.hero;
    let best = from - 300;
    for (let c = Math.floor(x) - 3; c <= Math.floor(x) + 3; c++) for (const one of trail.get(c) ?? []) if (one.at <= from + 500) best = Math.max(best, one.at - 12 * (Math.abs(one.x - x) + 2 * Math.abs(one.y - y)));
    return best;
  };
  /** Where it stands on the way, wherever it was before: the nearest place of it. */
  const placeOf = ({ hero: { x, y } }: State): number => { let [best, near] = [0, Infinity]; for (let c = Math.floor(x) - 6; c <= Math.floor(x) + 6; c++) for (const one of trail.get(c) ?? []) { const away = Math.abs(one.x - x) + 2 * Math.abs(one.y - y); if (away < near) [best, near] = [one.at, away]; } return best; };
  const free = ({ hero, down, won }: State) => won || down > 0 || hero.ground;
  /** Plays a move; `shift(k)`: by how many steps the k-th press or release is late. */
  const play = (state: State, move: Move, pause: number, shift: (k: number) => number, seen?: (state: State) => void) => {
    const falls = state.falls;
    const go = (input: Input) => { act(state, input); seen?.(state); return state.falls > falls || state.won; };
    // While it thinks it holds its place on a belt that takes it back.
    for (let i = 0; i < pause; i++) { const { x, y, ground, rider } = state.hero; const belt = ground && rider < 0 ? level.belts[Math.floor(y - 0.01) * level.width + Math.floor(x)] ?? 0 : 0; if (go({ x: belt < 0 ? Math.min(1, -belt / (feel.run * state.hero.speed)) : 0 })) return; }
    let late = 0;
    for (let k = 0; k < move.length; k++) {
      const [input, length] = move[k];
      if (length === LAND) { for (let i = 0; i < LAND && !(i > 1 && free(state)); i++) if (go(input)) return; break; }
      const next = k === move.length - 1 || move[k + 1][1] !== LAND || move[k][0].jump ? shift(k) : 0;
      const count = Math.max(1, length - late + next);
      late = next;
      for (let i = 0; i < count; i++) if (go(input)) return;
    }
    // Nothing is held any more: it slides, or it falls.
    for (let i = 0; i < 12 || (i < LAND && !free(state)); i++) if (go(n)) return;
  };
  const tries = [-SHAKE, SHAKE, -3, 3];
  return (seed: number): Game => {
    let s = seed * 7919 + 13;
    const random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const state = createToy(level, pace, 1);
    state.steps = Math.floor(random() * 1440);
    const start = state.steps;
    const game: Game = { won: false, time: 0, stuck: 0, at: '', falls: [] };
    let reached = 0;
    let [count, hung] = [0, 0];
    // Without any progress for a while it tries something else, as anybody does.
    let [peak, idle] = [0, 0];
    const seen = (now: State) => { if (now.falls > count) { count = now.falls; const down = now.events.find(({ type }) => type === 'down'); game.falls.push({ lamp: now.lamp, name: String(down?.name), x: Math.round(now.hero.x) }); } };
    while (!state.won && state.steps - start < 60 * 60 * 12 && game.falls.length < 150) {
      if (state.down > 0 || !state.hero.ground) { const back = state.down > 0; hung = back ? 0 : hung + 1; act(state, hung > 60 && hung % 40 < 10 ? rj : n); seen(state); if (state.down === 0 && back) { reached = placeOf(state); [peak, idle] = [reached, 0]; } continue; }
      hung = 0;
      const here = Math.max(0, far(state, reached + 60));
      reached = Math.max(reached, here);
      if (here > peak + 5) [peak, idle] = [here, 0]; else idle++;
      const nominal = DELAY + HESITATE / 2;
      const rate = (moves: Move[]) => {
        const seenAll = moves.map((move) => { const end = copyState(state); play(end, move, nominal, () => 0); const cost = (end.steps - state.steps) * 0.15; return { move, gain: end.falls > state.falls ? -1e9 : far(end, reached) - here - cost }; }).filter(({ gain }) => gain > -1e8).sort((a, b) => b.gain - a.gain).slice(0, 5);
        // It feels what is tight: a move that a small mistake spoils is worth less.
        return seenAll.map((one) => { let safe = 0; for (const by of tries) { const end = copyState(state); play(end, one.move, nominal + by * 1.6, (k) => (k % 2 ? -by : by)); if (end.falls === state.falls) safe++; } return { ...one, safe, worth: one.gain * (one.gain > 0 ? (safe + 1) / 5 : 1) - (4 - safe) * 40 }; }).sort((a, b) => b.worth - a.worth);
      };
      let plans = rate(GO);
      if (!plans.length || plans[0].safe < 4 || plans[0].gain < 15) plans = [...plans, ...rate([...WAIT, ...BACK])].sort((a, b) => b.worth - a.worth);
      if (idle > 4) {
        game.stuck++;
        const all = [...GO, ...WAIT, ...BACK, ...ODD, ...ODD];
        if (idle % 12 === 0) { reached = placeOf(state); peak = reached; }
        // One that does not end in a fall as far as it can see, if it finds one.
        for (let i = 0; i < 6; i++) { const move = all[Math.floor(random() * all.length)]; plans = [{ move, gain: 0, safe: 0, worth: 0 }]; const end = copyState(state); play(end, move, nominal, () => 0); if (end.falls === state.falls) break; }
      }
      const move = plans[0]?.move ?? [[n, 20]];
      play(state, move, DELAY + Math.floor(random() * (HESITATE + 1)), () => Math.round((random() * 2 - 1) * SHAKE), seen);
    }
    game.at = `${state.hero.x.toFixed(1)},${state.hero.y.toFixed(1)},${state.hero.mode},${reached}/${last},${woundOf(state).toFixed(2)}`;
    game.won = state.won;
    game.time = (state.steps - start) / 60;
    return game;
  };
}
export const lampsOf = (id: string) => readLevel(LEVELS.find((one) => one.id === id)!).marks.flatMap(({ name, x }, i) => (name === 'lamp' ? [{ i, x }] : []));
