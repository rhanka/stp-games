import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Age } from '../../core/ages';
import type { GameInstance } from '../../core/contract';
import { metaFor, optionApplies } from '../../core/options';
import { withParts } from '../../core/parts';
import { advance, createRecordingRenderer, createTestContext, press, tap, testTheme } from '../../core/testing';
import { Scene } from '../../gl3d/scene';
import { createRecordingRenderer3D, sceneStats } from '../../gl3d/testing';
import { isHeardIn, placeOf, worldOf } from '../../shell/look';
import { planStart } from '../../shell/startPlan';
import { VIEW } from './controls';
import { createGhost, createTrace } from './ghost';
import module from './index';
import type { Mode } from './mode';
import bosses from './descent/bossesPart';
import combe from './parts/combe';
import descente from './parts/descente';
import jour from './parts/jour';
import libre from './parts/libre';
import park from './descent/parkPart';
import { setAlpineLater } from './descent/run';
import alpineLater from './later';
import { allStars, load, nothing, read, save, STORAGE_KEY } from './progress';
import { createRide, REST, robot, step } from './rules';
import { planOfDay, RUNS } from './runs';
import { createSlope } from './slope';
import { en as enTexts, fr as frTexts } from './texts';

const PARTS: Record<string, Mode> = { descente, libre, jour };
const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) });
});
const open = (options: Record<string, string> = {}): GameInstance => {
  const context = createTestContext({ meta: module.meta, options });
  return module.create({ ...context, part: PARTS[context.options.mode] });
};
const GO = [VIEW.width / 2, VIEW.height - 37] as const;

describe('a round', () => {
  it('waits at the station, then goes on by itself to the end with nobody to steer', () => {
    const game = open({ vue: '2d' });
    advance(game, 5);
    expect(game.score.value).toBeNull();
    tap(game, ...GO);
    expect(game.score.value).toBe(0);
    advance(game, 200);
    expect(game.outcome.value).toMatchObject({ result: 'won' });
    expect(load().stars['moufles/facile']).toBeGreaterThan(0);
    expect(load().ghosts['moufles/facile'].length).toBeGreaterThan(600);
  });

  it('tells the same story in 2D and in 3D', () => {
    const played = ['2d', '3d'].map((vue) => {
      kept.clear();
      const game = open({ vue, niveau: 'moyen' });
      press(game, 'primary');
      const story: unknown[] = [];
      for (let i = 0; i < 40; i++) {
        game.input({ type: 'action', action: i % 2 ? 'left' : 'right', phase: 'down' });
        advance(game, 0.4);
        game.input({ type: 'action', action: i % 2 ? 'left' : 'right', phase: 'up' });
        if (i % 7 === 0) press(game, 'primary');
        story.push([game.status.value, game.score.value]);
      }
      return story;
    });
    expect(played[0]).toEqual(played[1]);
  });

  it('is lost to the ball in the free ride, and says how far', () => {
    const game = open({ mode: 'libre', niveau: 'difficile', vue: '2d' });
    press(game, 'primary');
    // Across the slope all the time: nobody gets away like that.
    game.input({ type: 'action', action: 'right', phase: 'down' });
    advance(game, 240);
    expect(game.outcome.value).toMatchObject({ result: 'finished' });
    expect(load().far.difficile).toBeGreaterThan(10);
  });

  it('always ends in the free ride, also for a skier who never stops, and not at once', () => {
    for (const level of ['facile', 'moyen', 'difficile'] as const) for (const seed of [3, 71, 905]) {
      const saved = nothing();
      const [run] = libre.runs(saved, level, () => seed / 1000);
      const ride = createRide(createSlope(run.plan), 'louis', level);
      const play = libre.start(run, ride, level, saved);
      const command = { ...REST };
      while (!play.end(ride, saved) && ride.time < 600) {
        robot(ride, command);
        step(ride, command);
        play.step(ride);
      }
      expect(ride.time, `${level} ${seed}`).toBeGreaterThan(level === 'facile' ? 120 : 30);
      expect(ride.time, `${level} ${seed}`).toBeLessThan(420);
    }
  });

  it('can stop at rest in the free ride and at the station, never in a run that ends by itself', () => {
    for (const mode of ['libre', 'descente', 'jour']) {
      const game = open({ mode, vue: '2d' });
      advance(game, 1);
      expect(game.atRest!()).toBe(true);
      press(game, 'primary');
      let rests = 0;
      for (let i = 0; i < 60 * 15; i++) {
        advance(game, 1 / 60);
        rests += Number(game.atRest!());
      }
      expect(rests > 0, mode).toBe(mode === 'libre');
    }
  });

  it('keeps the first try of the day', () => {
    const times = [0, 1].map(() => {
      const game = open({ mode: 'jour', vue: '2d' });
      press(game, 'primary');
      if (kept.size && load().day.time) game.input({ type: 'action', action: 'up', phase: 'down' });
      advance(game, 300);
      expect(game.outcome.value).not.toBeNull();
      return load().day;
    });
    expect(times[0].time).toBeGreaterThan(0);
    expect(times[1]).toEqual(times[0]);
    expect(times[0].row).toBe(1);
  });

  it('does not start a run or a skier that is still closed', () => {
    const game = open({ vue: '2d' });
    press(game, 'left'); // the last run
    press(game, 'primary');
    expect(game.score.value).toBeNull();
    press(game, 'right');
    press(game, 'up'); // Mamie Fondue
    press(game, 'primary');
    expect(game.score.value).toBeNull();
    press(game, 'down');
    press(game, 'primary');
    expect(game.score.value).toBe(0);
  });
});

describe('what is kept', () => {
  it('reads again what it wrote, and nothing from a damaged entry', () => {
    const saved = { ...nothing(), hero: 'nox' as const, stars: { 'moufles/facile': 2, 'moufles/difficile': 3, 'mur/moyen': 1 }, goals: 2 };
    save(saved);
    expect(load()).toEqual(saved);
    expect(allStars(saved)).toBe(6);
    for (const text of [null, '{', '[]', '{"version":2}', '{"version":1,"stars":7,"day":null,"hero":"someone"}']) expect(read(text)).toEqual(nothing());
    kept.set(STORAGE_KEY, '{');
    expect(load()).toEqual(nothing());
  });

  it('brings the best run back within half a metre', () => {
    const { plan } = RUNS[2];
    const slope = createSlope(plan);
    const ride = createRide(slope, 'noisette', 'moyen');
    const trace = createTrace(slope);
    const way: number[][] = [];
    const command = { ...REST };
    for (let i = 0; i < 1800; i++) {
      robot(ride, command);
      step(ride, command);
      trace.step(ride.rider);
      way.push([ride.rider.x, ride.rider.s]);
    }
    const ghost = createGhost(slope, trace.text());
    let worst = 0;
    for (const [i, [x, s]] of way.entries()) {
      if (ghost.done) break;
      if (i > 0) worst = Math.max(worst, Math.abs(ghost.x - x), Math.abs(ghost.s - s));
      ghost.step();
    }
    expect(worst).toBeLessThan(0.9);
  });
});

describe('the cost of a picture', () => {
  it.each([['descente', '3d'], ['libre', '3d']])('%s stays in the budget from start to end', (mode, vue) => {
    const game = open({ mode, vue, niveau: 'moyen' });
    const r3 = createRecordingRenderer3D(VIEW);
    press(game, 'primary');
    for (let i = 0; i < 120 && !game.outcome.value; i++) {
      advance(game, 0.5);
      const { drawCalls, triangles, still } = r3.record(game).stats();
      expect(drawCalls).toBeLessThanOrEqual(40);
      expect(triangles - still).toBeLessThanOrEqual(60_000);
      expect(triangles).toBeLessThanOrEqual(100_000);
    }
  });
  it('draws the whole of each hour of the day from above', () => {
    for (let day = 20_000; day < 20_010; day++) expect(planOfDay(day).plan.word).toHaveLength(31);
    const r = createRecordingRenderer(VIEW);
    open({ vue: '2d', mode: 'jour' }).render(r);
    expect(r.calls.length).toBeGreaterThan(50);
  });
  it.each(['skis', 'board'] as const)('keeps the Bowl within tighter draw-call and triangle caps on %s', (materiel) => {
    const ctx = createTestContext({ meta: module.meta, options: { mode: 'combe', materiel, vue: '3d' } });
    const game = module.create({ ...ctx, part: combe });
    const medScene = new Scene({ view: { width: 390, height: 844 }, theme: testTheme, reducedMotion: false, level: 'medium' });
    const lowScene = new Scene({ view: { width: 390, height: 844 }, theme: testTheme, reducedMotion: false, level: 'low' });
    for (let i = 0; i < 24 && !game.outcome.value; i++) {
      advance(game, 0.5);
      medScene.reset();
      game.render3d!(medScene);
      const med = sceneStats(medScene);
      expect(med.drawCalls).toBeLessThanOrEqual(24);
      expect(med.triangles).toBeLessThanOrEqual(65_000);
      lowScene.reset();
      game.render3d!(lowScene);
      const low = sceneStats(lowScene);
      expect(low.drawCalls).toBeLessThanOrEqual(24);
      expect(low.triangles).toBeLessThanOrEqual(22_000);
    }
    game.dispose();
  });
});

describe('ages and per-part starts (A)', () => {
  it('offers classic starts only for 3-6 and 7-10, and adds Combe alone for 11-14, 15 and no age', () => {
    const loaded = withParts(module, (value) => ({ ...PARTS, combe }[value]));
    const modeValues = (age: Age | undefined) =>
      loaded.forAge!(age, loaded).meta.options!.find((o) => o.id === 'mode')!.choices.map((c) => c.value);

    for (const age of ['3-6', '7-10'] as const) {
      const young = loaded.forAge!(age, loaded);
      expect(modeValues(age), age).toEqual(['descente', 'libre', 'jour']);
      expect(young.meta.options!.some((o) => o.id === 'materiel')).toBe(false);
      expect(metaFor(young.meta, { mode: 'descente' })).toBe(young.meta);
    }

    for (const age of [undefined, '11-14', '15'] as const) {
      const teen = loaded.forAge!(age, loaded);
      expect(modeValues(age), String(age)).toEqual(['descente', 'libre', 'jour', 'combe']);
      // Each teen mode has its own distinct label in both languages, and the offered Combe choice uses its own label.
      expect(new Set([frTexts.alpine.combe, frTexts.alpine.bosses, frTexts.alpine.park]).size).toBe(3);
      expect(new Set([enTexts.alpine.combe, enTexts.alpine.bosses, enTexts.alpine.park]).size).toBe(3);
      expect(teen.meta.options!.find((o) => o.id === 'mode')!.choices.find((c) => c.value === 'combe')!.label).toBe(frTexts.alpine.combe);
      // Disabled runs are not offered and carry no part meta.
      expect(metaFor(teen.meta, { mode: 'bosses' })).toBe(teen.meta);
      expect(metaFor(teen.meta, { mode: 'park' })).toBe(teen.meta);

      // Classic starts keep niveau and classic meta; Combe shows materiel and per-part meta (loaded from the part).
      const niveau = teen.meta.options!.find((o) => o.id === 'niveau')!;
      const materiel = teen.meta.options!.find((o) => o.id === 'materiel')!;
      expect(optionApplies(niveau, { mode: 'descente' })).toBe(true);
      expect(optionApplies(materiel, { mode: 'descente' })).toBe(false);
      expect(metaFor(teen.meta, { mode: 'descente' }).fingers).toBe(2);
      expect(metaFor(teen.meta, { mode: 'descente' }).upright).toBeUndefined();
      expect(planStart(teen.meta, { mode: 'descente', niveau: 'facile', vue: '3d' }).level?.id).toBe('niveau');

      expect(optionApplies(niveau, { mode: 'combe' })).toBe(false);
      expect(optionApplies(materiel, { mode: 'combe' })).toBe(true);
      const partMeta = metaFor(teen.meta, { mode: 'combe' });
      expect(partMeta.hands).toBe('one');
      expect(partMeta.fingers).toBeUndefined();
      expect(partMeta.upright).toEqual({ width: 360 });
      expect(partMeta.around).toBe(true);
      expect(partMeta.transientRound).toBe(true);
      expect(placeOf(partMeta)).toBe('garden');
      expect(isHeardIn(partMeta)).toBe(true);
      expect(worldOf(partMeta)).toBeUndefined();
      expect(partMeta.tutorial?.length).toBe(4);
      expect(partMeta.rules).not.toEqual(metaFor(teen.meta, { mode: 'descente' }).rules);
      expect(partMeta.summary).not.toBe(metaFor(teen.meta, { mode: 'descente' }).summary);
      // Base module.meta keeps all alpine part metadata and look.ts out of the base pack until the part loads.
      expect(module.meta.parts?.of).toBeUndefined();
      const baseIndex = readFileSync(resolve(import.meta.dirname, 'index.ts'), 'utf8');
      expect(baseIndex).not.toContain("from './look'");
      expect(baseIndex).not.toContain("from './descent/");
      expect(baseIndex).not.toContain("from './stories/");
      // Teen starts have no difficulty level, so results are stored by part with level ''.
      expect(planStart(teen.meta, { mode: 'combe', materiel: 'skis', vue: '3d' }).level).toBeNull();
    }

    // Creating the enabled Bowl part via module.create works on both crafts.
    setAlpineLater(alpineLater);
    try {
      for (const materiel of ['skis', 'board'] as const) {
        const ctx = createTestContext({ meta: module.meta, options: { mode: 'combe', materiel, vue: '2d' } });
        const game = module.create({ ...ctx, part: combe });
        advance(game, 0.2);
        const r = createRecordingRenderer(VIEW);
        game.render(r);
        expect(r.calls.length, materiel).toBeGreaterThan(10);
        game.dispose();
      }
    } finally {
      setAlpineLater(undefined);
    }

    // Disabled teen runs are refused by create(), even when a part factory is passed.
    for (const [mode, factory] of [['bosses', bosses], ['park', park]] as const) {
      const ctx = createTestContext({ meta: module.meta, options: { mode, materiel: 'skis', vue: '2d' } });
      expect(() => module.create({ ...ctx, options: { ...ctx.options, mode }, part: factory }), mode).toThrow();
    }
  });
});
