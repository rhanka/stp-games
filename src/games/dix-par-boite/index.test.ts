import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, checkTutorial, createEar, createInSession, createRecordingRenderer, createTestContext, frenchFaults, freshObjects, press, sentencesOf, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { CUSTOMERS_A_DAY, fullRound, middleOf, nextTouch } from './fullRound';
import module, { STUCK } from './index';
import { AREAS, BUBBLE, BUTTONS, type Target, VIEW, WAYS } from './layout';
import { BOX, give, isDone, type Level, LEVELS, makeDay, open, orderOf, pack, put, receive, startDay, type State, stockOf, takeBack } from './rules';
import { frenchWords } from './numbers';
import { FLIGHT, PACKING } from './scene';
import { en, fr } from './texts';

const { meta } = module;
const NAMES = ['20', '50', '100'] as const;
const create = (options: Record<string, string>, seed = 1, prepared?: string) => module.create(createTestContext({ seed, meta, options, prepared }));
const touch = (game: GameInstance, ...targets: Target[]) => {
  for (const target of targets) {
    const { x, y } = middleOf(target);
    tap(game, x, y);
  }
};
const seconds = (game: GameInstance, limit: number) => advance(game, limit) / 60;
const said = (game: GameInstance, size?: number) => {
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  return r.calls.flatMap((call) => (call.method === 'text' && (!size || call.args[3] === size) ? [String(call.args[0])] : []));
};

describe('a full day', () => {
  it.each(NAMES)('ends at level %s by touch, with the same statuses in both views', (level) => {
    for (let seed = 1; seed <= 12; seed++) {
      for (const vue of ['2d', '3d']) {
        const game = create({ niveau: level, vue }, seed);
        const taps = fullRound(seed, level);
        for (const { x, y, says, then } of taps) {
          tap(game, x * VIEW.width, y * VIEW.height);
          expect(game.status.value).toBe(says);
          if (then) advance(game, 4);
          if (then) expect(game.status.value).toBe(then);
        }
        advance(game, 3);
        expect(game.outcome.value?.result).toBe('won');
        expect(game.score.value).toBe(CUSTOMERS_A_DAY[level]);
        expect(game.outcome.value?.message).toContain(`${CUSTOMERS_A_DAY[level]} étoiles sur ${CUSTOMERS_A_DAY[level]}.`);
      }
    }
  });

  it('takes less than a minute to the script at the first level, animations included', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const game = create({}, seed);
      let time = 0;
      for (const { x, y, then } of fullRound(seed, '20')) {
        tap(game, x * VIEW.width, y * VIEW.height);
        time += 0.3; // the browser
        if (then) time += seconds(game, 0.1);
        for (let i = 0; then && i < 40 && game.status.value !== then; i++) time += seconds(game, 0.1);
      }
      time += seconds(game, 3);
      expect(game.outcome.value?.result).toBe('won');
      expect(time).toBeLessThan(55);
    }
  });

  it.each(NAMES)('ends at level %s by keyboard alone', (level) => {
    const seed = 5;
    const game = create({ niveau: level }, seed);
    press(game, 'left'); // shows the outline on the pile
    let at: Target = 'pile';
    const go = (target: Target) => {
      const paths = [{ to: at, keys: [] as Parameters<typeof press>[1][] }];
      for (const { to, keys } of paths) {
        if (to === target) {
          for (const key of keys) press(game, key);
          // The shortest way to anything is short.
          expect(keys.length).toBeLessThanOrEqual(3);
          break;
        }
        for (const key of ['up', 'down', 'left', 'right'] as const) paths.push({ to: WAYS[to][key], keys: [...keys, key] });
      }
      at = target;
      press(game, 'primary');
    };
    let state = startDay(makeDay(createRandom(seed), level), LEVELS[level].form, LEVELS[level].hardest);
    while (!isDone(state)) {
      const target = nextTouch(state);
      const served = target === 'give' || orderOf(state) === null;
      go(target);
      state = apply(state, target);
      if (served) advance(game, 4);
    }
    expect(game.outcome.value?.result).toBe('won');
  });
});

/** What the rules make of a touch. */
function apply(state: State, target: Target): State {
  const waiting = orderOf(state) === null;
  const after =
    target === 'give' ? give(state).state
    : target === 'pack' ? pack(state)
    : target === 'open' ? open(state)
    : target === 'boxes' || target === 'loose' ? takeBack(state, target === 'boxes' ? 'box' : 'loose')
    : put(state, target === 'pile' ? BOX : target === 'five' ? 5 : 1);
  const next = after ?? state;
  return (target === 'give' && next.at > state.at) || waiting ? (receive(next) ?? next) : next;
}

describe('a finger that was there before the key', () => {
  const create = (options: Record<string, string>, seed = 1, prepared?: string) => createInSession(module, { seed, options, prepared });
  /** What a customer can be given with ten loose marbles or more: the next touch of the player, from an empty counter. */
  const nextLoose = (state: State): Target => {
    const { boxes, loose } = stockOf(orderOf(state)!);
    const [tens, ones] = boxes > 0 ? [boxes - 1, loose + BOX] : [0, loose];
    const left = ones - state.counter.loose;
    if (left > 0) return state.stock.loose === 0 ? 'open' : left >= 5 && state.stock.loose >= 5 ? 'five' : 'one';
    return tens > state.counter.boxes ? 'pile' : 'give';
  };
  const drawn = (game: GameInstance) => {
    const r = createRecordingRenderer(VIEW);
    game.render(r);
    return JSON.stringify(r.calls);
  };
  const expectSame = (game: GameInstance, twin: GameInstance, when: string) => {
    const words = ({ status, hint, score, outcome }: GameInstance) => [status.value, hint!.value, score.value, outcome.value];
    expect(words(game), when).toEqual(words(twin));
    expect(drawn(game) === drawn(twin), `${when}: the same drawing`).toBe(true);
  };
  const all = [...Object.keys(AREAS), ...Object.keys(BUTTONS)] as Target[];

  /**
   * A whole day where the keyboard gives and a finger is held on `target` meanwhile, lifted `wait` seconds after the key. The twin has no finger. `last`: held for the last customer only.
   */
  const day = (level: Level, seed: number, target: Target, wait: number, last = false) => {
    const [game, twin] = [create({ niveau: level, vue: '2d' }, seed), create({ niveau: level, vue: '2d' }, seed)];
    const { x, y } = middleOf(target);
    let state = startDay(makeDay(createRandom(seed), level), LEVELS[level].form, LEVELS[level].hardest);
    while (!isDone(state)) {
      const next = orderOf(state) === null ? 'pack' : nextLoose(state);
      if (next !== 'give') {
        for (const one of [game, twin]) {
          touch(one, next);
          if (orderOf(state) === null) advance(one, 4);
        }
        state = apply(state, next);
        continue;
      }
      for (const one of [game, twin]) {
        tap(one, 1, 1); // nowhere: the outline of the keyboard leaves
        const held = one === game && (!last || state.served === CUSTOMERS_A_DAY[level] - 1);
        if (held) one.input({ type: 'pointer', phase: 'down', x, y });
        for (const key of ['left', 'down', 'down', 'left', 'primary'] as const) press(one, key);
        advance(one, wait);
        if (held && !one.outcome.value) one.input({ type: 'pointer', phase: 'up', x, y });
      }
      const when = `level ${level}, seed ${seed}, ${wait} s, customer ${state.served + 1}`;
      expectSame(game, twin, when);
      for (const one of [game, twin]) advance(one, 6);
      expectSame(game, twin, `${when}, later`);
      state = apply(state, 'give');
    }
    expect(game.outcome.value?.result).toBe('won');
  };

  it.each(all)('does nothing more on "%s", for this customer, the next one or at the end of the day', (target) => {
    for (const level of NAMES) for (const wait of [0, 1, 3.2, 6]) for (let seed = 1; seed <= 3; seed++) day(level, seed, target, wait);
  });

  it('lets the day come to its end when the last customer is given ten loose marbles', () => {
    for (const level of NAMES) for (const target of [...all].reverse()) for (const wait of [0, 0.5, 1, 2]) day(level, 2, target, wait, true);
  });

  it('is not outlined any more, whatever the key, and the next touch plays', () => {
    for (const key of ['up', 'down', 'left', 'right', 'primary', 'secondary'] as const) {
      const [game, twin] = [create({ vue: '2d' }, 1, '35,14,1,4'), create({ vue: '2d' }, 1, '35,14,1,4')];
      game.input({ type: 'pointer', phase: 'down', ...middleOf('give') });
      for (const one of [game, twin]) press(one, key);
      expectSame(game, twin, key);
      game.input({ type: 'pointer', phase: 'move', ...middleOf('one') });
      game.input({ type: 'pointer', phase: 'up', ...middleOf('one') });
      expectSame(game, twin, key);
      touch(game, 'undo');
      touch(twin, 'undo');
      expectSame(game, twin, key);
    }
  });
});

describe('the first line', () => {
  const DIGITS = /\d/;
  it.each(NAMES)('names the number at level %s before any touch, as the bubble does, and the two steps', (level) => {
    for (let seed = 1; seed <= 60; seed++) {
      const game = create({ niveau: level }, seed);
      const order = orderOf(startDay(makeDay(createRandom(seed), level), LEVELS[level].form))!;
      expect(game.status.value).toBe(`Mets ${level === '100' ? `${frenchWords(order).replace(/un$/, 'une')} billes` : `${order} billes`}, puis donne.`);
      // The level that begins with words never gives the figures away.
      if (level === '100') expect(game.status.value).not.toMatch(DIGITS);
      expect(said(game)).toContain(fr.orderSaid(order, LEVELS[level].form));
    }
  });

  it('follows the bubble at each order of a day, in words, then in tens and ones', () => {
    for (const level of NAMES) {
      const game = create({ niveau: level }, 3);
      let state = startDay(makeDay(createRandom(3), level), LEVELS[level].form, LEVELS[level].hardest);
      const forms = new Set<number>();
      while (!isDone(state)) {
        const next = nextTouch(state);
        const order = orderOf(state);
        if (order !== null && state.counter.boxes + state.counter.loose === 0) {
          forms.add(state.form);
          if (state.form === 3) expect(fr.order(order, state.form)).not.toMatch(DIGITS);
          if (state.form > 3) expect(fr.order(order, state.form)).toContain(fr.orderSaid(order, state.form));
        }
        touch(game, next);
        const served = next === 'give' || order === null;
        state = apply(state, next);
        if (served) advance(game, 4);
        if (served && orderOf(state) !== null) expect(game.status.value).toBe(fr.order(orderOf(state)!, state.form));
      }
      expect(Math.max(...forms)).toBe(LEVELS[level].hardest);
    }
    expect([fr.order(21, 3), fr.order(99, 3), fr.order(80, 3), fr.order(26, 4), fr.order(99, 5), fr.order(100, 3)]).toEqual([
      'Mets vingt-et-une billes, puis donne.', 'Mets quatre-vingt-dix-neuf billes.', 'Mets quatre-vingts billes, puis donne.',
      'Mets 6 unités et 2 dizaines.', 'Mets 8 dizaines et 19 unités.', 'Mets cent billes, puis donne.',
    ]);
  });
});

describe('mistakes', () => {
  it('shows swapped digits in a table, counts the counter ten by ten, and lets it be corrected', () => {
    const game = create({ niveau: '50' }, 1, '45,23,3,2');
    expect(said(game)).not.toContain('32');
    touch(game, 'give');
    expect(game.status.value).toBe('32, c’est 3 dizaines. On veut 23.');
    expect(said(game)).toEqual(expect.arrayContaining(['On veut', 'Tu donnes', '10', '20', '30', '32']));
    advance(game, 1);
    touch(game, 'boxes');
    expect(game.status.value).toBe(fr.takenBack);
    expect(said(game)).not.toContain('Tu donnes');
    touch(game, 'give');
    expect(game.status.value).toBe(fr.ones);
    touch(game, 'one', 'give');
    expect(game.status.value).toBe('Exact : 2 boîtes et 3 billes, 23 !');
  });

  it('says which column is wrong, or the number given', () => {
    const answer = (prepared: string) => {
      const game = create({}, 1, prepared);
      touch(game, 'give');
      return game.status.value;
    };
    expect(answer('49,26,1,6')).toBe(fr.tens);
    expect(answer('49,26,2,8')).toBe(fr.ones);
    expect(answer('49,26,3,1')).toBe('Tu donnes 31. On veut 26.');
    expect(answer('49,26,0,0')).toBe(fr.order(26, 2));
    expect(answer('49,20,0,2')).toBe('2 unités, sans boîte. On veut 20.');
    expect(answer('49,10,0,1')).toBe('1 unité, sans boîte. On veut 10.');
  });

  it('frames the column that is wrong, and none when ten loose marbles or more hide the tens', () => {
    const framed = (prepared: string, ...before: Target[]) => {
      const game = create({}, 1, prepared);
      touch(game, ...before, 'give');
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      return r.calls.filter((call) => call.method === 'rect' && call.args[1] < 100 && call.args[5]?.stroke === 3 && call.args[2] === 44).length;
    };
    expect(framed('49,26,1,6')).toBe(1);
    expect(framed('49,26,2,8')).toBe(1);
    expect(framed('49,26,3,1')).toBe(2);
    expect(framed('39,26,1,9', 'open', 'five', 'one', 'one', 'one')).toBe(0); // 27: one marble too many, and the box is right
  });

  it('shows tens and ones in the table from the first wrong answer, also with ten loose marbles or more', () => {
    const game = create({}, 1, '34,14,0,0');
    touch(game, 'open', 'five', 'five', 'one', 'one', 'one', 'give');
    expect(game.status.value).toBe('Tu donnes 13. On veut 14.');
    expect(said(game, 16).filter((text) => /^\d+$/.test(text))).toEqual(['1', '4', '1', '3']);
  });

  it('accepts another mix, and frames the ten marbles that make a box', () => {
    const game = create({}, 1, '34,14,0,0');
    touch(game, 'open', 'five', 'five', 'one', 'one', 'one', 'one', 'give');
    expect(game.status.value).toBe('Exact : 14 billes, ou 1 boîte et 4.');
    expect(said(game, 13)).toContain('10');
    advance(game, 5);
    expect(game.status.value).toBe(fr.order(7, 2));
    expect(said(game, 28)).toEqual(['7 billes']);
  });

  it('answers a button that cannot act with its reason', () => {
    const game = create({}, 1, '14,14,0,0');
    const after = (...targets: Target[]) => {
      touch(game, ...targets);
      return game.status.value;
    };
    expect(after('pack')).toBe(fr.cannotPack);
    expect(after('five')).toBe(fr.fewMarbles);
    expect(after('pile', 'pile')).toBe(fr.noBox);
    expect(after('open')).toBe(fr.noBox);
    expect(after('boxes', 'open')).toBe(fr.opened);
    expect(after('open')).toBe(fr.noBox);
    expect(after('five', 'five', 'five')).toBe(fr.fewMarbles);
    const full = create({}, 1, '30,14,0,0');
    touch(full, 'open', 'open');
    expect(full.status.value).toBe(fr.cannotOpen);
  });

  it('keeps a delivery waiting until ten marbles are packed', () => {
    const game = create({}, 1, '39,14,0,0');
    touch(game, 'open', 'pile', 'one', 'one', 'one', 'one', 'give');
    advance(game, 4);
    expect(game.status.value).toBe(fr.waiting);
    touch(game, 'pile');
    expect(game.status.value).toBe(fr.waiting);
    touch(game, 'pack');
    expect(game.status.value).toBe(fr.packed);
    advance(game, 1);
    expect(game.status.value).toBe('Livraison : 9 billes de plus.');
    advance(game, 2);
    expect(game.status.value).toBe(fr.order(7, 2));
  });

  it('takes the last thing back with the second key, one by one', () => {
    const game = create({ niveau: '50' }, 1, '35,14,0,0');
    touch(game, 'one', 'pile');
    press(game, 'secondary');
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.takenBack);
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.order(14, 2));
    touch(game, 'give');
    expect(game.status.value).toBe(fr.order(14, 2));
  });

  it('takes any move back with "Annuler", five marbles at once, a box packed or opened too, and is pale when nothing is left', () => {
    const game = create({ niveau: '50', vue: '2d' }, 1, '28,14,0,0');
    const things = () => {
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      // The words of a pale button are paler.
      const undo = r.calls.find((call) => call.method === 'text' && call.args[0] === 'Annuler')!;
      return JSON.stringify([r.calls.filter(({ method }) => method === 'circle'), undo.args[4]]);
    };
    const seen = [things()];
    const moves: Target[] = ['open', 'five', 'pack', 'pile', 'one'];
    for (const move of moves) {
      touch(game, move);
      advance(game, 2);
      seen.push(things());
    }
    expect(new Set(seen).size).toBe(moves.length + 1);
    for (let left = moves.length - 1; left >= 0; left--) {
      if (left % 2) press(game, 'secondary');
      else touch(game, 'undo');
      expect(game.status.value).toBe(fr.takenBack);
      advance(game, 2);
      // The outline of the keyboard is made of lines, not of circles.
      expect(things()).toBe(seen[left]);
    }
    touch(game, 'undo');
    expect(game.status.value).toBe(fr.order(14, 2));
    expect(things()).toBe(seen[0]);
  });

  it('keeps "Annuler" right after marbles touched on the counter, and has nothing to take back once a customer is served', () => {
    const game = create({ niveau: '50' }, 1, '28,14,0,0');
    touch(game, 'five', 'loose', 'undo', 'undo', 'undo', 'undo', 'give');
    expect(game.status.value).toBe(fr.order(14, 2)); // the counter is empty
    touch(game, 'undo');
    expect(game.status.value).toBe(fr.order(14, 2));
    // A box packed at nineteen, then a marble given before comes back: no room to open that box again.
    const full = create({ niveau: '50' }, 1, '30,14,0,0');
    touch(full, 'open', 'one', 'open', 'pack', 'loose', 'undo');
    expect(full.status.value).toBe(fr.trayFull);
    const served = create({ niveau: '50' }, 1, '35,14,0,0');
    touch(served, 'pile', 'one', 'one', 'one', 'one', 'give');
    advance(served, 5);
    touch(served, 'undo');
    expect(served.status.value).toBe(fr.order(7, 2));
    expect(said(served)).toContain('Annuler');
  });
});

it('says what the arrows of the keyboard point at, never how many, and nothing of it to a finger', () => {
  const game = create({}, 1, '35,14,2,3');
  const after = (action: Parameters<typeof press>[1]) => (press(game, action), game.status.value);
  expect((['up', 'right', 'right', 'right', 'up', 'right', 'down', 'down', 'right', 'right', 'down'] as const).map(after)).toEqual([
    'La pile de boîtes.', 'Bouton 1 bille.', 'Bouton 5 billes.', 'La pile de boîtes.', 'Les boîtes du comptoir.', 'Les billes du comptoir.', 'Bouton 1 bille.',
    'Bouton Ouvrir.', 'Bouton Donner.', 'Bouton Ranger 10.', 'Bouton Ranger 10.',
  ]);
  for (const first of ['left', 'right', 'up', 'down'] as const) {
    const fresh = create({}, 1, '35,14,0,0');
    press(fresh, first);
    expect(fresh.status.value).toBe(fr.at.pile);
  }
  const touched = create({}, 1, '35,14,0,0');
  touch(touched, 'pile');
  expect(touched.status.value).toBe(fr.order(14, 2));
});

describe('the sounds', () => {
  /** The effects of these touches, and of what they set on its way, in 3D or 2D. */
  const listenTo = (prepared: string, vue = '3d') => {
    const ear = createEar();
    const game = module.create(createTestContext({ meta, options: { niveau: '50', vue }, prepared, sound: ear.sound }));
    return { game, ear, after: (...targets: Target[]) => ear.of(() => { touch(game, ...targets); advance(game, 0.7); }) };
  };

  it.each(['2d', '3d'])('gives one sound to each action, in %s', (vue) => {
    const { game, ear, after } = listenTo('28,14,0,0', vue);
    expect(after('one')).toEqual(['move']);
    expect(after('five'), 'five marbles at once').toEqual(['move']);
    expect(after('pile')).toEqual(['move']);
    expect(after('loose')).toEqual(['card']);
    expect(after('boxes')).toEqual(['card']);
    expect(after('open')).toEqual(['card']);
    expect(after('pack')).toEqual(['pickup']);
    expect(ear.of(() => advance(game, 5)), 'nothing comes by itself').toEqual([]);
  });

  it('takes each move back with one sound, also five marbles or a box', () => {
    const { game, ear, after } = listenTo('28,14,0,0');
    const moves: Target[] = ['open', 'five', 'pack', 'pile', 'one'];
    expect(after(...moves)).toEqual(['card', 'move', 'pickup', 'move', 'move']);
    for (const _ of moves) expect(after('undo')).toEqual(['card']);
    expect(after('undo'), 'nothing is left').toEqual([]);
    after('one');
    expect(ear.of(() => press(game, 'secondary'))).toEqual(['card']);
  });

  it('has a short and neutral sound for a wrong number, and three notes for the right one, once', () => {
    const { game, ear, after } = listenTo('35,12,1,1');
    expect(after('give')).toEqual(['tap']);
    expect(after('give')).toEqual(['tap']);
    expect(after('one', 'give')).toEqual(['move', 'step']);
    expect(ear.of(() => advance(game, 5)), 'the thanks, the delivery, the next customer').toEqual([]);
    // Ten loose marbles are framed, then taken: still one sound.
    const other = listenTo('34,14,0,0');
    touch(other.game, 'open', 'five', 'five', 'one', 'one', 'one', 'one');
    advance(other.game, 1);
    expect(other.ear.of(() => { touch(other.game, 'give'); advance(other.game, 5); })).toEqual(['step']);
  });

  it('knocks for a touch that is refused, and says nothing for one without an answer, or that ends a wait', () => {
    const { after } = listenTo('14,14,0,0');
    expect(after('give'), 'an empty counter').toEqual([]);
    expect(after('boxes', 'loose')).toEqual([]);
    expect(after('pack')).toEqual(['tap']);
    expect(after('five')).toEqual(['tap']);
    expect(after('pile', 'pile')).toEqual(['move', 'tap']);
    expect(after('open')).toEqual(['tap']);
    const full = listenTo('30,14,0,0');
    expect(full.after('open', 'one', 'open', 'pack', 'loose')).toEqual(['card', 'move', 'card', 'pickup', 'card']);
    expect(full.after('undo'), 'no room on the tray').toEqual(['tap']);
    const served = listenTo('35,12,1,2');
    touch(served.game, 'give');
    advance(served.game, 1);
    expect(served.after('pile')).toEqual([]);
  });

  it('packs once while a delivery waits, and the delivery is silent', () => {
    const { game, ear, after } = listenTo('39,14,0,0');
    touch(game, 'open', 'pile', 'one', 'one', 'one', 'one', 'give');
    expect(ear.of(() => advance(game, 4))).toEqual([]);
    expect(game.status.value).toBe(fr.waiting);
    expect(after('pile')).toEqual(['tap']);
    expect(after('undo')).toEqual(['tap']);
    expect(after('pack')).toEqual(['pickup']);
    expect(ear.of(() => advance(game, 3))).toEqual([]);
    expect(game.status.value).toBe(fr.order(7, 2));
  });

  it('waits for what is seen: a marble that lands, a box that is full', () => {
    const { game, ear } = listenTo('38,12,0,0');
    const waits = (target: Target, time: number, effect: string) => {
      expect(ear.of(() => { touch(game, target); advance(game, time - 0.04); }), target).toEqual([]);
      expect(ear.of(() => advance(game, 0.08)), target).toEqual([effect]);
    };
    waits('one', FLIGHT, 'move');
    waits('five', FLIGHT, 'move');
    waits('pile', FLIGHT, 'move');
    touch(game, 'open');
    waits('pack', PACKING, 'pickup');
  });

  it('keeps the order of the touches of a quick hand: the next one puts the marble down', () => {
    const { game, ear } = listenTo('35,12,1,1');
    expect(ear.of(() => { touch(game, 'one', 'undo', 'one', 'give'); advance(game, 5); })).toEqual(['move', 'card', 'move', 'step']);
  });

  it('is silent at the start', () => {
    const ear = createEar();
    expect(ear.of(() => advance(module.create(createTestContext({ meta, sound: ear.sound })), 12))).toEqual([]);
  });
});

describe('the helps', () => {
  it('names the box to open after a try that fails or a wait, never before, and only when marbles are missing', () => {
    const after = (prepared: string, play: (game: GameInstance) => void) => {
      const game = create({}, 1, prepared);
      expect(game.hint!.value).toBe('');
      play(game);
      return game.hint!.value;
    };
    const wrong = (game: GameInstance) => touch(game, 'one', 'give');
    const wait = (game: GameInstance) => void advance(game, STUCK + 0.1);
    expect(after('23,5,0,0', wrong)).toBe(fr.hintOpen);
    expect(after('23,5,0,0', wait)).toBe(fr.hintOpen);
    expect(after('23,5,0,0', (game) => touch(game, 'one', 'one', 'one'))).toBe('');
    expect(after('23,5,0,0', (game) => touch(game, 'one', 'one', 'one', 'one'))).toBe(fr.hintOpen); // a fourth marble is not there
    // Every touch says that the player is at work.
    expect(after('23,5,0,0', (game) => { advance(game, STUCK - 1); touch(game, 'one'); advance(game, STUCK - 1); })).toBe('');
    for (const play of [wrong, wait]) {
      expect(after('27,5,0,0', play)).toBe('');
      expect(after('23,5,0,0', (game) => { play(game); touch(game, 'open'); })).toBe('');
    }
  });

  it('counts the counter after two wrong answers, as it changes, and the order gives no star', () => {
    const game = create({}, 1, '48,24,0,0');
    touch(game, 'pile', 'pile', 'one', 'give');
    expect(game.hint!.value).toBe('');
    touch(game, 'one', 'give');
    expect(game.hint!.value).toBe('Comptoir : 2 dizaines, 2 unités.');
    touch(game, 'one');
    expect(game.hint!.value).toBe('Comptoir : 2 dizaines, 3 unités.');
    // It stays in the bubble and on the counter too: the message of the page leaves at the first touch.
    expect(said(game)).toEqual(expect.arrayContaining(['On veut', 'Tu donnes', '10', '20', '23']));
    expect(said(game, 16).filter((text) => /^\d$/.test(text))).toEqual(['2', '4', '2', '3']);
    touch(game, 'one', 'give');
    expect([game.status.value, game.hint!.value, game.score.value]).toEqual(['Exact : 2 boîtes et 4 billes, 24 !', '', 0]);
    // The next order starts afresh.
    expect(said(game)).not.toContain('Tu donnes');
    advance(game, 5);
    touch(game, 'five', 'give', 'one', 'one', 'give');
    expect(game.score.value).toBe(1);
  });

  it('counts in tens and ones whatever the mix, and says the box that is missing with it', () => {
    const game = create({}, 1, '33,18,0,0');
    touch(game, 'one', 'give', 'one', 'give');
    expect(game.hint!.value).toBe('Comptoir : 2 unités. Une boîte peut s’ouvrir.');
    touch(game, 'open', 'five', 'five');
    expect(game.hint!.value).toBe('Comptoir : 1 dizaine, 2 unités.');
    expect(said(game, 16).filter((text) => /^\d$/.test(text))).toEqual(['1', '8', '1', '2']);
    touch(game, ...Array.from({ length: 12 }, (): Target => 'loose'));
    expect(game.hint!.value).toBe('');
  });
});

it('shows the star of an order, and none when the counter was counted', () => {
  const stars = (...targets: Target[]) => {
    const game = create({}, 1, '48,24,0,0');
    touch(game, 'pile', 'pile', 'one', 'one', 'one', ...targets, 'one', 'give');
    advance(game, 0.5);
    const r = createRecordingRenderer(VIEW);
    game.render(r);
    // The tail of the bubble and its edge are of three points.
    return r.calls.filter(({ method, args }) => method === 'poly' && (args[0] as readonly number[]).length === 8).length;
  };
  expect([stars(), stars('give'), stars('give', 'give')]).toEqual([10, 10, 0]);
});

it('says a hundred in ten boxes, and keeps the largest order drawn on its paper', () => {
  const game = create({ niveau: '100' }, 1, '109,100,0,0');
  expect(said(game, 28)).toEqual(['100 billes']);
  touch(game, ...Array.from({ length: 9 }, (): Target => 'pile'), 'give');
  expect(said(game)).toEqual(expect.arrayContaining(['On veut', 'Tu donnes', '90']));
  touch(game, 'pile', 'give');
  expect(game.status.value).toBe('Exact : 10 boîtes, 100 !');
  for (const order of [79, 99, 100]) {
    const drawn = create({ niveau: '100' }, 1, `${order},${order},0,0`);
    touch(drawn, 'pile', 'give', 'boxes'); // one form easier: with a picture
    const r = createRecordingRenderer(VIEW);
    drawn.render(r);
    const row = r.calls.flatMap((call) => (call.method === 'circle' && call.args[1] < 90 ? [call.args[0] - call.args[2], call.args[0] + call.args[2]] : []));
    expect(row).toHaveLength(2 * (Math.floor(order / 10) * 10 + (order % 10) * 2));
    expect(Math.min(...row)).toBeGreaterThan(BUBBLE.x + 6);
    expect(Math.max(...row)).toBeLessThan(BUBBLE.x + BUBBLE.width - 6);
  }
});

it('completes the tutorial by touch and by keyboard', () => {
  expect(checkTutorial(module)).toEqual([]);
  const done: string[] = [];
  const at = (step: number) => module.create({ ...createTestContext({ meta }), prepared: meta.tutorial![step].start!.prepared, did: (action) => done.push(action) });
  press(at(0), 'primary');
  const second = at(1);
  press(second, 'right');
  press(second, 'right');
  press(second, 'primary');
  const third = at(2);
  for (const key of ['down', 'down', 'down', 'left', 'primary'] as const) press(third, key);
  const fourth = at(3);
  for (const key of ['down', 'down', 'down', 'right', 'primary'] as const) press(fourth, key);
  expect(done).toEqual(['box', 'count', 'give', 'open']);
  const fives = at(1);
  touch(fives, 'five'); // 16 marbles are not the 12 asked for
  advance(fives, 3);
  expect(done).toHaveLength(4);
});

describe('drawing', () => {
  it.each(NAMES)('level %s stays within 60,000 triangles and 40 draws, and changes nothing', (level) => {
    for (let seed = 1; seed <= 4; seed++) {
      const game = create({ niveau: level }, seed);
      for (const { x, y } of fullRound(seed, level)) {
        const r3 = createRecordingRenderer3D(VIEW).record(game);
        const first = JSON.stringify(r3.shapes());
        expect(JSON.stringify(r3.record(game).shapes())).toBe(first);
        expect(r3.stats().triangles).toBeLessThan(60_000);
        expect(r3.stats().drawCalls).toBeLessThanOrEqual(40);
        tap(game, x * VIEW.width, y * VIEW.height);
        advance(game, 0.25);
      }
    }
  });

  it('makes no object at each frame, in both views', () => {
    // At rest, a wrong answer, an open box, ten marbles being packed, then another mix, a customer who leaves and a delivery.
    const moments: Target[][] = [
      [], ['pile', 'one', 'give'], ['open'], ['open', 'pack'], ['open', 'pile', 'pile', 'five', 'five', 'one', 'one', 'one', 'one', 'give'],
    ];
    for (const targets of moments) {
      for (const vue of ['2d', '3d']) {
        const game = create({ niveau: '100', vue }, 1, '75,34,0,0');
        touch(game, ...targets);
        for (let i = 0; i < 12; i++) {
          advance(game, 0.25);
          expect(freshObjects(createRecordingRenderer(VIEW), (r) => game.render(r))).toEqual([]);
          if (game.render3d) expect(freshObjects(createRecordingRenderer3D(VIEW), (r3) => game.render3d!(r3))).toEqual([]);
        }
      }
    }
  });

  it('stays within the budget with the most marbles a day can hold', () => {
    const game = create({ niveau: '100' }, 1, '109,100,0,0');
    touch(game, ...Array.from({ length: 10 }, (): Target => 'pile'));
    const r3 = createRecordingRenderer3D(VIEW).record(game);
    expect(r3.stats().triangles).toBeLessThan(60_000);
  });

  it('writes nothing smaller than 12 units, and gives every target 44 units', () => {
    const game = create({ niveau: '100', vue: '2d' }, 1, '99,32,2,3');
    touch(game, 'give');
    const r = createRecordingRenderer(VIEW);
    game.render(r);
    for (const call of r.calls) if (call.method === 'text') expect(call.args[3]).toBeGreaterThanOrEqual(12);
    for (const { width, height } of [...Object.values(AREAS), ...Object.values(BUTTONS)]) expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
  });
});

it('keeps every status within 38 characters, and the helps within 60, in both languages', () => {
  for (const t of [fr, en]) {
    const mixes = [...Array.from({ length: 100 }, (_, i) => stockOf(i + 1))];
    const statuses = [
      ...([1, 2, 3, 4, 5] as const).flatMap((form) => mixes.map((_, i) => t.order(i + 1, form))), t.tens, t.ones, t.packed, t.opened, t.cannotPack, t.cannotOpen, t.noBox, t.fewMarbles, t.trayFull, t.counterFull, t.takenBack, t.waiting, t.delivery(98), ...Object.values(t.at), ...[t.undo, t.one, t.five, t.pack, t.open, t.give].map(t.atButton),
      t.reversed(62, 26), t.reversed(1, 10), t.reversed(2, 20), t.reversed(5, 50), t.other(109, 100), ...mixes.map((mix) => t.exact(mix, mix.boxes * 10 + mix.loose)),
      t.otherWay({ boxes: 0, loose: 19 }, 19), t.otherWay({ boxes: 8, loose: 19 }, 99), t.otherWay({ boxes: 9, loose: 10 }, 100), t.otherWay({ boxes: 0, loose: 10 }, 10), t.otherWay({ boxes: 1, loose: 10 }, 20),
    ];
    for (const status of statuses) expect(status.length, status).toBeLessThanOrEqual(38);
    for (const help of [t.hintOpen, t.counted(99, true), t.counted(100, true), ...sentencesOf(t.tutorial).map(({ text }) => text)]) expect(help.length, help).toBeLessThanOrEqual(60);
    expect(Object.keys(t)).toEqual(Object.keys(fr));
    // The sentences with a number: src/shell/helpWords.test.ts sees the rest, as for every game.
    if (t === fr) expect(frenchFaults([statuses, t.won(4, 10, stockOf(17)), t.won(1, 10, stockOf(1)), t.won(0, 10, stockOf(0)), t.counted(21, true)])).toEqual([]);
  }
  expect([1, 2, 3, 4, 5].map((form) => fr.orderSaid(26, form as 1))).toEqual(['26 billes', '26 billes', 'vingt-six', '6 unités et 2 dizaines', '1 dizaine et 16 unités']);
  expect([1, 2, 3, 4, 5].map((form) => en.orderSaid(26, form as 1))).toEqual(['26 marbles', '26 marbles', 'twenty-six', '6 ones and 2 tens', '1 ten and 16 ones']);
  expect([1, 2, 3, 4, 5].map((form) => fr.orderSaid(100, form as 1))).toEqual(['100 billes', '100 billes', 'cent', '10 dizaines', '10 dizaines']);
  // Nothing left over: the box alone.
  expect(fr.otherWay({ boxes: 0, loose: 10 }, 10)).toBe('Exact : 10 billes, ou 1 boîte.');
  expect(en.otherWay({ boxes: 0, loose: 10 }, 10)).toBe('Exactly: 10 marbles, or 1 box.');
  expect(fr.won(4, 10, { boxes: 2, loose: 0 })).toMatch(/20 billes : 2 boîtes\.$/);
  expect(fr.won(4, 10, { boxes: 1, loose: 7 })).toBe('Tout le monde est servi : 4 étoiles sur 10. Il te reste 17 billes : 1 boîte et 7.');
  expect(en.won(1, 10, { boxes: 0, loose: 0 })).toBe('Everyone is served: 1 star out of 10. You have no marbles left!');
});

/**
 * A child, 0.4 s from thought to finger: swaps tens and ones, miscounts by one or takes a wrong number of boxes now and then, does not
 * always think of the box to open, and corrects what the table shows.
 */
function child(seed: number, level: Level, { swaps, ones, tens, forgets }: Record<'swaps' | 'ones' | 'tens' | 'forgets', number>) {
  const game = create({ niveau: level }, seed);
  const random = createRandom(seed + 1000);
  let state = startDay(makeDay(createRandom(seed), level), LEVELS[level].form, LEVELS[level].hardest);
  let time = 0;
  const act = (target: Target, wait: number) => {
    touch(game, target);
    state = apply(state, target);
    time += seconds(game, wait);
  };
  while (!isDone(state)) {
    if (time > 900) return { time, state, done: false };
    const order = orderOf(state);
    time += seconds(game, 1.5); // reads
    if (order === null) {
      act('pack', 3);
      continue;
    }
    let goal = stockOf(order);
    const draw = random();
    if (state.misses < 2) {
      if (draw < swaps && goal.loose <= state.stock.boxes) goal = { boxes: goal.loose, loose: goal.boxes };
      else if (draw < swaps + ones) goal = { ...goal, loose: Math.max(0, goal.loose + (random() < 0.5 ? 1 : -1)) };
      else if (draw < swaps + ones + tens) goal = { ...goal, boxes: goal.boxes + 1 };
    }
    for (let i = 0; i < 60; i++) {
      const boxes = goal.boxes - state.counter.boxes;
      const loose = goal.loose - state.counter.loose;
      if (boxes < 0) act('boxes', 0.4);
      else if (loose < 0) act(state.stock.loose < 19 ? 'loose' : 'pack', 0.4);
      else if (loose > state.stock.loose) {
        if (random() < forgets) act('one', 1);
        if (state.stock.boxes === 0 || state.stock.loose > 9) break;
        if (goal.loose - state.counter.loose > state.stock.loose) act('open', 1);
      } else if (boxes > state.stock.boxes) {
        if (state.stock.loose < 10) break;
        act('pack', 1);
      } else if (boxes > 0) act('pile', 0.5);
      else if (loose > 0) act(loose >= 5 ? 'five' : 'one', 0.5);
      else break;
    }
    const { at } = state;
    if (state.counter.boxes + state.counter.loose > 0) act('give', 0);
    time += seconds(game, state.at > at ? 5 : 1.5);
  }
  return { time, state, done: game.outcome.value?.result === 'won' };
}

it('is finished by every child, sooner or later', () => {
  const children = {
    20: { swaps: 0.06, ones: 0.12, tens: 0.03, forgets: 0.5 },
    50: { swaps: 0.08, ones: 0.1, tens: 0.05, forgets: 0.35 },
    100: { swaps: 0.08, ones: 0.08, tens: 0.06, forgets: 0.2 },
  };
  for (const level of NAMES) {
    const days = Array.from({ length: 60 }, (_, seed) => child(seed, level, children[level]));
    const mean = (pick: (day: (typeof days)[number]) => number) => days.reduce((sum, one) => sum + pick(one), 0) / days.length;
    const share = mean(({ done }) => (done ? 1 : 0));
    console.log(
      `dix-par-boite ${level}: finished ${Math.round(share * 100)} %, ${mean(({ time }) => time).toFixed(0)} s, first try ${Math.round((100 * mean(({ state }) => state.firstTry)) / mean(({ state }) => state.served))} %, ${mean(({ state }) => state.stars).toFixed(1)} stars for ${CUSTOMERS_A_DAY[level]}, ${mean(({ state }) => state.exchanges).toFixed(1)} exchanges`,
    );
    expect(share).toBe(1);
    // A minute and a half to two minutes.
    expect(mean(({ time }) => time)).toBeGreaterThan(85);
    expect(mean(({ time }) => time)).toBeLessThan(125);
  }
});

/** Puts the boxes that it reads, then adds one marble, gives, and again until it is right. */
function adder(seed: number, level: Level) {
  const game = create({ niveau: level }, seed);
  let state = startDay(makeDay(createRandom(seed), level), LEVELS[level].form, LEVELS[level].hardest);
  const act = (target: Target, wait = 0) => {
    touch(game, target);
    state = apply(state, target);
    advance(game, wait);
  };
  for (let gives = 0; !isDone(state); gives++) {
    expect(gives).toBeLessThan(200);
    const order = orderOf(state);
    if (order === null) {
      act('pack', 5);
      continue;
    }
    // Under twenty, one marble at a time from the first.
    const boxes = order < 20 ? 0 : Math.floor(order / 10);
    while (state.counter.boxes < boxes) act(state.stock.boxes > 0 ? 'pile' : 'pack');
    if (order > state.counter.boxes * 10 + state.counter.loose) {
      if (state.stock.loose === 0) act('open');
      act('one');
    }
    act('give', 5);
  }
  return { state, game };
}

it('lets the one who adds a marble and gives, again and again, come to the end with few stars', () => {
  for (const level of NAMES) {
    const days = Array.from({ length: 60 }, (_, seed) => adder(seed, level));
    for (const { game, state } of days) {
      expect(game.outcome.value?.result).toBe('won');
      expect(game.score.value).toBe(state.stars);
    }
    const stars = days.reduce((sum, { state }) => sum + state.stars, 0) / days.length;
    console.log(`dix-par-boite ${level}, one marble at a time: finished 100 %, ${stars.toFixed(1)} stars for ${CUSTOMERS_A_DAY[level]}`);
    expect(stars).toBeLessThan(CUSTOMERS_A_DAY[level] / 3);
  }
});
