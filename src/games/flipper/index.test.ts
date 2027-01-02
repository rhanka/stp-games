import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InputEvent } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, freshObjects, press, STEP, testTheme } from '../../core/testing';
import { createSession } from '../../core/session';
import { createTutorial } from '../../core/tutorial';
import { rulesFor } from '../../core/words';
import { luminance } from '../../gl/color';
import type { Color } from '../../gl/types';
import { project } from '../../gl3d/picking';
import { RecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3, Vec3 } from '../../gl3d/types';
import { prepareCover } from '../../shell/catalogue/cover';
import { FLAT } from './part';
import { compile } from './physics';
import { ORIGIN, UNIT } from './place';
import { createRound } from './rules';
import { createShow, through } from './show';
import { TABLE_NAMES, TABLES } from './tables';
import { READY } from './tables/ready';
import { arrowAt, arrowState, SAVER } from './lamps';
import { flatView, game as module, PARTS, solidView } from './testing/parts';
import { createView3D } from './view3d';

const { meta } = module;
const open = (options: Record<string, string> = {}, seed = 1) => module.create(createTestContext({ meta, options, seed }));
type Game = ReturnType<typeof open>;
const finger = (game: Game, phase: 'down' | 'move' | 'up' | 'cancel', x: number, y = 500, n: 0 | 1 = 0) => game.input({ type: 'pointer', phase, x, y, finger: n });

/** Plays the script of the full round: one finger, both halves in turn. Returns the states that a player reads, and the seconds. */
function playToTheEnd(options: Record<string, string>, touch: (game: Game, turn: number) => void, seed = 1) {
  const game = open(options, seed);
  const seen: string[] = [];
  let seconds = 0;
  for (let turn = 0; !game.outcome.value && seconds < 400; turn++) {
    touch(game, turn);
    seconds += advance(game, 0.35) * STEP;
    const now = `${game.status.value} | ${game.hint!.value} | ${game.score.value}`;
    if (seen.at(-1) !== now) seen.push(now);
  }
  return { game, seen, seconds };
}
const byFinger = (game: Game, turn: number) => {
  finger(game, 'down', turn % 2 ? 270 : 90);
  finger(game, 'up', turn % 2 ? 270 : 90);
};
const byKey = (game: Game, turn: number) => press(game, turn < 200 ? (['left', 'primary', 'right'] as const)[turn % 3] : 'down');

it('says what to do, from the launcher to the first step', () => {
  const game = open();
  expect(game.status.value).toBe('Balle 1 sur 3. Tire, puis lâche !');
  expect(game.hint!.value).toBe('Ouvre les trois serrures du vieux coffre.');
  finger(game, 'down', 100, 300);
  finger(game, 'move', 100, 420);
  advance(game, 0.2);
  finger(game, 'up', 100, 420);
  advance(game, 0.2);
  expect(game.status.value).toBe('Le coffre du marin : 0 sur 3');
});

it.each([['one finger', byFinger], ['the keyboard', byKey]] as const)('goes from the launch to the end with %s alone', (_, touch) => {
  const { game, seconds } = playToTheEnd({ niveau: 'difficile' }, touch);
  expect(game.outcome.value).not.toBeNull();
  expect(seconds).toBeLessThan(200);
  const { outcome, status, score } = game;
  const last = [outcome.value, status.value, score.value];
  touch(game, 0);
  for (let i = 0; i < 60; i++) game.update(STEP);
  expect([outcome.value, status.value, score.value]).toEqual(last);
});

it('gives the same round twice for the same seed and the same gestures', () => {
  const [a, b] = [1, 2].map(() => playToTheEnd({ niveau: 'moyen' }, byFinger, 11));
  expect(a.seen.length).toBeGreaterThan(5);
  expect(b.seen).toEqual(a.seen);
  expect(b.game.outcome.value).toEqual(a.game.outcome.value);
});

it('celebrates finishing the story during play and ends at the last drain', () => {
  const { game, seen } = playToTheEnd({ doigts: 'ensemble' }, byFinger, 5);
  expect(game.outcome.value).toMatchObject({ result: 'lost', score: game.score.value });
  expect(game.stars?.value).toBeGreaterThan(0);
  expect(seen.join('\n')).toMatch(/Histoire terminée ! \+40.000 \| Ben Gunn/);
});

it('says how many balls are left, then where the story stopped', () => {
  const { game, seen } = playToTheEnd({ niveau: 'difficile' }, (round, turn) => {
    if (!round.status.value.startsWith('Il reste')) byFinger(round, turn); // else the next ball leaves before its number is read
  });
  const statuses = seen.map((line) => line.split(' | ')[0]);
  expect(statuses).toEqual(expect.arrayContaining(['La balle revient !', 'Il reste 2 balles.', 'Dernière balle.', 'Balle 2 sur 3. Tire, puis lâche !']));
  expect(game.outcome.value).toEqual({ result: 'lost', score: game.score.value, message: expect.stringMatching(/^La dernière balle est partie, à l’étape « .+ »\.$/) });
});

describe('the options', () => {
  it('offers the available stories without a difficulty choice', () => {
    const labels = (id: string) => meta.options!.find((option) => option.id === id)?.choices.map(({ label }) => label);
    expect(labels('niveau')).toBeUndefined();
    expect(labels('table')).toEqual(['L’Île au trésor', 'Vingt mille lieues sous les mers', 'Le Tour du monde en 80 jours', 'L’Odyssée', 'Les Neuf Mondes', 'Les Mille et Une Nuits', 'Le Livre de la jungle', 'Hansel et Gretel', 'La Belle au bois dormant', 'Thésée et le Minotaure', 'Momotarō', 'Jack et le haricot magique', 'Les Souliers d’argent']);
    expect(meta).toMatchObject({ fingers: 2, endless: true });
    expect(rulesFor(meta.rules, 'keys').at(-1)).toMatch(/^Au clavier, la touche V/);
    expect(rulesFor(meta.rules, 'touch').at(-1)).toMatch(/^La partie se termine/);
  });
  it('ignores the difficulty in old options', () => {
    expect(open({ niveau: 'facile' }).status.value).toBe('Balle 1 sur 3. Tire, puis lâche !');
    expect(open({ niveau: 'difficile' }).status.value).toBe('Balle 1 sur 3. Tire, puis lâche !');
  });
  it('says the table of the round as its place, for the music of the place', () => {
    for (const { value } of READY) expect(open({ table: value }).place).toBe(value);
  });
});

const isColor = (arg: unknown) => Array.isArray(arg) && arg.length === 4 && arg.every((part) => part >= 0 && part <= 1);

describe('the flat view', () => {
  it('draws what the ball can hit, on every table, inside the view and without a text', () => {
    for (const name of TABLE_NAMES) {
      const round = createRound(compile(TABLES[name]), 2);
      const view = flatView(round);
      round.sim.launch(0.8);
      for (let i = 0; i < 90; i++) {
        round.update();
        view.see();
        view.update(STEP);
      }
      const r = createRecordingRenderer(meta.view);
      view.render(r, null);
      expect(r.texts(), name).toEqual([]);
      const lines = r.calls.flatMap((call) => (call.method === 'line' ? [call.args] : []));
      const discs = r.calls.flatMap((call) => (call.method === 'circle' ? [call.args] : []));
      const near = (a: number, b: number) => Math.abs(a - b) < 0.01;
      for (const s of round.sim.world.solids) {
        if (s.floor !== 0 || (s.part && !round.sim.on[s.part.index]) || s.part?.kind === 'target') continue;
        if ((s.k === 0 && s.r > 0) || s.k === 3) {
          const seen = lines.some(([x1, y1, x2, y2]) => near(x1, 180 + 26 * s.ax) && near(y1, 18 + 26 * s.az) && near(x2, 180 + 26 * s.bx) && near(y2, 18 + 26 * s.bz));
          expect(seen, `${name}: a wall at ${s.ax}, ${s.az}`).toBe(true);
        } else if (s.k === 2) {
          expect(discs.some(([x, y]) => near(x, 180 + 26 * s.cx) && near(y, 18 + 26 * s.cz)), `${name}: a disc at ${s.cx}, ${s.cz}`).toBe(true);
        }
      }
    }
  });

  it('is less lit in the evening, but its lamps are not', () => {
    for (const name of TABLE_NAMES) {
      const calls = [false, true].map((dark) => {
        const r = { ...createRecordingRenderer(meta.view), theme: { ...testTheme, dark } };
        flatView(createRound(compile(TABLES[name]), 2)).render(r, null);
        return r.calls;
      });
      const [day, evening] = calls.map((some) => some.map((call) => [JSON.stringify([call.method, ...call.args.filter((arg) => !isColor(arg))]), call.args.find(isColor)] as const));
      expect(evening.map(([shape]) => shape), name).toEqual(day.map(([shape]) => shape));
      const same = day.filter(([, color], i) => JSON.stringify(color) === JSON.stringify(evening[i][1])).length;
      expect(same, name).toBeGreaterThan(0);
      expect(same / day.length, name).toBeLessThan(0.5);
      const light = (some: typeof day) => some.reduce((sum, [, color]) => sum + luminance(color as unknown as Color), 0);
      expect(light(evening), name).toBeLessThan(0.9 * light(day));
    }
  });

  it('draws every arc where the ball meets it', () => {
    const world = compile(TABLES['treasure-island']);
    const round = createRound(world);
    const r = createRecordingRenderer(meta.view);
    flatView(round).render(r, null);
    const ends = r.calls.flatMap((call) => (call.method === 'line' ? [[(call.args[0] - 180) / 26, (call.args[1] - 18) / 26], [(call.args[2] - 180) / 26, (call.args[3] - 18) / 26]] : []));
    for (const s of world.solids.filter((q) => q.k === 1 && q.r !== 5)) {
      for (const [dx, dz] of [[s.sx, s.sz], [s.ex, s.ez]]) {
        expect(ends.some(([x, z]) => Math.abs(x - s.cx - s.r * dx) < 0.001 && Math.abs(z - s.cz - s.r * dz) < 0.001)).toBe(true);
      }
    }
  });

  it('puts the arrow 1.3 units before each goal, on the line from the flippers, on the table', () => {
    for (const name of TABLE_NAMES) {
      const world = compile(TABLES[name]);
      for (const { goals } of TABLES[name].story) {
        for (const goal of goals) {
          const id = goal.by ?? goal.id;
          if (world.byId[id].def.floor) continue;
          const { x, z, dx, dz } = arrowAt(world, id);
          expect(dx * dx + dz * dz).toBeCloseTo(1, 9);
          expect(dz, `${name} ${id}`).toBeLessThan(0);
          expect(Math.abs(x), `${name} ${id}`).toBeLessThan(5);
          expect(z, `${name} ${id}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('moves nothing by itself with reduced motion, and never changes the round', () => {
    const round = createRound(compile(TABLES['treasure-island']), 2);
    const view = flatView(round);
    const shapes = () => {
      const r = createRecordingRenderer({ ...meta.view, reducedMotion: true });
      view.render(r, null);
      return JSON.stringify(r.calls);
    };
    const before = JSON.stringify([round.sim.balls, round.left, round.sim.on]);
    const first = shapes();
    view.push(1, 0);
    view.update(0.05);
    expect(shapes()).toBe(first);
    expect(JSON.stringify([round.sim.balls, round.left, round.sim.on])).toBe(before);
  });
});

it('shows the ball that plays on its picture', () => {
  const { game, area } = prepareCover(module);
  const r = createRecordingRenderer(meta.view);
  game.render(r);
  expect(game.status.value).toMatch(/^Le coffre du marin/);
  expect(area).toEqual({ x: 40, y: 0, size: 280 });
});

describe('the tutorial', () => {
  /** One tutorial at the step `index`, with what completes it. */
  const at = (index: number, table = READY[0].value) => {
    const tutorial = createTutorial(module, undefined, table)!;
    for (let i = 0; i < index; i++) tutorial.next();
    const run = (seconds: number) => {
      for (let i = 0; i < seconds / STEP && !tutorial.completed.peek(); i++) tutorial.session.tick(STEP);
      return tutorial.completed.peek();
    };
    return { tutorial, run, send: (event: InputEvent) => tutorial.session.input(event) };
  };
  const everyTable = <T extends readonly unknown[]>(rows: readonly T[]) => READY.flatMap(({ value }) => rows.map((row) => [...row, value] as const));
  it.each(everyTable([[0, 'down'], [1, 'left'], [2, 'right'], [3, 'primary'], [4, 'up']] as const))('has a step %i that the key %s completes, at once or after a long look: %s', (index, action, table) => {
    for (const wait of [0, 7]) {
      const { tutorial, run, send } = at(index, table);
      run(wait);
      expect(tutorial.completed.peek()).toBe(false);
      send({ type: 'action', action, phase: 'down' });
      run(0.1);
      send({ type: 'action', action, phase: 'up' });
      expect(run(3), `after ${wait} s`).toBe(true);
      tutorial.stop();
    }
  });
  /** What each step points at, on the table: launcher, flippers, the ball on the flipper, the middle. */
  const THINGS: readonly Vec3[] = [[4.6, 0.3, 20.6], [-2.3, 0.3, 18.8], [1.6, 0.3, 18.8], [-4.2, 0.4, 12.4], [0, 0, 10]];
  /** Where the first goal of these tables is: the dome of iron, the stamp in the middle, the rune in the middle, the moon lane, the middle wolf. The others begin at the target on the left. */
  const GOALS: Readonly<Record<string, Vec3>> = { 'vingt-mille-lieues': [-0.25, 0.5, 4.6], 'tour-du-monde': [-0.53, 0.4, 5.41], 'neuf-mondes': [-0.965, 0.4, 5.04], 'mille-et-une-nuits': [-4.5, 0.4, 6.4], 'livre-de-la-jungle': [-0.775, 0.4, 6.485], momotaro: [-4.375, 0.4, 12.465], 'jack-et-le-haricot': [-4.375, 0.4, 12.465], 'magicien-d-oz': [0.18, 0.4, 8.2] };
  it.each(everyTable([[0, 'down'], [1, 'none'], [2, 'none'], [3, 'none'], [4, 'up']] as const))('points at the thing of the step %i where it is seen in 3D, and a finger on it (%s) completes the step: %s', (index, slide, table) => {
    const isOwn = index === 3 && table in GOALS;
    const goal = GOALS[table];
    const thing = isOwn ? goal : THINGS[index];
    const { target } = meta.tutorial![index];
    for (const free of [undefined, { x: -20, y: -60, width: 400, height: 760 }]) {
      const { tutorial, run, send } = at(index, table);
      const state = tutorial.session.state.peek();
      if (!('game' in state)) throw new Error('no game');
      const { game } = state;
      expect(game.target3d!(target!)).toBeNull(); // nothing is drawn yet
      const r = new RecordingRenderer3D(meta.view);
      if (free) r.free = free;
      r.record(game);
      const seen = game.target3d!(target!)!;
      const place: MutableVec3 = [0, 0, 0];
      project(r.camera!, thing[0], thing[1], thing[2], place); // also beside the box of the game, on a tall screen
      expect(place[0]).toBeGreaterThan(seen.x);
      expect(place[0]).toBeLessThan(seen.x + seen.width);
      expect(place[1]).toBeGreaterThan(seen.y);
      expect(place[1]).toBeLessThan(seen.y + seen.height);
      expect(Math.min(seen.x - r.free.x, r.free.x + r.free.width - seen.x - seen.width, r.free.y + r.free.height - seen.y - seen.height)).toBeGreaterThan(-1);
      expect(seen).not.toEqual(target);
      const [x, y] = [seen.x + seen.width / 2, seen.y + seen.height / 2];
      const to = y + { down: 90, up: -90, none: 0 }[slide];
      send({ type: 'pointer', phase: 'down', x, y, finger: 0 });
      send({ type: 'pointer', phase: 'move', x, y: to, finger: 0 });
      run(0.15);
      send({ type: 'pointer', phase: 'up', x, y: to, finger: 0 });
      if (slide !== 'none') send({ type: 'swipe', direction: slide });
      expect(run(3)).toBe(true);
      // The flat view keeps the places of the step, or has those of its table.
      game.view!.show('2d');
      const flat = game.target3d!(target!);
      expect(flat === null).toBe(!isOwn);
      if (flat) {
        const [px, py] = [180 + 26 * goal[0], 18 + 26 * goal[2]];
        expect(px > flat.x && px < flat.x + flat.width && py > flat.y && py < flat.y + flat.height).toBe(true);
      }
      tutorial.stop();
    }
  });
  it.each(READY.map(({ value }) => value))('sends the waiting ball to the first goal however long the touch lasts: %s', (table) => {
    for (const updates of [1, 2, 3, 4, 5, 6, 7, 9, 12, 20, 60]) {
      const { tutorial, run, send } = at(3, table);
      run(0.5);
      send({ type: 'action', action: 'primary', phase: 'down' });
      run((updates - 0.5) * STEP);
      send({ type: 'action', action: 'primary', phase: 'up' });
      expect(run(3), `${updates} updates`).toBe(true);
      tutorial.stop();
    }
  });
  it('takes a slide upwards as a push, whenever it comes', () => {
    for (let wait = 0; wait < 12; wait += 0.5) {
      const { tutorial, run, send } = at(4);
      run(wait);
      send({ type: 'pointer', phase: 'down', x: 180, y: 320, finger: 0 });
      run(0.15);
      send({ type: 'pointer', phase: 'up', x: 180, y: 216, finger: 0 });
      send({ type: 'swipe', direction: 'up' });
      expect(tutorial.completed.peek(), `after ${wait} s`).toBe(true);
      tutorial.stop();
    }
  });
});

describe('the two views', () => {
  const both = (game: Game) => {
    const flat = createRecordingRenderer(meta.view);
    game.render(flat);
    if (game.view!.shown.value !== '2d') new RecordingRenderer3D(meta.view).record(game);
    return flat.calls.length;
  };

  describe('while the file of the flat view is on its way', () => {
    const make = FLAT.make;
    beforeEach(() => { FLAT.make = undefined; });
    beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); });
    afterEach(() => { FLAT.make = make; vi.restoreAllMocks(); });
    /** A round whose file comes, or is refused, when the test says it. */
    const onItsWay = () => {
      const asked: { resolve(): void; reject(): void }[] = [];
      const later = () => new Promise<void>((resolve, reject) => asked.push({ resolve: () => { FLAT.make = make; resolve(); }, reject: () => reject(new Error('no connection')) }));
      const settle = () => new Promise((resolve) => setTimeout(resolve));
      return { later, asked, settle };
    };
    const waiting = (vue: string) => {
      const way = onItsWay();
      return { ...way, game: module.create({ ...createTestContext({ meta, options: { vue }, seed: 4 }), later: way.later }) };
    };

    it('holds a round that starts in 2D until it is there, its ball and its clock, and asks again only when told to', async () => {
      const { later, asked, settle } = onItsWay();
      const spent: number[] = [];
      const policy = { refusal: () => null, record() {}, spend: (_: string, seconds: number) => { spent.push(seconds); return null; } };
      const session = createSession({ ...module, later }, { policy, seed: () => 4 });
      session.start({ vue: '2d' });
      const { game } = session.state.peek() as { game: Game };
      const launch = () => { for (const phase of ['down', 'up'] as const) session.input({ type: 'action', action: 'primary', phase }); };
      const play = (seconds: number) => { for (let n = 0; n < seconds * 60; n++) session.tick(STEP); };
      const before = game.status.value;
      const { late } = game.view!;
      expect(late!.value).toEqual({ phase: 'coming', held: true });
      launch();
      play(3);
      expect(both(game)).toBe(0);
      asked[0].reject();
      await settle();
      expect(late!.value).toEqual({ phase: 'failed', held: true });
      expect(game.view!.shown.value).toBe('2d'); // perhaps the only view of this device
      launch();
      play(3);
      expect([game.status.value, asked.length, spent]).toEqual([before, 1, []]);
      game.view!.ask!();
      expect(late!.value).toEqual({ phase: 'coming', held: true });
      expect(asked).toHaveLength(2);
      asked[1].resolve();
      await settle();
      expect(late!.value).toBeNull();
      play(0.1);
      expect(both(game)).toBeGreaterThan(0);
      expect(game.status.value).toBe(before); // no launch was kept
      launch();
      play(2);
      expect(game.status.value).not.toBe(before);
      expect(spent.length).toBeGreaterThan(0);
    });

    it('lets the player leave the wait for 3D', async () => {
      const { game, asked, settle } = waiting('2d');
      game.view!.turn({ key: 'switch', phase: 'down' });
      expect([game.view!.shown.value, game.view!.late!.value]).toEqual(['3d', null]);
      asked[0].reject();
      await settle();
      expect(game.view!.late!.value).toBeNull(); // nobody waits for it
      const before = game.status.value;
      press(game, 'primary');
      advance(game, 2);
      expect(game.status.value).not.toBe(before);
    });

    it('goes on in 3D when the player asks for 2D too early, then crosses', async () => {
      const { game, asked, settle } = waiting('3d');
      const twin = open({}, 4);
      for (const one of [game, twin]) press(one, 'primary');
      game.view!.turn({ key: 'switch', phase: 'down' });
      for (const one of [game, twin]) advance(one, 2);
      expect([game.status.value, game.score.value]).toEqual([twin.status.value, twin.score.value]);
      expect(game.view!.late!.value).toEqual({ phase: 'coming', held: false });
      asked[0].resolve();
      await settle();
      advance(game, 0.5);
      expect(game.view!.shown.value).toBe('2d');
      expect(both(game)).toBeGreaterThan(0);
    });

    it('stays in 3D when it is refused', async () => {
      const { game, asked, settle } = waiting('3d');
      game.view!.turn({ key: 'switch', phase: 'down' });
      asked[0].reject();
      await settle();
      advance(game, 1);
      expect(game.view!.shown.value).toBe('3d');
      expect(game.view!.late!.value).toEqual({ phase: 'failed', held: false });
      game.view!.turn({ key: 'switch', phase: 'down' });
      expect(asked).toHaveLength(2);
    });

    it('says nothing to a round in 3D that has asked for nothing', async () => {
      const { game, asked, settle } = waiting('3d');
      asked[0].reject();
      await settle();
      expect(game.view!.late!.value).toBeNull();
    });
  });

  it('opens in 3D, and goes to 2D and back without a change in the round', () => {
    const [still, moving] = [open({}, 4), open({}, 4)];
    const { view } = moving;
    expect(view!.shown.value).toBe('3d');
    for (const game of [still, moving]) {
      press(game, 'primary');
      advance(game, 1);
    }
    expect(both(moving)).toBe(0);
    const before = [moving.status.value, moving.score.value];
    for (const to of ['2d', '3d']) {
      view!.turn({ key: 'switch', phase: 'down' });
      view!.turn({ key: 'switch', phase: 'up' });
      expect(view!.shown.value).toBe('both');
      moving.update(STEP);
      expect(both(moving)).toBeGreaterThan(0);
      // The ball waits until the other view is there: the round then goes on from the same place.
      let steps = 1;
      while (view!.shown.value === 'both') {
        moving.update(STEP);
        steps++;
      }
      expect(steps * STEP).toBeLessThan(0.3);
      expect(view!.shown.value).toBe(to);
      expect([moving.status.value, moving.score.value]).toEqual(before);
    }
    // Two updates were already played, each at the end of a change.
    advance(moving, 6);
    for (let i = 0; i < 2; i++) still.update(STEP);
    advance(still, 6);
    expect([moving.status.value, moving.score.value, moving.hint!.value]).toEqual([still.status.value, still.score.value, still.hint!.value]);
  });

  it('comes back at once when the key is pressed twice', () => {
    const { view } = open();
    for (let i = 0; i < 2; i++) view!.turn({ key: 'switch', phase: 'down' });
    expect(view!.shown.value).toBe('3d');
  });

  it('gives the same round in 2D and in 3D', () => {
    const [a, b] = ['2d', '3d'].map((vue) => playToTheEnd({ niveau: 'difficile', vue }, byFinger, 7));
    expect(b.seen).toEqual(a.seen);
    expect(b.game.outcome.value).toEqual(a.game.outcome.value);
  });

  it('handles later.ts arriving mid-round without throwing or double-counting', () => {
    const saved = { make: FLAT.make, sounds: FLAT.sounds, dust: FLAT.dust, show: FLAT.show, lamps: FLAT.lamps };
    try {
      const twin = open({ vue: '3d' }, 9);
      FLAT.make = FLAT.sounds = FLAT.dust = FLAT.show = FLAT.lamps = undefined;
      const game = open({ vue: '3d' }, 9);
      for (const one of [game, twin]) {
        press(one, 'primary');
        advance(one, 1.5);
      }
      const flat = createRecordingRenderer(meta.view);
      game.render(flat);
      const before = new RecordingRenderer3D(meta.view).record(game);
      Object.assign(FLAT, saved);
      for (const one of [game, twin]) advance(one, 1);
      game.render(flat);
      const after = new RecordingRenderer3D(meta.view).record(game);
      expect(after.stats().still).toBeGreaterThan(before.stats().still);
      expect([game.score.value, game.status.value]).toEqual([twin.score.value, twin.status.value]);
    } finally {
      Object.assign(FLAT, saved);
    }
  });
});

describe('the gains, multiplier bar and blue arrows', () => {
  const flatAt = (x: number, _y: number, z: number, out: [number, number]) => {
    out[0] = ORIGIN.x + UNIT * x;
    out[1] = ORIGIN.y + UNIT * z;
    return true;
  };

  it('draws the gains flat, not at all before the first frame in 3D, then where the eye sees them', () => {
    const round = createRound(compile(TABLES['treasure-island']), 2);
    const show = createShow(round);
    round.events.push({ type: 'gain', id: 'barrel1', points: 100, chain: 1 });
    show.see();
    const at = (from?: Parameters<typeof show.draw>[1]) => {
      const r = createRecordingRenderer(meta.view);
      show.draw(r, from);
      return r.calls.filter((c) => c.method === 'text').map((c) => c.args.slice(0, 3));
    };
    const view3d = solidView(round);
    const flat = at();
    expect(flat.length).toBeGreaterThan(0);
    expect(flat[0][0]).toBe('+100');
    expect(view3d.eye()).toBeNull();
    expect(at(view3d.eye())).toEqual([]);
    view3d.render(new RecordingRenderer3D(meta.view), null);
    const eye = view3d.eye();
    expect(eye).toBeTruthy();
    const solid = at(eye);
    expect(solid).toHaveLength(flat.length);
    expect(solid).not.toEqual(flat);
    // Asked again without an eye, it is flat again.
    expect(at()).toEqual(flat);
  });

  it('keeps gains inside [0, 360] × [0, 592] and z <= 13.5 in both views across all tables', () => {
    const carriers = new Set(['crossing', 'salon', 'steamer', 'train']);
    const seenCarriers = new Set<string>();
    for (const name of TABLE_NAMES.filter((table) => PARTS[TABLES[table].id])) {
      const world = compile(TABLES[name]);
      const round = createRound(world, 2);
      const show = createShow(round);
      const view3d = createView3D(round, PARTS[world.table.id].scene);
      view3d.render(new RecordingRenderer3D(meta.view), null);
      for (const id of Object.keys(world.byId)) {
        if (carriers.has(id)) seenCarriers.add(id);
        round.events.length = 0;
        round.events.push({ type: 'gain', id, points: 5000, chain: 2 });
        show.see();
        for (const [label, at] of [['2d', flatAt], ['3d', through(view3d.eye)]] as const) {
          const r = createRecordingRenderer(meta.view);
          show.flat(r, (x, y, z, out) => {
            expect(z, `${name} ${id}`).toBeLessThanOrEqual(13.5);
            return at(x, y, z, out);
          });
          const texts = r.calls.filter((c) => c.method === 'text');
          expect(texts.length, `${name} ${id} ${label}`).toBeGreaterThan(0);
          for (const { args } of texts) {
            const [value, x, y, size, , options] = args;
            const half = r.measureText(value, size, options) / 2;
            expect(x - half, `${name} ${id} ${label}`).toBeGreaterThanOrEqual(0);
            expect(x + half, `${name} ${id} ${label}`).toBeLessThanOrEqual(360);
            expect(y, `${name} ${id} ${label}`).toBeGreaterThanOrEqual(0);
            expect(y, `${name} ${id} ${label}`).toBeLessThanOrEqual(592);
          }
        }
      }
    }
    expect([...seenCarriers].sort()).toEqual(['crossing', 'salon', 'steamer', 'train']);
  });

  it('allocates no fresh objects per frame during an active chain and three gains', () => {
    const round = createRound(compile(TABLES['treasure-island']), 2);
    const show = createShow(round);
    round.chain = 3;
    round.window = 2.5;
    round.events.push(
      { type: 'gain', id: 'barrel1', points: 1000, chain: 2 },
      { type: 'gain', id: 'plank', points: 5000, chain: 3 },
      { type: 'gain', id: 'pit', points: 2000, chain: 3 },
    );
    show.see();
    const r = createRecordingRenderer(meta.view);
    expect(freshObjects(r, (renderer) => show.flat(renderer, flatAt))).toEqual([]);
  });

  it('holds gains still and moves the chain bar by quarters with reduced motion', () => {
    const round = createRound(compile(TABLES['treasure-island']), 2);
    const show = createShow(round);
    round.chain = 3;
    round.window = 2.1;
    round.events.push({ type: 'gain', id: 'barrel1', points: 2000, chain: 3 });
    show.see();
    const draw = (reducedMotion: boolean) => {
      const r = createRecordingRenderer({ ...meta.view, reducedMotion });
      show.flat(r, flatAt);
      return {
        gainY: r.calls.find((c) => c.method === 'text' && /^\+2[\s,]000$/.test(c.args[0]))!.args[2] as number,
        barW: r.calls.filter((c) => c.method === 'rect').at(-1)!.args[2] as number,
      };
    };
    const start = draw(true);
    expect(start.barW).toBeCloseTo(36 * (3 / 4), 6);
    show.update(0.45);
    expect(draw(true).gainY).toBe(start.gainY);
    expect(draw(false).gainY).toBeLessThan(start.gainY);
  });

  it('caps lit arrows at 5 with goals first, then steady blue open ways while a chain is active', () => {
    const world = compile(TABLES['treasure-island']);
    const round = createRound(world, 2);
    const out = new Map<string, 'goal' | 'treasure' | 'blue'>();
    arrowState(world, round, out);
    expect([...out.entries()]).toEqual([['chest', 'goal']]);
    round.window = 2;
    round.last = 'plank';
    arrowState(world, round, out);
    expect(out.size).toBeLessThanOrEqual(5);
    expect(out.get('chest')).toBe('goal');
    expect(out.get('plank')).toBeUndefined();
    expect(out.get('helm')).toBe('blue');
    expect(out.get('pier')).toBe('blue');
    round.sim.set('pit', true);
    round.last = '';
    arrowState(world, round, out);
    expect(out.size).toBe(5);
    round.told = true;
    arrowState(world, round, out);
    expect(out.size).toBe(0);
    round.loose = true;
    arrowState(world, round, out);
    expect(out.get(round.treasure!)).toBe('treasure');
    round.over = true;
    arrowState(world, round, out);
    expect(out.size).toBe(0);
  });

  it('does not light a swapped mouth blue when its partner is the last chain shot', () => {
    const world = compile({
      id: 'swap',
      sides: { left: 'left', right: 'right' },
      parts: {
        east: { kind: 'rail', mouth: [[-0.8, 9], [0.8, 9]], ride: 0.2, path: [[0, 0, 9], [0, 1, 8], [0, 0, 7]], swap: 'west' },
        west: { kind: 'rail', mouth: [[-0.8, 9], [0.8, 9]], ride: 0.2, path: [[0, 0, 9], [0, 1, 8], [0, 0, 7]], swap: 'east', off: true },
      },
      story: [{ id: 'one', goals: [{ id: 'left' }] }],
    });
    const round = createRound(world, 2);
    round.sim.add({ x: 0, z: 9.3, vz: -10 });
    for (let i = 0; i < 30; i++) round.update();
    const out = new Map<string, 'goal' | 'treasure' | 'blue'>();
    arrowState(world, round, out);
    expect([round.sim.on[world.byId.west.index], round.last, round.window > 0]).toEqual([true, 'east', true]);
    expect(out.get('west')).toBeUndefined();
  });

  it('draws blue chain arrows and the saver in 3D during the single-ball story bonus', () => {
    const world = compile({
      id: 'bonus-lamps',
      sides: { left: 'left', right: 'right' },
      parts: {
        goal: { kind: 'target', p: [[-0.5, 7], [0.5, 7]] },
        spin: { kind: 'spinner', p: [[-1, 6], [1, 6]] },
      },
      story: [{ id: 'one', goals: [{ id: 'goal' }] }],
    });
    const round = createRound(world);
    round.sim.balls.length = 0;
    round.sim.add({ x: 0, z: 7.45, vz: -20 });
    round.save = 3;
    round.update();
    expect(round).toMatchObject({ told: true, loose: false, final: 30 });

    const view = solidView(round);
    const r = new RecordingRenderer3D({ ...meta.view, reducedMotion: true });
    view.render(r, null);
    // The recorder reports the centre of the arrow mesh, slightly forward of its anchor.
    const litAt = (kind: 'mesh' | 'cylinder', x: number, z: number) => r.shapes(kind).some(({ position, glow }) =>
      glow > 0 && Math.hypot(position[0] - x, position[2] - z) < 0.05);
    const arrow = arrowAt(world, 'spin');
    expect(litAt('mesh', arrow.x, arrow.z)).toBe(true);
    expect(litAt('cylinder', ...SAVER)).toBe(true);
  });

  it('lights the treasure arrow after goals and with a steady second ring in 2D reduced motion', () => {
    const world = compile(TABLES['treasure-island']);
    const round = createRound(world, 2);
    round.loose = true;
    round.window = 2;
    const out = new Map<string, 'goal' | 'treasure' | 'blue'>();
    arrowState(world, round, out);
    expect(out.size).toBeLessThanOrEqual(5);
    expect(out.get('chest')).toBe('goal');
    expect(out.get(round.treasure!)).toBe('treasure');
    expect([...out.values()].includes('blue')).toBe(false);
    const arrow = arrowAt(world, round.treasure!);
    const view = flatView(round);
    const r = createRecordingRenderer({ ...meta.view, reducedMotion: true });
    view.render(r, null);
    const rings = r.calls.filter(
      (c) => c.method === 'circle'
        && Math.abs(c.args[0] - (ORIGIN.x + UNIT * arrow.x)) < 1
        && Math.abs(c.args[1] - (ORIGIN.y + UNIT * arrow.z)) < 1
        && c.args[2] > UNIT * 1.5,
    );
    expect(rings).toHaveLength(1);
  });

  it('shows the final sentence, the fallback, and counts the 30 s final on the chain bar without allocating', () => {
    const names = {
      'treasure-island': 'Le partage du trésor',
      'twenty-thousand-leagues': 'Retour à l’air libre',
      'eighty-days': 'Le jour gagné',
      odyssey: 'Le festin d’Ithaque',
      'norse-myths': 'La fête des neuf mondes',
      'arabian-nights': 'La mille et deuxième nuit',
      'jungle-book': 'La loi de la jungle',
      'hansel-and-gretel': 'La maison du père',
      'sleeping-beauty': 'Le château réveillé',
      theseus: 'La voile au large',
      momotaro: 'Le retour de Momotarō',
      'jack-et-le-haricot': 'Au pied du haricot',
      'magicien-d-oz': 'Les champs du Kansas',
      alice: 'Le grand final',
    } as const;
    for (const [table, expected] of Object.entries(names)) {
      const show = createShow(createRound(compile(TABLES[table as keyof typeof TABLES]), 2));
      expect(show.final, table).toBe(expected);
    }
    const round = createRound(compile(TABLES['treasure-island']), 2);
    const show = createShow(round);
    round.told = true;
    round.loose = true;
    round.chain = 3;
    round.window = 2;
    round.final = 15;
    round.double = 15;
    const draw = (reducedMotion: boolean) => {
      const r = createRecordingRenderer({ ...meta.view, reducedMotion });
      show.flat(r, flatAt);
      return {
        label: r.calls.find((c) => c.method === 'text')?.args[0] as string,
        barW: r.calls.filter((c) => c.method === 'rect').at(-1)?.args[2] as number,
      };
    };
    expect(draw(false)).toEqual({ label: '×6', barW: 18 });
    round.final = 16;
    expect(draw(true)).toEqual({ label: '×6', barW: 27 });
    const r = createRecordingRenderer(meta.view);
    expect(freshObjects(r, (renderer) => show.flat(renderer, flatAt))).toEqual([]);
  });
});
