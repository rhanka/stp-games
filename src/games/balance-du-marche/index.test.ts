import { describe, expect, it } from 'vitest';
import type { GameInstance, GameShape } from '../../core/contract';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, frenchFaults, press, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { FRUITS } from './art';
import { fullRound } from './fullRound';
import module, { THANKS } from './index';
import { layoutOf, type Target, targetAt, UPRIGHT, VIEW, wayFrom, WIDE } from './layout';
import { createRandom } from '../../core/random';
import { type Level, load, makeRound, MOST, proofOf, save, STALLS, startRound } from './rules';
import { placeWide } from '../../shell/placeBoard';
import { en, fr } from './texts';
import { eachThing, fruitOf, type Shown, touched } from './view';

const { meta } = module;
const LEVELS = ['facile', 'moyen', 'difficile'] as const;
const STALL = '7.3:1.2.5.10/6.12.2:1.2.5.10|0|0.0|0|0|=|';
const create = (options: Record<string, string> = {}, seed = 1, prepared?: string) => module.create(createTestContext({ seed, meta, options, prepared }));
const lesson = layoutOf(UPRIGHT, 2, 4);
const middle = (target: Target) => {
  const { x, y, width, height } = (lesson.targets.get(target) ?? lesson.pad.get(target))!;
  return [x + width / 2, y + height / 2] as const;
};
const touch = (game: GameInstance, ...targets: Target[]) => targets.forEach((target) => tap(game, ...middle(target)));
const wideShape = (width: number): GameShape => ({ width, height: WIDE, wide: true, over: { left: 150, right: 130 } });

describe('a round by touch', () => {
  it.each(LEVELS)('at level %s, what is weighed tells every number, and gives four stars', (niveau) => {
    for (const seed of [1, 2, 3, 4]) {
      const game = create({ niveau, vue: seed % 2 ? '2d' : '3d' }, seed);
      for (const { x, y, says, then } of fullRound(seed, niveau)) {
        tap(game, x * VIEW.width, y * VIEW.height);
        expect(game.status.value).toBe(says);
        if (then) {
          advance(game, THANKS + 0.1);
          expect(game.status.value).toBe(then);
        }
      }
      // Closed now, the round comes back at its last moment, and is won.
      const again = create({ niveau }, 99, game.saves!.value);
      expect(again.status.value).toBe(fr.stallDone(true));
      advance(again, THANKS + 0.1);
      expect(again.outcome.value!.message).toContain(`${STALLS} étoiles sur ${STALLS}`);
      advance(game, THANKS + 0.1);
      expect(game.saves!.value).toBe('');
      expect(game.outcome.value).toMatchObject({ result: 'won' });
      expect(game.outcome.value!.message).toContain(`${STALLS} étoiles sur ${STALLS}`);
      expect(game.score.value).toBe(STALLS);
    }
  });

  it('shows why a number is wrong, keeps what was weighed, and takes the star at the second one', () => {
    const game = create({}, 1, STALL);
    touch(game, 'f0', 'left', 'w1', 'right');
    expect(game.status.value).toBe(fr.left);
    touch(game, 't0', 'n5');
    expect(game.status.value).toBe('Pas 5 : la pomme pèse plus.');
    touch(game, 'w2', 'right');
    expect(game.status.value).toBe('Égal ! Alors combien pèse la pomme ?');
    expect(game.hint!.value).toBe(fr.write);
    touch(game, 't0', 'n9');
    expect(game.status.value).toBe('Pas 9 : la pomme pèse moins.');
    touch(game, 't0', 'n7', 't1', 'n3');
    expect(game.score.value).toBe(0);
    advance(game, THANKS + 0.1);
    expect(game.status.value).toBe('Étal 2 sur 2 : combien pèse chaque fruit ?');
  });

  it('takes a thing back from a pan, says when a pan is full and when nothing is chosen', () => {
    const game = create({}, 1, STALL);
    touch(game, 'left');
    expect(game.status.value).toBe(fr.nothing);
    touch(game, 'f0', 'left', 'f0', 'left', 'f0', 'left');
    touch(game, 'f0');
    expect(game.status.value).toBe(fr.none);
    touch(game, 'w0', 'left', 'w1', 'left', 'w2', 'left');
    expect(game.status.value).toBe(fr.full);
    touch(game, 'w2', 'left', 'left', 'left', 'left', 'left');
    expect(game.status.value).toBe(fr.empty);
    touch(game, 'f0', 'f0');
    expect(game.status.value).toBe(fr.empty);
  });

  it('lets the finger carry a fruit to a pan, or back to the stall', () => {
    const game = create({}, 1, STALL);
    const slide = (from: Target, to: readonly [number, number], end: 'up' | 'cancel' = 'up') => {
      const [x, y] = middle(from);
      game.input({ type: 'pointer', phase: 'down', x, y });
      game.input({ type: 'pointer', phase: 'move', x: (x + to[0]) / 2, y: (y + to[1]) / 2 });
      game.input({ type: 'pointer', phase: 'move', x: to[0], y: to[1] });
      game.input({ type: 'pointer', phase: end, x: to[0], y: to[1] });
    };
    slide('f0', middle('left'));
    expect(game.status.value).toBe(fr.left);
    slide('w0', middle('t1'));
    expect(game.saves!.value).toContain('|f0=|');
    slide('w0', middle('right'), 'cancel');
    touch(game, 'right');
    expect(game.status.value).toBe(fr.nothing);
    slide('w1', middle('right'));
    expect(game.saves!.value).toContain('|f0=w1|');
  });

  it('weighs for who asks, and the stall gives no star', () => {
    const game = create({}, 1, STALL);
    touch(game, 'hint');
    expect(game.status.value).toBe(fr.shown);
    expect(game.saves!.value).toMatch(/\|2\|0\|f\d=/);
    touch(game, 't0', 'n7', 't1', 'n3');
    expect(game.score.value).toBe(0);
  });
});

it.each(LEVELS)('ends at level %s by the keyboard alone', (niveau) => {
  const game = create({ niveau }, 7);
  const stalls = makeRound(createRandom(7), niveau);
  let focus: Target | null = null;
  for (const stall of stalls) {
    const { targets, pad } = layoutOf(UPRIGHT, stall.fruits.length, stall.weights.length);
    const goTo = (goal: Target, rects: ReadonlyMap<Target, unknown> = targets) => {
      const all = rects as typeof targets;
      if (!focus || !all.has(focus)) {
        focus = all === pad ? 'n1' : 'f0';
      }
      // The shortest way by the arrows, looked for from place to place.
      const from = new Map<Target, { by: 'up' | 'down' | 'left' | 'right'; before: Target }>();
      const line: Target[] = [focus];
      for (const now of line) for (const by of ['up', 'down', 'left', 'right'] as const) {
        const next = wayFrom(all, now, by);
        if (next !== focus && !from.has(next)) {
          from.set(next, { by, before: now });
          line.push(next);
        }
      }
      const way: ('up' | 'down' | 'left' | 'right')[] = [];
      for (let now = goal; now !== focus; now = from.get(now)!.before) way.unshift(from.get(now)!.by);
      way.forEach((by) => press(game, by));
      focus = goal;
    };
    // The first arrow only shows where the keyboard is.
    if (stall === stalls[0]) press(game, 'down');
    focus = 'f0';
    for (const { fruit } of proofOf(stall)!) {
      goTo(`t${fruit}`);
      press(game, 'primary');
      focus = 'n1';
      goTo(`n${stall.fruits[fruit]}`, pad);
      press(game, 'primary');
      focus = `t${fruit}`;
    }
    advance(game, THANKS + 0.1);
  }
  expect(game.outcome.value?.result).toBe('won');
  expect(game.score.value).toBe(STALLS);
});

it('weighs and writes by keys that are written here one by one, the left pan at the left', () => {
  const game = create({}, 1, STALL);
  // The apple on the left pan: Enter takes it, and is then on the pan.
  press(game, 'primary');
  press(game, 'primary');
  expect(game.saves!.value).toContain('|f0=|');
  expect(game.status.value).toBe('Le côté gauche est plus lourd.');
  press(game, 'right');
  expect(game.status.value).toBe('Plateau droit. Le côté gauche est plus lourd.');
  press(game, 'left');
  expect(game.status.value).toBe('Plateau gauche. Le côté gauche est plus lourd.');
  expect(lesson.targets.get('left')!.x).toBeLessThan(lesson.targets.get('right')!.x);
  // Down to the apple, down again to its tag, then 7: one to the right of 6, under 1.
  for (const by of ['down', 'down'] as const) press(game, by);
  expect(game.status.value).toBe('L’étiquette : la pomme.');
  for (const by of ['primary', 'down', 'right'] as const) press(game, by);
  expect(game.status.value).toBe('7');
  press(game, 'primary');
  expect(game.status.value).toBe('Oui, la pomme pèse 7 !');
});

it('takes back, unselects and closes with the second key', () => {
  const game = create({}, 1, STALL);
  press(game, 'primary');
  expect(game.status.value).toBe('La pomme : sur quel plateau ?');
  press(game, 'secondary');
  expect(game.status.value).toBe(fr.empty);
  press(game, 'up');
  press(game, 'down');
  press(game, 'primary');
});

describe('what is kept', () => {
  it('comes back the same, at each step', () => {
    const game = create({ niveau: 'moyen' }, 3);
    for (const { x, y, then } of fullRound(3, 'moyen').slice(0, 24)) {
      tap(game, x * VIEW.width, y * VIEW.height);
      if (then) advance(game, THANKS + 0.1);
      const kept = game.saves!.value;
      if (!kept) continue;
      expect(save(load(kept)!)).toBe(kept);
      const again = create({ niveau: 'moyen' }, 9, kept);
      expect(again.saves!.value).toBe(kept);
      expect(again.status.value).not.toBe(fr.damaged);
    }
  });

  it('is refused when it is not a round, and a new one begins', () => {
    const good = save(startRound(makeRound(createRandom(1), 'facile')));
    expect(load(good)).not.toBeNull();
    const bad = ['x', '|', good.slice(0, -4), good.slice(5), `${good}|1`, STALL.replace('7.3', '7.7'), STALL.replace('7.3', '4.99'), STALL.replace('|0|0.0', '|9|0.0'), STALL.replace('0.0', '5.0'), STALL.replace('0.0', '!5.0'), STALL.replace('|0|0.0|0|', '|0|!7.0|1|'), '10.5:5.5|0|0.0|0|0|=|', '10:1.2.5.10|0|0|0|0|=|', STALL.replace('1.2.5.10/', '1.2.5/'), `${STALL}f0=w1`, `${STALL}f0=w1.w2/w1.w2=f0`,
      STALL.replace('|=|', '|f7=|'), STALL.replace('|=|', '|w0.w0=|'), STALL.replace('|0|0|=', '|0|3|='), STALL.replace(':1.2.5.10/', ':/')];
    for (const text of bad) {
      expect(load(text), text).toBeNull();
      const game = create({}, 1, text);
      expect(game.status.value).toBe(fr.damaged);
      expect(game.outcome.value).toBeNull();
      expect(game.saves!.value).toBe('');
    }
  });
});

describe('the scenes of the lesson and of the box', () => {
  it('open the very pans that they are written for', () => {
    const starts = [...meta.tutorial!.map(({ start }) => start!.prepared!), module.cover!.prepared!];
    const [first, level] = ['7.3:1.2.5.10|0|0.0|0|0|=w2.w1|', '7.3:1.2.5.10|0|0.0|0|0|f0=w2.w1|f0=w2.w1'];
    expect(starts).toEqual([first, `${first}*`, level, `${level}?`, level]);
    starts.forEach((prepared) => {
      const written = prepared.replace(/[*?]$/, '');
      expect(save(load(written)!)).toBe(written);
      // Whatever the seed, never a new round.
      for (const seed of [1, 2, 3]) expect(create({}, seed, prepared).status.value).not.toBe(fr.damaged);
    });
  });
});

it('shows on the beam the side that is down now, not the one it goes to', () => {
  const game = create({ vue: '2d' }, 1, STALL);
  const sign = (reducedMotion = false) => {
    const r = createRecordingRenderer({ ...VIEW, reducedMotion });
    game.render(r);
    return r.texts().find((text) => ['<', '>', '='].includes(text)) ?? '';
  };
  touch(game, 'f0', 'left');
  expect(sign()).toBe('');
  advance(game, 1.5);
  expect(sign()).toBe('>');
  touch(game, 'w3', 'right');
  expect(game.status.value).toBe(fr.right);
  // The beam is still down on the left.
  expect(sign()).toBe('>');
  expect(sign(true)).toBe('<');
  const seen: string[] = [];
  for (let i = 0; i < 90; i++) {
    advance(game, 1 / 60);
    if (seen.at(-1) !== sign()) seen.push(sign());
  }
  expect(seen).toEqual(['>', '', '<']);
});

it('takes the very thing that is touched on a pan', () => {
  const game = create({}, 1, STALL);
  touch(game, 'f0', 'left', 'w0', 'left', 'w1', 'left');
  advance(game, 2);
  const { beam, pan, sway, thing } = lesson;
  tap(game, beam.x - beam.half - thing * 1.06, pan + sway - thing / 2);
  expect(game.saves!.value).toContain('|w0.w1=|');
  // Without motion the pan is drawn down at once, while the beam behind has not moved yet: the touch follows the picture.
  const calm = create({ vue: '2d' }, 1, STALL);
  calm.render(createRecordingRenderer({ ...VIEW, reducedMotion: true }));
  touch(calm, 'f0', 'left', 'w0', 'left', 'w1', 'left');
  // Near its foot, where only the drawn place is close enough.
  tap(calm, beam.x - beam.half - thing * 1.06, pan + sway - thing * 0.15);
  expect(calm.saves!.value).toContain('|w0.w1=|');
});

it('takes on a pan what is drawn there, while the beam swings, while a thing falls, and without motion', () => {
  const state = load(STALL.replace('|=|', '|f0.w0.w1.w2.f1=|'))!;
  for (const still of [false, true]) {
    for (const tilt of [-1, 0, 0.4, 1]) {
      for (const dropped of [0, 0.06, 9]) {
        const shown: Shown = {
          state, layout: lesson, pad: 0, trial: null, selected: null, drag: null, leans: 'left', tilt, dropped, side: 'left', joy: -1, star: false, focus: null, pressed: null,
        };
        const drawn: [number, number][] = [];
        eachThing(shown, still, (_, x, y, size) => drawn.push([x, y - size / 2]));
        expect(drawn).toHaveLength(5);
        expect(drawn.map(([x, y]) => touched(shown, 'left', x, y, still))).toEqual([0, 1, 2, 3, 4]);
      }
    }
  }
});

it('keeps a number that was wrong, says the scales to who does not see them, and waits for who wants no motion', () => {
  const game = create({}, 1, STALL);
  touch(game, 't0', 'n5');
  const again = create({ vue: '2d' }, 4, game.saves!.value);
  const r = createRecordingRenderer({ ...VIEW, reducedMotion: true });
  again.render(r);
  expect(r.texts().filter((text) => text === '5')).toHaveLength(2); // the weight, and the number tried
  touch(again, 'f0', 'left', 'w1', 'right', 'w2', 'right');
  const wide = again.status.value;
  expect(wide).toBe('Égal ! Alors combien pèse la pomme ?');
  for (let i = 0; i < 4 && !again.status.value.startsWith('Plateau'); i++) press(again, i < 1 ? 'down' : 'up');
  expect(again.status.value).toMatch(/^Plateau (gauche|droit)\. Égal ! Alors combien pèse la pomme \?$/);
  touch(again, 't0', 'n7', 't1', 'n3');
  expect(again.score.value).toBe(1);
  advance(again, 5);
  expect(again.hint!.value).toBe(fr.goOn);
  touch(again, 'left');
  expect(again.status.value).toContain('Étal 2 sur 2');
});

describe('the places', () => {
  it('are large enough for a finger, apart, and in the box, on every screen', () => {
    // A phone upright, three phones held flat, and three larger screens: the box that the page gives, 12 px of its own around.
    const screens = [{ shape: UPRIGHT, pixels: 1 }, ...[[568, 320], [740, 360], [844, 390], [1024, 768], [1280, 800], [1280, 720]].map(([width, height]) => ({ shape: placeWide({ width: width - 24, height: height - 24 }, WIDE, null).shape, pixels: (height - 24) / WIDE }))];
    for (const { shape, pixels } of screens) {
      for (const [fruits, weights] of [[2, 4], [3, 4], [3, 3], [4, 2], [3, 1]]) {
        const { targets, pad } = layoutOf(shape, fruits, weights);
        for (const rects of [targets, pad]) {
          const all = [...rects];
          for (const [i, [name, a]] of all.entries()) {
            expect(Math.min(a.width, a.height) * pixels, `${name} ${shape.width}`).toBeGreaterThanOrEqual(44);
            expect(a.x).toBeGreaterThanOrEqual(0);
            expect(a.y).toBeGreaterThanOrEqual(0);
            expect(a.x + a.width).toBeLessThanOrEqual(shape.width);
            expect(a.y + a.height).toBeLessThanOrEqual(shape.height);
            for (const [other, b] of all.slice(i + 1)) {
              expect(a.x + a.width <= b.x + 0.01 || b.x + b.width <= a.x + 0.01 || a.y + a.height <= b.y + 0.01 || b.y + b.height <= a.y + 0.01, `${name} on ${other}, ${shape.width}`).toBe(true);
            }
            expect(targetAt({ ...lesson, targets, pad }, rects === pad, a.x + a.width / 2, a.y + a.height / 2)).toBe(name);
          }
        }
      }
    }
  });

  it('are all reached by the arrows', () => {
    for (const shape of [UPRIGHT, wideShape(874), wideShape(726)]) {
      for (const [fruits, weights] of [[2, 4], [3, 3], [4, 2], [3, 1]]) {
        const { targets, pad } = layoutOf(shape, fruits, weights);
        for (const rects of [targets, pad]) {
          const reached = new Set<Target>([rects === pad ? 'n1' : 'f0']);
          for (const from of reached) for (const way of ['up', 'down', 'left', 'right'] as const) reached.add(wayFrom(rects, from, way));
          expect([...rects.keys()].filter((name) => !reached.has(name))).toEqual([]);
        }
      }
    }
  });
});

it('draws both views within the budget, the same twice, and with the end of each move when motion is reduced', () => {
  for (const niveau of LEVELS as readonly Level[]) {
    const game = create({ niveau, vue: '3d' }, 2);
    for (const { x, y } of fullRound(2, niveau).slice(0, 30)) {
      const r3 = createRecordingRenderer3D(VIEW).record(game);
      expect(r3.stats().triangles).toBeLessThan(60_000);
      expect(r3.stats().drawCalls).toBeLessThanOrEqual(40);
      tap(game, x * VIEW.width, y * VIEW.height);
      advance(game, 0.2);
    }
  }
  const game = create({ vue: '2d' }, 1, STALL);
  touch(game, 'f0', 'left');
  const shot = () => {
    const r = createRecordingRenderer({ ...VIEW, reducedMotion: true });
    game.render(r);
    return JSON.stringify(r.calls);
  };
  const first = shot();
  advance(game, 1);
  expect(shot()).toBe(first);
});

it('never writes the number of a fruit before the player has found it', () => {
  // 13 is on no weight and on no button: it is written nowhere but on the pad.
  const game = create({ vue: '2d' }, 1, '13.3:1.2.5.10|0|0.0|0|0|=|');
  touch(game, 'hint');
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  const written = r.calls.filter(({ method }) => method === 'text').map(({ args }) => args[0]);
  expect(written).not.toContain('13');
  expect(written.filter((text) => text === '?')).toHaveLength(2);
});

describe('the words', () => {
  it('teach in the real game', () => expect(checkTutorial(module)).toEqual([]));
  it('are right in French, and fit in both languages', () => {
    const said = (texts: typeof fr) => {
      const names = Object.values(texts.fruits);
      return [
        texts.start, texts.left, texts.right, texts.balanced, texts.empty, texts.goOn, texts.full, texts.none, texts.nothing, texts.shown, texts.choosePan, texts.write, texts.damaged,
        texts.stall(4, 4), texts.stallDone(true), texts.stallDone(false), texts.won(1, 4), texts.won(3, 4), texts.won(0, 4), texts.chosen(texts.weight(12)),
        ...names.flatMap((name) => [texts.told(name), texts.chosen(name), texts.ask(name), texts.known(name, MOST), texts.less(name, MOST), texts.more(name, MOST), texts.exact(name, MOST), texts.tag(name)]),
      ];
    };
    expect(frenchFaults([fr.rules, fr.tutorial, fr.title, fr.summary, fr.learning, said(fr)])).toEqual([]);
    for (const sentence of [...said(fr), ...said(en)]) expect(sentence.length, sentence).toBeLessThanOrEqual(60);
  });
  it('name each fruit of a stall once', () => {
    for (const stall of LEVELS.flatMap((level) => makeRound(createRandom(5), level))) {
      const names = stall.fruits.map((_, i) => fruitOf(stall, i));
      expect(new Set(names).size).toBe(names.length);
      expect(names.every((name) => FRUITS[name].parts.length > 1)).toBe(true);
    }
  });
});
