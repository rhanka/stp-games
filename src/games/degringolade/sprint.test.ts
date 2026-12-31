import { createHash } from 'node:crypto';
import type { VNode } from 'preact';
import { afterEach, expect, it, vi } from 'vitest';
import { signal } from '@preact/signals';
import { createFixedStep } from '../../core/loop';
import { partOf, withParts } from '../../core/parts';
import { createSession } from '../../core/session';
import { profileStore } from '../../core/storage';
import { createRecordingRenderer } from '../../core/testing';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { bindSelection } from '../../shell/gameSelection';
import { createResults, followResults } from '../../shell/results/store';
import { createSaved, followSaved } from '../../shell/saved';
import { createStartForm } from '../../shell/startForm';
import { STORAGE_KEY } from '../../shell/viewStore';
import { trackOf } from './circuits';
import game from './index';
import { CHOICES, KEY } from './memory';
import paris from './parts/paris';
import cartoon from './parts/cartoon';
import selection from './selection';
import * as rules from './rules';
import { collectSocks, isOver, step } from './rules';
import { createShow, drawKart } from './show';
import { SPRINT, sprintVisits, startSprint } from './sprint';
import { BOOSTS, giveBoost, MOST_NUTS, note } from './state';
import { en, fr, texts } from './texts';
import { raceOfHand, sprintRace } from './testHands';
import { LATER } from './ways';
import './testCircuit';

afterEach(vi.unstubAllGlobals);

const straight = { pull: 0, held: false, slide: false, use: false };

it('uses standard Paris, an empty race-local box list, and one lap with Nox on the right', () => {
  const { race, track } = sprintRace(1);
  const classic = trackOf('paris');
  expect(partOf(game, SPRINT)).toBe('paris');
  expect(track).not.toBe(classic);
  expect(track).toEqual({ ...classic, boxes: [] });
  expect(classic.boxes.length).toBeGreaterThan(0);
  expect(race).toMatchObject({
    level: 'nuit', laps: 1, boxes: [],
    karts: [{ pilot: 'bison', kart: 'lame', d: -2.6 }, { pilot: 'nox', kart: 'lame', d: 2.6 }],
  });
  const create = withParts(game, () => paris).create;
  for (const options of [{ ...SPRINT, aspect: 'cartoon' }, { ...SPRINT, circuit: 'jungle' }]) {
    expect(() => create({ options, random: () => 0 })).toThrow();
  }
  expect(() => withParts(game, () => cartoon).create({ options: SPRINT, random: () => 0 })).toThrow();
});

it('counts rows from real disputed nut events at the speed cap, with at most three bursts per seat', () => {
  const { race, track } = sprintRace(1);
  const [bison, nox] = race.karts;
  const socks = race.socks!;
  race.time = 1;
  bison.vs = nox.vs = 30;
  bison.nuts = MOST_NUTS;
  const nut = track.nuts[0];
  bison.s = nox.s = nut.s;
  bison.d = nox.d = nut.d;
  nox.y = 2; // Same nut, without a kart collision.
  step(race, [straight, straight], track);
  expect(race.events.filter(({ type, amount }) => type === 'nut' && amount === 0)).toMatchObject([{ kart: 0 }]);
  expect(socks.map(({ unique }) => unique)).toEqual([1, 0]);
  expect(bison.nuts).toBe(MOST_NUTS);

  function collect(seat: number, ...indices: number[]) {
    race.events.length = 0;
    for (const index of indices) note(race, 'nut', seat, undefined, index);
    collectSocks(race, socks);
    return race.events.filter(({ type }) => type === 'boost');
  }
  expect(collect(0, 0, 4)).toHaveLength(0);
  giveBoost(race, 0, 'pad');
  const [power, time] = [bison.power, bison.boost];
  expect(collect(0, 9, 8)).toMatchObject([{ kart: 0, what: 'one' }]);
  expect([bison.power, bison.boost]).toEqual([power, time]);
  bison.nuts = 0;
  bison.boost = 0;
  expect(collect(0, 10, 15, 20, 25, 30, 35, 40, 45)).toHaveLength(2);
  expect(bison.boost).toBe(BOOSTS.one.time);
  expect(socks[0]).toMatchObject({ unique: 6, rows: 0b1111111111 });
  nox.finish = 1;
  expect(collect(1, 5, 10)).toHaveLength(0);
  expect(socks[1].unique).toBe(0);
});

it('keeps slides, resolves a same-tick finish by rank, and freezes a finisher while the other drives', () => {
  const { race, track } = sprintRace(1);
  const [bison, nox] = race.karts;
  race.time = 1;
  Object.assign(nox, { slide: 1, charge: 1, vs: 25 });
  step(race, [straight, { ...straight, use: true }], track);
  expect(nox.boost).toBeGreaterThan(0);
  expect(nox.energy).toBe(0);

  Object.assign(bison, { s: track.length - 0.1, vs: 25 });
  Object.assign(nox, { s: track.length - 1, d: bison.d + 3, vs: 24 });
  step(race, [straight, straight], track);
  expect(bison.finish).toBe(race.time);
  expect(nox.finish).toBeNull();
  const frozen = { ...bison };
  while (!isOver(race) && race.time < 2) step(race, [straight, straight], track);
  expect(isOver(race)).toBe(true);
  expect(bison).toEqual(frozen);
  expect([bison.rank, nox.rank]).toEqual([0, 1]);

  const tie = sprintRace(1).race;
  tie.time = 1;
  for (const kart of tie.karts) Object.assign(kart, { s: track.length - 0.1, vs: 25 });
  step(tie, [straight, straight], track);
  expect(tie.karts.map(({ finish, rank }) => [finish, rank])).toEqual([[tie.time, 0], [tie.time, 1]]);
});

it('gives both seats the pad boost and leaves respawned nuts useful without a second sock', () => {
  const { race, track } = sprintRace(7);
  race.time = 1;
  const pad = track.pads[0];
  race.karts.forEach((kart, seat) => Object.assign(kart, { s: pad.s, d: pad.d + 2 * seat - 1, vs: 24 }));
  step(race, [straight, straight], track);
  expect(race.karts.map(({ boosted }) => boosted)).toEqual(['pad', 'pad']);

  const nox = race.karts[1];
  const nut = track.nuts.at(-1)!;
  const cross = () => {
    Object.assign(nox, { s: nut.s, d: nut.d, vs: 24, vd: 0 });
    step(race, [straight, straight], track);
  };
  cross();
  expect(race.socks![1].unique).toBe(1);
  race.time += 10;
  cross();
  expect(nox.nuts).toBe(2);
  expect(race.socks![1].unique).toBe(1);
});

it('replays the same tick hashes at 30, 60 and 120 fps with a pause and capped catch-up', () => {
  const inputs = [
    { from: 278, to: 300, held: true },
    { from: 370, to: 390, pull: 38 },
    { from: 425, to: 450, pull: -33, slide: true },
  ];
  function replay(fps: number) {
    const { race, track } = sprintRace(317);
    const hash = createHash('sha256');
    let ticks = 0;
    const loop = createFixedStep(() => {
      if (isOver(race)) return;
      const input = inputs.find(({ from, to }) => ticks >= from && ticks < to);
      step(race, [null, { ...straight, pull: input?.pull ?? 0, slide: input?.slide ?? false, held: input?.held ?? false }], track);
      hash.update(JSON.stringify(race));
      ticks++;
    });
    // A stall is capped at six ticks. Paused frames do not enter the loop.
    loop.advance(1);
    expect(ticks).toBe(6);
    for (let frame = 0; !isOver(race) && frame < fps * 110; frame++) {
      if (frame === fps * 5) loop.reset();
      if (frame < fps * 5 || frame >= fps * 6) loop.advance(1 / fps);
    }
    expect(isOver(race)).toBe(true);
    expect(race.bodies).toEqual([]);
    expect(race.dangers).toBe(0);
    return hash.digest('hex');
  }
  const expected = replay(60);
  for (const fps of [30, 60, 120]) {
    expect(replay(fps)).toBe(expected);
    expect(replay(fps)).toBe(expected);
  }
});

it('draws the fallback drums and socks in both orientations and stops ejection under reduced motion', () => {
  const { race } = sprintRace(3);
  const show = createShow(race, paris);
  const sock = { rows: 3, unique: 2, pairedAt: 1 };
  const { view } = game.meta;
  const camera = createPerspectiveCamera(view, { distance: 10 });
  const shapes = (reducedMotion: boolean, age: number) => {
    const r3 = createRecordingRenderer3D({ ...view, level: 'plain', reducedMotion });
    r3.begin(camera);
    drawKart(r3, race.karts[1], show.poses[1], 0, reducedMotion, 34, true, undefined, sock, age);
    return r3.shapes('box').filter(({ size }) => Math.abs(size[1] - 0.22) < 0.0001).map(({ position }) => position);
  };
  expect(shapes(false, 0.02)).toHaveLength(2);
  expect(shapes(false, 0.02)).not.toEqual(shapes(false, 0.3));
  expect(shapes(true, 0.02)).toEqual(shapes(true, 0.3));

  const round = withParts(game, () => paris).create({ options: SPRINT, random: () => 0 });
  for (const [width, height, wide] of [[336, 494, false], [880, 494, true]] as const) {
    round.fit!({ width, height, wide, over: { left: 0, right: 0 } });
    const r3 = createRecordingRenderer3D({ width, height, level: 'plain', reducedMotion: true }).record(round);
    const r = createRecordingRenderer({ width, height, reducedMotion: true });
    round.render(r);
    expect(r3.stats().drawCalls).toBeGreaterThan(0);
    expect(r.calls.filter(({ method }) => method === 'circle')).toHaveLength(5);
    expect(round.hint?.value).toBe(texts.sprint.hint);
  }
});

type Button = VNode<{
  children: string;
  onClick(): void;
  onPointerDown(event: (PointerEvent & { currentTarget: HTMLButtonElement })): void;
  onPointerUp(event: (PointerEvent & { currentTarget: HTMLButtonElement })): void;
}>;

it.each([true, false])('keeps every stored byte through finish, rematch and return (existing data: %s)', (existing) => {
  const store = new Map<string, string>(existing ? [
    [KEY, ' { "version":1, "best":{"paris/nuit/1+aide":{"time":89,"kart":"lame","pilot":"nox","trace":"000111"}} } '],
    [CHOICES, ' { "version":1, "conduite":"expert", "aide":"non", "unknown":[1] } '],
    [STORAGE_KEY, ' { "version":1, "views":{"degringolade/bolide":"comete","degringolade/pilote":"suie","degringolade/circuit":"plage"} } '],
    ['stp-games.saved', '{"version":1,"rounds":{}}'],
    ['stp-games.levels', '{"version":1,"levels":{}}'],
    ['stp-games.slot.0123456789abcdef0123456789abcdef.' + KEY, '{"version":2}'],
  ] : []);
  const setItem = vi.fn((key: string, value: string) => void store.set(key, value));
  vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem });
  const before = [...store];
  const startForm = () => createStartForm(game.meta, undefined, undefined, new Map());
  const form = startForm();
  form.choose('aspect', 'paris1900');
  form.choose('vitesse', 'fou');
  form.choose('boutons', 'gauche');
  const classic = form.options.value;
  const choose = vi.fn(form.choose);
  const open = vi.fn();
  const spec = { ...game.selection!, ready: signal(selection) };
  const loaded = withParts({ ...game, selection: spec }, value => value === 'paris' ? paris : undefined);
  let seed = 700;
  const session = createSession(loaded, { seed: () => ++seed });
  const stopSaved = followSaved(session, game.meta.id, createSaved(profileStore));
  const stopResults = followResults(session, game.meta, createResults(profileStore));
  const ghost = vi.fn();
  LATER.ghost = ghost;
  const bind = () => bindSelection(spec, session, choose, open);
  const initial = selection.initial(game.meta.id) || 'vehicle';
  expect(initial).toBe(existing ? 'summary' : 'vehicle');
  const sprint = { ...classic, ...SPRINT };
  const start = bind().start;
  expect(startSprint({ classic, entry: initial }, () => start(sprint))).toBe(true);
  expect(session.options()).toEqual(sprint);
  expect(session.state.peek()).toMatchObject({ phase: 'playing', game: { place: 'paris', hint: { value: texts.sprint.hint } } });
  const visit = sprintVisits.get(session.options())!;
  const running = session.state.peek();
  if (running.phase !== 'playing') throw new Error('Sprint did not start');
  createRecordingRenderer3D({ level: 'plain' }).record(running.game);
  expect(ghost).not.toHaveBeenCalled();
  LATER.ghost = undefined;

  function finish() {
    for (let i = 0; i < 1000 && session.state.peek().phase === 'playing'; i++) session.tick(0.1);
    const state = session.state.peek();
    if (state.phase !== 'ended') throw new Error('Sprint did not finish');
    expect(state.outcome.message).toContain(texts.sprint.pairs);
    expect(state.outcome.message).toMatch(/[0-3]\/3$/);
    const actions = bind().actions as VNode<{ children: Button[] }>;
    const [rematch, back] = actions.props.children;
    expect([rematch.props.children, back.props.children]).toEqual([texts.sprint.rematch, texts.sprint.back]);
    return { rematch, back };
  }
  finish().rematch.props.onClick();
  expect(seed).toBe(702);
  expect(sprintVisits.get(session.options())?.seed).toBe(visit.seed);
  const { back } = finish();
  const button = {} as HTMLButtonElement;
  const hit = vi.fn((): HTMLButtonElement | null => button);
  vi.stubGlobal('document', { elementFromPoint: hit });
  const touch = { currentTarget: button, pointerId: 1, isPrimary: true, button: 0 } as (PointerEvent & { currentTarget: HTMLButtonElement });
  // A finger already down during the race cannot leave. A new press can
  // leave even while the shell is still suppressing its eventual click.
  back.props.onPointerUp(touch);
  expect(session.state.peek().phase).toBe('ended');
  back.props.onPointerDown(touch);
  hit.mockReturnValueOnce(null);
  back.props.onPointerUp(touch);
  expect(session.state.peek().phase).toBe('ended');
  back.props.onPointerDown(touch);
  back.props.onPointerUp(touch);
  expect(session.state.peek().phase).toBe('idle');
  expect(open).toHaveBeenLastCalledWith([initial, classic]);
  expect(form.options.value).toEqual(classic);
  expect(choose).not.toHaveBeenCalled();
  expect(setItem).not.toHaveBeenCalled();
  expect([...store]).toEqual(before);
  expect(startForm().options.value).toMatchObject({
    bolide: classic.bolide, pilote: classic.pilote, circuit: classic.circuit, aide: classic.aide, conduite: classic.conduite,
  });
  stopSaved();
  stopResults();
});

it('has short bilingual teaching', () => {
  for (const locale of [fr, en]) {
    expect(locale.sprint.hint.length).toBeLessThanOrEqual(60);
  }
});

it('finishes 200 Paris duels per simulated hand within their win-rate ranges', () => {
  for (const [hand, least, most] of [['weak', 60, 120], ['middle', 130, 180], ['good', 170, 196]] as const) {
    const races = Array.from({ length: 200 }, (_, index) => {
      const seed = 801 + index;
      return raceOfHand(hand, 'paris', 'nuit', seed, true, sprintRace(seed));
    });
    const wins = races.filter(({ place }) => place === 1).length;
    console.log(hand, {
      wins, races: races.length, slowestPlayer: Math.max(...races.map(({ time }) => time)),
      slowestBison: Math.max(...races.map(({ rivalTime }) => rivalTime)),
      racesWithPair: races.filter(({ pairs }) => pairs > 0).length,
    });
    expect(Math.max(...races.map(({ time, rivalTime }) => Math.max(time, rivalTime)))).toBeLessThan(90);
    expect(wins).toBeGreaterThanOrEqual(least);
    expect(wins).toBeLessThanOrEqual(most);
  }
}, 60_000);

it.each([0, 1])('recovers Sprint seat %s after a stop and a drop', (seat) => {
  const { race, track } = sprintRace(1);
  race.time = 3;
  const kart = race.karts[seat];
  let recovered = false;
  for (let frame = 0; frame < 180 && !recovered; frame++) {
    Object.assign(kart, { vs: 0, d: 2.6 });
    step(race, [straight, straight], track);
    recovered = race.events.some(event => event.type === 'back' && event.kart === seat);
  }
  expect(recovered).toBe(true);
  expect(kart.d).toBe(0);
  expect(kart.vs).toBeGreaterThan(7);
  Object.assign(kart, { air: true, y: 2, vy: -8 });
  let landed = false;
  for (let frame = 0; frame < 60 && kart.air; frame++) {
    step(race, [straight, straight], track);
    landed ||= race.events.some(event => event.type === 'land' && event.kart === seat);
  }
  expect(landed).toBe(true);
  expect(kart.y).toBe(0);
  expect(kart.finish).toBeNull();
});

it('announces a pair in play and ends without assigning a time to a player who never crosses', () => {
  const make = vi.spyOn(rules, 'createRace');
  try {
    const round = withParts(game, () => paris).create({ options: SPRINT, random: () => 0 });
    const race = make.mock.results[0].value as ReturnType<typeof rules.createRace>;
    const track = trackOf('paris');
    const [bison, nox] = race.karts;
    race.time = 5;
    round.update(1 / 60);
    expect(round.hint?.value).toBe(texts.sprint.hint);
    for (const index of [0, 5]) {
      const { s, d } = track.nuts[index];
      Object.assign(nox, { s, d, y: 0, vs: 24, vd: 0 });
      round.update(1 / 60);
    }
    expect(round.status.value).toBe(`${texts.sprint.pairs} 1/3`);
    Object.assign(bison, { s: track.length - 0.1, vs: 24 });
    round.update(1 / 60);
    expect(bison.finish).not.toBeNull();
    for (let i = 0; i < 3602 && !round.outcome.value; i++) {
      Object.assign(nox, { s: 0, vs: 0 });
      round.update(1 / 60);
      if (i < 3599) expect(round.outcome.value).toBeNull();
    }
    expect(nox.finish).toBeNull();
    expect(round.outcome.value).toEqual({
      result: 'finished', message: `${texts.sprint.unfinished} · ${texts.sprint.pairs} 1/3`,
    });
  } finally {
    make.mockRestore();
  }
});

it('gives the player the ordinary timed win when Bison never crosses', () => {
  const make = vi.spyOn(rules, 'createRace');
  try {
    const round = withParts(game, () => paris).create({ options: SPRINT, random: () => 0 });
    const race = make.mock.results[0].value as ReturnType<typeof rules.createRace>;
    const [bison, nox] = race.karts;
    race.time = 20;
    Object.assign(nox, { s: trackOf('paris').length - 0.1, vs: 24 });
    for (let i = 0; i < 140 && !round.outcome.value; i++) round.update(1 / 60);
    expect(bison.finish).toBeNull();
    expect(round.outcome.value).toEqual({
      result: 'won', message: `${texts.rank(1)} · ${texts.seconds(nox.finish!)} · ${texts.sprint.pairs} 0/3`,
    });
  } finally {
    make.mockRestore();
  }
});
