import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRandom } from '../../core/random';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, frenchFaults, press } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { placeHero } from '../../platform';
import { createHands } from './controls';
import module from './index';
import { drawFlat } from './flat';
import { frameOf } from './frame';
import { LATER } from './beam';
import './later';
import type { Input } from '../../platform';
import { createClimber } from './climber';
import { createRobot, GOOD, roundByHand } from './robot';
import { read } from './save';
import { stepWorld, WAVE } from './rules';
import { createReach, JOINTS, reachOf } from './reach';
import { COLUMNS, ROWS } from './screens';
import { fr } from './texts';
import { createScene, FOV, PITCH } from './view3d';
import { createWorld, type World } from './world';
import { createSession } from '../../core/session';
import { failed3D, openView, type ViewEvents, viewNews } from '../../shell/openView';
import { createSaved, followSaved } from '../../shell/saved';

const { meta } = module;
const start = (options: Record<string, string> = {}, prepared?: string) => module.create(createTestContext({ seed: 4, meta, options, prepared }));
const hold = (game: GameInstance, action: 'left' | 'right' | 'up' | 'primary', seconds: number) => {
  game.input({ type: 'action', action, phase: 'down' });
  advance(game, seconds);
  game.input({ type: 'action', action, phase: 'up' });
};
const finger = (game: GameInstance, phase: 'down' | 'move' | 'up', x: number, y: number, one: 0 | 1 = 0) => game.input({ type: 'pointer', phase, x, y, finger: one });

/** Where the keeper is, by what is drawn: its lantern hangs beside it. Read from the first hint instead. */
describe('the hands', () => {
  it('go from the first hint to the ladder with the keys, by a jump over the gap', () => {
    const game = start();
    advance(game, 0.1);
    const first = game.hint!.value;
    hold(game, 'right', 0.7);
    game.input({ type: 'action', action: 'right', phase: 'down' });
    hold(game, 'primary', 0.4);
    advance(game, 0.8);
    game.input({ type: 'action', action: 'right', phase: 'up' });
    expect(game.hint!.value).not.toBe(first);
    expect(game.hint!.value).not.toBe('');
  });

  it('do the same with one thumb: a pad born under it, and up to jump', () => {
    const game = start();
    advance(game, 0.1);
    const first = game.hint!.value;
    finger(game, 'down', 80, 440);
    finger(game, 'move', 120, 440);
    advance(game, 0.72);
    finger(game, 'move', 118, 400);
    advance(game, 1.2);
    finger(game, 'up', 118, 400);
    expect(game.hint!.value).not.toBe(first);
  });

  it('climb with the pull that jumped, once the feet are down under a ladder', () => {
    const hands = createHands();
    const world = createWorld(0, 'brise');
    const pull = (x: number, y: number) => hands.input({ type: 'pointer', phase: 'move', x, y, finger: 0 }, 360);
    const run = (steps: number) => { for (let i = 0; i < steps; i++) { world.arms.left = 9; stepWorld(world, hands.ask(world), () => 0.5); } };
    hands.input({ type: 'pointer', phase: 'down', x: 80, y: 440, finger: 0 }, 360);
    placeHero(world.state, 9, 1);
    run(5);
    pull(110, 410);
    run(20);
    expect(world.keeper.stance).toBe('air');
    run(65);
    pull(80, 404);
    run(90);
    expect(world.keeper.y).toBeLessThan(18);
  });

  it('do the same with two thumbs', () => {
    const game = start();
    advance(game, 0.1);
    const first = game.hint!.value;
    finger(game, 'down', 80, 440);
    finger(game, 'move', 120, 440);
    advance(game, 0.72);
    finger(game, 'down', 290, 450, 1);
    advance(game, 0.4);
    finger(game, 'up', 290, 450, 1);
    advance(game, 0.6);
    finger(game, 'up', 120, 440);
    expect(game.hint!.value).not.toBe(first);
  });
});

describe('the views', () => {
  const screens = ['0:1', '1:2', '2:1', '3:3'];
  it.each(screens)('draw the screen %s, upright and flat, within the budget', (prepared) => {
    for (const shape of [{ ...meta.view, wide: false }, { width: 604, height: 340, wide: true }]) {
      const game = start({}, prepared);
      game.fit!({ ...shape, over: { left: 0, right: 0 } });
      advance(game, 9);
      const r3 = createRecordingRenderer3D(shape).record(game);
      const { triangles, drawCalls } = r3.stats();
      console.log(prepared, shape.width, { triangles, drawCalls });
      expect(triangles).toBeLessThan(60_000);
      expect(drawCalls).toBeLessThanOrEqual(40);
      const plain = start({ vue: '2d' }, prepared);
      plain.fit!({ ...shape, over: { left: 0, right: 0 } });
      advance(plain, 9);
      const r = createRecordingRenderer(shape);
      plain.render(r);
      expect(r.calls.length).toBeGreaterThan(100);
    }
  });

  it('tell the same story', () => {
    const [a, b] = ['2d', '3d'].map((vue) => start({ vue, allure: 'tempete' }, '1:1'));
    for (const game of [a, b]) for (let i = 0; i < 20; i++) { hold(game, i % 3 ? 'right' : 'left', 0.7); press(game, 'primary'); advance(game, 0.3); }
    expect([a.status.value, a.score.value]).toEqual([b.status.value, b.score.value]);
  });
});

describe('a round that was left', () => {
  const at = (text: string, options: Record<string, string> = {}) => start({ vue: '2d', ...options }, text);
  it('is taken up again on its screen, with its lamps, its hats, its points and its time', () => {
    const text = '2.1.2.4200.3.47.110.10';
    const game = at(text);
    expect(game.saves!.value).toBe(text);
    expect(game.chapter!.value.count).toBe('3/4');
    advance(game, 0.1);
    expect(game.score.value).toBe(4200);
    advance(game, 5);
    expect(read(game.saves!.value)).toMatchObject({ index: 2, night: 1, lives: 2, missed: 3, lit: [true, true, false] });
    expect(read(game.saves!.value)!.clock).toBeGreaterThanOrEqual(50);
  });
  it('keeps nothing before the first flame', () => {
    const game = start({ vue: '2d' });
    advance(game, 8);
    expect(game.saves!.value).toBe('');
  });
  it.each(['', '4', '4:1', '0:9', '9.0.3.0.0.0.000.11', '2.1.0.10.0.0.000.11', '2.1.3.10.0.0.111.11', '2.1.3.10.0.0.0000.11', '2.1.3.10.99.0.000.11', '3.0.3.0.0.0.0100.111', '3.0.3.0.0.0.1111.111', '2.1.2.4200.3.47.110', 'x', '{"a":1}', '2.1.2.-5.0.0.000.11'])('that is damaged, « %s », gives a new round', (text) => {
    expect(read(text)).toBeNull();
    const game = at(text);
    advance(game, 1);
    if (text && !/^[0-3](:\d)?$/.test(text)) expect(at(text).status.value).toBe(fr.broken);
    expect([game.chapter!.value.count, game.score.value, game.outcome.value]).toEqual(['1/4', 0, null]);
  });
});

it('shows the lighthouse from the sea at the end, in 3D and in 2D', () => {
  const world = createWorld(3, 'brise');
  world.done = 3;
  const frame = frameOf({ ...meta.view, wide: false }, 10);
  const scene = createScene();
  scene.fit(frame);
  const r3 = createRecordingRenderer3D(meta.view).record({ render3d: (r) => scene.draw(r, world, frame) } as GameInstance);
  expect(r3.stats().triangles).toBeGreaterThan(1000);
  expect(r3.stats().triangles).toBeLessThan(60_000);
  console.log('last picture', r3.stats().triangles, r3.stats().drawCalls);
  expect(r3.stats().drawCalls).toBeLessThanOrEqual(40);
  const r = createRecordingRenderer(meta.view);
  drawFlat(r, world, frame);
  expect(r.calls.length).toBeGreaterThan(20);
});

// The rim round an arm is a larger ball turned inside out: only its far side is drawn. Where that far side is nearer than the skin of the arm, a dark ring lies on it.
it('no arm has dark rings on its skin, where it comes to the eye and where it goes from it', () => {
  const share = { comes: [0, 0, 0], goes: [0, 0, 0] };
  /** Metres by which a rim is seen beside its place, at the most: the dark line would be thick on one side of the arm, and gone on the other. */
  let moved = 0;
  for (let index = 0; index < 4; index++) for (let one = 0; one < 8; one++) for (const time of [0.4, 0.8, 1.2]) {
    const world = createWorld(index, 'brise', 1);
    const state = world.arms.states[one];
    Object.assign(state, { phase: 'act', time, lasts: state.arm.kind === 'sweep' ? 1.5 : 5 });
    const reach = createReach();
    if (!reachOf(reach, world.place, state, 0)) continue;
    const scene = createScene();
    const frame = frameOf({ ...meta.view, wide: false });
    scene.fit(frame);
    const r3 = createRecordingRenderer3D(meta.view).record({ render3d: (r) => scene.draw(r, world, frame) });
    const rims = r3.shapes('mesh').filter(({ color, size }) => color[1] < 0.01 && color[0] < 0.05 && Math.abs(size[1] - size[0]) < 0.1).map(({ position: [x, y, z], up }) => ({ x, y, z, radius: Math.hypot(...up) }));
    expect(rims.length).toBeGreaterThan(JOINTS);
    const balls: { x: number; y: number; z: number; radius: number; to: number; joint: number }[] = [];
    for (let i = 0; i < JOINTS - 1; i++) for (let part = 0; part < 8; part++) {
      const [x, y, z, radius] = [0, 1, 2, 3].map((k) => reach[i * 4 + k] + ((reach[i * 4 + 4 + k] - reach[i * 4 + k]) * part) / 8);
      const [dx, dy, dz] = [0, 1, 2].map((k) => reach[i * 4 + 4 + k] - reach[i * 4 + k]);
      balls.push({ x: x - COLUMNS / 2, y: ROWS - y, z, radius, to: dz / Math.hypot(dx, dy, dz), joint: i + part / 8 });
    }
    // Along a line of sight, in metres from the eye: where it comes into a ball, and where it leaves it.
    const middle = ROWS - frame.from - frame.height / frame.unit / 2, distance = frame.height / frame.unit / 2 / Math.tan(FOV / 2);
    const [ey, ez] = [middle + Math.sin(PITCH) * distance, Math.cos(PITCH) * distance];
    const ends = (ball: { x: number; y: number; z: number; radius: number }, to: { x: number; y: number; z: number }) => {
      const long = Math.hypot(to.x, to.y - ey, to.z - ez);
      const along = (ball.x * to.x + (ball.y - ey) * (to.y - ey) + (ball.z - ez) * (to.z - ez)) / long;
      const q = ball.radius ** 2 - (ball.x ** 2 + (ball.y - ey) ** 2 + (ball.z - ez) ** 2 - along ** 2);
      return q < 0 ? null : [along - Math.sqrt(q), along + Math.sqrt(q)];
    };
    const away = ({ x, y, z }: { x: number; y: number; z: number }) => Math.hypot(x, y - ey, z - ez);
    // As they would be without their depth: each on its joint. On the picture they are the same: the same place, the same size.
    const flat = rims.map((rim) => {
      const off = (ball: (typeof balls)[number]) => {
        const [far, near] = [away(rim), away(ball)];
        return Math.hypot(rim.x / far - ball.x / near, (rim.y - ey) / far - (ball.y - ey) / near, (rim.z - ez) / far - (ball.z - ez) / near) + Math.abs(rim.radius / far - (ball.radius + 0.1) / near);
      };
      const own = balls.reduce((best, ball) => (off(ball) < off(best) ? ball : best));
      if (rim.z < own.z - 0.3) moved = Math.max(moved, off(own) * away(own));
      return { ...own, radius: own.radius + 0.1 };
    });
    // A ring is that of a near part, three joints away at the most. Where the arm passes before itself, the rim of its far part is wanted: there it is an outline.
    const ringed = (list: typeof flat, to: (typeof balls)[number], skin: number, joint: number) => list.some((rim) => Math.abs(rim.joint - joint) <= 3 && (ends(rim, to)?.[1] ?? 999) < skin);
    const real = rims.map((rim, i) => ({ ...flat[i], ...rim }));
    for (const ball of balls) {
      if (Math.abs(ball.to) < 0.7) continue;
      let [skin, joint] = [999, 0];
      for (const one of balls) {
        const [enters] = ends(one, ball) ?? [999];
        if (enters < skin) [skin, joint] = [enters, one.joint];
      }
      const count = share[ball.to > 0 ? 'comes' : 'goes'];
      count[0]++;
      if (ringed(real, ball, skin, joint)) count[1]++;
      if (ringed(flat, ball, skin, joint)) count[2]++;
    }
  }
  console.log('points of the skin, under a ring, under a ring without the depth', share, 'a rim beside its place', moved);
  for (const [all, now, without] of Object.values(share)) {
    expect(all).toBeGreaterThan(100);
    expect(without).toBeGreaterThan(20);
    expect(now).toBeLessThan(without / 4);
  }
  expect(moved).toBeLessThan(0.03);
});

it('forgets a press made while the device is measured', () => {
  const game = start();
  const r3 = createRecordingRenderer3D(meta.view);
  r3.settled = false;
  game.render3d!(r3);
  press(game, 'primary');
  finger(game, 'down', 290, 450, 1);
  advance(game, 1);
  r3.settled = true;
  game.render3d!(r3);
  const quiet = start();
  for (const one of [game, quiet]) advance(one, 0.5);
  const drawn = [game, quiet].map((one) => { const r = createRecordingRenderer3D(meta.view); one.render3d!(r); return JSON.stringify(r.shapes().map(({ position }) => position)); });
  expect(drawn[0]).toBe(drawn[1]);
});

const sides = (x: number, y: number) => ([['right', x > 0], ['left', x < 0], ['up', y < 0], ['down', y > 0]] as const).filter(([, on]) => on).map(([action]) => action);

// 40 s: the longest of 1,600 simulated rounds took 35 s. It was 20 while the hand only went to the right, and that way could stay on a storey for ever.
it.each([0, 0.05, 0.1, 0.15, 0.2, 0.25])('ends the round that the browser plays in less than 40 s, with a hand up to %f s late', (late) => {
  const game = start({ vue: '2d' });
  const random = createRandom(7);
  advance(game, 0.1);
  let seconds = 0;
  while (!game.outcome.value && seconds < 120) for (const [x, y, long] of roundByHand(game.hint!.value === fr.teach.light)) {
    for (const action of sides(x, y)) game.input({ type: 'action', action, phase: 'down' });
    const lasts = long + random() * late;
    advance(game, lasts);
    seconds += lasts;
    for (const action of sides(x, y)) game.input({ type: 'action', action, phase: 'up' });
  }
  console.log('round of the browser', late, seconds);
  expect(game.outcome.value).not.toBeNull();
  expect(seconds).toBeLessThan(40);
});

/** One turn of the hand of the browser, by the keys, in a world without its page. Returns its steps. */
function turnOf(world: World, hands: ReturnType<typeof createHands>, random: () => number): number {
  let steps = 0;
  for (const [x, y, long] of roundByHand(world.taught && world.keeper.flame)) {
    for (const action of sides(x, y)) hands.input({ type: 'action', action, phase: 'down' }, 360);
    for (let i = 0; i < long * 60 && world.lives > 0; i++, steps++) stepWorld(world, hands.ask(world), random);
    for (const action of sides(x, y)) hands.input({ type: 'action', action, phase: 'up' }, 360);
  }
  return steps;
}

// A wave or a ladder had left the hand on a storey where the right is a wall, and it pushed against it until the test was cut.
it.each([
  ['the bottom', 0, 5, 19],
  ['the ledge of the flame', 0, 6, 15],
  ['the storey of the first lamp, already lit', 1, 8.5, 11],
  ['the wall at the end of that storey', 1, 15.5, 11],
  ['the left of that storey', 1, 1, 11],
  ['the third storey', 1, 8, 7],
  ['the wall at the end of the third storey', 1, 15.5, 7],
] as const)('one turn of the hand with the flame leads to the sea from %s, wherever the waves and the arms are', (_, lit, x, storey) => {
  for (const wait of [0, 2.3, 4.7, 7.1, 9.9, 13.3]) for (const seed of [1, 2]) {
    const world = createWorld(0, 'brise');
    const { keeper, state } = world;
    const random = createRandom(seed);
    world.taught = true;
    world.lit.fill(true, 0, lit);
    for (let i = 0; i < wait * 60; i++) stepWorld(world, { x: 0 }, random);
    placeHero(state, x, ROWS - storey);
    [keeper.flame, world.lives] = [true, 3];
    stepWorld(world, { x: 0 }, random);
    expect(keeper.y, 'on its feet there').toBeCloseTo(storey, 3);
    turnOf(world, createHands(), random);
    expect(world.lives, `after ${wait} s, chance ${seed}`).toBeLessThan(3);
  }
});

it('the hand of the browser ends its round, however long it waits before it begins', () => {
  // Three of these fifty never ended, those that begin after 2.4, 2.5 and 3.7 s, while the hand only went to the right.
  for (let seed = 51; seed <= 100; seed++) {
    const world = createWorld(0, 'brise', 0, 3, 0, seed);
    const random = createRandom(seed);
    const hands = createHands();
    for (let i = 0; i < (0.1 + (seed % 50) / 12.5) * 60; i++) stepWorld(world, { x: 0 }, random);
    let steps = 0;
    while (world.lives > 0 && steps < 60 * 60) steps += turnOf(world, hands, random);
    expect(world.lives, `chance ${seed}`).toBe(0);
  }
});

/** Plays a round in 2D with two thumbs, as a good hand does: what it sees is what the flat view is given. */
function playing(prepared: string | undefined, seed: number, { later, allure = 'brise' }: { later?: () => Promise<unknown>; allure?: string } = {}) {
  let world!: World;
  const { flat: own } = LATER;
  const game = module.create({ ...createTestContext({ seed, meta, options: { vue: '2d', allure }, prepared }), ...(later && { later }) });
  const flat = createRecordingRenderer(meta.view);
  /** Sees the world of the round. */
  const look = () => { LATER.flat = (_, seen) => { world = seen; }; game.render(flat); LATER.flat = own; };
  look();
  const handOf = (one: World) => (one.tide && one.index === 0 ? createClimber(GOOD) : createRobot(GOOD));
  let [robot, on, pressed] = [handOf(world), world, false];
  finger(game, 'down', 80, 440);
  return {
    game, get world() { return world; },
    /** Until `end`, or for so many seconds. */
    go(end: () => boolean, most: number) {
      for (let i = 0; i < most * 60 && !end() && !game.outcome.value; i++) {
        if (world !== on) [robot, on] = [handOf(world), world];
        const { x = 0, up = false, jump }: Input = world.done < 0 ? robot.ask(world) : { x: 0, jump: false };
        finger(game, 'move', 80 + (x ? Math.sign(x) * (7.2 + 16.5 * Math.abs(x)) : 0), up ? 411 : 440);
        if (!!jump !== pressed) finger(game, (pressed = !!jump) ? 'down' : 'up', 290, 450, 1);
        game.update(1 / 60);
        look();
      }
      return end() || !!game.outcome.value;
    },
  };
}

describe('a whole round', () => {
  it('goes through four screens and three nights, and is won', () => {
    const told = [1, 2, 3, 4, 5, 6].map((seed) => {
      const round = playing(undefined, seed);
      const seen: string[] = [];
      let [points, clock] = [0, 0];
      round.go(() => {
        const at = `${round.world.night}.${round.world.index}`;
        if (seen.at(-1) !== at) seen.push(at);
        expect(round.game.score.value!).toBeGreaterThanOrEqual(points);
        points = round.game.score.value!;
        clock++;
        return false;
      }, 700);
      return { result: round.game.outcome.value?.result, score: round.game.outcome.value?.score, points, seconds: Math.round(clock / 60), seen };
    });
    console.log(told.map(({ result, seconds, points, seen }) => `${result} ${seconds}s ${points} ${seen.length}`).join(' | '));
    const won = told.filter(({ result }) => result === 'won');
    expect(won.length).toBeGreaterThanOrEqual(5);
    for (const one of won) {
      expect(one.seen).toEqual([0, 1, 2].flatMap((night) => [0, 1, 2, 3].map((index) => `${night}.${index}`)));
      expect(one.score).toBe(one.points);
    }
  }, 60_000);

  it.each([['000', 0, 3], ['001', 0, 2], ['000', 1, 2]])('gives a life back after a night without a flask left: %s here, %i before', (oil, before, lives) => {
    const round = playing(`3.0.2.5000.${before}.30.1110.${oil}`, 3);
    expect(round.go(() => round.world.night === 1, 60)).toBe(true);
    expect([round.world.index, round.world.lives, round.game.chapter!.value.count]).toEqual([0, lives, '1/4']);
    expect(read(round.game.saves!.value)).toMatchObject({ index: 0, night: 1, lives, missed: 0 });
  });

  it('is won on the last lamp of the last night, and leaving during the last picture loses nothing', () => {
    const round = playing('3.2.3.9000.0.30.1110.111', 3);
    expect(round.go(() => round.world.done > 1, 60)).toBe(true);
    const [text, points] = [round.game.saves!.value, round.game.score.value];
    expect(points).toBeGreaterThan(9000);
    round.game.dispose();
    const again = playing(text, 3);
    expect(again.world.done).toBe(0);
    expect(again.go(() => false, 20)).toBe(true);
    expect(again.game.outcome.value).toMatchObject({ result: 'won', score: points });
  });

  it('is written when the flame is lost, and the lamp where one comes back gives it again', () => {
    const round = playing('0.0.3.500.0.10.100.11', 3);
    round.game.update(1 / 60);
    // In the way of a wave, which takes the flame. The clock is far from a multiple of five: only the loss writes.
    Object.assign(round.world.state.hero, { x: 15, y: 1.5 });
    Object.assign(round.world, { swell: WAVE[0], clock: 13 });
    for (let i = 0; i < 60 && round.world.keeper.flame; i++) round.game.update(1 / 60);
    expect(round.world.keeper.flame).toBe(false);
    expect(read(round.game.saves!.value)!.clock).toBe(13);
    const again = playing(round.game.saves!.value, 3);
    expect(again.world.keeper.flame).toBe(true);
    // It is what the lamp does there, not a gift of the text.
    again.world.keeper.flame = false;
    again.game.update(1 / 60);
    expect(again.world.keeper.flame).toBe(true);
  });

  it('comes back at its own pace: the shell keeps the options with it', () => {
    let kept: string | null = null;
    const store = createSaved(() => ({ getItem: () => kept, setItem: (_: string, text: string) => { kept = text; }, removeItem: () => { kept = null; } }) as unknown as Storage);
    const session = createSession(module);
    const stop = followSaved(session, meta.id, store);
    session.start({ allure: 'tempete', vue: '3d' }, '1.0.3.500.0.12.1000.111');
    session.stop();
    stop();
    expect(store.of(meta.id).round).toMatchObject({ position: '1.0.3.500.0.12.1000.111', options: { allure: 'tempete' } });
  });
});

/** The answers of later.ts are taken. */
const calm = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
describe('the flat view and the last picture, which come beside the game', () => {
  const { afar, flat } = LATER;
  afterEach(() => { Object.assign(LATER, { afar, flat }); failed3D.value = false; viewNews.value = null; });
  it('is asked for again at the next screen when it has failed', async () => {
    LATER.afar = undefined;
    let asked = 0;
    const round = playing('2.0.3.500.0.12.110.11', 3, { later: () => (asked++ ? Promise.resolve(Object.assign(LATER, { afar, flat })) : Promise.reject(new Error('offline'))) });
    await calm();
    expect([asked, LATER.afar]).toEqual([1, undefined]);
    expect(round.go(() => round.world.index === 3, 90)).toBe(true);
    await calm();
    expect(asked).toBe(2);
    expect(LATER.afar).toBe(afar);
  });
  it.each([true, false])('takes the place of a 3D view that is lost in a round, which goes on where it was; already there: %s', async (there) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    if (!there) Object.assign(LATER, { afar: undefined, flat: undefined });
    let answer = () => Promise.reject<unknown>(new Error('offline'));
    const session = createSession({ ...module, later: () => answer() });
    session.start({ allure: 'tempete', vue: '3d' }, '1.1.2.4200.1.47.1100.110');
    const game = () => { const state = session.state.peek(); if (!('game' in state)) throw new Error(state.phase); return state.game; };
    const first = game();
    let events!: ViewEvents;
    const opened = openView(session, (_, given) => { events = given; return {}; }, () => {});
    for (let i = 0; i < 60; i++) session.tick(1 / 60);
    events.onLost();
    expect(session.state.peek().phase).toBe('paused');
    events.onRestore(new Error('the context does not come back'));
    await calm();
    session.resume();
    expect([opened.scene, game() === first, game().view!.shown.value]).toEqual([false, true, '2d']);
    if (!there) {
      // Held by the shell, clock included, under its button; the pause is still there to leave.
      expect(game().view!.late!.value).toEqual({ phase: 'failed', held: true });
      const { clock } = read(game().saves!.value)!;
      for (let i = 0; i < 600; i++) session.tick(1 / 60);
      expect(read(game().saves!.value)!.clock).toBe(clock);
      answer = () => Promise.resolve(Object.assign(LATER, { afar, flat }));
      game().view!.ask!();
      await calm();
    }
    expect(game().view!.late!.value).toBeNull();
    expect(game().chapter!.value.count).toBe('2/4');
    for (let i = 0; i < 330; i++) session.tick(1 / 60);
    const now = read(game().saves!.value)!;
    expect(now).toMatchObject({ index: 1, night: 1, lives: 2, missed: 1, lit: [true, true, false, false] });
    expect(now.clock).toBeGreaterThanOrEqual(50);
    const r = createRecordingRenderer(meta.view);
    game().render(r);
    expect(r.calls.length).toBeGreaterThan(100);
  });
  it('forgets a swipe that began and ended while the round was held', () => {
    LATER.flat = undefined;
    let world!: World;
    const game = module.create({ ...createTestContext({ seed: 3, meta, options: { vue: '2d' } }), later: () => new Promise(() => {}) });
    const hold = () => { for (let i = 0; i < 9; i++) game.update(1 / 60); };
    hold();
    for (const [phase, x] of [['down', 80], ['move', 120], ['move', 150], ['up', 150]] as const) game.input({ type: 'pointer', phase, x, y: 440, finger: 0 });
    hold();
    LATER.flat = (_, seen) => { world = seen; };
    game.render(createRecordingRenderer(meta.view));
    const { x } = world.keeper;
    for (let i = 0; i < 20; i++) game.update(1 / 60);
    expect(world.keeper.x).toBe(x);
  });
  it('is awaited in 3D when the player asks for 2D, who stays there if it fails', async () => {
    Object.assign(LATER, { afar: undefined, flat: undefined });
    let answer = () => Promise.reject<unknown>(new Error('offline'));
    const { view } = module.create({ ...createTestContext({ seed: 3, meta }), later: () => answer() });
    const press = () => view!.turn({ key: 'switch', phase: 'down' });
    await calm();
    press();
    expect([view!.shown.value, view!.late!.value]).toEqual(['3d', { phase: 'coming', held: false }]);
    await calm();
    expect([view!.shown.value, view!.late!.value]).toEqual(['3d', { phase: 'failed', held: false }]);
    answer = () => Promise.resolve(Object.assign(LATER, { afar, flat }));
    press();
    await calm();
    expect([view!.shown.value, view!.late!.value]).toEqual(['2d', null]);
    press();
    expect(view!.shown.value).toBe('3d');
  });
  it('can never come: the round is won all the same, and can be left', () => {
    LATER.afar = undefined;
    const game = module.create({ ...createTestContext({ seed: 3, meta, prepared: '3.2.3.9000.0.30.1111.111' }), later: () => new Promise(() => {}) });
    advance(game, 3);
    const { triangles } = createRecordingRenderer3D(meta.view).record(game).stats();
    expect(triangles).toBeGreaterThan(10_000);
    const left = module.create({ ...createTestContext({ seed: 3, meta, prepared: '3.2.3.9000.0.30.1111.111' }), later: () => new Promise(() => {}) });
    advance(left, 3);
    left.dispose();
    advance(game, 9);
    expect(game.outcome.value).toMatchObject({ result: 'won', score: 9000 });
  });
});

it('has short hints and plain French', () => {
  expect(frenchFaults(fr)).toEqual([]);
  const { teach } = fr;
  for (const text of [...teach.jump, ...teach.climb, teach.fire, teach.light]) expect([...text].length).toBeLessThanOrEqual(60);
  for (const text of [...Object.values(fr.begin), ...Object.values(fr.news.sign), fr.news.out, fr.shining, fr.news.lit(3), fr.news.gust.left]) expect([...text].length).toBeLessThanOrEqual(66);
});
