import { describe, expect, it } from 'vitest';
import { type Input, type State } from '../../platform';
import { type BodyName, createDive, diverOf, enterRoom, isDrowned, landingOf, momentOf, PACES, type Pace, seaOf, stepDive, surfaceOf } from './dive';
import { explore } from './robot';
import { ROOMS } from './deeper';
import type { RoomId } from './rooms';

const roomOf = (id: RoomId) => ROOMS.find((room) => room.id === id)!;
/** The body of the game; the other one is only in feel.test.ts. */
const names: readonly BodyName[] = ['vif'];
/** The others take a minute, or need the sea: proofs/. */
const all = ROOMS.filter(({ id }) => id === 'seuil' || id === 'bassins').flatMap((room) => names.map((body) => ({ id: room.id, room, body })));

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

describe.each((Object.keys(PACES) as Pace[]).flatMap((pace) => ROOMS.filter(({ dry, lift }) => !dry && !lift).map((room) => ({ pace, id: room.id, room }))))('the sea in $id, at the pace "$pace"', ({ pace, room }) => {
  it('is under her feet when she comes in, goes out, stays low, comes back for good', () => {
    const { ebb, slack, flood } = PACES[pace];
    const dive = enterRoom(room, pace);
    const at = (time: number) => ({ ...dive.state, steps: Math.round(time * 60) - dive.early });
    const first = seaOf(dive, 0);
    expect([first < dive.level.start.y, first > dive.level.start.y - 0.6]).toEqual([true, true]);
    expect([momentOf(dive, dive.state)!.name, momentOf(dive, at(ebb + 1))!.name, momentOf(dive, at(ebb + slack + 1))!.name]).toEqual(['ebb', 'slack', 'flood']);
    expect(seaOf(dive, at(ebb + 1).steps)).toBe(-Infinity);
    expect([isDrowned(dive, at(ebb + slack + flood - 1)), isDrowned(dive, at(ebb + slack + flood + 1))]).toEqual([false, true]);
  });
});

it('comes back from urchins where the sea has laid her down, is not stung again, and finds a way out', () => {
  const dry = createDive(roomOf('bassins'), 'vif');
  const found = explore(dry, { settles: true });
  for (const x of [8.3, 10.19, 12.48]) {
    const dive = enterRoom(roomOf('bassins'), 'calme');
    // Over this very place, against her own speed, until the sea that goes out lays her down there.
    const blows: number[] = [];
    for (let i = 0; i < 60 * 45; i++) {
      const away = x - dive.state.hero.x;
      stepDive(dive, dive.state, { x: blows.length || Math.abs(away) < 0.1 ? 0 : away > 2 ? 1 : Math.sign(away) * 0.4 });
      if (dive.state.events.some(({ type }) => type === 'down')) blows.push(dive.state.hero.x);
    }
    console.log(`urchins at ${x}: stung at ${blows.map((one) => one.toFixed(2)).join(' ')}, then ${diverOf(dive.state).act} at ${dive.state.hero.x.toFixed(2)}`);
    expect(Math.abs(blows[0] - x), `where she is laid down for ${x}`).toBeLessThan(0.35);
    expect(blows, `blows for ${x}`).toHaveLength(1);
    expect(diverOf(dive.state).act).toBe('stand');
    expect(found.replay(dry, dive.state), `a way out after ${x}`).toBeLessThan(Infinity);
  }
}, 60_000);
