import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, checkTutorial, createEar, createRecordingRenderer, createTestContext, frenchFaults, press, sentencesOf, tap, testTheme } from '../../core/testing';
import { worded } from '../../core/words';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { LINE } from '../../shell/message';
import { fullRound } from './fullRound';
import module from './index';
import { cardRect, firstStone, RESTART, stoneX, UNDO, VIEW } from './layout';
import { BANDS, canFinish, cardsLeft, createRound, hop, isCrossed, type Level, startCrossing, undo } from './rules';
import { en, fr } from './texts';

const { meta } = module;
const LEVELS = ['a', 'b', 'c'] as const;
const create = (options: Record<string, string>, seed = 1, prepared?: string) => module.create(createTestContext({ seed, meta, options, prepared }));
const middle = (rect: { x: number; y: number; width: number; height: number }) => [rect.x + rect.width / 2, rect.y + rect.height / 2] as const;
const tapCard = (game: GameInstance, card: number, count: number) => tap(game, ...middle(cardRect(card, count)));
const tapStone = (game: GameInstance, place: number) => tap(game, stoneX(place, 0), 215);
const seconds = (game: GameInstance, limit: number) => advance(game, limit) / 60;

const TEN = '10|1,2,3,4|4||';

describe('a full round', () => {
  it.each(LEVELS)('ends at level %s by touch, with the same statuses in both views', (level) => {
    for (let seed = 1; seed <= 12; seed++) {
      for (const vue of ['2d', '3d']) {
        const game = create({ niveau: level, vue }, seed);
        for (const { x, y, says } of fullRound(seed, level)) {
          tap(game, x * VIEW.width, y * VIEW.height);
          advance(game, 3.2);
          expect(game.status.value).toBe(says);
        }
        expect(game.outcome.value).toEqual({ result: 'won', message: fr.won(BANDS[level].length) });
      }
    }
  });

  it('takes less than 50 seconds to the script at the first level, animations included', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const game = create({}, seed);
      let time = 0;
      for (const { x, y, says } of fullRound(seed, 'a')) {
        tap(game, x * VIEW.width, y * VIEW.height);
        for (let i = 0; i < 40 && game.status.value !== says; i++) time += seconds(game, 0.1);
        time += 0.25; // the browser
      }
      time += seconds(game, 3);
      expect(game.outcome.value?.result).toBe('won');
      expect(time).toBeLessThan(45);
    }
  });

  it.each(LEVELS)('ends at level %s by keyboard alone', (level) => {
    const seed = 4;
    const game = create({ niveau: level }, seed);
    const round = createRound(createRandom(seed), level);
    press(game, 'right'); // shows the outline on the first card
    for (const crossing of round.crossings) {
      let state = startCrossing(crossing);
      while (!isCrossed(state)) {
        const cards = cardsLeft(state);
        const card = cards.find((one) => {
          const move = hop(state, one, 0);
          return move.kind !== 'too-far' && canFinish(move.state);
        })!;
        for (let i = 0; i < cards.indexOf(card); i++) press(game, 'right');
        press(game, 'primary');
        const value = crossing.hand[card];
        for (let i = 0; i < Math.abs(value); i++) {
          press(game, value < 0 ? 'left' : 'right');
          if (level === 'a') press(game, 'primary');
        }
        if (level !== 'a') press(game, 'primary');
        state = hop(state, card, 0).state;
        advance(game, 2);
        expect(game.status.value).not.toMatch(/Après|Regarde|départ/);
      }
      advance(game, 2);
    }
    expect(game.outcome.value?.result).toBe('won');
  });
});

describe('mistakes', () => {
  it('level a: a wrong stone never moves the frog, and the hop ends after as many touches as the card says', () => {
    const game = create({ niveau: 'a' }, 1, TEN);
    tapCard(game, 2, 4);
    for (const wrong of [2, 3, 5]) {
      tapStone(game, wrong);
      expect(game.status.value).toBe('Après 0, c’est 1.');
    }
    for (const stone of [1, 2]) {
      tapStone(game, stone);
      advance(game, 0.3);
      expect(game.status.value).toBe(worded(fr.stepByStep));
    }
    tapStone(game, 3);
    advance(game, 0.3);
    expect(game.status.value).toBe('Oui, 3 ! Bien vu.');
  });

  it('says that the start was counted, and lands where the card says', () => {
    const game = create({ niveau: 'b' }, 1, '10|1,2,3,4|9|0|');
    tapCard(game, 2, 4);
    expect(game.status.value).toBe('3 bonds : où arrives-tu ?');
    tapStone(game, 2); // stone 3, the second one after the frog on 1
    expect(game.status.value).toBe('Le 1 est le départ, pas un bond.');
    advance(game, 2);
    tap(game, ...middle(UNDO));
    expect(game.status.value).toBe('Retour sur 1.');
  });

  it('shows where the frog lands after another stone, then calls "Annuler" for a berry left behind', () => {
    const game = create({ niveau: 'b' }, 1, TEN);
    tapCard(game, 2, 4);
    tapStone(game, 6);
    expect(game.status.value).toBe('Tu arrives sur 3. Regarde les bonds.');
    advance(game, 1.5);
    tapCard(game, 1, 4);
    tapStone(game, 2);
    advance(game, 1);
    expect(game.status.value).toBe('Il reste une baie. Annule un bond.');
    tap(game, ...middle(UNDO));
    expect(game.status.value).toBe('Retour sur 3.');
    advance(game, 1);
    tapCard(game, 0, 4);
    tapStone(game, 1);
    advance(game, 0.5);
    expect(game.status.value).toBe('Oui, 4 ! Bien vu. Une baie !');
    tap(game, ...middle(RESTART));
    expect(game.status.value).toBe('Retour sur 0.');
  });

  it('keeps the advice and the mark on "Annuler" as long as the berry stays out of reach', () => {
    const undoButton = (game: GameInstance) => {
      const r = createRecordingRenderer({ ...VIEW, reducedMotion: true });
      game.render(r);
      return JSON.stringify(r.calls.filter(({ method, args }) => method === 'rect' && args[0] < UNDO.x + UNDO.width && args[1] > UNDO.y - 12));
    };
    const missed = create({ niveau: 'b' }, 1, '10|1,2,3,4|4|1,2|'); // on 5, past the berry
    const plain = undoButton(missed);
    tapCard(missed, 0, 4);
    tapStone(missed, 1);
    advance(missed, 2);
    const called = undoButton(missed);
    expect(missed.status.value).toBe('Il reste une baie. Annule un bond.');
    expect(called).not.toBe(plain);
    tap(missed, ...middle(UNDO)); // back on 5: the berry is still behind
    advance(missed, 2);
    expect(missed.status.value).toBe('Il reste une baie. Annule un bond.');
    expect(undoButton(missed)).toBe(called);
    tap(missed, ...middle(UNDO)); // on 2: the berry is ahead again
    advance(missed, 2);
    expect(missed.status.value).toBe('Retour sur 2.');
    expect(undoButton(missed)).toBe(plain);
  });

  it('gives the same answer beyond the flag at every level, even in the middle of a hop, and keeps the card', () => {
    for (const niveau of LEVELS) {
      const game = create({ niveau }, 1, '5|2,3||0|');
      tapCard(game, 1, 2);
      if (niveau === 'a') tapStone(game, 3); // the first stone of the hop
      tapStone(game, 6);
      expect(game.status.value).toBe(fr.beyond);
      advance(game, 0.3);
      if (niveau === 'a') tapStone(game, 4);
      tapStone(game, 5);
      advance(game, 1);
      expect(game.status.value).toBe('Oui, 5 ! Bien vu.');
    }
  });

  it('gives the card back when the hop leaves the path', () => {
    const game = create({ niveau: 'c' }, 1, '5|-2,3,4|2|2|');
    tapCard(game, 1, 3);
    tapStone(game, 1);
    expect(game.status.value).toBe(fr.tooFar);
    tapCard(game, 0, 3);
    expect(game.status.value).toBe('2 bonds en arrière : où arrives-tu ?');
  });

  it('answers every touch, even one that changes nothing', () => {
    const game = create({ niveau: 'b' }, 1, '10|1,2,3,4|4|0|');
    tapCard(game, 0, 4); // already played
    expect(game.status.value).toBe(fr.start);
    tapCard(game, 1, 4);
    tapCard(game, 1, 4); // a second tap puts it back
    expect(game.status.value).toBe(fr.start);
  });
});

it('shows the gesture before the first touch, then leaves the player alone', () => {
  const hands = (game: GameInstance) => {
    const r = createRecordingRenderer({ ...VIEW, reducedMotion: true });
    game.render(r);
    return r.calls.filter((call) => call.method === 'rect' && call.args[5]?.rotation === 0.7).length;
  };
  const game = create({});
  advance(game, 0.5);
  expect(hands(game)).toBe(0);
  advance(game, 1.5);
  expect(hands(game)).toBeGreaterThan(0);
  tapCard(game, 0, createRound(createRandom(1), 'a').crossings[0].hand.length);
  expect(hands(game)).toBe(0);
});

it('hides the numbers only at the last step of help, never the one under the frog', () => {
  const numbers = (game: GameInstance) => {
    const r = createRecordingRenderer(VIEW);
    game.render(r);
    return r.calls.flatMap((call) => (call.method === 'text' && call.args[3] === 20 ? [call.args[0]] : []));
  };
  const game = create({ niveau: 'b', vue: '2d' }, 1, '20|2,2,3,4,4,5|19||');
  expect(numbers(game)).toEqual(['1', '2', '3', '4', '5', '6']);
  tapCard(game, 0, 6);
  tapStone(game, 2);
  advance(game, 2);
  tapCard(game, 1, 6);
  tapStone(game, 2);
  advance(game, 3);
  expect(numbers(game)).toEqual(['4', '5', '10']);
});

it('moves the number of a stone with the stone, by as much in both views', () => {
  const heights = (vue: string, reducedMotion: boolean) => {
    const game = create({ niveau: 'b', vue }, 1, '10|1,2,3,4|9|0|');
    const height = () => {
      const r = createRecordingRenderer({ ...VIEW, reducedMotion });
      game.render(r);
      return r.calls.flatMap((call) => (call.method === 'text' && call.args[3] === 20 && call.args[0] === '1' ? [call.args[2]] : []))[0];
    };
    tapCard(game, 2, 4);
    const before = height();
    tapStone(game, 2); // the start was counted: it sinks a little
    advance(game, 0.4);
    return height() - before;
  };
  for (const reducedMotion of [false, true]) {
    const [flat, solid] = ['2d', '3d'].map((vue) => heights(vue, reducedMotion));
    expect(flat).toBeGreaterThan(1);
    expect(solid).toBeGreaterThan(1);
  }
});

describe('the first line', () => {
  const first = { a: 'Choisis une carte.', b: 'Quelle carte mène à une baie ?', c: 'Choisis une carte. Une fait reculer.' };
  it.each(LEVELS)('says at level %s the goal and what to touch, before any touch and as long as nothing is', (level) => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = create({ niveau: level }, seed);
      const words = () => [game.status.value, game.hint!.value];
      expect(words()).toEqual(['Toutes les baies, puis le drapeau !', first[level]]);
      advance(game, 12);
      expect(words()).toEqual(['Toutes les baies, puis le drapeau !', first[level]]);
      const { hand } = createRound(createRandom(seed), level).crossings[0];
      // One card goes back at the last level, and at no other.
      expect(hand.filter((hops) => hops < 0)).toHaveLength(level === 'c' ? 1 : 0);
      tapCard(game, 0, hand.length);
      expect(words()).toEqual([level === 'a' ? worded(fr.stepByStep) : fr.chosen(hand[0]), '']);
      tapCard(game, 0, hand.length);
      expect(words()).toEqual([fr.start, '']);
    }
  });

  it('is read at once in the message of the page, a line for each sentence', () => {
    for (const t of [fr, en]) for (const text of [t.goal, ...Object.values(t.first)]) expect(text.length, text).toBeLessThanOrEqual(LINE);
  });

  it('leaves the steps of the tutorial to their own sentences', () => {
    const steps = meta.tutorial!.map(({ start }) => create(start!.options!, 1, start!.prepared));
    expect(steps.map(({ status, hint }) => [status.value, hint!.value])).toEqual([[fr.start, ''], [fr.chosen(3), ''], [fr.start, '']]);
  });
});

it('says what the arrows of the keyboard point at, and nothing of it to a finger', () => {
  const game = create({ niveau: 'c' }, 1, '14|-2,3,3,4,6|6,9|1|'); // on 3
  const after = (action: Parameters<typeof press>[1]) => (press(game, action), game.status.value);
  expect(['right', 'right', 'right', 'right', 'down', 'right'].map((action) => after(action as 'right' | 'down'))).toEqual([
    '2 bonds en arrière, carte 1 sur 4.', '3 bonds, carte 2 sur 4.', '4 bonds, carte 3 sur 4.', '6 bonds, carte 4 sur 4.', 'Bouton Annuler.', 'Bouton Recommencer.',
  ]);
  expect(after('up')).toBe('2 bonds en arrière, carte 1 sur 4.');
  after('right');
  expect(after('primary')).toBe('3 bonds : où arrives-tu ?');
  expect(['right', 'right', 'right', 'left', 'left', 'left', 'left'].map((action) => after(action as 'right' | 'left'))).toEqual([
    'Caillou 4.', 'Caillou 5.', 'Caillou 6, une baie.', 'Caillou 5.', 'Caillou 4.', 'Caillou 3, la rainette.', 'Caillou 3, la rainette.',
  ]);

  const touched = create({ niveau: 'c' }, 1, '14|-2,3,3,4,6|6,9|1|');
  const start = touched.status.value;
  tap(touched, 5, 60); // nothing is there
  expect(touched.status.value).toBe(start);
  tapCard(touched, 2, 5);
  expect(touched.status.value).toBe(fr.chosen(3));
});

it('gives neither the number nor the distance of a stone whose number is hidden: this is what the child counts', () => {
  const game = create({ niveau: 'b' }, 1, '20|2,2,3,4,4,5|8||');
  press(game, 'right'); // shows the outline on the first card
  for (let hops = 0; hops < 2; hops++) { // two exact hops of 2, and the numbers go
    for (const action of ['primary', 'right', 'right', 'primary'] as const) press(game, action);
    advance(game, 3);
  }
  press(game, 'primary');
  const after = (action: 'left' | 'right') => (press(game, action), game.status.value);
  // Two stones in a row never have the same sentence: it would not be read again.
  expect((['right', 'right', 'right', 'right', 'left', 'left', 'left', 'left'] as const).map(after)).toEqual([
    'Caillou 5.', 'Caillou sans numéro à droite.', 'À droite, caillou sans numéro.', 'Caillou sans numéro à droite, baie.',
    'Caillou sans numéro à gauche.', 'À gauche, caillou sans numéro.', 'Caillou 5.', 'Caillou 4, la rainette.',
  ]);
  const seen = Array.from({ length: 8 }, () => after('right'));
  expect(seen.at(-1)).toBe(seen.at(-2)); // the end of the row
  expect(seen.filter((status) => /\d/.test(status)).every((status) => /^Caillou (5|10)\.$/.test(status)), seen.join(' ')).toBe(true); // the brass ones
  expect([en.atBlank(1, 'nothing', false), en.atBlank(1, 'nothing', true), en.atBlank(-1, 'berry', false)]).toEqual([
    'Stone with no number, right.', 'Right, stone with no number.', 'Stone with no number, left, a berry.',
  ]);
});

it('says no false side after Up, Down or a first arrow, whichever it is', () => {
  for (const first of ['left', 'right', 'up', 'down'] as const) {
    const game = create({ niveau: 'c' }, 1, '20|2,2,-3,4,4,5|8||');
    press(game, 'right');
    for (let hops = 0; hops < 2; hops++) { // on 4, and the numbers go
      for (const action of ['primary', 'right', 'right', 'primary'] as const) press(game, action);
      advance(game, 3);
    }
    const after = (action: Parameters<typeof press>[1]) => (press(game, action), game.status.value);
    tapCard(game, 3, 6); // a finger chooses: nothing is pointed at any more
    // The outline comes on the frog: she is told without a side, and nothing has moved.
    expect(after(first)).toBe('Caillou 4, la rainette.');
    expect(after('left')).toBe('Caillou 4, la rainette.');
    after('right');
    expect(after('right')).toBe('Caillou sans numéro à droite.');
    expect(after('up')).toBe('Caillou sans numéro à droite.'); // Up goes nowhere from a stone
    expect(after('right')).toBe('À droite, caillou sans numéro.');
    expect(after('left')).toBe('Caillou sans numéro à gauche.');
    expect(after('down')).toBe('4 bonds, carte 2 sur 4.');
    expect(after('up')).toBe('Caillou 4, la rainette.');
  }
});

it('completes the tutorial by touch and by keyboard', () => {
  expect(checkTutorial(module)).toEqual([]);
  const done: string[] = [];
  const at = (step: number) => module.create({ ...createTestContext({ meta, options: meta.tutorial![step].start!.options }), prepared: meta.tutorial![step].start!.prepared, did: (action) => done.push(action) });
  const first = at(0);
  press(first, 'right');
  press(first, 'right');
  press(first, 'primary');
  const second = at(1);
  for (let i = 0; i < 4; i++) press(second, 'right');
  press(second, 'primary');
  advance(second, 1);
  expect(done).toEqual(['card', 'land']);
});

describe('drawing', () => {
  it.each(LEVELS)('level %s stays within 60,000 triangles and 40 draws, and changes nothing', (level) => {
    for (let seed = 1; seed <= 6; seed++) {
      const game = create({ niveau: level }, seed);
      for (const { x, y } of fullRound(seed, level)) {
        const r3 = createRecordingRenderer3D(VIEW).record(game);
        const first = JSON.stringify(r3.shapes());
        expect(JSON.stringify(r3.record(game).shapes())).toBe(first);
        expect(r3.stats().triangles).toBeLessThan(60_000);
        expect(r3.stats().drawCalls).toBeLessThanOrEqual(40);
        tap(game, x * VIEW.width, y * VIEW.height);
        advance(game, 0.4);
      }
    }
  });

  it('writes nothing smaller than 12 units, in both views', () => {
    for (const vue of ['2d', '3d']) {
      const game = create({ niveau: 'c', vue }, 2);
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      for (const call of r.calls) if (call.method === 'text') expect(call.args[3]).toBeGreaterThanOrEqual(12);
      expect(r.theme).toBe(testTheme);
    }
  });

  it('gives every target 44 units, and keeps them apart', () => {
    for (let count = 3; count <= 7; count++) {
      for (let card = 0; card < count; card++) {
        const { x, y, width, height } = cardRect(card, count);
        expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
        expect(x).toBeGreaterThanOrEqual(2);
        expect(x + width).toBeLessThanOrEqual(VIEW.width - 2);
        expect(y + height).toBeLessThan(UNDO.y - 12);
        if (card > 0) expect(x - cardRect(card - 1, count).x - width).toBeGreaterThanOrEqual(4 - 1e-9);
      }
    }
  });
});

it('keeps every status within 38 characters, and the helps within 60, in both languages', () => {
  for (const t of [fr, en]) {
    const statuses = [t.start, ...t.stepByStep, t.exact(30), `${t.exact(28)} ${t.berry}`, t.startCounted(25), t.off(28), t.nextStone(9), t.berry, t.missed(1), t.missed(3), t.tooFar, t.beyond, t.undone(25), t.crossing(2, 3), t.goal, ...Object.values(t.first), ...[-2, -1, 1, 6].map(t.chosen),
      ...[-2, -1, 1, 6].map((hops) => t.atCard(hops, 7, 7)), t.atButton(t.undo), t.atButton(t.restart),
      ...(['frog', 'berry', 'flag', 'nothing'] as const).flatMap((holds) => [t.atStone(0, holds), t.atStone(28, holds)]),
      ...([-1, 1] as const).flatMap((side) => [t.atBlank(side, 'flag', false), ...(['berry', 'nothing'] as const).flatMap((holds) => [t.atBlank(side, holds, false), t.atBlank(side, holds, true)])])];
    for (const status of statuses) expect(status.length, status).toBeLessThanOrEqual(38);
    for (const { text: help } of sentencesOf(t.tutorial)) expect(help.length, help).toBeLessThanOrEqual(60);
    // The sentences with a number: src/shell/helpWords.test.ts sees the rest, as for every game.
    if (t === fr) expect(frenchFaults([statuses.filter((status) => !t.stepByStep.includes(status)), t.stepByStep, t.won(3)])).toEqual([]);
    expect(Object.keys(t)).toEqual(Object.keys(fr));
    for (const level of LEVELS) expect(t.won(BANDS[level].length)).toMatch(/^(Quatre|Cinq|Four|Five) /);
  }
});

/**
 * A child, 0.4 s from thought to finger: plans the order of the cards some of the time, counts the start or slips by a stone now and
 * then, and goes back when a berry is out of reach.
 */
function child(seed: number, level: Level, { plans, startCounted, other }: { plans: number; startCounted: number; other: number }) {
  const game = create({ niveau: level }, seed);
  const random = createRandom(seed + 1000);
  const round = createRound(createRandom(seed), level);
  let time = 0;
  let landings = 0;
  let exact = 0;
  const wait = (limit: number) => { time += seconds(game, limit); };
  for (const crossing of round.crossings) {
    let state = startCrossing(crossing);
    while (!isCrossed(state)) {
      if (time > 900) return { time, landings, exact, done: false };
      wait(0.4);
      const cards = cardsLeft(state).filter((card) => hop(state, card, 0).kind !== 'too-far');
      if (!canFinish(state)) {
        tap(game, ...middle(UNDO));
        state = undo(state);
        wait(0.5);
        continue;
      }
      const good = cards.filter((card) => canFinish(hop(state, card, 0).state));
      const from = random() < plans && good.length > 0 ? good : cards;
      const card = from[Math.floor(random() * from.length)];
      tapCard(game, card, crossing.hand.length);
      wait(1); // the camera may glide to show a step back
      const value = crossing.hand[card];
      const first = firstStone(state.at, crossing.length, value < 0);
      const draw = random();
      const slip = draw < startCounted ? -Math.sign(value) : draw < startCounted + other ? Math.sign(value) : 0;
      landings++;
      if (slip === 0) exact++;
      if (level === 'a') {
        for (let step = 1; step <= value; step++) {
          if (step === value && slip) {
            tapStone(game, state.at + step + 1 - first);
            wait(0.4);
          }
          tapStone(game, state.at + step - first);
          wait(0.4);
        }
      } else {
        const stone = Math.min(crossing.length, Math.max(first, state.at + value + slip));
        tapStone(game, stone - first);
        wait(Math.abs(value) * 0.24 + 0.3);
      }
      state = hop(state, card, 0).state;
    }
    wait(2.4);
  }
  return { time, landings, exact, done: game.outcome.value?.result === 'won' };
}

it('is finished by every child, sooner or later', () => {
  const children = {
    a: { plans: 0.35, startCounted: 0.12, other: 0.1 },
    b: { plans: 0.5, startCounted: 0.12, other: 0.08 },
    c: { plans: 0.6, startCounted: 0.08, other: 0.08 },
  };
  // Seconds: a minute for the youngest, a minute and a half to two for the others.
  const lengths = { a: [50, 75], b: [90, 120], c: [90, 120] };
  for (const level of LEVELS) {
    const rounds = Array.from({ length: 60 }, (_, seed) => child(seed, level, children[level]));
    const mean = (pick: (round: (typeof rounds)[number]) => number) => rounds.reduce((sum, one) => sum + pick(one), 0) / rounds.length;
    const share = mean(({ done }) => (done ? 1 : 0));
    console.log(`bond-par-bond ${level}: finished ${Math.round(share * 100)} %, ${mean(({ time }) => time).toFixed(0)} s, ${mean(({ landings }) => landings).toFixed(1)} landings, exact ${Math.round((100 * mean(({ exact }) => exact)) / mean(({ landings }) => landings))} %`);
    expect(share).toBe(1);
    expect(mean(({ time }) => time)).toBeGreaterThan(lengths[level][0]);
    expect(mean(({ time }) => time)).toBeLessThan(lengths[level][1]);
  }
});

it('gives one sound to a card, to a way however long, to what comes of it and to a crossing', () => {
  const ear = createEar();
  const listen = (niveau: Level, prepared: string) => module.create(createTestContext({ seed: 1, meta, options: { niveau }, prepared, sound: ear.sound }));
  const card = (game: GameInstance, index: number) => ear.of(() => tapCard(game, index, 4));
  const stone = (game: GameInstance, place: number) => ear.of(() => {
    tapStone(game, place);
    advance(game, 2);
  });
  const count = listen('b', TEN);
  expect(card(count, 2)).toEqual(['card']);
  expect(card(count, 2), 'put down').toEqual(['card']);
  card(count, 2);
  expect(stone(count, 3), 'three hops, and right').toEqual(['hop', 'pickup']);
  expect(ear.of(() => {
    tap(count, ...middle(UNDO));
    advance(count, 2);
  }), 'one leap back').toEqual(['hop']);
  card(count, 2);
  expect(stone(count, 4), 'another stone').toEqual(['hop', 'tap']);

  const step = listen('a', TEN);
  card(step, 1);
  expect(stone(step, 2), 'not the next stone').toEqual(['tap']);
  expect(stone(step, 1)).toEqual(['hop']);
  expect(stone(step, 2)).toEqual(['hop', 'pickup']);

  const short = listen('b', '3|3,1,2,1|||');
  card(short, 0);
  expect(stone(short, 3), 'on the flag').toEqual(['hop', 'step']);
});
