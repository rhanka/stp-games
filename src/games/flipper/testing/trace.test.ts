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
const traces = recorded as Record<string, Recorded & Played>;
const rounds = Object.entries(traces);
const LEVELS = ['calm', 'classic', 'quick'] as const;
// Scores captured from the 0.2.210 rules using the recorded inputs (arabian-nights and eighty-days re-recorded after rail clearance).
const SCORES: Readonly<Record<string, number>> = {
  alice: 696, 'arabian-nights': 738, 'earth-to-moon': 713, 'eighty-days': 735,
  'hansel-and-gretel': 614, 'jungle-book': 700, 'norse-myths': 867, odyssey: 580,
  'sleeping-beauty': 668, tales: 712, theseus: 624, momotaro: 699, 'jack-et-le-haricot': 673, 'magicien-d-oz': 675,
  'treasure-island': 692, 'twenty-thousand-leagues': 733, 'treasure-island, calm': 831, 'treasure-island, quick': 396,
};

it('has eighteen recorded rounds that go through all sixteen tables', () => {
  expect(rounds).toHaveLength(18);
  expect(new Set(rounds.map(([name]) => name.split(',')[0]))).toEqual(new Set(TABLE_NAMES));
});

it.each(rounds)('plays the recorded round of %s again, to the last bit', (name, { marks, updates, told, balls, ...round }) => {
  expect(replay(TABLES[name.split(',')[0] as TableName], round)).toEqual({ marks, updates, told, balls, score: SCORES[name] });
});

it.each(['hansel-and-gretel', 'sleeping-beauty', 'theseus', 'momotaro', 'jack-et-le-haricot', 'magicien-d-oz'] as const)('replays the recorded %s story in the reference', async (name) => {
  const [load] = Object.values(import.meta.glob<{ replay: (table: unknown, input: Recorded) => Played }>('../../../../docs/design/pinball/trace.mjs'));
  const { replay: replayReference } = await load();
  const { level, seed, gestures, ...played } = traces[name];
  expect(replayReference(TABLES[name], { level, seed, gestures })).toEqual(played);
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
