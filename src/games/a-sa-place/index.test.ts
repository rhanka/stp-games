import { describe, expect, it } from 'vitest';
import type { GameInstance, Rect, SoundEffect } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, checkTutorial, createInSession, createRecordingRenderer, createTestContext, freshObjects, frenchFaults, press, sentencesOf as wordsOf, tap } from '../../core/testing';
import { approximate } from '../../ergo/approximate';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { fullRound, opening, SECONDS } from './fullRound';
import module, { tutorialOf } from './index';
import { CLOSE, layOut, layOutPage, LOW, PAPER, runsOf, SMALLEST, STRIP, TASK, UNDER_TASK } from './page';
import { CHECK, same, SPOT_RECTS, spotAt, trayRect, VIEW } from './room';
import { check, createRound, isDone, type Level, LEVELS, missing, pageOf, place, sentencesOf, start, type State } from './rules';
import { en, fr } from './texts';
import { CLUES, placeWords, PLAIN_THINGS, say, type Sentence, type Spot, SPOTS, textOf, the, THINGS } from './words';

const { meta } = module;
const create = (options: Record<string, string> = {}, seed = 1, more: { prepared?: string; did?: (action: string) => void; sound?: (effect: SoundEffect) => void } = {}) =>
  module.create(createTestContext({ seed, meta, options, ...more }));
const middle = (rect: Rect) => [rect.x + rect.width / 2, rect.y + rect.height / 2] as const;
const pointer = (game: GameInstance, phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number) => game.input({ type: 'pointer', phase, x, y });
const drag = (game: GameInstance, from: readonly [number, number], to: readonly [number, number]) => {
  pointer(game, 'down', ...from);
  for (let i = 1; i <= 4; i++) pointer(game, 'move', from[0] + ((to[0] - from[0]) * i) / 4, from[1] + ((to[1] - from[1]) * i) / 4);
  pointer(game, 'up', ...to);
};
const said = (game: GameInstance) => {
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  return r.calls.flatMap(({ method, args }) => (method === 'text' ? [String(args[0])] : []));
};
const round = (level: Level, seed = 1): State => start(createRound(createRandom(seed), level));
/** Puts things by touch, and tells what the rules say of it. */
const putAll = (game: GameInstance, state: State, goal: readonly (Spot | null)[]): State => {
  let now = state;
  goal.forEach((spot, i) => {
    if (!spot || now.placed[i] === spot) return;
    const from = now.placed[i];
    tap(game, ...middle(from ? SPOT_RECTS[from] : trayRect(i, goal.length)));
    tap(game, ...middle(SPOT_RECTS[spot]));
    now = place(now, i, spot);
  });
  return now;
};
const verify = (game: GameInstance, state: State) => {
  tap(game, ...middle(CHECK));
  return check(state).state;
};
/** Goes about with the arrows until the status says what is wanted: a player who listens. */
const go = (game: GameInstance, words: string) => {
  const random = createRandom(9);
  for (let i = 0; i < 2000; i++) {
    press(game, (['up', 'down', 'left', 'right'] as const)[Math.floor(random() * 4)]);
    if (game.status.value === words) return;
  }
  throw new Error(`never said: ${words}`);
};
/** One thing is on a spot where nothing goes. */
const wrongGoal = ({ goal }: ReturnType<typeof pageOf>, not: readonly (Spot | null)[] = []) => {
  const free = SPOTS.find((spot) => !goal.includes(spot) && !not.includes(spot))!;
  const first = goal.findIndex(Boolean);
  return goal.map((spot, i) => (i === first ? free : spot));
};

describe('a full round', () => {
  it.each(LEVELS)('is won at level %s by touch, in both views, as the script of the browser says', (level) => {
    for (let seed = 1; seed <= 12; seed++) {
      const game = create({ niveau: level, vue: seed % 2 ? '3d' : '2d' }, seed);
      let time = 0;
      for (const { x, y, says, then } of fullRound(seed, level)) {
        tap(game, x * VIEW.width, y * VIEW.height);
        expect(game.status.value).toBe(says);
        time += 0.3; // the browser
        for (let i = 0; then && i < 60 && game.status.value !== then; i++) time += advance(game, 0.1) / 60;
        if (then) expect(game.status.value).toBe(then);
      }
      time += advance(game, 4) / 60;
      expect(game.outcome.value).toEqual({ result: 'won', message: 'Cinq textes compris, tous du premier coup !' });
      expect(game.score.value).toBe(5);
      expect(time).toBeLessThan(SECONDS);
    }
  });

  it.each(LEVELS)('is won at level %s by dragging', (level) => {
    const game = create({ niveau: level }, 3);
    let state = round(level, 3);
    while (!isDone(state)) {
      const { goal } = pageOf(state);
      goal.forEach((spot, i) => {
        if (!spot) return;
        const [x, y] = middle(SPOT_RECTS[spot]);
        drag(game, middle(trayRect(i, goal.length)), [x, y + 12]); // the finger is under what it holds
        state = place(state, i, spot);
        advance(game, 0.2);
      });
      expect(game.status.value).toBe(fr.ready);
      state = verify(game, state);
      expect(game.status.value).toBe(fr.right);
      advance(game, 4);
    }
    expect(game.outcome.value?.result).toBe('won');
  });

  it.each(LEVELS)('is won at level %s by keyboard alone', (level) => {
    const game = create({ niveau: level }, 4);
    let state = round(level, 4);
    while (!isDone(state)) {
      const { goal, things } = pageOf(state);
      for (const [i, spot] of goal.entries()) {
        if (!spot) continue;
        go(game, fr.atThing(things[i]));
        press(game, 'primary');
        expect(game.status.value).toBe(fr.chosen(things[i]));
        const there = state.placed.indexOf(spot);
        go(game, fr.atSpot(spot, there < 0 ? null : things[there]));
        press(game, 'primary');
        state = place(state, i, spot);
      }
      go(game, 'Bouton Vérifier.');
      press(game, 'primary');
      state = check(state).state;
      expect(game.status.value).toBe(fr.right);
      advance(game, 4);
    }
    expect(game.outcome.value?.result).toBe('won');
  });

  it('is finished, and not lost, with one star, and says how many texts came at once', () => {
    const game = create({}, 2);
    let state = round('phrase', 2);
    while (!isDone(state)) {
      if (state.at > 0) {
        state = verify(game, putAll(game, state, wrongGoal(pageOf(state))));
        expect(game.outcome.value).toBeNull();
      }
      state = verify(game, putAll(game, state, pageOf(state).goal));
      advance(game, 4);
    }
    expect(game.outcome.value).toEqual({ result: 'finished', message: 'Cinq textes compris, dont 1 du premier coup !' });
  });

  it('is the same for the same seed, and tells its page to the capsule', () => {
    const [a, b, c] = [create({}, 7), create({}, 7), create({}, 8)];
    expect(a.status.value).toBe(b.status.value);
    expect(a.status.value).not.toBe(c.status.value);
    expect(a.status.value).toBe(opening(round('phrase', 7)));
    expect(a.written!.value).toBe(true);
    expect(a.chapter!.value).toEqual({ name: 'Page', count: '1/5' });
  });
});

describe('the first line', () => {
  /** All that is written, in letters as wide as those of the page. */
  const paper = (game: GameInstance) => {
    const r = Object.assign(createRecordingRenderer(VIEW), { measureText: (value: string, size: number) => approximate(value, 'normal').width * size });
    game.render(r);
    return r.texts().join(' ').replace(/\s/g, ' ');
  };
  it.each(LEVELS)('says what to do at level %s before any touch, in the status and on the paper, then comes the text', (level) => {
    const task = level === 'indices' ? 'Une seule chose : trouve-la, place-la.' : 'Lis et mets chaque chose à sa place.';
    for (const vue of ['2d', '3d']) {
      for (let seed = 1; seed <= 40; seed++) {
        const game = create({ niveau: level, vue }, seed);
        const text = sentencesOf(round(level, seed)).map((sentence) => textOf(say(sentence, 'fr'))).join(' ');
        expect(game.status.value).toBe(`${task} Page 1 sur 5. ${text}`);
        expect(paper(game).startsWith(`${task} ${text}`)).toBe(true);
      }
    }
  });

  it('is over the first page only, but over every page that speaks of one thing', () => {
    for (const level of LEVELS) {
      const game = create({ niveau: level }, 2);
      const seen: boolean[] = [paper(game).startsWith(fr.task) || paper(game).startsWith(fr.only)];
      for (const { x, y, then } of fullRound(2, level)) {
        tap(game, x * VIEW.width, y * VIEW.height);
        if (!then) continue;
        advance(game, 4);
        seen.push(paper(game).startsWith(fr.task) || paper(game).startsWith(fr.only));
      }
      expect(seen).toEqual([true, ...Array.from({ length: 4 }, () => level === 'indices')]);
    }
  });

  it('says which thing comes back when a second one is placed where there is room for one, until the next move', () => {
    for (const vue of ['2d', '3d']) {
      const game = create({ niveau: 'indices', vue }, 1);
      const { things } = pageOf(round('indices', 1));
      const put = (index: number, spot: Spot) => {
        tap(game, ...middle(trayRect(index, 3)));
        tap(game, ...middle(SPOT_RECTS[spot]));
      };
      put(0, 'lit:sur');
      expect(game.status.value).toBe(fr.ready);
      put(1, 'table:sur');
      expect(game.status.value).toBe(`${fr.alone(things[0])} ${fr.ready}`);
      expect(paper(game).startsWith(fr.alone(things[0]))).toBe(true);
      expect(paper(game)).toContain(fr.check); // the button stays in sight
      // Back on the tray by hand: nothing to explain.
      drag(game, middle(SPOT_RECTS['table:sur']), [60, 410]);
      expect(game.status.value).toBe(fr.back);
      expect(paper(game).startsWith(fr.only)).toBe(true);
    }
    // Two things that change places say nothing of it.
    const game = create({ niveau: 'phrase' }, 1);
    putAll(game, round('phrase', 1), ['lit:sur', 'table:sur']);
    drag(game, middle(SPOT_RECTS['lit:sur']), [middle(SPOT_RECTS['table:sur'])[0], middle(SPOT_RECTS['table:sur'])[1] + 12]);
    expect(game.status.value).toBe(fr.ready);
  });
});

describe('a mistake', () => {
  it.each(['phrase', 'details'] as const)('shows at level %s the sentence and what the room says, side by side', (level) => {
    for (let seed = 1; seed <= 25; seed++) {
      const game = create({ niveau: level }, seed);
      let state = round(level, seed);
      const { goal, things } = pageOf(state);
      const wrong = wrongGoal(pageOf(state));
      state = verify(game, putAll(game, state, wrong));
      const index = check({ ...state, checked: null }).answer.thing;
      const [lead, rest] = fr.yours(things[index], wrong[index]!);
      expect(game.status.value.startsWith(`${lead} ${rest} Relis : `)).toBe(true);
      // The room and the text are on the screen, and what to do: no message of the page comes over them.
      expect(said(game).join(' ').replace(/\s/g, ' ')).toContain(`${lead} ${rest} ${fr.reread}`);
      expect(game.written!.value).toBe(true);
      expect(game.status.value).toContain(' Mots soulignés : « ');
      expect(game.score.value).toBe(0);
      // The same again costs nothing and says so; the right one opens the next page.
      tap(game, ...middle(CHECK));
      expect(game.status.value).toBe(fr.unmoved);
      expect(said(game).join(' ').replace(/\s/g, ' ')).toContain(`${lead} ${rest} ${fr.unmoved}`);
      state = putAll(game, state, goal);
      expect(said(game).join(' ')).not.toContain('Dans ta chambre');
      verify(game, state);
      expect(game.status.value).toBe(fr.right);
      expect(game.score.value).toBe(0);
    }
  });

  it('asks for the end of a story, then tells it sentence by sentence, and gives the room back', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const game = create({ niveau: 'histoire' }, seed);
      let state = round('histoire', seed);
      const page = pageOf(state);
      const wrong = wrongGoal(page);
      state = verify(game, putAll(game, state, wrong));
      expect([fr.early, ...page.things.map(fr.ends)].some((help) => said(game).join(' ').replace(/\s/g, ' ').endsWith(`${help} ${fr.check}`)), said(game).join(' ')).toBe(true);
      const other = wrongGoal(page, wrong);
      state = verify(game, putAll(game, state, other));
      expect(game.status.value.endsWith(fr.story)).toBe(true);
      expect(said(game).join(' ')).not.toContain('Dans ta chambre');
      const told: string[] = [];
      for (let i = 0; i < 100 && !game.status.value.startsWith(fr.again); i++) {
        advance(game, 0.1);
        if (!game.status.value.endsWith(fr.story) && told[told.length - 1] !== game.status.value) told.push(game.status.value);
      }
      const sentences = page.sentences.map((sentence) => textOf(say(sentence, 'fr')));
      expect(told).toEqual([...sentences, `${fr.again} ${sentences.join(' ')}`]);
      expect(said(game).join(' ').replace(/\s/g, ' ')).toContain(fr.again);
      verify(game, putAll(game, state, page.goal));
      expect(game.status.value).toBe(fr.right);
    }
  });

  it('is skipped by a touch while the story is told', () => {
    const game = create({ niveau: 'histoire' }, 1);
    let state = round('histoire', 1);
    const wrong = wrongGoal(pageOf(state));
    state = verify(game, putAll(game, state, wrong));
    state = verify(game, putAll(game, state, wrongGoal(pageOf(state), wrong)));
    advance(game, 2);
    tap(game, 168, 300);
    expect(game.status.value.startsWith(fr.again)).toBe(true);
  });

  it('underlines the clue, then lets the two things go that have nothing to do with it', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = create({ niveau: 'indices' }, seed);
      let state = round('indices', seed);
      const { goal, things } = pageOf(state);
      const right = goal.findIndex(Boolean);
      const other = (right + 1) % 3;
      state = verify(game, putAll(game, state, goal.map((_, i) => (i === other ? 'lit:sur' : null))));
      const seen = (spot: Spot, help: string) => {
        const lines = [...fr.yours(things[other], spot), help].join(' ');
        expect(said(game).join(' ').replace(/\s/g, ' ')).toContain(lines);
        // What is underlined is said too, then and when the text is read again.
        const { index } = pageOf(state).sentences[0] as { index: number };
        const words = CLUES[index].fr.join(' ').match(/(?<=\{)[^}]*/g)!;
        expect(game.status.value).toBe(`${lines} ${fr.underlined(words)}`);
        go(game, `${pageOf(state).sentences.map((sentence) => textOf(say(sentence, 'fr'))).join(' ')} ${fr.underlined(words)}`);
      };
      seen('lit:sur', fr.clue);
      state = verify(game, putAll(game, state, goal.map((_, i) => (i === other ? 'table:sur' : null))));
      seen('table:sur', fr.fewer);
      // They are not there to be touched any more.
      tap(game, ...middle(trayRect((right + 2) % 3, 3)));
      expect(game.status.value).toBe(fr.first);
      tap(game, ...middle(trayRect(right, 3)));
      tap(game, ...middle(SPOT_RECTS[goal[right]!]));
      tap(game, ...middle(CHECK));
      expect(game.status.value).toBe(fr.right);
    }
  });

  it('names the piece of furniture of a clue after a second mistake about the place', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const game = create({ niveau: 'indices' }, seed);
      let state = round('indices', seed);
      const page = pageOf(state);
      const [spot] = page.goal.filter((one) => one !== null);
      const wrong = wrongGoal(page);
      state = verify(game, putAll(game, state, wrong));
      expect(game.status.value).toContain(fr.clue);
      expect(game.status.value).not.toContain(fr.think(spot));
      state = verify(game, putAll(game, state, wrongGoal(page, wrong)));
      expect(game.status.value).toContain(fr.think(spot));
      verify(game, putAll(game, state, page.goal));
      expect(game.status.value).toBe(fr.right);
    }
  });

  it('is said on a paper of the scene, never over the text, and a short message leaves by itself or at the next touch', () => {
    const paper = (game: GameInstance, text: string) => said(game).join(' ').replace(/\s/g, ' ').includes(text);
    for (const level of LEVELS) {
      const { things } = pageOf(round(level));
      const game = create({ niveau: level }, 1);
      expect(game.hint).toBeUndefined();
      expect(game.written!.value).toBe(true);
      for (const [touch, words] of [[CHECK, fr.missing(missing(round(level)))], [SPOT_RECTS['lit:sur'], fr.first]] as const) {
        tap(game, ...middle(touch));
        expect(game.status.value).toBe(words);
        expect(paper(game, words)).toBe(true);
        expect(paper(game, fr.check)).toBe(false); // it is there in the place of the button
        advance(game, 4.1);
        expect(paper(game, words)).toBe(false);
        expect(paper(game, fr.check)).toBe(true);
        tap(game, ...middle(touch));
        tap(game, ...middle(trayRect(0, things.length)));
        expect(paper(game, words)).toBe(false);
        tap(game, ...middle(trayRect(0, things.length)));
      }
    }
  });

  it('lights the sentences of the chosen thing after a mistake, but never a clue', () => {
    const lit = (game: GameInstance) => {
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      return r.calls.filter(({ method, args }) => method === 'rect' && (args[5] as { radius?: number } | undefined)?.radius === 6).length;
    };
    for (const level of LEVELS) {
      const game = create({ niveau: level }, 5);
      let state = round(level, 5);
      const { goal } = pageOf(state);
      const first = goal.findIndex(Boolean);
      tap(game, ...middle(trayRect(first, goal.length)));
      expect(lit(game)).toBe(0);
      tap(game, ...middle(trayRect(first, goal.length)));
      state = verify(game, putAll(game, state, wrongGoal(pageOf(state))));
      state = verify(game, putAll(game, state, goal));
      advance(game, 4);
      const page = pageOf(state);
      tap(game, ...middle(trayRect(page.goal.findIndex(Boolean), page.goal.length)));
      if (level === 'indices') expect(lit(game)).toBe(0);
      else expect(lit(game)).toBeGreaterThan(0);
    }
  });
});

describe('a finger that was there before a key', () => {
  const create = (options: Record<string, string>, seed: number) => createInSession(module, { seed, options });
  /** The room is wrong twice: the story is told. The finger has been on a thing of the room since before the check of the keyboard. */
  const told = (seed: number) => {
    const game = create({ niveau: 'histoire' }, seed);
    let state = round('histoire', seed);
    const page = pageOf(state);
    const wrong = wrongGoal(page);
    state = verify(game, putAll(game, state, wrong));
    state = putAll(game, state, wrongGoal(page, wrong));
    const held = middle(SPOT_RECTS[state.placed[0]!]);
    pointer(game, 'down', ...held);
    go(game, 'Bouton Vérifier.');
    press(game, 'primary');
    state = check(state).state;
    expect(game.status.value.endsWith(fr.story)).toBe(true);
    return { game, state, page, held };
  };

  it('moves nothing while the story is told, which goes on to its end', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { game, state, page, held } = told(seed);
      advance(game, 0.5);
      const first = game.status.value;
      expect(first).toBe(textOf(say(page.sentences[0], 'fr')));
      const [x, y] = middle(SPOT_RECTS[page.goal[0]!]);
      pointer(game, 'move', (held[0] + x) / 2, (held[1] + y) / 2);
      pointer(game, 'move', x, y + 12);
      pointer(game, 'up', x, y + 12);
      expect(game.status.value).toBe(first);
      advance(game, 12);
      expect(game.status.value.startsWith(fr.again)).toBe(true);
      page.things.forEach((thing, i) => go(game, fr.atSpot(state.placed[i]!, thing)));
      expect(game.outcome.value).toBeNull();
    }
  });

  it('gets no answer checked while the story is told, whatever it touches', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { game, state, page } = told(seed);
      pointer(game, 'up', ...middle(CHECK));
      advance(game, 0.5);
      verify(game, putAll(game, state, page.goal));
      expect(game.status.value).toBe(textOf(say(page.sentences[0], 'fr')));
      advance(game, 12);
      expect(game.status.value.startsWith(fr.again)).toBe(true);
      expect(game.chapter!.value.count).toBe('1/5');
      // Then the same touches are the right answer, and nothing of the story comes over the next page.
      const next = verify(game, putAll(game, state, page.goal));
      expect(game.status.value).toBe(fr.right);
      advance(game, 12);
      expect(game.status.value).toBe(opening(next));
    }
  });

  it('takes nothing from a page that is right, nor from the next one', () => {
    for (let seed = 1; seed <= 12; seed++) {
      for (const slides of [false, true]) {
        const game = create({ niveau: 'indices' }, seed);
        let state = putAll(game, round('indices', seed), pageOf(round('indices', seed)).goal);
        const free = middle(trayRect((state.placed.findIndex(Boolean) + 1) % 3, 3));
        pointer(game, 'down', ...free);
        go(game, 'Bouton Vérifier.');
        press(game, 'primary');
        state = check(state).state;
        if (slides) pointer(game, 'move', 168, 300);
        expect(game.status.value).toBe(fr.right);
        advance(game, 4);
        expect(game.status.value).toBe(opening(state));
        pointer(game, 'move', 150, 300);
        pointer(game, 'up', ...(slides ? middle(SPOT_RECTS['lit:sur']) : free));
        expect(game.status.value).toBe(opening(state));
      }
    }
  });

  it('lets the round come to its end from the last page, moved and lifted at any time', () => {
    for (const niveau of LEVELS) {
      for (const wait of [0, 1, 4]) {
        const game = create({ niveau }, 3);
        const taps = fullRound(3, niveau);
        for (const { x, y, then } of taps.slice(0, -1)) {
          tap(game, x * VIEW.width, y * VIEW.height);
          if (then) advance(game, 6);
        }
        pointer(game, 'down', ...middle(SPOT_RECTS['lit:sur']));
        go(game, 'Bouton Vérifier.');
        press(game, 'primary');
        expect(game.status.value).toBe(fr.right);
        advance(game, wait);
        pointer(game, 'move', 168, 300);
        pointer(game, 'up', ...middle(CHECK));
        advance(game, 6);
        expect(game.outcome.value).toMatchObject({ result: 'won', message: fr.won(5, 5) });
      }
    }
  });
});

describe('the hands', () => {
  it('take a thing back, swap two of them, and let one go where it was', () => {
    const game = create({ niveau: 'phrase' }, 1);
    const { things } = pageOf(round('phrase', 1));
    const [a, b] = [middle(SPOT_RECTS['lit:sur']), middle(SPOT_RECTS['table:sur'])];
    const at = () => said(game).length + JSON.stringify(createRecordingRenderer3D(VIEW).record(game).shapes());
    const still = at();
    for (let i = 0; i < 2; i++) {
      // Each time, the things hop, even when the message says nothing new.
      tap(game, ...a);
      expect(game.status.value).toBe(fr.first);
      advance(game, 0.1);
      expect(at()).not.toBe(still);
      advance(game, 5); // and the message has left
      expect(at()).toBe(still);
    }
    tap(game, ...middle(trayRect(0, 2)));
    tap(game, ...a);
    expect(game.status.value).toBe(fr.placed);
    tap(game, ...middle(trayRect(1, 2)));
    tap(game, ...b);
    expect(game.status.value).toBe(fr.ready);
    // From one onto the other: they change places.
    drag(game, a, [b[0], b[1] + 12]);
    expect(game.status.value).toBe(fr.ready);
    go(game, fr.atSpot('table:sur', things[0]));
    // Let go over the paper: it goes back to where it was.
    drag(game, b, [168, 60]);
    go(game, fr.atSpot('table:sur', things[0]));
    // Let go over the tray.
    drag(game, b, [60, 410]);
    expect(game.status.value).toBe(fr.back);
    tap(game, ...middle(CHECK));
    expect(game.status.value).toBe('Il reste une chose à placer.');
    // Taken, then the tray is touched.
    tap(game, ...a);
    expect(game.status.value).toBe(fr.chosen(things[1]));
    tap(game, 10, 400);
    expect(game.status.value).toBe(fr.back);
    tap(game, ...middle(CHECK));
    expect(game.status.value).toBe('Il reste 2 choses à placer.');
  });

  it('may tremble: a slide of ten units is still a touch, and a cancelled one changes nothing', () => {
    const game = create({}, 1);
    const [x, y] = middle(trayRect(0, 2));
    pointer(game, 'down', x, y);
    pointer(game, 'move', x + 7, y + 7);
    pointer(game, 'up', x + 7, y + 7);
    expect(game.status.value).toBe(fr.chosen(pageOf(round('phrase', 1)).things[0]));
    const other = create({}, 1);
    const before = said(other);
    pointer(other, 'down', x, y);
    pointer(other, 'move', 100, 200);
    pointer(other, 'cancel', 100, 200);
    advance(other, 1);
    expect(said(other)).toEqual(before);
    tap(other, ...middle(CHECK));
    expect(other.status.value).toBe('Il reste 2 choses à placer.');
  });

  it('are told that nothing is chosen any more, each time that it happens', () => {
    const { things } = pageOf(round('phrase', 1));
    const [tray, bed] = [middle(trayRect(0, 2)), middle(SPOT_RECTS['lit:sur'])];
    const stays = fr.stays(things[0]);
    const chosen = () => {
      const game = create({}, 1);
      tap(game, ...tray);
      expect(game.status.value).toBe(fr.chosen(things[0]));
      return game;
    };
    const again = chosen();
    tap(again, ...tray);
    const back = chosen();
    press(back, 'secondary');
    const placed = chosen();
    tap(placed, ...bed);
    tap(placed, ...bed);
    tap(placed, ...bed);
    const [stopped, dropped] = [create({}, 1), create({}, 1)];
    pointer(stopped, 'down', ...tray);
    pointer(stopped, 'move', 100, 200);
    pointer(stopped, 'cancel', 100, 200);
    drag(dropped, tray, [168, 60]);
    for (const game of [again, back, placed, stopped, dropped]) expect(game.status.value).toBe(stays);
  });

  it('hear soft sounds, that say no more than what is seen', () => {
    const heard: SoundEffect[] = [];
    const game = create({}, 1, { sound: (effect) => heard.push(effect) });
    let state = round('phrase', 1);
    const wrong = wrongGoal(pageOf(state));
    state = verify(game, putAll(game, state, wrong));
    expect(heard.splice(0)).toEqual(['tap', 'move', 'tap', 'move', 'tap']);
    drag(game, middle(SPOT_RECTS[wrong[0]!]), [60, 410]);
    expect(heard.splice(0)).toEqual(['tap', 'card']);
    verify(game, putAll(game, place(state, 0, null), pageOf(state).goal));
    expect(heard).toEqual(['tap', 'move', 'pickup']);
  });
});

describe('the keyboard', () => {
  it('reaches everything from everywhere, and never tells whether it is right', () => {
    const wanted = [...SPOTS.map((spot) => fr.atSpot(spot, null)), ...pageOf(round('details', 1)).things.map(fr.atThing), 'Bouton Vérifier.'];
    const seen = new Set<string>();
    const ways = ['up', 'down', 'left', 'right'] as const;
    // Every path of the arrows from the first press: a walk that tries each way from each place.
    const walk = (path: readonly (typeof ways)[number][]) => {
      const game = create({ niveau: 'details' }, 1);
      for (const way of path) press(game, way);
      return game.status.value;
    };
    const queue: (typeof ways)[number][][] = [['down']];
    while (queue.length) {
      const path = queue.shift()!;
      const here = walk(path);
      if (seen.has(here)) continue;
      seen.add(here);
      for (const way of ways) queue.push([...path, way]);
    }
    for (const words of wanted) expect([...seen]).toContain(words);
    expect(seen.size).toBe(wanted.length + 1); // and the text
  });

  it('puts a thing down where the outline is, and takes it back', () => {
    const game = create({}, 1);
    const { things } = pageOf(round('phrase', 1));
    press(game, 'primary');
    expect(game.status.value).toBe(fr.chosen(things[0]));
    press(game, 'primary');
    expect(game.status.value).toBe(fr.placed);
    go(game, fr.atSpot('etagere:sur', things[0]));
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.back);
    press(game, 'primary');
    expect(game.status.value).toBe(fr.first);
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.first);
  });
});

it('plays the tutorial by touch and by keyboard, in both languages', () => {
  expect(checkTutorial(module)).toEqual([]);
  for (const t of [fr, en]) {
    const steps = tutorialOf(t);
    expect(steps).toHaveLength(3);
    // The second step says what is written on the paper.
    expect(steps[1].text).toContain(textOf(say({ kind: 'is', how: 'est', thing: 'chat', spot: 'table:sous' }, t.lang)).slice(0, -1));
  }
  const done: string[] = [];
  const step = (prepared: string) => create({}, 1, { prepared, did: (action) => done.push(action) });
  const first = step('lire');
  press(first, 'primary');
  const second = step('poser');
  go(second, fr.atSpot('table:sous', null));
  press(second, 'primary');
  const third = step('verifier');
  go(third, 'Bouton Vérifier.');
  press(third, 'primary');
  expect(done).toEqual(['pick', 'place', 'check']);
  // Another place is not the one of the sentence.
  const wrong = step('poser');
  tap(wrong, ...middle(SPOT_RECTS['table:sur']));
  expect(done).toHaveLength(3);
});

describe('layout', () => {
  it('gives everything 44 units, inside the screen, apart from one another', () => {
    const areas: Rect[] = [...SPOTS.map((spot) => SPOT_RECTS[spot]), trayRect(0, 3), trayRect(1, 3), trayRect(2, 3), CHECK];
    for (const [i, a] of areas.entries()) {
      expect(Math.min(a.width, a.height)).toBeGreaterThanOrEqual(44);
      expect(a.x).toBeGreaterThanOrEqual(4);
      expect(a.x + a.width).toBeLessThanOrEqual(VIEW.width - 4);
      expect(a.y).toBeGreaterThan(PAPER.y + PAPER.height); // the text never covers a place
      expect(a.y + a.height).toBeLessThanOrEqual(VIEW.height);
      for (const b of areas.slice(i + 1)) expect(Math.max(b.x - a.x - a.width, a.x - b.x - b.width, b.y - a.y - a.height, a.y - b.y - b.height), JSON.stringify([a, b])).toBeGreaterThanOrEqual(4);
    }
    for (const spot of SPOTS) expect(spotAt(...middle(SPOT_RECTS[spot]), 0)).toBe(spot);
    expect(STRIP.y).toBeGreaterThan(SPOT_RECTS['chaise:sous'].y + SPOT_RECTS['chaise:sous'].height);
    expect(STRIP.y + STRIP.height).toBeLessThan(CHECK.y);
    expect(LOW.y).toBeGreaterThan(SPOT_RECTS['chaise:sous'].y + SPOT_RECTS['chaise:sous'].height);
    expect(LOW.y + LOW.height).toBeLessThanOrEqual(VIEW.height);
    expect(same({ kind: 'spot', spot: 'lit:sur' }, { kind: 'spot', spot: 'lit:sous' })).toBe(false);
  });

  it('writes every text in 16 units or more, on its paper, whole, in both languages', () => {
    const r = { measureText: (value: string, size: number) => approximate(value, 'normal').width * size };
    const fits = (lines: readonly string[], paper: Rect, largest?: number, tick?: number, apart?: number) => {
      const { runs, size, line } = layOut(r, lines, [], paper, largest, tick, apart);
      expect(size).toBeGreaterThanOrEqual(SMALLEST);
      expect(runs[0].y - line / 2).toBeGreaterThanOrEqual(paper.y + 3);
      expect(runs[runs.length - 1].y + line / 2, lines.join(' ')).toBeLessThanOrEqual(paper.y + paper.height - 3);
      for (const { x, width } of runs) expect(x + width).toBeLessThanOrEqual(paper.x + paper.width - 9);
      expect(lines.map((_, i) => runs.filter(({ sentence }) => sentence === i).map(({ text }) => text).join(' ').replace(/\s/g, ' '))).toEqual(lines);
      for (const { text } of runs) expect(text).not.toMatch(/^[:;!?»]|«$/);
    };
    for (const lang of ['fr', 'en'] as const) {
      const words = (sentences: readonly Sentence[]) => sentences.map((sentence) => textOf(say(sentence, lang)));
      for (const level of LEVELS) {
        for (let seed = 1; seed <= 150; seed++) for (const { aside, sentences } of createRound(createRandom(seed), level)) fits(words(aside ? [aside, ...sentences] : sentences), PAPER);
      }
      CLUES.forEach((clue, index) => fits(words(clue.fr.map((_, part) => ({ kind: 'clue', index, part }))), PAPER));
      for (const thing of THINGS) {
        for (const spot of SPOTS) {
          const t = lang === 'fr' ? fr : en;
          for (const help of [t.reread, t.early, t.again, t.unmoved, t.first, t.ends(thing)]) fits([...t.yours(thing, spot), help], STRIP, 16, 0, CLOSE);
          for (const help of [t.clue, t.fewer, t.unmoved, t.first, t.missing(1), t.think(spot)]) fits([...t.yours(thing, spot), help], LOW, 16, 0, CLOSE);
        }
      }
    }
  });

  it('keeps the line over the text on one line, and the text whole under it', () => {
    const r = { measureText: (value: string, size: number) => approximate(value, 'normal').width * size };
    for (const line of [fr.task, fr.only, ...PLAIN_THINGS.map(fr.alone), en.task, en.only, ...PLAIN_THINGS.map(en.alone)]) {
      const { runs, size } = layOut(r, [line], [], TASK, SMALLEST, 0, CLOSE);
      expect(runs, line).toHaveLength(1);
      expect(size).toBe(SMALLEST);
      expect(runs[0].y + size * 0.6).toBeLessThan(UNDER_TASK.y + 1);
    }
    for (const level of LEVELS) {
      for (let seed = 1; seed <= 400; seed++) {
        for (const { sentences } of createRound(createRandom(seed), level).slice(0, level === 'indices' ? 5 : 1)) {
          const { task, text } = layOutPage(r, level === 'indices' ? fr.only : fr.task, sentences.map((one) => textOf(say(one, 'fr'))), []);
          expect(task).not.toBeNull();
          expect(text.size).toBeGreaterThanOrEqual(SMALLEST);
          expect(text.runs[0].y - text.line / 2).toBeGreaterThan(UNDER_TASK.y + 1);
          expect(text.runs[text.runs.length - 1].y + text.line / 2).toBeLessThanOrEqual(PAPER.y + PAPER.height - 2);
        }
      }
    }
    // Three sentences on four lines: each one still begins its own.
    const { text: { runs } } = layOutPage(r, fr.task, ['Le grand cadeau est sur la table.', 'Le petit cadeau est sous la table.', 'La toupie n’est pas sous la chaise : elle est dessus.'], []);
    expect(runs.map(({ sentence }) => sentence)).toEqual([0, 1, 2, 2]);
    expect(new Set(runs.map(({ y }) => y)).size).toBe(4);
    // A text of five lines keeps the whole paper.
    const long = Array.from({ length: 5 }, () => 'Le petit cadeau est à côté de la boîte.');
    expect(layOutPage(r, fr.task, long, []).task).toBeNull();
  });

  it('keeps character offsets when a line breaks without a space', () => {
    const r = { measureText: (text: string) => [...text].length };
    const text = '𠮷「左边」，到A。';
    const { runs } = runsOf(r, [text], 1, true, 4, 0);
    expect(runs.map(({ text, from }) => [text, from])).toEqual([['𠮷「左', 0], ['边」，到', 4], ['A。', 8]]);
    for (const run of runs) expect(text.slice(run.from, run.from + run.text.length)).toBe(run.text);
  });

  it('underlines the letters that it is told to', () => {
    const r = createRecordingRenderer(VIEW);
    const text = 'Le chat est sur le lit.';
    const { under, runs: [run], size } = layOut(r, [text], [{ sentence: 0, from: 12, to: 15 }]);
    expect(under).toHaveLength(1);
    expect(under[0].x).toBeCloseTo(run.x + r.measureText('Le chat est ', size));
    expect(under[0].width).toBeCloseTo(r.measureText('sur', size));
  });
});

describe('drawing', () => {
  const states = (vue: string, level: Level) => {
    const game = create({ vue, niveau: level }, 5);
    const state = round(level, 5);
    const all: (() => void)[] = [
      () => {},
      () => tap(game, ...middle(trayRect(0, pageOf(state).things.length))),
      () => { tap(game, ...middle(trayRect(0, pageOf(state).things.length))); verify(game, putAll(game, state, wrongGoal(pageOf(state)))); },
      () => { putAll(game, { ...state, placed: wrongGoal(pageOf(state)) }, pageOf(state).goal); tap(game, ...middle(CHECK)); advance(game, 0.8); },
    ];
    return { game, all };
  };

  it('keeps the texts to read at 16 units, and the others at 12 or more', () => {
    for (const vue of ['2d', '3d']) {
      for (const level of LEVELS) {
        const { game, all } = states(vue, level);
        for (const next of all) {
          next();
          const r = createRecordingRenderer(VIEW);
          game.render(r);
          for (const { method, args } of r.calls) if (method === 'text') expect(Number(args[3])).toBeGreaterThanOrEqual(16);
        }
      }
    }
  });

  it('stays in the budget of a scene, and makes nothing new in a frame', () => {
    for (const level of LEVELS) {
      const { game, all } = states('3d', level);
      for (const next of all) {
        next();
        const r3 = createRecordingRenderer3D(VIEW).record(game);
        const { triangles, drawCalls } = r3.stats();
        expect(triangles).toBeLessThan(60_000);
        expect(drawCalls).toBeLessThanOrEqual(40);
        expect(freshObjects(createRecordingRenderer(VIEW), (r) => game.render(r))).toEqual([]);
      }
    }
    const flat = states('2d', 'details');
    for (const next of flat.all) {
      next();
      expect(freshObjects(createRecordingRenderer(VIEW), (r) => flat.game.render(r))).toEqual([]);
    }
  });

  it('shows the same marks on every free place: they tell nothing', () => {
    const game = create({ niveau: 'details' }, 2);
    tap(game, ...middle(trayRect(0, 3)));
    const r = createRecordingRenderer(VIEW);
    game.render(r);
    const marks = r.calls.filter(({ method }) => method === 'circle');
    expect(marks).toHaveLength(2 * SPOTS.length);
    expect(new Set(marks.map(({ args }) => JSON.stringify(args.slice(2)))).size).toBe(2);
  });
});

describe('the words around the texts', () => {
  it('are short, in good French, and never scold', () => {
    expect(frenchFaults(fr)).toEqual([]);
    const status = [fr.task, fr.only, ...PLAIN_THINGS.map(fr.alone), fr.placed, fr.ready, fr.back, fr.first, fr.right, fr.unmoved, fr.missing(1), fr.missing(3), ...THINGS.map(fr.chosen), ...THINGS.map(fr.stays), ...THINGS.map(fr.atThing), ...SPOTS.map(fr.think)];
    for (const text of status) expect(text.length, text).toBeLessThanOrEqual(46);
    const hints = [fr.reread, fr.early, fr.story, fr.again, fr.clue, fr.fewer, ...THINGS.map(fr.ends), ...fr.tutorial.flatMap(({ text, keys }) => [text, keys])];
    for (const text of hints) expect(text.length, text).toBeLessThanOrEqual(60);
    const all = JSON.stringify([fr, en, ...status]);
    expect(all).not.toMatch(/faux|erreur|raté|perdu|wrong|mistake|lost/i);
    expect(fr.chosen('cle')).toBe('La clé : où va-t-elle ?');
    expect(fr.chosen('chat')).toBe('Le chat : où va-t-il ?');
    expect([fr.stays('cle'), fr.stays('chat')]).toEqual(['La clé reste où elle est.', 'Le chat reste où il est.']);
    // Said of any thing, and at every level: neither the gender nor the count can be wrong.
    expect([fr.placed, fr.ready, fr.back].every((text) => text.startsWith('C’est ')) && !/tout/i.test(fr.ready)).toBe(true);
    expect(fr.atSpot('table:sous', null)).toBe('Sous la table : rien');
    expect(fr.atSpot('table:sous', 'chat')).toBe('Sous la table : le chat');
    expect(placeWords('boite:cote', 'fr')).toBe('à côté de la boîte');
    expect(the('pomme', 'en')).toBe('the apple');
    expect(missing(round('details'))).toBe(3);
    expect(wordsOf(fr).length).toBeGreaterThan(20);
    expect(sentencesOf(round('phrase'))).toHaveLength(2);
  });

  it('say how the round went, in French that counts well', () => {
    expect([0, 1, 4, 5].map((stars) => fr.won(stars, 5))).toEqual([
      'Cinq textes compris, sans en laisser un seul !', 'Cinq textes compris, dont 1 du premier coup !', 'Cinq textes compris, dont 4 du premier coup !', 'Cinq textes compris, tous du premier coup !',
    ]);
  });
});
