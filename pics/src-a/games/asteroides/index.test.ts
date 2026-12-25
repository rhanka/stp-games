import { describe, expect, it } from 'vitest';
import type { GameModule } from '../../core/contract';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, HELP_LIMIT, press, STEP, tap } from '../../core/testing';
import { createTutorial } from '../../core/tutorial';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { energyOf, playedAs } from '../../shell/catalogue/organise';
import { createEye, sceneX, sceneZ } from './eye';
import module from './index';
import { BUTTON, GAUGE, VIEW } from './layout';
import { sectorOf, SECTORS, TUNING } from './sectors';
import { en, fr, LESSONS, type Texts } from './texts';
import { flatX, flatY } from './view';

const { meta } = module;
/** The canvas on a phone of 360 x 640. */
const SCALE = Math.min(336 / VIEW.width, 494 / VIEW.height);
const start = (options: Record<string, string> = {}, seed = 5) => module.create(createTestContext({ meta, seed, options }));

/** Every text without its keys, with the longest numbers. */
function flatten(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (typeof value === 'function') {
    const call = value as (...args: unknown[]) => string;
    return [[path, path.endsWith('.sector') ? call('Le tourbillon', 15) : call(12, 12)]];
  }
  return Object.entries(value as object).flatMap(([key, item]) => flatten(item, `${path}.${key}`));
}

describe('texts', () => {
  it('say the same things in both languages', () => {
    const keys = (texts: Texts) => flatten(texts).map(([path]) => path);
    expect(keys(en)).toEqual(keys(fr));
    const empty = [fr, en].map((texts) => flatten(texts).filter(([, text]) => text.trim() === '').map(([path]) => path));
    expect(empty).toEqual([['.rules.7.0'], ['.rules.7.0']]); // the rule of the keyboard says nothing to a finger
  });

  it.each([['fr', fr], ['en', en]] as const)('fit in their places: %s', (_, texts) => {
    const statuses = [
      texts.shieldHeld, texts.hullHit, texts.shieldBack, texts.merged, texts.grabbed, texts.nothing, texts.smuggler, texts.stolen, texts.caught,
      texts.clear, texts.winning, texts.losing, texts.cut(12), texts.longRow(12), texts.progress(12, 12), ...Object.values(texts.surprises),
      ...SECTORS.map(({ id }, i) => texts.sector(texts.sectors[id][0], i + 1)),
    ];
    for (const status of statuses) expect([...status].length, status).toBeLessThanOrEqual(38);
    for (const { id } of SECTORS) expect([...texts.sectors[id][1]].length, id).toBeLessThanOrEqual(HELP_LIMIT);
    for (const lesson of LESSONS) for (const step of texts.tutorial[lesson]) expect([...step].length, step).toBeLessThanOrEqual(HELP_LIMIT);
    for (const label of [texts.grab, texts.throw, texts.line]) expect([...label].length).toBeLessThanOrEqual(9);
  });

  it('counts one crystal as one', () => {
    expect(fr.lost(1, 1)).toContain('1 cristal ');
    expect(fr.lost(1, 2)).toContain('2 cristaux ');
    expect(en.lost(1, 1)).toContain('1 crystal ');
  });

  it('never asks for more crystals than the top panel shows', () => {
    for (const { goal } of SECTORS) for (const { goal: share } of Object.values(TUNING)) expect(Math.round(goal * share)).toBeLessThanOrEqual(12);
    expect(new Set(SECTORS.map(({ id }) => id)).size).toBe(15);
    expect(sectorOf('sansfin', 40).goal).toBeLessThanOrEqual(12);
  });
});

describe('screen', () => {
  it('has targets of 44 CSS px and texts of 12 CSS px on a small phone, all inside', () => {
    expect(Math.min(BUTTON.width, BUTTON.height) * SCALE).toBeGreaterThanOrEqual(44);
    expect(GAUGE.x + GAUGE.width).toBeLessThan(BUTTON.x);
    const rounds: Record<string, string>[] = [{ vue: '2d' }, { vue: '3d', niveau: 'difficile', voyage: 'large' }, { pilotage: 'barre', voyage: 'sansfin' }];
    for (const options of rounds) {
      const game = start(options);
      press(game, 'primary');
      for (let i = 0; i < 60 && !game.outcome.value; i++) {
        advance(game, 0.4);
        const r = createRecordingRenderer(VIEW);
        game.render(r);
        const texts = r.calls.flatMap((call) => (call.method === 'text' ? [call.args] : []));
        expect(texts.length).toBeGreaterThanOrEqual(4);
        for (const [text, , , size] of texts) expect(size * SCALE, text).toBeGreaterThanOrEqual(12);
        // The labels of the button and of the gauge keep some room on both sides.
        for (const [text, x, y, size, , style] of texts) {
          const box = y > GAUGE.y ? (x > BUTTON.x ? BUTTON : GAUGE) : { x: 0, width: VIEW.width };
          const half = r.measureText(text, size, style) / 2;
          expect(x - half, text).toBeGreaterThanOrEqual(box.x);
          expect(x + half, text).toBeLessThanOrEqual(box.x + box.width);
        }
      }
    }
  });
});

const eye = createEye();
const spot: MutableVec3 = [0, 0, 0];
const onScreen = (vue: string, x: number, y: number) => {
  if (vue === '2d') return { x: flatX(x), y: flatY(y) };
  project(eye, sceneX(x), 0, sceneZ(y), spot);
  return { x: spot[0], y: spot[1] };
};

/** All that a round says: the same launch, then the button of the line from time to time. */
function storyOf(vue: string): string[] {
  const game = start({ vue, niveau: 'moyen', voyage: 'large' });
  const at = onScreen(vue, 5, 7);
  tap(game, at.x, at.y);
  const story: string[] = [];
  for (let i = 0; i < 200 && !game.outcome.value; i++) {
    advance(game, 0.25);
    if (i % 9 === 0) tap(game, BUTTON.x + 30, BUTTON.y + 20);
    const line = `${game.status.value} | ${game.hint!.value} | ${game.score.value}`;
    if (story.at(-1) !== line) story.push(line);
  }
  return story;
}

it('tells the same story in both views', () => {
  const story = storyOf('2d');
  expect(story.length).toBeGreaterThan(5);
  expect(storyOf('3d')).toEqual(story);
});

describe.each(['2d', '3d'])('round in %s', (vue) => {
  it('waits for the player', () => {
    const game = start({ vue });
    advance(game, 20);
    expect(game.status.value).toBe('Secteur 1 : La dérive');
    expect(game.hint!.value).toBe(fr.sectors.drift[1]);
  });

  it('draws the same thing twice, and only a lost or won round gives an outcome', () => {
    const game = start({ vue, niveau: 'difficile', voyage: 'large' });
    press(game, 'primary');
    let seconds = 0;
    while (!game.outcome.value && seconds < 90) {
      advance(game, 1);
      seconds++;
      const draw = () => {
        const r = createRecordingRenderer(VIEW);
        game.render(r);
        const scene = game.render3d ? createRecordingRenderer3D(VIEW).record(game).shapes() : [];
        return JSON.stringify([r.calls, scene]);
      };
      if (seconds % 5 === 0) expect(draw()).toBe(draw());
    }
    const outcome = game.outcome.value!;
    expect(outcome.result).toBe('lost');
    expect(outcome.message).not.toBe(game.status.value);
    // Nothing moves any more.
    const after = game.score.value;
    tap(game, 100, 200);
    advance(game, 2);
    expect(game.outcome.value).toBe(outcome);
    expect(game.score.value).toBe(after);
  });
});

describe('tutorial', () => {
  const withView = (vue: string): GameModule => ({
    ...module, meta: { ...meta, options: meta.options!.map((option) => (option.id === 'vue' ? { ...option, default: vue } : option)) },
  });

  it.each(['2d', '3d'])('is completed by touch in %s', (vue) => {
    expect(checkTutorial(withView(vue))).toEqual([]);
  });

  it('is completed with the keys that it names', () => {
    const { tutorial: steps } = meta;
    const tutorial = createTutorial(module)!;
    const { session, completed } = tutorial;
    const key = (action: 'up' | 'right' | 'primary' | 'secondary', phase: 'down' | 'up') => session.input({ type: 'action', action, phase });
    const run = (seconds: number) => {
      for (let i = 0; i < seconds / STEP && !completed.peek(); i++) session.tick(STEP);
    };
    const moves: (() => void)[] = [
      () => key('primary', 'down'),
      () => { key('up', 'down'); run(0.8); key('up', 'up'); key('primary', 'down'); run(4); },
      () => { key('up', 'down'); run(6); },
      () => { key('up', 'down'); run(6); },
      () => key('secondary', 'down'),
      () => { key('right', 'down'); run(0.5); key('right', 'up'); key('up', 'down'); run(6); },
    ];
    expect(moves).toHaveLength(steps!.length);
    for (const [i, move] of moves.entries()) {
      move();
      run(0.2);
      expect(completed.peek(), `step ${i + 1}: ${steps![i].keys}`).toBe(true);
      tutorial.next();
    }
    tutorial.stop();
  });
});

it('is lively for the time limits', () => {
  expect(energyOf(meta)).toBe('lively');
  // Without an end, the trip is more so.
  expect(energyOf(playedAs(meta, { voyage: 'large' }))).toBe('lively');
  expect(energyOf(playedAs(meta, { voyage: 'sansfin' }))).toBe('very-lively');
});
