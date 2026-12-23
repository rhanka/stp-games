/** Plays recorded rounds again and takes their fingerprint. For tests only. Port of `docs/design/pinball/trace.mjs`. */
import { compile, type LevelName, type Sim } from '../physics';
import { createRound, type Round } from '../rules';
import type { Table } from '../tables/types';

/** A seed and gestures: "340L 352l" is the left finger down at update 340 and up at 352, "31:0.52" a launch, "900>" a push to the right. */
export interface Recorded { level: LevelName; seed: number; gestures: string }
export interface Played { marks: string[]; updates: number; told: boolean; balls: number; score: number }

/** FNV-1a on the eight bytes of a number. */
const view = new DataView(new ArrayBuffer(8));
function mix(hash: number, value: number): number {
  view.setFloat64(0, value);
  for (let i = 0; i < 8; i++) hash = Math.imul(hash ^ view.getUint8(i), 16777619);
  return hash >>> 0;
}
const hex = (hash: number) => hash.toString(16).padStart(8, '0');

/** Does one gesture. */
export function gesture(sim: Pick<Sim, 'launch' | 'nudge' | 'hold'>, what: string) {
  if (what[0] === ':') sim.launch(Number(what.slice(1)));
  else if (what === '<') sim.nudge(-1, 0);
  else if (what === '>') sim.nudge(1, 0);
  else if (what === '^') sim.nudge(0, -1);
  else sim.hold(what.toUpperCase() === 'L' ? -1 : 1, what < 'a');
}

/** The bits of each ball, of the flippers and the score, after one update. */
export function fingerprint(hash: number, { sim, score }: Pick<Round, 'sim' | 'score'>): number {
  for (const b of sim.balls) for (const v of [b.x, b.y, b.z, b.vx, b.vz, b.r]) hash = mix(hash, v);
  for (const f of sim.flippers) hash = mix(hash, f.a);
  return mix(hash, score);
}

/** One mark every 10 s and one at the end: the first that differs tells in which ten seconds a wrong port leaves the way. */
export function replay(table: Table, { level, seed, gestures }: Recorded): Played {
  const at = new Map<number, string[]>();
  for (const word of gestures.split(' ')) {
    const [, t, what] = word.match(/^(\d+)(.+)$/)!;
    at.set(Number(t), [...(at.get(Number(t)) ?? []), what]);
  }
  const round = createRound(compile(table, level), seed);
  const marks: string[] = [];
  let hash = 2166136261;
  let t = 0;
  while (!round.told && !round.over && t < 60 * 600) {
    t++;
    for (const what of at.get(t) ?? []) gesture(round.sim, what);
    round.update();
    hash = fingerprint(hash, round);
    if (t % 600 === 0) marks.push(hex(hash));
  }
  marks.push(hex(hash));
  return { marks, updates: t, told: round.told, balls: round.balls, score: round.score };
}
