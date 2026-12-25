import { describe, expect, it } from 'vitest';
import { type Input, type State } from '../../platform';
import { BODIES, type BodyName, createDive, enterRoom, diverOf, isDrowned, landingOf, momentOf, PACES, type Pace, seaOf, stepDive, surfaceOf } from './dive';
import { tideAt } from '../../platform/pools';
import { explore } from './robot';
import { type RoomId, ROOMS } from './rooms';

const roomOf = (id: RoomId) => ROOMS.find((room) => room.id === id)!;
const names = Object.keys(BODIES) as BodyName[];
const all = ROOMS.filter(({ lift }) => !lift).flatMap((room) => names.map((body) => ({ id: room.id, room, body })));

it.each(all)('$id can be finished by the body "$body", locks her nowhere, and gives everything', ({ id, room, body }) => {
  const dive = createDive(room, body);
  const found = explore(dive);
  console.log(`${id} ${body}: ${found.seconds.toFixed(1)} s, ${found.states} places, locked ${found.locked.length} ${found.locked.slice(0, 5).join(' | ')}, blows at ${[...found.hurts].slice(0, 12).join(' ')}`);
  expect(found.won).toBe(true);
  expect(found.locked.length).toBe(0);
  expect(dive.level.marks.filter(({ name }, i) => (name === 'piece' || name === 'lamp' || name === 'exit') && !found.reached.has(i))).toEqual([]);
  // The way that it found is the way: played again from the start, it ends in the same place.
  for (const [input, count] of found.run) for (let i = 0; i < count; i++) stepDive(dive, dive.state, input, (input as { use?: boolean }).use);
  expect(dive.state.won).toBe(true);
}, 120_000);

it('leaves the well of the tides out of reach without the sea', () => {
  const found = explore(createDive(roomOf('puits'), 'vif'));
  expect([found.won, found.states > 20]).toEqual([false, true]);
}, 120_000);

describe('the two basins have no way out without the wheel', () => {
  it.each(names)('at any height of the sea, for the body "%s"', (body) => {
    for (let high = 0; high <= 10; high++) {
      // An ebb so slow that the sea stands still.
      const ebb = 1e6;
      const dive = createDive(roomOf('bassins'), body, { ebb, slack: 1, flood: 1 });
      let [from, to] = [0, ebb * 60];
      for (let i = 0; i < 40; i++) { const middle = (from + to) / 2; if (tideAt(dive.tide!, middle) > high / 10) from = middle; else to = middle; }
      dive.state.steps = Math.round(to);
      diverOf(dive.state).seen = dive.state.steps;
      const start = dive.state.steps;
      const found = explore({ ...dive, state: dive.state }, { uses: false, start });
      expect(found.won, `sea at ${high}/10`).toBe(false);
      expect(found.states, `sea at ${high}/10`).toBeGreaterThan(20);
    }
  }, 120_000);
  it.each(names)('nor has the waterline, for the body "%s"', (body) => {
    const found = explore(createDive(roomOf('dalles'), body), { uses: false });
    expect([found.won, found.states > 100]).toEqual([false, true]);
  }, 120_000);
  it.each(['monte', 'baisse'] as const)('while the sea moves (%s)', (sea) => {
    const without = explore(createDive(roomOf('bassins'), 'vif', sea), { uses: false, clock: true });
    const withIt = explore(createDive(roomOf('bassins'), 'vif', sea), { clock: true });
    console.log(`bassins ${sea}: without the wheel ${without.states} places, won ${without.won}; with it ${withIt.seconds.toFixed(1)} s`);
    expect([without.won, withIt.won]).toEqual([false, true]);
  }, 120_000);
});

const play = (dive: ReturnType<typeof createDive>, input: Input & { use?: boolean }, most: number, until: (state: State) => boolean = () => false) => { for (let i = 0; i < most && !until(dive.state); i++) stepDive(dive, dive.state, input, input.use); };

describe.each(names)('the mark of the jump, for the body "%s"', (body) => {
  it('tells where the jump ends, to a tenth of a tile, standing and running', () => {
    const dive = createDive(roomOf('seuil'), body);
    play(dive, { x: 0.5 }, 200);
    const standing = landingOf(dive, dive.state)!;
    expect(standing.end).toBe('lands');
    play(dive, { x: 0.5, jump: true }, 1);
    play(dive, { x: 0.5 }, 90, (state) => diverOf(state).act === 'land');
    expect(dive.state.hero.x).toBeCloseTo(standing.x, 1);
    const other = createDive(roomOf('seuil'), body);
    play(other, { x: 1 }, 200, ({ hero }) => hero.x > 3.9);
    const running = landingOf(other, other.state)!;
    play(other, { x: 1, jump: true }, 1);
    play(other, { x: 1 }, 120, (state) => diverOf(state).act === 'land');
    expect(other.state.hero.x).toBeCloseTo(running.x, 1);
  });
});

it('is lifted by the sea that comes back, without harm, up to the vault, and the marks in the stone tell its height', () => {
  const dive = createDive(roomOf('seuil'), 'vif', 'monte');
  play(dive, { x: 0 }, 61 * 60);
  expect(dive.state.hero.y).toBe(9);
  expect(isDrowned(dive, dive.state)).toBe(false);
  play(dive, { x: 0 }, 28 * 60);
  expect(seaOf(dive, dive.state.steps)).toBeGreaterThan(10);
  expect([diverOf(dive.state).act, dive.state.falls]).toEqual(['swim', 0]);
  expect(dive.state.hero.y).toBeGreaterThan(9);
  play(dive, { x: 0 }, 2 * 60);
  expect(isDrowned(dive, dive.state)).toBe(true);
});

it('covers the urchins with the water of the other basin, and gives it back', () => {
  const dive = createDive(roomOf('bassins'), 'vif');
  play(dive, { x: 1 }, 400, (state) => diverOf(state).act === 'stand' && state.hero.x > 5);
  play(dive, { x: -0.5 }, 80, ({ hero }) => hero.x < 6.8);
  play(dive, { x: 0, use: true }, 1);
  play(dive, { x: 0 }, 330);
  expect(surfaceOf(dive, dive.state, 10, 1)).toBeCloseTo(3.4, 5);
  expect(surfaceOf(dive, dive.state, 3, 1)).toBe(-Infinity);
  play(dive, { x: 0.5 }, 400, ({ won }) => won);
  play(dive, { x: 1 }, 600, ({ won }) => won);
  expect(dive.state.won).toBe(true);
});

describe.each(Object.keys(PACES) as Pace[])('the sea is the clock, at the pace "%s"', (pace) => {
  const wet = ROOMS.filter(({ dry, lift }) => !dry && !lift);
  it('carries her up the well of the tides, and leaves no place without a way out', () => {
    const dive = enterRoom(roomOf('puits'), pace);
    const found = explore(dive, { clock: true, most: 200_000 });
    console.log(`puits ${pace}: ${found.seconds.toFixed(1)} s, ${found.states} places, locked ${found.locked.length} ${found.locked.slice(0, 5).join(' | ')}, blows at ${[...found.hurts].slice(0, 8).join(' ')}`);
    expect(found.won).toBe(true);
    expect(found.locked).toEqual([]);
    expect(dive.level.marks.filter(({ name }, i) => (name === 'piece' || name === 'exit') && !found.reached.has(i))).toEqual([]);
  }, 600_000);
  it.each(wet.map((room) => ({ id: room.id, room })))('it is under her feet when she comes into $id, goes out, stays low, comes back for good', ({ room }) => {
    const dive = enterRoom(room, pace);
    const { ebb, slack, flood } = PACES[pace];
    const at = (seconds: number) => ({ ...dive.state, steps: Math.round(seconds * 60) - dive.early });
    const first = seaOf(dive, 0);
    expect([first < dive.level.start.y, first > dive.level.start.y - 0.6]).toEqual([true, true]);
    expect([momentOf(dive, dive.state)!.name, momentOf(dive, at(ebb + 1))!.name, momentOf(dive, at(ebb + slack + 1))!.name]).toEqual(['ebb', 'slack', 'flood']);
    expect(seaOf(dive, at(ebb + 1).steps)).toBe(-Infinity);
    expect([isDrowned(dive, at(ebb + slack + flood - 1)), isDrowned(dive, at(ebb + slack + flood + 1))]).toEqual([false, true]);
  });
  it.each(wet.map((room) => ({ id: room.id, room })))('it leaves the time to finish $id, and no place without a way out until late', ({ id, room }) => {
    const dive = enterRoom(room, pace);
    const found = explore(dive, { clock: true, most: 200_000 });
    const { ebb, slack } = PACES[pace];
    const low = ebb - dive.early / 60;
    console.log(`${id} ${pace}: ${found.seconds.toFixed(1)} s, ${found.states} places, low from ${low.toFixed(1)} s to ${(low + slack).toFixed(1)} s, first place without a way out at ${(found.stuck / 60).toFixed(1)} s`);
    expect(found.won).toBe(true);
    // Half of the low sea at least is there for thinking.
    expect(found.seconds).toBeLessThan(low + slack / 2);
    expect(found.stuck / 60).toBeGreaterThan(low + slack / 2);
  }, 300_000);
});
