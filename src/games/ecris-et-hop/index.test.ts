import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { createSession } from '../../core/session';
import { advance, checkTutorial, createInSession, createRecordingRenderer, createTestContext, type DrawCall, frenchFaults, press, sentencesOf, STEP, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { placeBoard, TOAST } from '../../shell/placeBoard';
import { TOYS } from './art';
import { fullRound } from './fullRound';
import module, { tutorialOf } from './index';
import { AGAIN, againRect, boxRects, BUTTONS, FRAME, HINT, LETTERS, RAIL, rowsOf, same, screenY, type Target, targetAt, textWidth, THOUGHT, thoughtRect, trayRect, VIEW } from './layout';
import { ask, boxesOf, clear, createRound, HINT_AFTER, helpful, hop, isDone, isWon, type Level, pick, piecesOf, rethink, start, type State, type Thought, thoughtOf, wanted, wordsOf, write } from './rules';
import { asked, questionOf } from './questions';
import { en, fr } from './texts';
import { ASKS, boundsOf } from './view';
import { joined, type Lang, OBSTACLES, partsOf, type Thing, THINGS, thingOf, TRAYS, trayOf } from './words';

const { meta } = module;

const LEVELS = ['images', 'libre', 'deux'] as const;
const LANGS = ['fr', 'en'] as const;
const create = (options: Record<string, string>, seed = 1, prepared?: string) => module.create(createTestContext({ seed, meta, options, prepared }));
const middle = (rect: { x: number; y: number; width: number; height: number }) => [rect.x + rect.width / 2, rect.y + rect.height / 2] as const;
const seconds = (game: GameInstance, limit: number) => advance(game, limit) / 60;
/** A game in front of an obstacle, with the pieces in the order of the content. The bubble of the first snail is open, as in the tutorial. */
const at = (obstacle: string, lang: Lang = 'fr', vue = '3d') => create({ langue: lang, vue }, 1, `${obstacle}|${trayOf(lang, obstacle).pieces.join(',')}|0`);
const touchPieces = (game: GameInstance, word: string, pieces: readonly string[]) => {
  for (const part of partsOf(word)) tap(game, ...middle(trayRect(pieces.indexOf(part), pieces.length)));
};
const say = (game: GameInstance, obstacle: string, word: string, lang: Lang = 'fr') => {
  touchPieces(game, word, trayOf(lang, obstacle).pieces);
  tap(game, ...middle(BUTTONS.go));
  return game.status.value;
};
/** What the status says in front of an obstacle once the bubble is open: its question, and the first thing that helps. */
const asks = (obstacle: string, lang: Lang = 'fr', word = trayOf(lang, obstacle).helps[0]) =>
  `${fr.thinks(questionOf(obstacle), thingOf(lang, joined(partsOf(word)))!, lang)} ${partsOf(word).length === 3 ? 'Trois' : 'Deux'} morceaux.`;
const said = (game: GameInstance) => {
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  return r.calls.flatMap((call) => (call.method === 'text' ? [String(call.args[0])] : []));
};

describe('a full round', () => {
  it.each(LEVELS)('ends at level %s by touch, in both languages and both views', (level) => {
    for (const langue of LANGS) {
      for (let seed = 1; seed <= 10; seed++) {
        const game = create({ niveau: level, langue, vue: seed % 2 ? '3d' : '2d' }, seed);
        for (const { x, y, says, then } of fullRound(seed, level, langue)) {
          tap(game, x * VIEW.width, y * VIEW.height);
          expect(game.status.value).toBe(says);
          if (then) advance(game, 3);
          if (then) expect(game.status.value).toBe(then);
        }
        advance(game, 3);
        expect(game.outcome.value?.result).toBe('won');
        expect(game.outcome.value?.message).toContain(`6 étoiles sur 6. Tu as écrit ${level === 'deux' ? 12 : 11} mots`);
      }
    }
  });

  it('is played by the script of the browser in less than 50 seconds, animations included', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const game = create({}, seed);
      let time = 0;
      for (const { x, y, then } of fullRound(seed, 'libre', 'fr')) {
        tap(game, x * VIEW.width, y * VIEW.height);
        time += 0.3; // the browser
        for (let i = 0; then && i < 50 && game.status.value !== then; i++) time += seconds(game, 0.1);
      }
      time += seconds(game, 3);
      expect(game.outcome.value?.result).toBe('won');
      expect(game.score.value).toBe(6);
      expect(time).toBeLessThan(50);
    }
  });

  it.each(LEVELS)('ends at level %s by keyboard alone', (level) => {
    const seed = 6;
    const game = create({ niveau: level }, seed);
    let state = start(createRound(createRandom(seed), level, 'fr'));
    while (!isDone(state)) {
      const pieces = piecesOf(state);
      const rows = rowsOf(pieces.length, false);
      press(game, 'down'); // shows the focus on the first piece, under the bubble
      let [row, column] = [1, 0];
      const go = (target: Target) => {
        const to = rows.findIndex((targets) => targets.some((one) => same(one, target)));
        while (row !== to) {
          press(game, to > row ? 'down' : 'up');
          const next = row + (to > row ? 1 : -1);
          column = Math.round((column * (rows[next].length - 1)) / (rows[row].length - 1));
          row = next;
        }
        while (!same(rows[row][column], target)) {
          press(game, 'right');
          column = (column + 1) % rows[row].length;
        }
        press(game, 'primary');
      };
      for (const part of partsOf(wanted(state))) {
        const index = pieces.indexOf(part);
        go({ kind: 'piece', index });
        state = pick(state, index)!;
      }
      go({ kind: 'go' });
      state = hop(state).state;
      expect(game.status.value).toContain('Ça marche');
      advance(game, 4);
    }
    advance(game, 2);
    expect(game.outcome.value?.result).toBe('won');
  });

  it('says every way past every obstacle, and always lets the snail through', () => {
    for (const lang of LANGS) {
      for (const { obstacle, helps } of TRAYS[lang]) {
        for (const word of helps) {
          const game = at(obstacle, lang);
          expect(say(game, obstacle, word, lang)).toContain('Ça marche');
          const r3 = createRecordingRenderer3D(VIEW);
          for (let i = 0; i < 28; i++) {
            r3.record(game);
            advance(game, 0.1);
          }
          expect(game.status.value).toBe(fr.obstacles.nuit);
        }
      }
    }
  });
});

it('takes no piece of the next obstacle with a finger that was there before the key, and lets the last one end the round', () => {
  const create = (options: Record<string, string>, seed: number) => createInSession(module, { seed, options });
  for (const level of LEVELS) {
    for (let seed = 1; seed <= 6; seed++) {
      const taps = fullRound(seed, level, 'fr');
      for (const last of [taps.findIndex(({ then }) => then), taps.length - 1]) {
        const [game, twin] = [create({ niveau: level }, seed), create({ niveau: level }, seed)];
        const { length } = piecesOf(start(createRound(createRandom(seed), level, 'fr')));
        const [x, y] = middle(trayRect(0, length));
        for (const one of [game, twin]) {
          for (const at of taps.slice(0, last)) {
            tap(one, at.x * VIEW.width, at.y * VIEW.height);
            if (at.then) advance(one, 3);
          }
          if (one === game) one.input({ type: 'pointer', phase: 'down', x, y });
          const random = createRandom(9);
          for (let i = 0; i < 500 && one.status.value !== fr.atButton(fr.go); i++) press(one, (['up', 'down', 'left', 'right'] as const)[Math.floor(random() * 4)]);
          press(one, 'primary');
          expect(one.status.value).toBe(taps[last].says);
          advance(one, 4);
          expect(one.status.value).toBe(taps[last].then);
          if (one === game) one.input({ type: 'pointer', phase: 'up', x, y });
          advance(one, 3);
        }
        expect(said(game)).toEqual(said(twin));
        if (last === taps.length - 1) {
          expect(game.outcome.value?.result).toBe('won');
          expect(game.outcome.value).toEqual(twin.outcome.value);
          continue;
        }
        tap(game, ...middle(BUTTONS.go));
        expect(game.status.value).toBe(fr.empty);
      }
    }
  }
});

describe('the thought of the snail', () => {
  /** The bar and the edges of the page around the stage: theme/round.css. */
  const SCREENS = ([[320, 568], [360, 640], [412, 915], [844, 390], [1280, 800], [1920, 1080]] as const).map(([width, height]) => {
    const stage = { width: width - 24, height: height - 84 };
    const { scale, top, message } = placeBoard(stage, VIEW);
    // Without a band of its own, the message lies over the top of the box: on one line there, 32 px with its edge.
    const said = message.height < TOAST ? 32 : message.top + message.height;
    return { name: `${width}x${height}`, scale, over: Math.max(0, said - top) / scale };
  });
  const SEEDS = [1, 2, 3];
  type Box = { left: number; top: number; right: number; bottom: number };
  const apart = (a: Box, b: Box) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;

  /** What a call covers at the most. */
  const covers = ({ method, args }: DrawCall): Box => {
    if (method === 'rect') {
      const [x, y, width, height, , options] = args;
      const edge = (options?.stroke ?? 0) / 2;
      const [cos, sin] = [Math.abs(Math.cos(options?.rotation ?? 0)), Math.abs(Math.sin(options?.rotation ?? 0))];
      const [w, h] = [(width * cos + height * sin) / 2 + edge, (width * sin + height * cos) / 2 + edge];
      return { left: x + width / 2 - w, right: x + width / 2 + w, top: y + height / 2 - h, bottom: y + height / 2 + h };
    }
    if (method === 'circle') {
      const reach = args[2] + (args[4]?.stroke ?? 0) / 2;
      return { left: args[0] - reach, right: args[0] + reach, top: args[1] - reach, bottom: args[1] + reach };
    }
    if (method === 'line') {
      const [x1, y1, x2, y2, width] = args;
      return { left: Math.min(x1, x2) - width / 2, right: Math.max(x1, x2) + width / 2, top: Math.min(y1, y2) - width / 2, bottom: Math.max(y1, y2) + width / 2 };
    }
    if (method === 'poly') {
      const [xs, ys] = [0, 1].map((odd) => args[0].filter((_, i) => i % 2 === odd));
      return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    }
    if (method === 'text') {
      const [text, x, y, size, , options] = args;
      const width = textWidth(text, size);
      const left = options?.align === 'left' ? x : options?.align === 'right' ? x - width : x - width / 2;
      return { left, right: left + width, top: y - size, bottom: y + size };
    }
    return method === 'clear' ? { left: 0, top: 0, right: VIEW.width, bottom: VIEW.height } : { left: 0, top: 0, right: 0, bottom: 0 };
  };

  /** The boxes of the picture: as many as pieces in the word of the thought, one more under a third piece; and each letter whole in its own box. */
  const lookAtBoxes = (game: GameInstance, vue: string, { pieces }: Thought, laid: readonly string[], where: string) => {
    const r = createRecordingRenderer({ ...VIEW, reducedMotion: true });
    game.render(r);
    const boxes = boxRects(Math.max(pieces, laid.length));
    if (vue === '2d') {
      const drawn = r.calls.flatMap(({ method, args }, i) => (method === 'rect' && args[1] === boxes[0].y && args[2] < 200 && args[3] === boxes[0].height ? [{ x: args[0], width: args[2], i }] : []));
      expect(drawn.map(({ x, width }) => ({ x, width })), `${where}: the boxes`).toEqual(boxes.map(({ x, width }) => ({ x, width })));
      expect(Math.max(...drawn.map(({ i }) => i)), `${where}: under the letters`).toBeLessThan(r.calls.findIndex(({ method }) => method === 'text'));
    } else {
      // An edge and a hole for each box, on the rail.
      const flat = createRecordingRenderer3D({ ...VIEW, reducedMotion: true }).record(game).shapes().filter(({ size, position }) => Math.abs(size[1] - 0.03) < 1e-4 && Math.abs(position[1] + 0.2) < 0.01 && size[0] > 1);
      expect(flat, `${where}: the boxes`).toHaveLength(2 * boxes.length);
      expect(new Set(flat.map(({ position }) => Math.round(position[0]))).size).toBe(boxes.length);
    }
    const letters = r.calls.flatMap(({ method, args }) => (method === 'text' && args[3] === LETTERS ? [{ text: args[0], x: args[1] }] : []));
    expect(letters.map(({ text }) => text).sort(), `${where}: the pieces laid`).toEqual([...laid].sort());
    laid.forEach((piece, i) => {
      const { x, width } = boxes[i];
      expect(letters.find(({ text }) => text === piece)!.x, `${where}: ${piece}`).toBeCloseTo(x + width / 2);
      expect(textWidth(piece, LETTERS), `${where}: ${piece} inside its box`).toBeLessThan(width - 2 * FRAME);
    });
  };

  /** Looks at the picture: the paper, the thing in its own colours and the word of it are there, whole, with nothing drawn later over them. */
  const look = (game: GameInstance, thing: Thing, written: boolean, where: string, reducedMotion = false) => {
    const r = createRecordingRenderer({ ...VIEW, reducedMotion });
    game.render(r);
    const paper = thoughtRect(written ? thing.word : null);
    const at = r.calls.findLastIndex(({ method, args }) => method === 'rect' && args[0] === paper.x && args[1] === paper.y && args[2] === paper.width && args[3] === paper.height && !args[5]?.stroke);
    expect(at, `${where}: the bubble`).toBeGreaterThan(0);
    const box = { left: paper.x, top: paper.y, right: paper.x + paper.width, bottom: paper.y + paper.height };
    const { parts } = TOYS[thing.toy];
    // Its edge first, eight times, then the thing: a part has one colour when it is a cone, two otherwise.
    const own = r.calls.slice(at + 2 + 8 * parts.length);
    const drawn = parts.reduce((sum, { shape }) => sum + (shape === 'cone' ? 1 : 2), 0);
    const colours = new Set(own.slice(0, drawn).filter(({ method }) => method === 'rect' || method === 'poly').map(({ method, args }) => String(method === 'poly' ? args[1] : args[4])));
    expect(colours.size, `${where}: ${thing.word} in its own colours`).toBeGreaterThanOrEqual(new Set(parts.map(({ paint }) => paint)).size);
    const size = written ? THOUGHT.over : THOUGHT.alone;
    const { width, height } = boundsOf(TOYS[thing.toy]);
    expect(Math.max(width, height)).toBeGreaterThan(0.5);
    if (written) expect([own[drawn].method, own[drawn].args[0]], `${where}: ${thing.word} written`).toEqual(['text', thing.word]);
    for (const { name, scale, over } of SCREENS) {
      expect(size * scale, `${where}, ${name}: pixels of the thing`).toBeGreaterThanOrEqual(name === '1920x1080' || name === '1280x800' ? 100 : 44);
      expect(box.top, `${where}, ${name}: under the message`).toBeGreaterThanOrEqual(over);
      expect(Math.min(paper.width, paper.height) * scale, `${where}, ${name}: pixels to touch`).toBeGreaterThanOrEqual(44);
    }
    // The whole bubble answers to the finger, and it alone up there.
    for (const [x, y] of [[box.left + 1, box.top + 1], [box.right - 1, box.bottom - 1], middle(paper), middle(againRect(paper))]) expect(targetAt(x, y, 8, 0, 2, paper)).toEqual({ kind: 'thought' });
    expect(againRect(paper).x).toBeGreaterThanOrEqual(0);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.right).toBeLessThanOrEqual(VIEW.width);
    expect(box.bottom).toBeLessThan(screenY(0.85, 1.4)); // over the eyes of the snail
    // Every other text of the scene, with the paper it lies on.
    for (const { method, args } of r.calls) {
      if (method !== 'text' || (args[0] === thing.word && Number(args[2]) < box.bottom && Math.abs(Number(args[1]) - THOUGHT.x) < 1)) continue;
      const half = textWidth(String(args[0]), Number(args[3])) / 2 + 11;
      expect(apart(box, { left: args[1] - half, right: args[1] + half, top: args[2] - 15, bottom: args[2] + 18 }), `${where}: ${args[0]} over the bubble`).toBe(true);
    }
    // Whatever is drawn later is beside it: a rectangle, a circle, a line, a polygon or a text.
    for (const call of own.slice(drawn + (written ? 1 : 0))) expect(apart(box, covers(call)), `${where}: ${call.method} over the bubble`).toBe(true);
  };

  it.each(LANGS.flatMap((lang) => LEVELS.map((level) => [lang, level] as const)))('is there in %s at level %s, in front of every obstacle, from the hint to the right answer', (lang, level) => {
    for (const vue of ['3d', '2d']) {
      const seen = new Set<string>();
      // The first obstacle of a round can have one snail only: the second round begins with another one.
      for (const seed of SEEDS) {
        const game = create({ niveau: level, langue: lang, vue }, seed);
        let state = start(createRound(createRandom(seed), level, lang));
        while (!isDone(state)) {
          const { obstacle } = state.round.trays[state.at];
          const pieces = piecesOf(state);
          const check = (when: string, still = false) => {
            const thought = thoughtOf(state);
            const { thing, written } = thought;
            expect(state.here).not.toContain(thing);
            expect(state.round.trays[state.at].helps.map((word) => joined(partsOf(word)))).toContain(thing.word);
            const where = `${lang} ${level} ${vue} ${obstacle}, ${state.passed} passed, ${when}`;
            look(game, thing, written, where, still);
            // While a word is read again, its pieces are still in the boxes.
            lookAtBoxes(game, vue, thought, (read ?? state.picked).map((index) => pieces[index]), where);
          };
          let read: readonly number[] | null = null;
          const bubble = () => {
            const { thing, written } = thoughtOf(state);
            tap(game, ...middle(thoughtRect(written ? thing.word : null)));
            const next = rethink(state);
            expect(game.status.value).toBe(next ? asked(state.passed > 0 ? fr.second : questionOf(obstacle), thoughtOf(next), lang) : fr.only);
            state = next ?? state;
          };
          const touch = (index: number) => {
            tap(game, ...middle(trayRect(index, pieces.length)));
            state = pick(state, index)!;
          };
          const go = () => {
            tap(game, ...middle(BUTTONS.go));
            state = hop(state).state;
          };
          seen.add(`${obstacle} ${state.passed}`);
          expect(game.status.value).toBe(state.passed > 0 ? fr.second : questionOf(obstacle));
          tap(game, ...middle(HINT));
          state = ask(state)!;
          expect(game.status.value).toContain(thoughtOf(state).thing.word);
          expect([game.written!.value, game.hint!.value]).toEqual([true, state.passed > 0 ? fr.second : questionOf(obstacle)]);
          // Not one frame is without it: a letter can be picked from the first one.
          for (const still of [false, true]) check('just after the hint', still);
          for (let i = 0; i < 6; i++) {
            advance(game, 0.1);
            check('a little later');
          }
          advance(game, 40);
          check('after 40 s');
          touch(0);
          check('with a piece');
          // Every thing that would help, and the first one again.
          for (let i = helpful(state).length; i > 0; i--) {
            bubble();
            check('with another thought');
          }
          bubble();
          for (const index of pieces.keys()) if (state.picked.length < 3 && !state.picked.includes(index)) touch(index);
          check('with three pieces');
          tap(game, ...middle(BUTTONS.clear));
          state = clear(state);
          expect(game.status.value).toContain(fr.thinks('', thoughtOf(state).thing, lang).trim());
          check('after “Effacer”');
          press(game, 'down');
          check('with the keyboard');
          go();
          check('after an empty word');
          // Things that do not help, and take a place in the landscape; a real word on its cloud; no word at all.
          const wrong = [...pieces.keys()].flatMap((a) => [...pieces.keys()].filter((c) => c !== a).map((c) => [a, c]));
          const kinds = new Map<string, number[][]>();
          for (const pair of wrong) {
            const { kind } = write(lang, state.round.trays[state.at], pair.map((i) => pieces[i]));
            kinds.set(kind, [...(kinds.get(kind) ?? []), pair]);
          }
          for (const pair of [...(kinds.get('appears') ?? []), ...['real', 'rare', 'backwards', 'nothing'].flatMap((kind) => (kinds.get(kind) ?? []).slice(0, 1))]) {
            if (state.picked.length > 0) break; // the first piece is in its place: the last help
            pair.forEach(touch);
            go();
            read = pair;
            check('just after a wrong word');
            read = null;
            advance(game, 3);
            check('3 s after a wrong word');
          }
          const parts = partsOf(wanted(state)).map((part) => pieces.indexOf(part));
          for (const index of parts) if (!state.picked.includes(index)) touch(index);
          check('with the word');
          go();
          expect(game.written!.value).toBe(false);
          for (let i = 0; i < 200 && !game.written!.value && game.status.value !== fr.arrived; i++) advance(game, STEP);
        }
      }
      expect([...seen].sort()).toEqual(OBSTACLES.flatMap((obstacle) => [`${obstacle} 0`, `${obstacle} 1`]).sort());
    }
  }, 30_000);

  it('comes back after a change of view with what the player has chosen, and is forgotten by any other round', () => {
    const seeds = [3, 4, 3];
    const session = createSession(module, { seed: () => seeds.shift()! });
    session.start({ vue: '3d' });
    const status = () => {
      const now = session.state.value;
      return now.phase === 'playing' ? now.game.status.value : '';
    };
    const first = status();
    session.change({ vue: '2d' });
    expect(status()).toBe(first); // still closed
    const [x, y] = middle(HINT);
    const touch = () => { for (const phase of ['down', 'up'] as const) session.input({ type: 'pointer', phase, x, y }); };
    touch();
    const opened = status();
    expect(opened).toContain(first);
    touch();
    const chosen = status();
    expect(chosen).not.toBe(opened);
    expect(chosen).toContain('L’escargot pense à');
    for (const vue of ['3d', '2d']) {
      session.change({ vue });
      expect(status()).toBe(chosen);
    }
    for (const _ of [4, 3]) session.start({ vue: '3d' });
    expect(status()).toBe(first); // another round has been played since
    session.stop();
  });

  it('writes the word at the first level, or after a mistake at the others, whose names say so', () => {
    const levels = [['Image et mot', 'Image seule', 'Image seule, plus de morceaux'], ['Picture and word', 'Picture only', 'Picture only, more pieces']];
    expect([fr, en].map(({ levels: { images, libre, deux } }) => [images, libre, deux])).toEqual(levels);
    expect(meta.options![0].choices).toEqual(LEVELS.map((value, i) => ({ value, label: levels[0][i] })));
    expect(meta.options![0].default).toBe('libre');
    const game = at('riviere');
    expect(said(game)).not.toContain('bateau');
    say(game, 'riviere', 'ba-peau');
    expect(said(game)).toContain('bateau');
  });

  it('hides once the answer is given, and a closed bubble is there on the first frame on which a letter can be picked', () => {
    const shown = (game: GameInstance, reducedMotion = false) => {
      const r = createRecordingRenderer({ ...VIEW, reducedMotion });
      game.render(r);
      return r.calls.some(({ method, args }) => method === 'circle' && args[0] === THOUGHT.x && args[1] === 161);
    };
    const { pieces } = trayOf('fr', 'nuit');
    const game = at('riviere');
    expect(shown(game)).toBe(true);
    say(game, 'riviere', 'ba-teau');
    expect(shown(game)).toBe(false);
    // On every frame of the way past, a touch picks nothing; on the next one, the thought is there and the letter answers.
    let frames = 0;
    while (!game.written!.value && frames < 200) {
      expect([shown(game), shown(game, true)]).toEqual([false, false]);
      advance(game, STEP);
      frames++;
    }
    expect(frames).toBeLessThan(200);
    expect([shown(game), shown(game, true)]).toEqual([true, true]);
    tap(game, ...middle(trayRect(0, pieces.length)));
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).not.toBe(fr.empty);
    expect(shown(game)).toBe(true);
  });
});

describe('the hint', () => {
  const picture = (game: GameInstance, reducedMotion = false) => {
    const r = createRecordingRenderer({ ...VIEW, reducedMotion });
    game.render(r);
    return r.calls;
  };
  const isClosed = (game: GameInstance) => said(game).includes(fr.idea);
  const open = (game: GameInstance) => tap(game, ...middle(HINT));
  /** The round of the rules, beside the game: nothing in a test says the answer but this. */
  const pair = (options: Record<string, string> = {}, seed = 3) => {
    const { niveau = 'libre', langue = 'fr' } = options;
    return { game: create(options, seed), state: start(createRound(createRandom(seed), niveau as Level, langue as Lang)) };
  };
  const writes = (game: GameInstance, state: State, word = wanted(state)): State => {
    const pieces = piecesOf(state);
    const picked = partsOf(word).map((part) => pieces.indexOf(part));
    for (const index of picked) tap(game, ...middle(trayRect(index, pieces.length)));
    tap(game, ...middle(BUTTONS.go));
    return hop({ ...state, picked }).state;
  };

  it('comes at 10 s of play and not a step before, touches or not', () => {
    for (const touches of [false, true]) {
      const { game, state } = pair();
      const question = questionOf(state.round.trays[0].obstacle);
      const heard: string[] = [];
      const stop = game.status.subscribe((status) => void heard.push(status));
      for (let step = 1; step < HINT_AFTER * 60; step++) {
        advance(game, STEP);
        if (touches && step % 60 === 0) tap(game, ...middle(trayRect(0, 6)));
        if (!isClosed(game)) throw new Error(`open after ${step} steps`);
      }
      expect(heard).toEqual([question]);
      advance(game, STEP);
      expect(isClosed(game)).toBe(false);
      expect(heard).toEqual([question, asked(question, thoughtOf(state), 'fr')]);
      // It stays, and is not said again.
      advance(game, 30);
      expect(isClosed(game)).toBe(false);
      expect(heard).toHaveLength(2);
      stop();
    }
  });

  it('does not count a pause', () => {
    const session = createSession(module, { seed: () => 3 });
    session.start({ vue: '2d' });
    const now = session.state.value;
    if (now.phase !== 'playing') throw new Error(now.phase);
    const run = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) session.tick(STEP); };
    run(9.5);
    session.pause(); // what a hidden page does too: src/shell/PlayScreen.tsx
    run(60);
    expect(isClosed(now.game)).toBe(true);
    session.resume();
    run(0.4);
    expect(isClosed(now.game)).toBe(true);
    run(0.2);
    expect(isClosed(now.game)).toBe(false);
    session.stop();
  });

  it('starts again for the next snail, once it is there, and for the next obstacle', () => {
    const { game, state: first } = pair({ niveau: 'deux' });
    let state = first;
    for (const seen of ['second snail', 'next obstacle']) {
      advance(game, 8);
      state = writes(game, state);
      expect(isClosed(game), seen).toBe(false); // on its way
      let steps = 0;
      while (!game.written!.value) steps += advance(game, STEP);
      expect(steps).toBeLessThan(200);
      expect([isClosed(game), game.status.value]).toEqual([true, state.passed > 0 ? fr.second : questionOf(state.round.trays[state.at].obstacle)]);
      advance(game, HINT_AFTER);
      expect(isClosed(game), `${seen}: its coming in does not count`).toBe(true);
      advance(game, 0.6);
      expect(isClosed(game), seen).toBe(false);
    }
  });

  it('is given by the closed bubble to a finger, to the keyboard, and to nobody twice; it costs nothing', () => {
    for (const keyboard of [false, true]) {
      const { game, state } = pair();
      if (keyboard) {
        press(game, 'down');
        press(game, 'up');
        expect(game.status.value).toBe('Bouton Indice.');
        press(game, 'primary');
      } else open(game);
      expect(isClosed(game)).toBe(false);
      expect(game.status.value).toBe(asked(questionOf(state.round.trays[0].obstacle), thoughtOf(ask(state)!), 'fr'));
      expect([game.score.value, game.hint!.value]).toEqual([0, questionOf(state.round.trays[0].obstacle)]);
      if (keyboard) {
        // The focus is on the open bubble: Enter asks for another idea.
        const before = game.status.value;
        press(game, 'primary');
        expect(game.status.value).not.toBe(before);
        press(game, 'down');
        expect(game.status.value).toMatch(/^Morceau/);
      }
      writes(game, ask(state)!);
      expect(game.score.value).toBe(1);
    }
  });

  it('that opens under the finger is not taken for a wish of another idea', () => {
    const { game, state } = pair();
    const [x, y] = middle(HINT);
    advance(game, 9.9);
    game.input({ type: 'pointer', phase: 'down', x, y });
    advance(game, 0.2);
    game.input({ type: 'pointer', phase: 'up', x, y });
    expect(game.status.value).toBe(asked(questionOf(state.round.trays[0].obstacle), thoughtOf(state), 'fr'));
  });

  it('comes at once with a mistake, and is said after it', () => {
    const { game, state } = pair({ langue: 'fr' });
    const pieces = piecesOf(state);
    const pairs = pieces.flatMap((a) => pieces.filter((b) => b !== a).map((b) => [a, b]));
    const wrong = pairs.find((pieces) => write('fr', state.round.trays[0], pieces).kind === 'nothing')!;
    const after = writes(game, state, wrong.join('-'));
    expect(isClosed(game)).toBe(false);
    expect(said(game)).toContain(thoughtOf(after).thing.word);
    expect(game.status.value).toBe(fr.nothing);
    advance(game, 3.6);
    expect(game.status.value).toBe(asked(questionOf(state.round.trays[0].obstacle), thoughtOf(after), 'fr'));
  });

  it.each(LANGS.flatMap((lang) => LEVELS.map((level) => [lang, level] as const)))('keeps the answer in %s at level %s until then: picture, boxes, status, help, voice and keys', (lang, level) => {
    for (const vue of ['2d', '3d']) {
      const boxes = new Set<number>();
      for (const seed of [1, 2, 3]) {
        const { game, state: first } = pair({ niveau: level, langue: lang, vue }, seed);
        let state = first;
        while (!isDone(state)) {
          const { obstacle } = state.round.trays[state.at];
          const words = THINGS[lang].map(({ word }) => word);
          const question = state.passed > 0 ? fr.second : questionOf(obstacle);
          const pieces = piecesOf(state);
          const texts = new Set<string>();
          const look = () => {
            for (const text of [game.status.value, game.hint!.value, ...(['fr', 'en'] as const).flatMap((one) => game.task!()[one])]) texts.add(text);
            const drawn = said(game);
            expect(drawn).toContain(fr.idea);
            expect(drawn.filter((text) => words.includes(text) && !pieces.includes(text) && !state.here.some(({ word }) => word === text))).toEqual([]);
          };
          look();
          expect([game.status.value, game.hint!.value]).toEqual([question, question]);
          boxes.add(countBoxes(game));
          for (const [index] of [...pieces.entries()].slice(0, 2)) {
            tap(game, ...middle(trayRect(index, pieces.length)));
            look();
            expect(game.status.value).toBe(question);
          }
          boxes.add(countBoxes(game));
          tap(game, ...middle(BUTTONS.clear));
          for (const action of ['down', 'up', 'up', 'down', 'left', 'down', 'down', 'right'] as const) {
            press(game, action);
            look();
          }
          for (const text of texts) for (const word of words) if (!pieces.includes(word)) expect(text.toLowerCase().split(/[^\p{L}]+/u), text).not.toContain(word);
          state = writes(game, state);
          advance(game, 3.1);
        }
      }
      expect([...boxes], 'two boxes, whatever the word').toEqual([2]);
    }
  });
  /** On the rail, in the flat view: three pieces of the same row are never drawn at this height. */
  const countBoxes = (game: GameInstance) => {
    const top = boxRects(2)[0].y;
    const flat = picture(game).filter(({ method, args }) => method === 'rect' && args[1] === top && args[3] === boxRects(2)[0].height && Number(args[2]) < 200).length;
    if (flat > 0) return flat;
    const r3 = createRecordingRenderer3D({ ...VIEW, reducedMotion: true }).record(game);
    return r3.shapes().filter(({ size, position }) => Math.abs(size[1] - 0.03) < 1e-4 && Math.abs(position[1] + 0.2) < 0.01 && size[0] > 1).length / 2;
  };

  it.each(['2d', '3d'])('draws beside the bubble an arrow whose head goes the way of its arc, in %s', (vue) => {
    const { game } = Array.from({ length: 20 }, (_, seed) => pair({ vue }, seed)).find(({ state }) => thoughtOf(state).others)!;
    open(game);
    const drawn = picture(game, true);
    const disc = drawn.flatMap(({ method, args }) => (method === 'circle' && args[2] === AGAIN ? [args] : []))[0];
    // From here on, around the middle of the disc.
    const inside = (points: readonly number[]) => Array.from({ length: points.length / 2 }, (_, i) => [points[2 * i] - disc[0], points[2 * i + 1] - disc[1]]);
    const far = ([x, y]: readonly number[]) => Math.hypot(x, y);
    const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const lines = drawn.flatMap(({ method, args }) => (method === 'line' ? [inside(args.slice(0, 4) as number[])] : [])).filter((points) => points.every((point) => far(point) < AGAIN));
    const heads = drawn.flatMap(({ method, args }) => (method === 'poly' ? [inside(args[0])] : [])).filter((points) => points.length === 3 && points.every((point) => far(point) < AGAIN));
    expect(lines.length).toBeGreaterThan(5);
    expect(heads).toHaveLength(1);
    for (let i = 1; i < lines.length; i++) expect(apart(lines[i - 1][1], lines[i][0])).toBeLessThan(1e-6); // one arc
    const arc = [lines[0][0], ...lines.map(([, to]) => to)];
    const radius = far(arc[arc.length >> 1]);
    // The arc comes into the middle of one side of the head, its back: the point is the corner in front of it.
    const sides = heads[0].map((point, i) => {
      const [one, other] = [heads[0][(i + 1) % 3], heads[0][(i + 2) % 3]];
      const back = [(one[0] + other[0]) / 2, (one[1] + other[1]) / 2];
      return { point, one, other, back, at: arc.findIndex((place) => apart(place, back) < 1e-6) };
    }).filter(({ at }) => at >= 0);
    expect(sides).toHaveLength(1);
    const [{ point, one, other, back, at }] = sides;
    expect(far(point)).toBeCloseTo(radius);
    expect(apart(point, one)).toBeCloseTo(apart(point, other));
    // It goes on to the point: 15 degrees apart at the most, there and at the back.
    const angle = (a: readonly number[], b: readonly number[]) => (Math.acos((a[0] * b[0] + a[1] * b[1]) / far(a) / far(b)) * 180) / Math.PI;
    const way = [point[0] - back[0], point[1] - back[1]];
    expect(angle(way, [point[1], -point[0]])).toBeLessThan(15); // against the clock
    expect(angle(way, [back[0] - arc[at + 1][0], back[1] - arc[at + 1][1]])).toBeLessThan(15);
    expect(apart(point, arc.at(-1)!)).toBeGreaterThan(8); // its other end is well apart
    for (const corner of heads[0]) expect(far(corner)).toBeLessThan(AGAIN - 1.5); // on the paper
  });

  it('is a button of 44 px on every screen, under the message, that says Indice under a large question mark', () => {
    for (const [width, height] of [[320, 568], [360, 640], [740, 360], [1024, 768], [1280, 800]]) {
      const stage = { width: width - 24, height: height - 84 };
      const { scale, top, message } = placeBoard(stage, VIEW);
      expect(Math.min(HINT.width, HINT.height) * scale, `${width}x${height}`).toBeGreaterThanOrEqual(44);
      const over = message.height < TOAST ? 32 : message.top + message.height;
      expect(HINT.y * scale + top, `${width}x${height}`).toBeGreaterThanOrEqual(over);
    }
    expect(targetAt(...middle(HINT), 8, 0, 2, HINT)).toEqual({ kind: 'hint' });
    expect(targetAt(...middle(againRect(HINT)), 8, 0, 2, HINT)).toBeNull(); // no arrow yet
    for (const vue of ['2d', '3d']) {
      const { game } = pair({ vue });
      const mark = (reducedMotion: boolean) => picture(game, reducedMotion).filter(({ method, args }) => method === 'text' && args[0] === '?').map(({ args }) => args.slice(1, 4).map(Number));
      const still = mark(true);
      expect(still).toHaveLength(1);
      const [[x, y, size]] = still;
      expect([x, size]).toEqual([THOUGHT.x, ASKS.size]);
      // Large, whole on its button, and over the word.
      expect(size).toBeGreaterThanOrEqual(2 * 18);
      expect(y - size * 0.4).toBeGreaterThan(HINT.y);
      const [word] = picture(game, true).filter(({ method, args }) => method === 'text' && args[0] === fr.idea);
      expect(Number(word.args[2]) - 18 * 0.4).toBeGreaterThan(y + size * 0.4);
      const seen = new Set<number>();
      for (let i = 0; i < 40; i++) {
        advance(game, 0.1);
        expect(mark(true)).toEqual(still);
        const [[swayed, level]] = mark(false);
        expect(Math.abs(swayed - x)).toBeLessThanOrEqual(ASKS.sway);
        expect(level).toBe(y);
        seen.add(Math.sign(Math.round(swayed - x)));
      }
      expect(seen).toEqual(new Set([-1, 0, 1]));
    }
    expect([fr.idea, en.idea]).toEqual(['Indice', 'Hint']);
    for (const idea of [fr.idea, en.idea]) expect(textWidth(idea, 18)).toBeLessThan(HINT.width - 18);
  });

  it('is told by one rule in each language, to a finger and to the keys', () => {
    for (const [t, says] of [[fr, /« Indice ».*dix secondes/], [en, /“Hint”.*ten seconds/]] as const) {
      const rules = t.rules.filter((rule) => says.test(String(rule)));
      expect(rules).toHaveLength(1);
      for (const side of rules[0]) expect(side).toMatch(says);
    }
  });
});

describe('mistakes', () => {
  it('shows what was really written, and the snail still waits', () => {
    const game = at('riviere');
    const { score: { value: before } } = game;
    expect(say(game, 'riviere', 'ca-deau')).toBe('Un cadeau ! Mais pour passer ?');
    expect(said(game)).toContain('cadeau');
    advance(game, 0.5);
    expect(say(game, 'riviere', 'ca-deau')).toBe(fr.again);
    advance(game, 0.5);
    expect(game.score.value).toBe(before);
    expect(say(game, 'riviere', 'ba-teau')).toBe('Un bateau ! Ça marche.');
    advance(game, 4);
    expect(game.score.value).toBe(before); // the snail goes past, without the star
    expect(game.status.value).toBe(fr.obstacles.nuit);
  });

  it('shows the star of an obstacle passed without a wrong word', () => {
    const star = (...words: string[]) => {
      const game = at('riviere');
      for (const word of words) {
        say(game, 'riviere', word);
        advance(game, 1);
      }
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      return [game.score.value, r.calls.filter(({ method, args }) => method === 'poly' && (args[0] as readonly number[]).length === 8).length];
    };
    expect([star('ba-teau'), star('ca-deau'), star('ca-deau', 'ba-teau')]).toEqual([[1, 10], [0, 0], [0, 0]]);
  });

  it('says once that one piece is not enough when it is a word: the star is still there, and the piece too', () => {
    const game = at('pluie');
    const { pieces } = trayOf('fr', 'pluie');
    expect(say(game, 'pluie', 'mai')).toBe('Il me faut deux ou trois morceaux.');
    expect(game.hint!.value).toBe('');
    touchPieces(game, 'son', pieces); // after "mai", still on the rail
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe('Une maison ! Ça marche.');
    expect(game.score.value).toBe(1);
    const twice = at('pluie');
    say(twice, 'pluie', 'son');
    tap(twice, ...middle(BUTTONS.go));
    expect(twice.status.value).toBe(fr.real);
    advance(twice, 1);
    say(twice, 'pluie', 'mai-son');
    expect(twice.score.value).toBe(0);
  });

  it('says that "ca" alone is nothing', () => {
    expect(say(at('riviere'), 'riviere', 'ca')).toBe(fr.nothing);
    expect(say(at('route'), 'route', 'ca')).toBe(fr.nothing);
  });

  it('adds the accent that was missing, then says what is written', () => {
    const game = at('riviere');
    expect(say(game, 'riviere', 'cha-teau')).toBe('Château : il lui fallait son accent.');
    expect(said(game)).toContain('chateau');
    advance(game, 1);
    expect(said(game)).toContain('château');
    advance(game, 1.6);
    expect(game.status.value).toBe('Un château ! Mais pour passer ?');
  });

  it('reads again what is not a word, points to the right for a word read backwards, and writes a real word on a cloud', () => {
    const game = at('riviere');
    expect(say(game, 'riviere', 'ba-peau')).toBe(fr.nothing);
    expect(game.hint!.value).toBe(fr.hint);
    advance(game, 0.2);
    const lit = () => {
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      return r.calls.length;
    };
    expect(lit()).toBeGreaterThan(0);
    advance(game, 1.5);
    expect(say(game, 'riviere', 'teau-ba')).toBe(fr.backwards);
    advance(game, 2);
    expect(say(game, 'riviere', 'peau')).toBe(fr.alone);
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe(fr.real);
    expect(said(game).filter((text) => text === 'peau')).toHaveLength(2);
  });

  it('says that a rare word is rare', () => {
    const game = at('riviere');
    expect(say(game, 'riviere', 'ca-cha')).toBe(fr.rare);
    expect(said(game).filter((text) => text === 'cacha')).toHaveLength(1);
  });

  it('lets fall the accent that was missing, and no other', () => {
    const falling = (obstacle: 'mur' | 'riviere', word: string) => {
      const game = at(obstacle);
      say(game, obstacle, word);
      advance(game, 0.2);
      return said(game).filter((text) => /^[^a-zé]$/.test(text));
    };
    expect(falling('riviere', 'cha-teau')).toEqual(['^']);
    expect(falling('mur', 'de-cor')).toEqual(['´']);
  });

  it('puts a piece back from the rail or from its nest, says why a fourth one stays, and clears', () => {
    const game = at('riviere');
    const pieces = trayOf('fr', 'riviere').pieces;
    touchPieces(game, 'ba-teau-ra-deau', pieces);
    expect(game.status.value).toBe(fr.full);
    tap(game, ...middle(boxRects(3)[2]));
    touchPieces(game, 'teau', pieces); // its empty nest gives it back
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe(fr.nothing); // "ba" alone
    advance(game, 1);
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe(fr.empty);
    touchPieces(game, 'ba', pieces);
    tap(game, ...middle(BUTTONS.clear));
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe(fr.empty);
    press(game, 'secondary');
    expect(game.status.value).toBe(fr.empty);
  });

  it('puts the first piece in place after enough wrong words', () => {
    const game = at('riviere');
    for (let i = 0; i < 3; i++) {
      say(game, 'riviere', 'ba-peau');
      advance(game, 2);
    }
    touchPieces(game, 'teau', trayOf('fr', 'riviere').pieces);
    tap(game, ...middle(BUTTONS.go));
    expect(game.status.value).toBe('Un bateau ! Ça marche.');
  });
});

it('says what the arrows of the keyboard point at, without what it could make, and nothing of it to a finger', () => {
  const game = at('riviere'); // ba teau ra deau, then ca not cha peau
  const after = (action: Parameters<typeof press>[1]) => (press(game, action), game.status.value);
  expect((['right', 'right', 'left', 'left', 'down', 'down', 'left', 'down', 'up'] as const).map(after)).toEqual([
    'Morceau « ba ».', 'Morceau « teau ».', 'Morceau « ba ».', 'Morceau « deau ».', 'Morceau « peau ».', 'Bouton Hop !', 'Bouton Effacer.', 'Bouton Effacer.', 'Morceau « ca ».',
  ]);
  after('up');
  expect(after('primary')).toBe(asks('riviere'));
  after('right');
  expect(after('left')).toBe('Morceau « ba », déjà dans le mot.');
  for (const first of ['left', 'right', 'up', 'down'] as const) {
    const fresh = at('riviere');
    press(fresh, first);
    expect(fresh.status.value).toBe('Morceau « ba ».');
  }
  const touched = at('riviere');
  touchPieces(touched, 'teau', trayOf('fr', 'riviere').pieces);
  expect(touched.status.value).toBe(asks('riviere'));
});

it('plays the tutorial of each language on pieces of that language', () => {
  for (const t of [fr, en]) {
    const steps = tutorialOf(t);
    expect(checkTutorial({ ...module, meta: { ...meta, tutorial: steps } })).toEqual([]);
    // The piece named by the sentence is the one that is pointed at.
    for (const [i, { text, start: { options, prepared } = {}, target }] of steps.entries()) {
      const [obstacle, list] = prepared!.split('|');
      const pieces = list.split(',');
      expect(options).toEqual({ langue: t.lang });
      expect([...pieces].sort()).toEqual([...trayOf(t.lang, obstacle as 'mur').pieces].sort());
      if (i === 0) {
        expect(target).toEqual(HINT);
        continue;
      }
      if (i === 5) {
        expect(target).toEqual(thoughtRect(null));
        continue;
      }
      const named = /(?:touche|tap) [«“] ?([^ »”]+)/.exec(text)![1];
      if (i !== 3) expect(target).toEqual(trayRect(pieces.indexOf(named), pieces.length));
    }
  }
});

it('completes the tutorial by touch and by keyboard', () => {
  expect(checkTutorial(module)).toEqual([]);
  const done: string[] = [];
  const step = (index: number) => {
    const { options, prepared } = meta.tutorial![index].start!;
    return module.create({ ...createTestContext({ meta, options }), prepared, did: (action) => done.push(action) });
  };
  const hint = step(0);
  for (const key of ['down', 'up', 'primary'] as const) press(hint, key);
  const first = step(1);
  for (const key of ['down', 'right', 'primary'] as const) press(first, key);
  const second = step(2);
  for (const key of ['down', 'down', 'primary'] as const) press(second, key);
  const third = step(3);
  for (const key of ['down', 'down', 'down', 'right', 'primary'] as const) press(third, key);
  const fourth = step(4);
  for (const key of ['down', 'down', 'right', 'right', 'primary'] as const) press(fourth, key);
  const fifth = step(5);
  for (const key of ['down', 'up', 'primary'] as const) press(fifth, key);
  expect(done).toEqual(['hint', 'start', 'word', 'hop', 'word', 'think']);
  // Another piece is no beginning of a word that helps, and "bapeau" is no word: the step waits, however long.
  const patient = step(0);
  advance(patient, 40);
  expect(patient.status.value).toBe(fr.obstacles.riviere);
  const wrong = step(1);
  tap(wrong, ...middle(trayRect(0, 8)));
  advance(wrong, 3);
  const other = step(2);
  tap(other, ...middle(trayRect(6, 8)));
  advance(other, 3);
  expect(done).toHaveLength(6);
});

describe('layout', () => {
  it('gives every piece and button 44 units, inside the screen, and finds it under the finger', () => {
    for (const count of [5, 7, 8, 9]) {
      for (let index = 0; index < count; index++) {
        const rect = trayRect(index, count);
        expect(Math.min(rect.width, rect.height)).toBeGreaterThanOrEqual(44);
        expect(rect.x).toBeGreaterThanOrEqual(6);
        expect(rect.x + rect.width).toBeLessThanOrEqual(VIEW.width - 5.99);
        expect(targetAt(...middle(rect), count, 0, 2, null)).toEqual({ kind: 'piece', index });
      }
    }
    for (const kind of ['clear', 'go'] as const) expect(targetAt(...middle(BUTTONS[kind]), 8, 0, 2, null)).toEqual({ kind });
    expect(targetAt(120, RAIL.y + 25, 8, 0, 2, null)).toBeNull();
    const y = RAIL.y + 25;
    expect([20, 168, 310].map((x) => targetAt(x, y, 8, 3, 3, null))).toEqual([0, 1, 2].map((index) => ({ kind: 'slot', index })));
    // One piece in two boxes: only its own answers.
    expect([120, 220].map((x) => targetAt(x, y, 8, 1, 2, null))).toEqual([{ kind: 'slot', index: 0 }, null]);
  });

  it('has boxes of 44 units inside the rail, apart from each other', () => {
    for (const count of [2, 3]) {
      const boxes = boxRects(count);
      expect(boxes).toHaveLength(count);
      boxes.forEach(({ x, y, width, height }, i) => {
        expect(Math.min(width, height)).toBeGreaterThanOrEqual(44);
        expect(x).toBeGreaterThan(i ? boxes[i - 1].x + boxes[i - 1].width : RAIL.x);
        expect([y > RAIL.y, y + height < RAIL.y + RAIL.height, x + width < RAIL.x + RAIL.width]).toEqual([true, true, true]);
      });
    }
  });

  it('holds the letters of every piece, on the tray and in a box, and the boxes on the rail', () => {
    for (const lang of LANGS) {
      for (const { pieces, extra } of TRAYS[lang]) {
        const all = [...pieces, extra];
        for (const piece of all) expect(textWidth(piece, 22), piece).toBeLessThan(trayRect(0, all.length).width - 4);
        for (const piece of all) expect(textWidth(piece, LETTERS), piece).toBeLessThan(boxRects(3)[0].width - 2 * FRAME - 4);
      }
    }
  });
});

describe('drawing', () => {
  it('puts the pieces in place at once with less movement, in both views', () => {
    for (const vue of ['2d', '3d']) {
      const game = at('riviere', 'fr', vue);
      const letters = (reducedMotion: boolean) => {
        const r = createRecordingRenderer({ ...VIEW, reducedMotion });
        game.render(r);
        const { args } = r.calls.find(({ method, args: [text] }) => method === 'text' && text === 'ba')!;
        return [args[1], args[2], args[3]];
      };
      const solid = () => {
        const r3 = createRecordingRenderer3D({ ...VIEW, reducedMotion: true }).record(game);
        return JSON.stringify(r3.shapes());
      };
      const nest = letters(true);
      touchPieces(game, 'ba', trayOf('fr', 'riviere').pieces);
      const [rail, first] = [letters(true), vue === '3d' ? solid() : ''];
      expect(rail).not.toEqual(nest);
      expect(rail[1]).toBe(RAIL.y + (vue === '2d' ? 23 : 25));
      expect(letters(false)).toEqual(nest); // it has just started
      advance(game, 1);
      expect(letters(true)).toEqual(rail);
      if (vue === '3d') expect(solid()).toBe(first);
    }
  });

  it('shows in the garden everything that was written, however much it is', () => {
    for (const lang of LANGS) {
      for (const vue of ['2d', '3d']) {
        const game = create({ niveau: 'deux', langue: lang, vue }, 5);
        let state = start(createRound(createRandom(5), 'deux', lang));
        const writes = (word: string) => {
          const pieces = piecesOf(state);
          tap(game, ...middle(BUTTONS.clear));
          for (const slot of state.picked) void slot, tap(game, ...middle(boxRects(Math.max(boxesOf(state), state.picked.length))[0]));
          state = { ...state, picked: [] };
          for (const part of partsOf(word)) {
            tap(game, ...middle(trayRect(pieces.indexOf(part), pieces.length)));
            state = pick(state, pieces.indexOf(part))!;
          }
          tap(game, ...middle(BUTTONS.go));
          state = hop(state).state;
          advance(game, 2.7);
        };
        const { trays } = state.round;
        for (const { helps, appears } of trays) for (const word of [...appears.slice(0, 2), helps[0], ...appears.slice(2), helps[1]]) writes(word);
        expect(isDone(state)).toBe(true);
        expect(state.written.length).toBeGreaterThan(18);
        advance(game, 1.6);
        expect(game.outcome.value).toBeNull();
        for (const { word } of state.written) expect(said(game)).toContain(word);
        if (vue === '2d') continue;
        const { triangles, drawCalls } = createRecordingRenderer3D(VIEW).record(game).stats();
        expect(triangles).toBeLessThan(60_000);
        expect(drawCalls).toBeLessThanOrEqual(40);
      }
    }
  });

  it.each(LEVELS)('level %s stays within 60,000 triangles and 40 draws, and changes nothing', (level) => {
    for (let seed = 1; seed <= 3; seed++) {
      const game = create({ niveau: level }, seed);
      for (const { x, y, then } of fullRound(seed, level, 'fr')) {
        tap(game, x * VIEW.width, y * VIEW.height);
        for (let i = 0; i < (then ? 6 : 1); i++) {
          advance(game, 0.6);
          const r3 = createRecordingRenderer3D(VIEW).record(game);
          const first = JSON.stringify(r3.shapes());
          expect(JSON.stringify(r3.record(game).shapes())).toBe(first);
          expect(r3.stats().triangles).toBeLessThan(60_000);
          expect(r3.stats().drawCalls).toBeLessThanOrEqual(40);
        }
      }
    }
  });

  it('writes nothing smaller than 12 units, in both views', () => {
    for (const vue of ['2d', '3d']) {
      const game = at('mur', 'fr', vue);
      say(game, 'mur', 'sa-la-de');
      const r = createRecordingRenderer(VIEW);
      game.render(r);
      for (const call of r.calls) if (call.method === 'text') expect(call.args[3]).toBeGreaterThanOrEqual(12);
    }
  });
});

it('keeps every status within 38 characters, and the helps within 60, in both languages', () => {
  for (const t of [fr, en]) {
    const statuses = [
      ...Object.values(t.obstacles), t.real, t.rare, t.nothing, t.backwards, t.again, t.accent('château'), t.empty, t.alone, t.full, t.second, t.arrived,
      ...LANGS.flatMap((lang) => TRAYS[lang].flatMap(({ pieces, extra }) => [...pieces, extra].map((piece) => t.atPiece(piece, true)))), t.atButton(t.clear), t.atButton(t.go), t.atButton(t.idea), t.atThought, t.only, t.boxes(2), t.boxes(3),
      ...LANGS.flatMap((lang) => THINGS[lang].map((thing) => t.helps(thing, lang))), ...LANGS.flatMap((lang) => THINGS[lang].map((thing) => t.thinks('', thing, lang).trim())),
      ...LANGS.flatMap((lang) => THINGS[lang].filter(({ word }) => TRAYS[lang].some(({ appears }) => appears.some((one) => write(lang, trayOf(lang, 'riviere'), partsOf(one)).word === word))).map((thing) => t.appears(thing, lang))),
    ];
    for (const status of statuses) expect(status.length, status).toBeLessThanOrEqual(38);
    for (const help of [t.hint, ...sentencesOf(t.tutorial).map(({ text }) => text)]) expect(help.length, help).toBeLessThanOrEqual(60);
    expect(Object.keys(t)).toEqual(Object.keys(fr));
    // The sentences with a word: src/shell/helpWords.test.ts sees the rest, as for every game.
    if (t === fr) expect(frenchFaults([statuses, t.won(['bateau', 'vélo'], 1, 6), t.won(['bateau', 'vélo'], 0, 6)])).toEqual([]);
  }
  expect(fr.won(['bateau', 'cadeau', 'échelle', 'lampe', 'étoile', 'vélo'], 5, 6)).toBe('L’escargot est arrivé ! 5 étoiles sur 6. Tu as écrit 6 mots : bateau, cadeau, échelle, lampe, étoile, vélo.');
  expect(fr.won(['bateau', 'vélo'], 0, 6)).toBe('L’escargot est arrivé ! Tu as écrit 2 mots : bateau, vélo.');
  expect(en.helps(THINGS.fr[0], 'fr')).toBe('“Bateau”! It works.');
});

/**
 * A child, 0.4 s from thought to finger: often writes the word at once; otherwise finds its first piece and guesses the next one, or
 * turns it round. The word over the snail helps, and so does a first piece in its place.
 */
function child(seed: number, level: Level, lang: Lang, knows: number) {
  const game = create({ niveau: level, langue: lang }, seed);
  const random = createRandom(seed + 1000);
  let state: State = start(createRound(createRandom(seed), level, lang));
  let time = 0;
  while (!isDone(state)) {
    if (time > 900) break;
    time += seconds(game, 2); // looks, and reads the pieces
    const pieces = piecesOf(state);
    const goal = partsOf(wanted(state)).map((part) => pieces.indexOf(part));
    const chance = knows + (thoughtOf(state).written && level !== 'images' ? 0.15 : 0) + (state.picked.length > 0 ? 0.15 : 0);
    let word = goal;
    if (random() >= chance) word = random() < 0.2 ? [...goal].reverse() : [goal[0], Math.floor(random() * pieces.length)];
    word = [...new Set(word)];
    if (state.picked.length > 0 && word[0] !== state.picked[0]) word = goal;
    for (const index of word) {
      if (state.picked.includes(index)) continue;
      tap(game, ...middle(trayRect(index, pieces.length)));
      state = pick(state, index)!;
      time += seconds(game, 0.7);
    }
    tap(game, ...middle(BUTTONS.go));
    const { state: after, answer } = hop(state);
    state = after;
    time += seconds(game, answer.kind === 'helps' ? 3.2 : 1.6);
  }
  time += seconds(game, 2);
  expect(game.score.value).toBe(state.stars);
  return { time, state, done: game.outcome.value !== null, won: game.outcome.value?.result === 'won' };
}

it('is finished by every child, sooner or later', () => {
  const knows = { images: 0.7, libre: 0.6, deux: 0.6 };
  for (const lang of LANGS) {
    for (const level of LEVELS) {
      const rounds = Array.from({ length: 50 }, (_, seed) => child(seed, level, lang, knows[level]));
      const mean = (get: (round: (typeof rounds)[number]) => number) => rounds.reduce((sum, one) => sum + get(one), 0) / rounds.length;
      const share = mean(({ done }) => (done ? 1 : 0));
      console.log(
        `ecris-et-hop ${lang} ${level}: finished ${Math.round(share * 100)} %, ${mean(({ time }) => time).toFixed(0)} s, first try ${Math.round((100 * mean(({ state }) => state.firstTry)) / mean(({ state }) => state.served))} %, ${mean(({ state }) => state.tries).toFixed(1)} words for ${wordsOf(rounds[0].state.round)}, won ${Math.round(100 * mean(({ won }) => (won ? 1 : 0)))} %`,
      );
      expect(share).toBe(1);
      // A minute and a half to two minutes.
      expect(mean(({ time }) => time)).toBeGreaterThan(85);
      expect(mean(({ time }) => time)).toBeLessThan(125);
    }
  }
  expect(joined(['ba', 'teau'])).toBe('bateau');
});

/** Plays in the real game, word after word, until the garden: `words` gives the pieces to touch, by their index, once those in place are taken back. */
function robot(seed: number, level: Level, lang: Lang, words: (state: State, random: () => number) => readonly number[]) {
  const game = create({ niveau: level, langue: lang, vue: '2d' }, seed);
  const random = createRandom(seed + 1000);
  let state: State = start(createRound(createRandom(seed), level, lang));
  for (let tries = 0; !isDone(state) && tries < 2000; tries++) {
    for (const index of words(state, random)) {
      if (state.picked.includes(index)) continue;
      tap(game, ...middle(trayRect(index, piecesOf(state).length)));
      state = pick(state, index) ?? state;
    }
    tap(game, ...middle(BUTTONS.go));
    const { state: after, answer } = hop(state);
    state = after;
    // A word that helps is looked at until the end of the way past. Any other one is read again only until the next touch, which counts.
    advance(game, answer.kind === 'helps' ? 3 : 0.1);
  }
  advance(game, 3);
  expect(game.score.value).toBe(state.stars);
  return { result: game.outcome.value?.result, won: isWon(state) };
}

/** Two pieces by chance, then "Hop !"; three now and then once two were not enough, as some words need three. */
const chance = (state: State, random: () => number) => {
  const { length } = piecesOf(state);
  const size = state.misses > 0 && random() < 0.5 ? 3 : 2;
  const word = new Set(state.picked);
  while (word.size < size) word.add(Math.floor(random() * length));
  return [...word];
};
/** Knows the answer, and is wrong one time in five. */
const pupil = (state: State, random: () => number) => {
  const pieces = piecesOf(state);
  const goal = partsOf(wanted(state)).map((part) => pieces.indexOf(part));
  if (state.picked.length > 0 || random() >= 0.2) return goal;
  const useful = (word: readonly number[]) => write(state.round.lang, state.round.trays[state.at], word.map((i) => pieces[i])).kind === 'helps';
  const others = pieces.map((_, i) => [goal[0], i]).filter((word) => word[1] !== goal[0] && !useful(word));
  return others[Math.floor(random() * others.length)];
};

describe.each(LANGS)('robots in %s', (lang) => {
  const share = (level: Level, words: typeof chance, rounds: number) => {
    const all = Array.from({ length: rounds }, (_, seed) => robot(seed, level, lang, words));
    // Everybody comes to the garden, and only the stars tell who has won.
    for (const { result, won } of all) expect(result).toBe(won ? 'won' : 'finished');
    return all.filter(({ won }) => won).length / rounds;
  };
  it.each(LEVELS)('chance does not win level %s', (level) => {
    const lucky = share(level, chance, 100);
    console.log(`ecris-et-hop ${lang} ${level}: chance wins ${(lucky * 100).toFixed(1)} % of 100 rounds, all finished`);
    expect(lucky).toBeLessThan(0.1);
  }, 30_000);
  it.each(LEVELS)('a child of six who is wrong one time in five wins level %s', (level) => {
    const able = share(level, pupil, 100);
    console.log(`ecris-et-hop ${lang} ${level}: a child wrong one time in five wins ${(able * 100).toFixed(0)} % of 100 rounds, all finished`);
    expect(able).toBeGreaterThan(0.9);
  }, 30_000);
});
