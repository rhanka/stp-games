/** The proof that the port is the reference, to the last bit. */
import { describe, expect, it } from 'vitest';
import recorded from '../../../../docs/design/pinball/trace.json';
import { createRandom } from '../../../core/random';
import * as physics from '../physics';
import * as rules from '../rules';
import { TABLE_NAMES, TABLES, type TableName } from '../tables';
import { fingerprint, gesture, replay, type Played, type Recorded } from './replay';

const files = import.meta.glob('../../../../docs/design/pinball/{physics,rules}.mjs', { eager: true });
const reference = Object.assign({}, ...Object.values(files)) as typeof physics & typeof rules;
const rounds = Object.entries(recorded as Record<string, Recorded & Played>);
const LEVELS = ['calm', 'classic', 'quick'] as const;
// Scores captured from the 0.2.207 rules using the recorded inputs.
const SCORES: Readonly<Record<string, number>> = {
  alice: 696, 'arabian-nights': 739, 'earth-to-moon': 713, 'eighty-days': 753,
  'jungle-book': 700, 'norse-myths': 867, odyssey: 580, tales: 712,
  'treasure-island': 692, 'twenty-thousand-leagues': 733, 'treasure-island, calm': 831, 'treasure-island, quick': 396,
};

const HISTORICAL = [
  'treasure-island', 'twenty-thousand-leagues', 'eighty-days', 'odyssey', 'arabian-nights',
  'tales', 'norse-myths', 'earth-to-moon', 'alice', 'jungle-book',
] as const;

it('has twelve recorded rounds, that go through the ten historical tables', () => {
  expect(rounds).toHaveLength(12);
  expect(new Set(rounds.map(([name]) => name.split(',')[0]))).toEqual(new Set(HISTORICAL));
});

it.each(rounds)('plays the recorded round of %s again, to the last bit', (name, { marks, updates, told, balls, ...round }) => {
  expect(replay(TABLES[name.split(',')[0] as TableName], round)).toEqual({ marks, updates, told, balls, score: SCORES[name] });
});

it('plays a deterministic trace of hansel-and-gretel identically in both simulations', () => {
  const gestures = '31:0.740 160L 172l 240R 252r 360L 372l 510R 522r 640L 652l 700^ 820R 832r 960L 972l 1100R 1112r 1250L 1262l 1400> 1520R 1532r 1680L 1692l';
  const at = new Map<number, string[]>();
  for (const word of gestures.split(' ')) {
    const [, t, what] = word.match(/^(\d+)(.+)$/)!;
    at.set(Number(t), [...(at.get(Number(t)) ?? []), what]);
  }
  const table = TABLES['hansel-and-gretel'];
  const [ours, theirs] = [rules.createRound(physics.compile(table, 'classic'), 5, true), reference.createRound(reference.compile(table, 'classic'), 5)];
  let marks = [2166136261, 2166136261];
  for (let t = 1; t <= 1800 && !ours.over && !ours.told; t++) {
    for (const what of at.get(t) ?? []) {
      gesture(ours.sim, what);
      gesture(theirs.sim, what);
    }
    ours.update();
    theirs.update();
    marks = [fingerprint(marks[0], ours), fingerprint(marks[1], theirs)];
  }
  expect(marks[0]).toBe(marks[1]);
  expect([ours.step, ours.score, ours.balls, ours.told, ours.over]).toEqual([theirs.step, theirs.score, theirs.balls, theirs.told, theirs.over]);
});

describe('beside the reference', () => {
  const plain = ({ rails, spots, holes, zones, lines, solids, parts, flippers, floors }: physics.World) => JSON.stringify([
    parts.map(({ rail, ...p }) => [p, rail && rails.indexOf(rail)]),
    solids.map((s) => ({ ...s, part: s.part?.id })),
    [...lines, ...spots, ...holes, ...zones].map((l) => ({ ...l, part: l.part.id, rail: 'rail' in l && l.rail ? rails.indexOf(l.rail) : null })),
    rails.map((r) => ({ ...r, part: r.part.id, s: [...r.s], energy: [...r.energy] })),
    flippers.map((f) => Object.entries(f).sort()),
    floors.map((f) => [f.pull, f.cells.map((cell) => cell.map((s) => solids.indexOf(s)))]),
  ]);
  it.each(TABLE_NAMES)('%s is compiled into the same world at each level', (name) => {
    for (const level of LEVELS) expect(plain(physics.compile(TABLES[name], level)) === plain(reference.compile(TABLES[name], level)), level).toBe(true);
  });

  /** Gestures without any sense, also a second ball, which no table has yet: they go where the recorded rounds do not. */
  it.each(TABLE_NAMES)('%s goes the same way under gestures drawn at random', (name) => {
    LEVELS.forEach((level, seed) => {
      const pair = [physics.compile(TABLES[name], level), reference.compile(TABLES[name], level)] as const;
      const [ours, theirs] = [rules.createRound(pair[0], seed, true), reference.createRound(pair[1], seed)];
      const random = createRandom(seed + 77);
      let marks = [0, 0];
      for (let t = 1; t <= 3600 && marks[0] === marks[1]; t++) {
        const what = random() < 0.06 ? 'LRlr<>^'[Math.floor(random() * 7)] : t % 60 === 0 ? `:${random()}` : '';
        const second = t % 900 === 450 ? { x: random() * 6 - 3, z: 9 + random() * 4, vx: random() * 40 - 20, vz: -30 * random() } : null;
        for (const { sim } of [ours, theirs]) {
          if (what) gesture(sim, what);
          if (second) sim.add(second);
        }
        ours.update();
        theirs.update();
        marks = [fingerprint(marks[0], ours), fingerprint(marks[1], theirs)];
        const said = (r: rules.Round) => r.sim.events.map(({ type, id, x, z, speed }) => (type === 'spin' ? [type, id] : [type, id, x, z, speed]));
        if (ours.sim.events.length) expect(said(ours)).toEqual(said(theirs));
        if (ours.events.length) expect(ours.events).toEqual(theirs.events);
      }
      expect(marks[0], `${level}`).toBe(marks[1]);
      expect([ours.step, ours.score, ours.balls, ours.save, ours.sim.stuck]).toEqual([theirs.step, theirs.score, theirs.balls, theirs.save, theirs.sim.stuck]);
    });
  });
});
