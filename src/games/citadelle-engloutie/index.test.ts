import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRecordingRenderer, createTestContext } from '../../core/testing';
import { fr as deeper } from './words';
import module from './index';
import later from './later';
import { LATER } from './part';
import { type Move, readWay } from './robot';
import { ROAD } from './rooms';
import { fr } from './texts';
import ways from './ways.json';

/** What the hands ask, in place of the fingers. */
const hand = vi.hoisted(() => ({ now: null as Move[number][0] | null }));
vi.mock('./thumbs', async (original) => {
  const real = await original<typeof import('./thumbs')>();
  return { ...real, createThumbs: () => { const thumbs = real.createThumbs(); const step = () => thumbs.step(); return new Proxy(thumbs, { get: (all, name) => (name === 'step' ? () => (hand.now ? { use: false, ...hand.now } : step()) : Reflect.get(all, name)) }); } };
});

const open = (options: Record<string, string>, prepared?: string, heard: string[] = []) =>
  module.create({ ...createTestContext({ meta: module.meta, options }), prepared, sound: (effect) => void heard.push(effect) });
const steps = (game: ReturnType<typeof open>, count: number) => { for (let i = 0; i < count; i++) game.update(1 / 60); };

it('shows on the start page a room, a pace and a view, and nothing else', () => {
  expect(module.meta.options!.map(({ id }) => id)).toEqual(['salle', 'allure', 'vue']);
  expect(module.meta.options!.find(({ id }) => id === 'allure')!.choices.map(({ label }) => label)).toEqual(['Calme', 'Normale', 'Vive']);
});
it('goes on at the door of the room where the round was left, at its own pace', () => {
  const game = open({ allure: 'vif' }, '1 dalles calme 5321 bassins');
  expect([game.chapter!.value, game.saves!.value, game.status.value, game.written!.value]).toEqual([{ name: fr.rooms.dalles, count: '3/4' }, '1 dalles calme 5321 bassins', deeper.enter.dalles, false]);
  expect(open({}, 'nothing').status.value).toBe(fr.lost);
  const gone = open({}, '1 cave calme 1 -');
  expect([gone.status.value, gone.written!.value, gone.chapter!.value.name]).toEqual([fr.gone, false, fr.rooms.seuil]);
  expect(open({}).saves!.value).toBe('');
});
it('says aloud what the sea does, then lets it take the room back, and the round goes on in the same room', () => {
  const game = open({ salle: 'bassins', allure: 'vif' });
  const said: string[] = [];
  for (let i = 0; i < 100 * 60; i++) { steps(game, 1); if (said.at(-1) !== game.status.value) said.push(game.status.value); }
  expect(said).toEqual([fr.ready, deeper.sea.slack, deeper.sea.flood, deeper.drowned, deeper.sea.slack].slice(0, said.length));
  expect(said).toContain(deeper.drowned);
  expect(game.outcome.value).toBeNull();
});
it.each(['calme', 'normal', 'vif'] as const)('goes from the first room to the end, by the ways that are known, at the pace "%s"', (pace) => {
  const game = open({ allure: pace });
  for (const [i, id] of ROAD.entries()) {
    expect(game.chapter!.value).toEqual({ name: fr.rooms[id], count: `${i + 1}/${ROAD.length}` });
    for (const [input, count] of readWay(ways[id][pace])) { hand.now = input; steps(game, count); }
    hand.now = null;
    // The way out leads on by itself.
    for (let wait = 0; wait < 600 && game.chapter!.value.name === fr.rooms[id] && !game.outcome.value; wait++) steps(game, 1);
  }
  expect(game.outcome.value).toMatchObject({ result: 'won' });
}, 30_000);
it('shows the reason of a failure to the eyes too, for a moment', () => {
  const heard: string[] = [];
  const game = open({ salle: 'dalles' }, undefined, heard);
  game.input({ type: 'action', action: 'right', phase: 'down' });
  // She wakes on the last safe edge, whatever the water has taken: only the words count here.
  for (let i = 0; i < 60 * 60 && game.status.value !== fr.fell && game.status.value !== deeper.stung; i++) steps(game, 1);
  if (game.status.value === fr.fell) { expect(game.written!.value).toBe(false); steps(game, 260); expect(game.written!.value).toBe(true); }
  expect(heard).toContain('flip');
});

describe('while the file of the other rooms and of the flat view is on its way', () => {
  type Game = ReturnType<typeof open>;
  let asked: { come(): Promise<void>; refuse(): Promise<void> }[];
  beforeEach(() => { asked = []; delete LATER.file; vi.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => { LATER.file = later; vi.restoreAllMocks(); });
  const settle = () => new Promise<void>((resolve) => { setTimeout(resolve); });
  const start = (options: Record<string, string> = {}, prepared?: string): Game => module.create({
    ...createTestContext({ meta: module.meta, options }), prepared,
    later: () => new Promise((resolve, reject) => { asked.push({ come: () => { LATER.file = later; resolve(later); return settle(); }, refuse: () => { reject(new Error('no connection')); return settle(); } }); }),
  });
  const drawn = (game: Game) => { const r = createRecordingRenderer(module.meta.view); game.render(r); return r.calls.length; };
  const press = (game: Game, action: 'right' | 'primary') => game.input({ type: 'action', action, phase: 'down' });
  const turn = (game: Game) => game.view!.turn({ key: 'switch', phase: 'down' });
  /** The sea and the diver are where they were: nothing has moved. */
  const moves = (game: Game) => { const before = game.hint!.value + game.status.value; press(game, 'right'); steps(game, 400); return game.hint!.value + game.status.value !== before; };

  it('holds a round that begins in 2D until the view is there, and asks again only when told to', async () => {
    const game = start({ vue: '2d' });
    const empty = drawn(game);
    expect(game.view!.late!.value).toEqual({ phase: 'coming', held: true });
    expect(moves(game)).toBe(false);
    await asked[0].refuse();
    expect([game.view!.late!.value, game.view!.shown.value]).toEqual([{ phase: 'failed', held: true }, '2d']);
    steps(game, 2000);
    expect(asked).toHaveLength(1);
    game.view!.ask!();
    expect(game.view!.late!.value).toEqual({ phase: 'coming', held: true });
    await asked[1].come();
    expect(game.view!.late!.value).toBeNull();
    expect(drawn(game)).toBeGreaterThan(empty + 50);
  });
  it('holds a round that loses its 3D before the flat view is there, and says it', async () => {
    const game = start();
    steps(game, 100);
    expect(game.view!.late!.value).toBeNull();
    // What the page does when 3D is lost.
    game.view!.show('2d');
    expect([game.view!.shown.value, game.view!.late!.value]).toEqual(['2d', { phase: 'coming', held: true }]);
    expect(moves(game)).toBe(false);
    await asked[0].refuse();
    expect(game.view!.late!.value).toEqual({ phase: 'failed', held: true });
    game.view!.ask!();
    await asked[1].come();
    expect([game.view!.late!.value, game.view!.shown.value]).toEqual([null, '2d']);
  });
  it('leaves the round in 3D when the player asks for 2D too early', async () => {
    const game = start();
    turn(game);
    expect([game.view!.shown.value, game.view!.late!.value]).toEqual(['3d', { phase: 'coming', held: false }]);
    await asked[0].refuse();
    expect([game.view!.shown.value, game.view!.late!.value]).toEqual(['3d', { phase: 'failed', held: false }]);
    turn(game);
    await asked[1].come();
    expect([game.view!.shown.value, game.view!.late!.value]).toEqual(['2d', null]);
    turn(game);
    expect(game.view!.shown.value).toBe('3d');
  });
  it('waits at the door of a kept room, begins with the first one when it is refused, and keeps the round', async () => {
    const kept = '1 dalles calme 5321 bassins';
    const game = start({}, kept);
    expect([game.status.value, game.written!.value, game.saves!.value]).toEqual([fr.coming, false, kept]);
    await asked[0].refuse();
    expect([game.status.value, game.chapter!.value.name, game.saves!.value]).toEqual([fr.missing, fr.rooms.seuil, kept]);
    const other = start({}, kept);
    await asked[1].come();
    expect([other.status.value, other.chapter!.value, other.saves!.value]).toEqual([deeper.enter.dalles, { name: fr.rooms.dalles, count: '3/4' }, kept]);
  });
  it('plays the first room without it, waits at its way out, lets the player ask again, then goes on', async () => {
    const game = start({ allure: 'calme' });
    await asked[0].refuse();
    for (const [input, count] of readWay(ways.seuil.calme)) {
      hand.now = input;
      steps(game, count);
    }
    hand.now = null;
    for (let i = 0; i < 3000 && asked.length < 2; i++) steps(game, 1);
    expect(asked).toHaveLength(2);
    expect(game.saves!.value).toMatch(/^1 bassins calme \d+ -$/);
    expect(game.status.value).toBe(fr.coming);
    await asked[1].refuse();
    expect([fr.absent.includes(game.status.value), game.outcome.value]).toEqual([true, null]);
    // The page reads this sentence aloud: it names the way to ask again.
    expect([fr.absent[0].includes(fr.again), fr.absent[1].includes('Espace')]).toEqual([true, true]);
    const door = game.saves!.value;
    // It says it, and shows a button: by the keys, then by a finger, and only on it.
    steps(game, 700);
    expect([asked.length, fr.help.again.includes(game.hint!.value)]).toEqual([2, true]);
    press(game, 'primary');
    expect([asked.length, game.status.value]).toEqual([3, fr.coming]);
    await asked[2].refuse();
    game.input({ type: 'pointer', phase: 'down', x: 20, y: 20, finger: 0 });
    expect(asked).toHaveLength(3);
    game.input({ type: 'pointer', phase: 'down', x: 180, y: 270, finger: 1 });
    expect(asked).toHaveLength(4);
    // Without an answer it counts as refused; an answer that still comes is taken.
    steps(game, 700);
    expect(fr.absent).toContain(game.status.value);
    await asked[3].come();
    expect(game.chapter!.value).toEqual({ name: fr.rooms.bassins, count: '2/4' });
    // No time has passed for the round, which keeps the number of its steps; the sea begins with the room, whose rules are in the same file.
    expect(game.saves!.value).toBe(door);
    expect(game.status.value).toBe(fr.rooms.bassins);
    const again = start({}, door);
    expect([again.chapter!.value.name, again.saves!.value]).toEqual([fr.rooms.bassins, door]);
  }, 60_000);
});
