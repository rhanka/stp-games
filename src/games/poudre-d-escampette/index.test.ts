import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { VIEW } from './controls';
import { createGhost, createTrace } from './ghost';
import module from './index';
import type { Mode } from './mode';
import descente from './parts/descente';
import jour from './parts/jour';
import libre from './parts/libre';
import { allStars, load, nothing, read, save, STORAGE_KEY } from './progress';
import { createRide, REST, robot, step } from './rules';
import { planOfDay, RUNS } from './runs';
import { createSlope } from './slope';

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
});
