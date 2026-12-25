import { describe, expect, it } from 'vitest';
import { type Input, type State } from '../../platform';
import { type BodyName, createDive, diverOf, enterRoom, isDrowned, landingOf, momentOf, PACES, type Pace, seaOf, stepDive, surfaceOf } from './dive';
import { explore, MOVES, readWay, tooFast, written } from './robot';
import ways from './ways.json';
import { ROOMS } from './deeper';
import type { RoomId } from './rooms';

const roomOf = (id: RoomId) => ROOMS.find((room) => room.id === id)!;
/** The body of the game; the other one is only in feel.test.ts. */
const names: readonly BodyName[] = ['vif'];
/** The others take minutes: proofs/. */
const all = ROOMS.filter(({ dry }) => dry).flatMap((room) => names.map((body) => ({ id: room.id, room, body })));

it.each(all)('$id can be finished by the body "$body", locks her nowhere, and gives everything', ({ id, room, body }) => {
  const dive = createDive(room, body);
  const found = explore(dive);
  console.log(`${id} ${body}: ${found.seconds.toFixed(1)} s, ${found.states} places, locked ${found.locked.length} ${found.locked.slice(0, 5).join(' | ')}, blows at ${[...found.hurts].slice(0, 12).join(' ')}`);
  console.log(`WAY ${id} ${written(found.run)}`);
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

/** The lesson of the room, from anywhere on the left once the sea is low: up to the wheel, then over the water to the door. */
const throughTheBasins = (dive: ReturnType<typeof createDive>) => {
  play(dive, { x: 1 }, 400, (state) => diverOf(state).act === 'stand' && state.hero.x > 5);
  play(dive, { x: -0.5 }, 80, ({ hero }) => hero.x < 6.8);
  play(dive, { x: 0, use: true }, 1);
  play(dive, { x: 0 }, 330);
  play(dive, { x: 0.5 }, 400, ({ won }) => won);
  play(dive, { x: 1 }, 600, ({ won }) => won);
};

it('stops with her toes over an edge that she has run past, and is not thrown back', () => {
  for (let run = 20; run < 40; run++) {
    const dive = createDive(roomOf('bassins'), 'vif');
    play(dive, { x: 1 }, 400, (state) => diverOf(state).act === 'stand' && state.hero.x > 7);
    play(dive, { x: -1 }, run);
    let fastest = 0;
    play(dive, { x: -0.5 }, 60, ({ hero }) => { fastest = Math.max(fastest, hero.vx); return false; });
    expect(fastest, `after ${run} steps of a run`).toBeLessThan(0.1);
  }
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
    throughTheBasins(dive);
    expect(dive.state.won, `a way out after ${x}`).toBe(true);
  }
}, 60_000);

/** Plays on, and says how far to the right she has been as long as the door is shut. */
const against = (dive: ReturnType<typeof createDive>, input: (state: State, blows: number) => Input, most: number) => {
  let [far, blows] = [0, 0];
  const acts = new Set<string>();
  for (let i = 0; i < most && !dive.state.won; i++) {
    stepDive(dive, dive.state, input(dive.state, blows));
    if (dive.state.events.some(({ type }) => type === 'down')) blows++;
    if (!diverOf(dive.state).broken) { far = Math.max(far, dive.state.hero.x + dive.state.hero.w / 2); if (dive.state.hero.x > 11) acts.add(`${diverOf(dive.state).act} ${dive.state.hero.y.toFixed(1)}`); }
  }
  return { far, blows, acts };
};
// The ways that the long proofs find (paces.ts): to play them again takes no time. A change of a room or of a movement can close one: then the long proofs give another.
it.each(Object.entries(ways).flatMap(([id, paces]) => Object.entries(paces).map(([pace, way]) => ({ id: id as RoomId, pace: pace as Pace, way }))))('$id has a way out that is known, at the pace "$pace"', ({ id, pace, way }) => {
  const dive = enterRoom(roomOf(id), pace);
  const told: string[] = [];
  let fault: string | null = null;
  for (const [input, count] of readWay(way)) for (let i = 0; i < count && !dive.state.won; i++) {
    const { act, x, y } = diverOf(dive.state);
    stepDive(dive, dive.state, input, input.use);
    fault ??= tooFast(dive, { act, x, y }, dive.state);
    if (dive.state.steps % 15 === 0 || dive.state.won) told.push(`${dive.state.steps}:${diverOf(dive.state).act} ${dive.state.hero.x.toFixed(1)},${dive.state.hero.y.toFixed(1)}`);
  }
  expect(dive.state.won, told.slice(-12).join(' ')).toBe(true);
  // Never faster than what she can do: limitOf in robot.ts says it for each movement.
  expect(fault).toBeNull();
});
it('knows a way for each room, at each pace', () => {
  expect(Object.entries(ways).map(([id, paces]) => [id, Object.keys(paces)])).toEqual(ROOMS.map(({ id }) => [id, Object.keys(PACES)]));
});

describe('the shut door, at the edge of the basin', () => {
  it.each(Object.keys(PACES) as Pace[])('lets down whoever swims against it while the sea goes out, stung once and brought back to the left, at the pace "%s"', (pace) => {
    const dive = enterRoom(roomOf('bassins'), pace);
    const { far, blows, acts } = against(dive, (_, blows) => ({ x: blows ? 0 : 1 }), 60 * 40);
    expect(blows).toBe(1);
    expect([far > 12.9, far < 13.01]).toEqual([true, true]);
    // Never on its sill, nor at it by the hands: she stands on the floor of the basin alone, in the last of the water, before it leaves the urchins bare.
    expect([...acts].filter((act) => /^(out|step|catch|hang|pull|stand)/.test(act) && act !== 'stand 1.0')).toEqual([]);
    expect([diverOf(dive.state).act, dive.state.hero.x < 8]).toEqual(['stand', true]);
  });
  it('gives no hold to a jump over the urchins', () => {
    const dive = createDive(roomOf('bassins'), 'vif');
    play(dive, { x: 1 }, 400, (state) => diverOf(state).act === 'stand' && state.hero.x > 5);
    play(dive, { x: 1 }, 60, ({ hero }) => hero.x > 7.9);
    play(dive, { x: 1, jump: true }, 3);
    const { far, blows } = against(dive, (_, blows) => ({ x: blows ? 0 : 1 }), 600);
    expect([blows, far < 13.01]).toEqual([1, true]);
    expect([diverOf(dive.state).act, dive.state.hero.x < 8]).toEqual(['stand', true]);
  });
  it.each(['calme', 'normal'] as const)('opens while she swims against it, and she goes through, at the pace "%s"', (pace) => {
    const dive = enterRoom(roomOf('bassins'), pace);
    for (const [input, count] of readWay('R12 n30 Rd40 r114 nx1')) play(dive, input, count);
    expect(dive.state.own.at(-1)).toBe(1);
    const { far, blows } = against(dive, () => ({ x: 1 }), 60 * 15);
    expect([far > 12.9, far < 13.01]).toEqual([true, true]);
    expect([blows, dive.state.won]).toEqual([0, true]);
  });
});

/** The guard of the long proofs (limitOf in robot.ts), on each movement by itself, before they take ten minutes to find what it forgets. */
describe('is never moved faster than her movement allows', () => {
  const guarded = (dive: ReturnType<typeof createDive>, input: (state: State) => Input & { use?: boolean }, most: number) => {
    const acts = new Set<string>();
    for (let i = 0; i < most && !dive.state.won; i++) {
      const { act, x, y } = diverOf(dive.state);
      const asked = input(dive.state);
      stepDive(dive, dive.state, asked, asked.use);
      acts.add(diverOf(dive.state).act);
      const fault = tooFast(dive, { act, x, y }, dive.state);
      if (fault) throw new Error(`${dive.room.id}, step ${dive.state.steps}: ${fault}`);
    }
    return acts;
  };
  it('stung, then brought back', () => {
    expect([...guarded(enterRoom(roomOf('bassins'), 'vif'), ({ hero }) => ({ x: hero.x < 12 ? 1 : 0 }), 60 * 30)]).toEqual(expect.arrayContaining(['swim', 'hurt', 'stand']));
  });
  it('out of the water, over the sill of the open door', () => {
    const dive = createDive(roomOf('bassins'), 'vif');
    play(dive, { x: 1 }, 400, (state) => diverOf(state).act === 'stand' && state.hero.x > 5);
    play(dive, { x: -0.5 }, 80, ({ hero }) => hero.x < 6.8);
    play(dive, { x: 0, use: true }, 1);
    play(dive, { x: 0 }, 330);
    expect([...guarded(dive, () => ({ x: 1 }), 600)]).toEqual(expect.arrayContaining(['swim', 'out']));
  });
  it('past a corner over her head, by a jump asked everywhere under the walls of the well', () => {
    for (let steps = 0; steps < 200; steps += 4) {
      const dive = enterRoom(roomOf('puits'), 'vif');
      guarded(dive, () => ({ x: 1 }), steps);
      guarded(dive, () => ({ x: 0.5, jump: true }), 1);
      guarded(dive, () => ({ x: 0.5 }), 60);
      guarded(dive, () => ({ x: 0, up: true }), 60);
    }
  });
  it.each([1, -1])('held under the water by a vault, against the wall, for a whole tide (%i)', (x) => {
    for (const pace of Object.keys(PACES) as Pace[]) for (const wait of [0, 90, 300]) {
      const dive = enterRoom(roomOf('puits'), pace);
      guarded(dive, () => ({ x: 1 }), wait);
      const { ebb, slack, flood } = dive.tide!;
      expect([...guarded(dive, () => ({ x }), 60 * (ebb + slack + flood))]).toContain('swim');
    }
  });
  it.each(ROOMS.map(({ id }) => id))('in %s, by all the gestures of the search one after the other', (id) => {
    for (const pace of Object.keys(PACES) as Pace[]) for (let step = 1; step <= 11; step++) {
      const dive = enterRoom(roomOf(id), pace);
      // The gestures in eleven orders, always the same.
      for (let i = 0, at = step; i < 60; i++, at = (at * 7 + step * i + 3) % MOVES.length) for (const [input, count] of MOVES[at]) guarded(dive, () => input, count);
    }
  });
});
it('has at most 31 moving things in a room: the slabs that are broken are the bits of one number', () => {
  for (const { id } of ROOMS) expect(createDive(roomOf(id), 'vif').level.movers?.length ?? 0, id).toBeLessThan(32);
});
it('does not look for ever for an edge when the water has gone from under a swimmer against a wall', () => {
  const dive = createDive(roomOf('seuil'), 'vif');
  const { hero } = dive.state;
  // The wall at her left, one step away.
  Object.assign(hero, { x: 1.3, act: 'swim', seen: dive.state.steps });
  expect(surfaceOf(dive, dive.state, hero.x, hero.y)).toBe(-Infinity);
  stepDive(dive, dive.state, { x: -1 });
  expect(diverOf(dive.state).act).toBe('air');
});
