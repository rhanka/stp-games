import { describe, expect, it } from 'vitest';
import { copyState, createState, type Feel, type Input, type LevelData, readLevel, type State, step } from './index';
import { createPools, stepPools, surfaceAt, tideAt, turnWheel, type Waters } from './pools';
import { CAREFUL, feelOf, giveWeight, HEAVY, PROMPT, type Weight, type Weighted } from './weight';

const bodyOf = (state: State) => state.hero as Weighted;
interface Place { readonly level: ReturnType<typeof readLevel>; readonly state: State; readonly feel: Feel }
function placed(rows: readonly string[], weight: Weight = HEAVY, extra: Partial<LevelData> = {}, waters?: Waters): Place {
  const level = readLevel({ id: 'room', rows, ...extra });
  const feel = feelOf(weight, waters && (({ own, hero }) => surfaceAt(waters, own, hero.x, hero.y)));
  const state = createState(level, feel);
  giveWeight(state);
  if (waters) state.own = createPools(waters);
  return { level, state, feel };
}
/** Runs steps until `until`, `most` at the most. Returns the events. */
function play(place: Place, input: Input, most: number, until: (body: Weighted) => boolean = () => false): string[] {
  const { level, state, feel } = place;
  const told: string[] = [];
  for (let i = 0; i < most && !until(bodyOf(state)); i++) {
    step(level, state, input, feel);
    told.push(...state.events.map(({ type, name }) => (name ? `${type} ${name}` : type)));
  }
  return told;
}
const REST: Input = { x: 0 };
/** Two floors with a gap of `gap` tiles, the second one `lower`; under them a drop of 12. */
const gapOf = (gap: number, lower = 0) => {
  const [left, right] = [10, 10];
  const row = (tile: (x: number) => string) => Array.from({ length: left + gap + right }, (_, x) => tile(x)).join('');
  const sky = row(() => ' ');
  const rows = [sky, sky, sky, row((x) => (x === 1 ? 'A' : ' '))];
  for (let y = 0; y <= 12; y++) rows.push(row((x) => (x < left || (x >= left + gap && y >= lower) ? '#' : ' ')));
  rows.push(row((x) => (x === 0 ? 'Z' : ' ')), row(() => '#'));
  return rows;
};
const FLOOR = 15;
/** Runs from the left, asks for the jump `before` tiles from the edge, then keeps the thumb there. How it ends. */
function leap(gap: number, before: number, weight: Weight, lower = 0): string {
  const place = placed(gapOf(gap, lower), weight);
  const body = bodyOf(place.state);
  play(place, { x: 1 }, 400, ({ x }) => x >= 10 - before);
  const told = play(place, { x: 1, jump: true }, 1);
  told.push(...play(place, { x: 1 }, 200, ({ act, y }) => act === 'hang' || act === 'hurt' || (y === FLOOR - lower && body.x > 10 + gap - 0.4 && act !== 'air')));
  return body.act === 'hang' ? 'hands' : body.act === 'hurt' || body.y < FLOOR - lower ? 'falls' : told.includes('jump') ? 'lands' : 'never jumped';
}
function hop(gap: number, from: number, weight: Weight): string {
  const place = placed(gapOf(gap), weight);
  const body = bodyOf(place.state);
  place.state.hero.x = from;
  play(place, REST, 5);
  play(place, { x: 0.4, jump: true }, 1);
  play(place, { x: 0.4 }, 200, ({ act, x, y }) => act === 'hang' || act === 'hurt' || (y === FLOOR && x > 10 + gap - 0.4 && act !== 'air' && act !== 'bend'));
  return body.act === 'hang' ? 'hands' : body.act === 'hurt' || body.y < FLOOR ? 'falls' : 'lands';
}

describe.each([['heavy', HEAVY], ['prompt', PROMPT]] as const)('a body with weight, %s', (_, weight) => {
  it('clears 4 tiles from a run, 5 by the hands, and never 6, wherever the jump is asked in the last 1.2 tiles', () => {
    for (let before = 0; before <= 1.2; before += 0.1) {
      for (const gap of [1, 2, 3, 4]) expect(leap(gap, before, weight), `${gap}, asked ${before} before`).toBe('lands');
      expect(leap(5, before, weight), `5, asked ${before} before`).toBe('hands');
      for (const gap of [6, 7]) expect(leap(gap, before, weight), `${gap}, asked ${before} before`).toBe('falls');
    }
  });

  it('gives at least a third of a second to ask for that jump', () => {
    const place = placed(gapOf(4), weight);
    play(place, { x: 1 }, 400, ({ x }) => x >= 10 - weight.wait);
    let steps = 0;
    play(place, { x: 1 }, 60, ({ ground, late }) => { steps++; return !ground && late <= 1; });
    expect(steps / 60).toBeGreaterThan(0.3);
  });

  it('clears 2 tiles from standing, 3 by the hands, and never 4; the feet go to the edge by themselves', () => {
    for (const from of [9.95, 9.8, 9.6, 9.45]) {
      for (const gap of [1, 2]) expect(hop(gap, from, weight), `${gap} from ${from}`).toBe('lands');
      expect(hop(3, from, weight), `3 from ${from}`).toBe('hands');
      expect(hop(4, from, weight), `4 from ${from}`).toBe('falls');
    }
  });

  it('is at full speed and stopped again in the time that is written', () => {
    const place = placed(gapOf(1), weight);
    const { state } = place;
    play(place, { x: 1 }, 200, ({ vx }) => vx >= weight.run);
    expect(state.steps / 60).toBeCloseTo(weight.run / weight.start, 1);
    const [from, x] = [state.steps, state.hero.x];
    play(place, REST, 200, ({ vx }) => vx === 0);
    expect((state.steps - from) / 60).toBeCloseTo(0.25, 1);
    expect(state.hero.x - x).toBeCloseTo(0.65, 0);
  });
});

describe('with care', () => {
  it('stops at the end of a floor, for ever; a run does not', () => {
    const place = placed(gapOf(3));
    const body = bodyOf(place.state);
    play(place, { x: CAREFUL - 0.02 }, 900);
    expect(body.act).toBe('stand');
    expect(body.x).toBeCloseTo(10, 1);
    play(place, { x: 1 }, 30);
    expect(body.y).toBeLessThan(FLOOR);
  });

  it('goes down to the hands, lets go, and pulls itself up again', () => {
    const place = placed(gapOf(3));
    const body = bodyOf(place.state);
    play(place, { x: 0.5 }, 900);
    play(place, { x: 0, down: true }, HEAVY.lower + 2);
    expect(body.act).toBe('hang');
    expect(body.y).toBeCloseTo(FLOOR - HEAVY.reach, 5);
    play(place, REST, 5);
    play(place, { x: 0, up: true }, 2);
    play(place, REST, HEAVY.pull + 2);
    expect([body.act, body.y, body.ground]).toEqual(['stand', FLOOR, true]);
    play(place, { x: 1 }, 6);
    play(place, REST, 30);
    play(place, { x: 0.5 }, 200);
    play(place, { x: 0, down: true }, HEAVY.lower + 2);
    play(place, REST, 8);
    play(place, { x: 0, down: true }, 2);
    expect(body.act).toBe('air');
  });

  it('takes no edge from which its legs would hang in the floor', () => {
    const place = placed(['          ', '          ', '          ', ' A        ', '#         ', '#         ', '#     ####', '#     ####', '#Z    ####', '##########']);
    const body = bodyOf(place.state);
    for (const jump of [false, true]) for (let i = 0; i < 400; i++) { play(place, { x: 1, jump: jump && i % 40 === 0 }, 1); expect(body.y).toBeGreaterThanOrEqual(1); }
  });

  it('breaks no slab, where a run does', () => {
    const rows = ['            ', '            ', ' A         Z', '####   #####', '#          #', '#          #', '#          #', '############'];
    const slab = { movers: [{ x: 4, y: 4, w: 3, h: 1, every: 1 }] };
    const careful = placed(rows, HEAVY, slab);
    play(careful, { x: 0.5 }, 700);
    expect([bodyOf(careful.state).broken, careful.state.hero.y]).toEqual([0, 5]);
    expect(careful.state.hero.x).toBeGreaterThan(9);
    const quick = placed(rows, HEAVY, slab);
    // Fast enough, the other side is reached before it breaks; who stops on it falls.
    const told = play(quick, { x: 1 }, 90);
    expect(told).toEqual(expect.arrayContaining(['mark crack', 'mark break']));
    expect([bodyOf(quick.state).broken, quick.state.hero.y]).toEqual([1, 5]);
    const stops = placed(rows, HEAVY, slab);
    play(stops, { x: 1 }, 400, ({ x }) => x > 5.5);
    play(stops, REST, 100);
    expect(stops.state.hero.y).toBe(1);
  });
});

describe('falls', () => {
  const drop = (height: number, input: Input) => {
    const wide = (tile: string) => tile.repeat(20);
    const rows = [`${' '.repeat(20)}`, ' A                  ', ...Array.from({ length: height }, () => `####${' '.repeat(16)}`), '                  Z ', wide('#')];
    rows.splice(rows.length - 2, 1);
    rows[rows.length - 2] = `####${' '.repeat(14)}Z `;
    const place = placed(rows);
    const told = play(place, { x: 1 }, 300, ({ x }) => x > 4.35);
    const seen = new Set<string>();
    told.push(...play(place, input, 120, ({ act }) => { seen.add(act); return false; }));
    return { place, told, seen };
  };
  it('are nothing up to 3 tiles, a roll or a knee up to 5, and more brings it back to where it stood', () => {
    for (const height of [1, 2, 3]) expect(drop(height, REST).seen, `${height}`).not.toContain('knee');
    for (const height of [4, 5]) {
      expect(drop(height, REST).seen, `${height}`).toContain('knee');
      expect(drop(height, { x: 1 }).seen, `${height}`).toContain('roll');
    }
    for (const height of [6, 9]) {
      const { place, told } = drop(height, { x: 1 });
      expect(told, `${height}`).toEqual(expect.arrayContaining(['down fall', 'back']));
      expect(place.state.hero.y).toBeGreaterThan(height);
    }
  });
});

describe('water', () => {
  const waters: Waters = { pools: [{ x: 5, y: 1, w: 10, h: 5, from: 3 }, { x: 20, y: 1, w: 5, h: 8, from: 0 }], wheels: [{ from: 0, to: 1, speed: 4 }] };
  it('takes a fall from any height, floats, swims, and lets out over an edge of 1 tile', () => {
    const rows = Array.from({ length: 12 }, () => `${' '.repeat(25)}`);
    rows.push(' A                       ');
    const at = rows.length;
    for (let y = 0; y < 12; y++) rows.push(`#####${' '.repeat(10)}${y < 8 ? ' ' : '#'}${y < 8 ? ' '.repeat(9) : '#'.repeat(9)}`);
    rows.push('#'.repeat(25));
    rows[at + 7] = `#####${' '.repeat(12)}Z       `;
    const place = placed(rows, HEAVY, {}, waters);
    // The feet are 13 tiles up, the water is at 4, the edge at 5.
    const told = play(place, { x: 1 }, 700, ({ act, x }) => act === 'stand' && x > 15);
    expect(told).toContain('mark splash');
    expect(told).not.toContain('down fall');
    expect([place.state.hero.y, place.state.hero.ground]).toEqual([5, true]);
  });

  it('is never made nor lost: what leaves a basin arrives in the other one, there and back', () => {
    const water = createPools(waters);
    const all = () => water[0] + water[1];
    expect(all()).toBe(30);
    turnWheel(waters, water, 0);
    for (let i = 0; i < 900; i++) { stepPools(waters, water); expect(all()).toBeCloseTo(30, 9); }
    expect(water[0]).toBeCloseTo(0, 9);
    expect(surfaceAt(waters, water, 21, 1)).toBeCloseTo(7, 9);
    expect(surfaceAt(waters, water, 6, 1)).toBe(-Infinity);
    turnWheel(waters, water, 0);
    for (let i = 0; i < 900; i++) stepPools(waters, water);
    expect(water[0]).toBeCloseTo(30, 9);
  });

  it('goes out, waits, and comes back with the time alone', () => {
    const tide = { ebb: 300, slack: 240, flood: 300 };
    expect([0, 300, 539, 840, 2000].map((time) => tideAt(tide, time * 60))).toEqual([1, 0, 0, 1, 1]);
    expect(tideAt(tide, 150 * 60)).toBeCloseTo(0.5, 9);
  });
});

it('is copied with the run: two copies played in the same way end in the same way, and share nothing', () => {
  const place = placed(gapOf(4));
  play(place, { x: 1 }, 40);
  const other = { ...place, state: copyState(place.state) };
  for (const one of [place, other]) { play(one, { x: 1, jump: true }, 1); play(one, { x: 1 }, 100); }
  expect(other.state).toEqual(place.state);
  expect(place.state.hero.x).toBeGreaterThan(5);
});
