/** What every patience must pass: the quality floor of docs/GAME_FACTORY.md that a machine can measure. A game calls it in its own test. */
import { effect } from '@preact/signals';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, darkTestTheme, press, tap, testTheme } from '../../core/testing';
import { contrast, mix } from '../../gl/color';
import { woodsOf } from '../../gl/wood';
import { shade } from '../../gl3d/moods';
import { createRecordingRenderer3D, RecordingRenderer3D } from '../../gl3d/testing';
import { PACK } from '../cards';
import { paperOf } from '../face';
import { INKS, PAPER, SHADED } from '../face3d';
import { SALON } from '../salon';
import type { Skin } from '../view3d';
import { lessonHeight, placeWide } from '../../shell/placeBoard';
import { createPatience, packOf, type Patience, patienceGame, type PatienceInstance, seedsOf } from '../game';
import { type Move, play, type State, targetsOf } from '../rules';
import { createSearch } from '../search';
import { AIM, BOTTOM, BUTTON, type ButtonId, CARD, cardY, planOf, type Spot, spotAt, VIEW, WIDE } from '../table';
import { texts } from '../texts';
import { RING } from '../view';
import { luck, measure } from './measure';

const LEVELS = [0, 1, 2];
const press2D = (game: PatienceInstance, id: ButtonId) => {
  const { x, y } = planOf([], { ...VIEW, wide: false }).buttons[id];
  tap(game, x + BUTTON.width / 2, y + BUTTON.height / 2);
};

/** Where a card, or an empty place, is seen in 3D: its middle, or that of the edge that the next card leaves. */
export function seenAt({ solid, state }: PatienceInstance, { pile, index }: Spot): { x: number; y: number } {
  const { x, y, width, height } = solid.frame(pile, index);
  return { x: x + width / 2, y: index < state.piles[pile].length - 1 ? y + RING + (height - 2 * RING) * 0.08 : y + height / 2 };
}

/** `skin`: its look for grown-ups, that passes the same tests as its first one. */
export function checkPatience(patience: Patience, floor: { shortest: number; longest: number; choices?: number }, skin?: Skin): void {
  const { rules, places, deals } = patience;
  const module = patienceGame(patience);
  const seeds = deals.map(seedsOf);
  const starts = seeds.map((list, level) => list.map((seed) => rules.deal(packOf(seed), level)));

  const views = ['2d', '3d', ...(skin ? ['lampe'] : [])];
  /** `vue`: `lampe` for the 3D of that look. */
  const contextOf = (options: Record<string, string>, seed: number) =>
    ({ ...createTestContext({ seed, meta: module.meta, options: options.vue === 'lampe' ? { ...options, vue: '3d', decor: 'lampe' } : options }), skin: options.vue === 'lampe' ? skin : undefined });
  const create = (options: Record<string, string> = {}, seed = 1, prepared?: string) => createPatience(patience, { ...contextOf(options, seed), prepared });
  const started = (options?: Record<string, string>, seed?: number) => {
    const game = create(options, seed);
    advance(game, 2.5);
    return game;
  };
  /** Where a finger takes the cards of a pile, `count` from its end, and where it takes them to. */
  const point = (game: PatienceInstance, pile: number, count: number) => {
    const { length } = game.state.piles[pile];
    const index = length === 0 ? -1 : length - count;
    if (game.view!.shown.peek() !== '2d') return seenAt(game, { pile, index });
    const place = places[pile];
    return { x: place.x + 20, y: cardY(place, game.state.piles[pile], index) + (count > 1 ? 4 : 30) };
  };
  const drag = (game: PatienceInstance, from: { x: number; y: number }, to: { x: number; y: number }) => {
    game.input({ type: 'pointer', phase: 'down', ...from });
    for (const t of [0.3, 0.7, 1]) game.input({ type: 'pointer', phase: 'move', x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
    game.input({ type: 'pointer', phase: 'up', ...to });
  };
  const byTouch = (game: PatienceInstance, move: Move) => {
    if (move === 'stock') {
      const at = point(game, patience.look.stock!, 1);
      tap(game, at.x, at.y);
      return;
    }
    const from = point(game, move.from, move.count);
    if (patience.pairs) {
      tap(game, from.x, from.y);
      const to = point(game, move.to, 1);
      if (!places[move.to].exit) tap(game, to.x, to.y);
    } else drag(game, from, point(game, move.to, 1));
  };

  describe('the deals', () => {
    it.each(LEVELS)('of level %i can all be won, within the time of a hint', (level) => {
      expect(seeds[level].length).toBeGreaterThanOrEqual(12);
      expect(new Set(seeds[level]).size).toBe(seeds[level].length);
      const lengths: number[] = [];
      const choices: number[] = [];
      for (const start of starts[level]) {
        const found = measure(rules, start, 2500);
        expect(found).not.toBeNull();
        lengths.push(found!.moves);
        choices.push(found!.choices);
        // The way is legal, move after move.
        expect(rules.isWon(found!.answer.reduce<State>((state, move) => play(rules, state, move)!, start))).toBe(true);
      }
      const mean = (list: number[]) => list.reduce((sum, value) => sum + value, 0) / list.length;
      expect(mean(lengths)).toBeGreaterThan(floor.shortest);
      expect(mean(lengths)).toBeLessThan(floor.longest);
      expect(mean(choices)).toBeGreaterThanOrEqual(floor.choices ?? 2);
    });

    it('resist somebody who plays without a thought', () => {
      for (const list of starts) expect(list.slice(0, 12).reduce((sum, start) => sum + luck(rules, start, 10), 0) / 12).toBeLessThanOrEqual(1 / 3);
    });
  });

  describe('the table', () => {
    it('holds every place, and the longest column', () => {
      for (const place of places) {
        expect(place.x).toBeGreaterThanOrEqual(0);
        expect(place.x + CARD.width).toBeLessThanOrEqual(VIEW.width);
        expect(place.y).toBeGreaterThanOrEqual(0);
        expect(cardY(place, PACK.slice(0, 19), 18) + CARD.height).toBeLessThanOrEqual(BOTTOM + 0.01);
      }
    });

    it('gives each card that can be taken a target of 44 CSS px', () => {
      const state = starts[0][0];
      places.forEach((place, pile) => {
        if (!rules.takes(state, pile, 1) || state.piles[pile].length === 0) return;
        const y = cardY(place, state.piles[pile], state.piles[pile].length - 1);
        for (const [dx, dy] of [[2, 24], [46, 24], [24, 20], [24, 64]]) expect(spotAt(places, state, place.x + dx, y + dy)).toEqual({ pile, index: state.piles[pile].length - 1 });
      });
      expect(AIM * 2 * (336 / 360)).toBeGreaterThanOrEqual(44);
    });
  });

  describe('a screen held flat', () => {
    const measured = createRecordingRenderer();
    it.each([[568, 320], [640, 360], [667, 375], [740, 360], [844, 390], [1024, 768], [1280, 800]])('of %i x %i has buttons of 44 px, words of 12 px, and nothing under the page', (across, tall) => {
      for (const lesson of [false, true]) {
        // The buttons of a view that turns: src/shell/ViewControls.tsx.
        const column = { width: 100, height: tall < 400 ? 228 : 140 };
        const { shape, scale } = placeWide({ width: across - 24, height: tall - 24 - (lesson ? 128 : 0) }, lesson ? lessonHeight(module.meta.wide!, tall - 152) : WIDE.height, column, !lesson);
        const game = started({ vue: '2d' });
        game.fit!(shape);
        const r = Object.assign(createRecordingRenderer(shape), { pixels: scale });
        game.render(r);
        const { buttons, places: seen, stretch, middle } = planOf(places, shape, scale);
        for (const [id, box] of Object.entries(buttons)) {
          expect(Math.min(box.width, box.height) * scale, id).toBeGreaterThanOrEqual(43.99);
          expect(box.y).toBeGreaterThanOrEqual(shape.over.left);
          expect(box.y + box.height).toBeLessThanOrEqual(shape.height);
          if (box.x + box.width > shape.width - column.width / scale) expect(box.y * scale).toBeGreaterThanOrEqual(shape.over.right * scale - 8.01);
          // The table is between them.
          expect(box.x + box.width <= middle - 178 * stretch || box.x >= middle + 178 * stretch).toBe(true);
        }
        expect(buttons.undo.x === buttons.hint.x ? buttons.hint.y + buttons.hint.height < buttons.undo.y : buttons.undo.x + buttons.undo.width < buttons.hint.x).toBe(true);
        expect(seen.every(({ x }) => x >= 0 && x + CARD.width <= shape.width)).toBe(true);
        const words = r.calls.filter(({ method }) => method === 'text');
        expect(words.length).toBeGreaterThan(3);
        for (const { args } of words) expect((args[3] as number) * scale, String(args[0])).toBeGreaterThanOrEqual(11.99);
        for (const word of Object.values(texts.buttons)) expect(measured.measureText(word, 12 / scale, { weight: 'bold' })).toBeLessThan(buttons.hint.width);
        // The drawing and the finger agree.
        tap(game, buttons.hint.x + buttons.hint.width / 2, buttons.hint.y + 2);
        advance(game, 3);
        expect(game.status.value).not.toBe(patience.words.start);
      }
    });
  });

  it.each([[568, 320], [640, 360], [667, 375], [740, 360], [844, 390], [1024, 768], [1280, 800]])('keeps every card of a screen of %i x %i out of the message, and out of the button of the view', (across, tall) => {
    const column = { width: 100, height: tall < 400 ? 228 : 140 };
    const { shape, scale, message } = placeWide({ width: across - 24, height: tall - 24 }, WIDE.height, column, true, module.meta.wide!.paper);
    const corner = { x: shape.width - column.width / scale, y: shape.over.right - 60 / scale };
    for (const vue of views) {
      const game = create({ vue });
      game.fit!(shape);
      game.render(Object.assign(createRecordingRenderer(shape), { pixels: scale }));
      advance(game, 3);
      const plan = planOf(places, shape, scale);
      game.state.piles.forEach((pile, i) => {
        if (pile.length === 0 && places[i].bare) return;
        const flat = plan.places[i];
        const box = vue !== '2d' ? game.solid.frame(i) : { x: flat.x - RING, y: cardY(flat, pile, pile.length - 1) - RING, width: CARD.width + 2 * RING, height: CARD.height + 2 * RING };
        const [head, foot] = [flat.column && vue === '2d' ? flat.y : box.y + RING, box.y + box.height - RING];
        // The name of the game, then the message of three lines.
        for (const [from, to, width] of [[56, 108, 166], [message.top, message.top + 58, message.width!]]) {
          if (foot * scale > from && head * scale < to) expect((box.x + RING) * scale, `${vue} ${i}`).toBeGreaterThanOrEqual(width - 1);
        }
        if (box.x + box.width - RING > corner.x) expect(foot, `${vue} ${i}`).toBeLessThanOrEqual(corner.y);
      });
    }
  });

  it.each([[320, 568], [340, 600], [360, 640], [390, 844], [412, 915], [568, 320], [640, 360], [740, 360], [844, 390]])('gives each card a width of 44 px on a screen of %i x %i, in 2D and in 3D, and keeps all of them on it', (across, tall) => {
    const wide = across > tall;
    const flat = placeWide({ width: across - 24, height: tall - 24 }, module.meta.wide!.height, { width: 100, height: 228 });
    const shape = wide ? flat.shape : { ...VIEW, wide, over: { left: 0, right: 0 } };
    const pixels = wide ? flat.scale : (across - 24) / VIEW.width;
    const plan = planOf(places, shape, pixels);
    for (const vue of views) {
      const game = create({ vue });
      if (wide) game.fit!(shape);
      game.render(Object.assign(createRecordingRenderer(shape), { pixels }));
      advance(game, 3);
      const x = (pile: number) => (vue === '2d' ? plan.places[pile].x + CARD.width / 2 : seenAt(game, { pile, index: game.state.piles[pile].length ? 0 : -1 }).x);
      // The cards of a family are not taken: all of them receive a card together.
      const taken = places.flatMap((place, pile) => (place.home || place.exit ? [] : [pile]));
      for (const a of taken) {
        const half = vue === '2d' ? CARD.width / 2 : game.solid.frame(a).width / 2 - RING;
        expect((Math.abs(x(a) - shape.width / 2) + half) * pixels).toBeLessThanOrEqual(across / 2);
        for (const b of taken) if (places[a].y === places[b].y && places[b].x > places[a].x) expect((x(b) - x(a)) * pixels, `${vue} ${a} ${b}`).toBeGreaterThanOrEqual(43.99);
      }
    }
  });

  it('keeps its buttons at 44 px on the smallest phone, inside the box', () => {
    for (const { y, height } of Object.values(planOf(places, { ...VIEW, wide: false }, 296 / 360).buttons)) {
      expect((height * 296) / 360).toBeGreaterThanOrEqual(43.99);
      expect(y).toBeGreaterThanOrEqual(BOTTOM);
      expect(y + height).toBeLessThanOrEqual(VIEW.height);
    }
  });

  describe('a round', () => {
    it.each(views)('is won by touch in %s, by the way that was found', (vue) => {
      const game = started({ vue }, 3);
      const search = createSearch(rules, game.state);
      search.step(Infinity);
      for (const move of search.answer!) {
        const wanted = play(rules, game.state, move)!;
        byTouch(game, move);
        expect(rules.key(game.state), JSON.stringify(move)).toBe(rules.key(wanted));
        advance(game, 0.8);
      }
      expect(game.status.value).toBe((vue === 'lampe' && patience.words.real?.won) || patience.words.won);
      advance(game, 5);
      expect(game.outcome.value?.result).toBe('won');
    });

    it('goes on with the hints and the keyboard alone, then back to its start with undo', () => {
      const game = started({ vue: '2d', niveau: '1' }, 2);
      const first = game.state;
      for (let turn = 0; turn < 15; turn++) {
        const before = game.state;
        press2D(game, 'hint');
        advance(game, 3);
        // The cursor is on the card of the hint, then on its place: one key takes it, another one lets it go.
        press(game, 'primary');
        if (game.state === before) press(game, 'primary');
        expect(game.state).not.toBe(before);
        advance(game, 0.3);
        // The card that was under the cursor has left: the arrows and the keys go on from another one.
        for (const key of ['left', 'up', 'right', 'down'] as const) press(game, key);
        expect(game.status.value).not.toBe('');
      }
      for (let i = 0; i < 15; i++) press2D(game, 'undo');
      expect(game.state).toBe(first);
    });

    it('is kept after each move, and goes on where it was, with all that can be taken back', () => {
      const game = started({ vue: '2d' }, 5);
      expect(game.saves!.value).toBe('');
      const start = game.state;
      const search = createSearch(rules, start);
      search.step(Infinity);
      const some = search.answer!.slice(0, 6);
      for (const move of some) {
        byTouch(game, move);
        advance(game, 0.8);
      }
      const kept = game.saves!.value;
      expect(kept.length).toBeLessThan(1000);
      const again = create({ vue: '2d' }, 9, kept);
      expect(again.state).toEqual(game.state);
      // Nothing was wrong: nothing is said of it.
      expect(again.status.value).toBe(patience.words.start);
      for (const _ of some) press2D(again, 'undo');
      expect(again.state).toEqual(start);
    });

    it('says once that a kept round was damaged, and goes on from what can be read', () => {
      const game = started({ vue: '2d' }, 5);
      const search = createSearch(rules, game.state);
      search.step(Infinity);
      const states = [game.state];
      for (const move of search.answer!.slice(0, 6)) {
        byTouch(game, move);
        advance(game, 0.8);
        states.push(game.state);
      }
      const kept = game.saves!.value;
      const deal = kept.indexOf('|');
      /** All that is said, from the opening to the first gesture and after it. */
      const open = (text: string) => {
        const round = create({ vue: '2d' }, 9, text);
        const said: string[] = [];
        const stop = effect(() => { said.push(round.status.value); });
        const { state, saves } = round;
        const next = saves!.value;
        advance(round, 5);
        expect(said).toHaveLength(1);
        press(round, 'up');
        expect(said.at(-1)).not.toBe(said[0]);
        stop();
        return { state, said: said[0], next };
      };
      // Nothing can be read: a new deal.
      for (const text of ['x', '|', '{}', kept.slice(0, deal - 3), kept.slice(5), kept.replace('/', ''), `9${kept}`]) {
        const { state, said, next } = open(text);
        expect(said, text).toBe(texts.damaged);
        expect(state.piles.flat()).toHaveLength(52);
        expect(open(next)).toMatchObject({ state, said: patience.words.start });
      }
      // Cut anywhere in the moves: a position of the same round, one or more moves before.
      for (let end = deal; end < kept.length; end++) {
        const { state, said, next } = open(kept.slice(0, end));
        expect(said).toBe(texts.earlier);
        expect(states).toContainEqual(state);
        expect(open(next)).toMatchObject({ state, said: patience.words.start });
      }
      // A move in the middle that is no move.
      const broken = open(kept.replace(/(\|(?: \S+){2} )\S+/, '$199.1.2'));
      expect(broken.said).toBe(texts.earlier);
      expect(broken.state).toEqual(states[2]);
    });

    it('says so when no way is left, and can be stopped', () => {
      const lost = starts[2].map((start) => {
        let state = start;
        for (let i = 0; i < 300; i++) {
          const next = state.piles.flatMap((_, from) => targetsOf(rules, state, from, 1).filter((to) => !rules.idle?.(state, { from, count: 1, to })).map((to) => ({ from, count: 1, to }))).at(-1);
          const after = next ? play(rules, state, next) : rules.stock?.(state) ?? null;
          if (!after) return state;
          state = after;
        }
        return null;
      }).find(Boolean);
      expect(lost).toBeTruthy();
      const search = createSearch(rules, lost!);
      search.step(Infinity);
      expect(search.answer).toBeNull();
    });
  });

  it('draws both views within their limits, by day and in the evening', () => {
    for (const vue of views) {
      const game = started({ vue });
      const flat = createRecordingRenderer(VIEW);
      game.render(flat);
      expect(flat.calls.length).toBeGreaterThan(5);
      if (vue !== '2d') {
        const solid = createRecordingRenderer3D(VIEW);
        game.render3d!(solid);
        const { drawCalls, triangles } = solid.stats();
        expect(drawCalls).toBeLessThanOrEqual(40);
        expect(triangles).toBeLessThanOrEqual(60_000);
      }
    }
  });

  it.each(views.slice(1))('stays under 85,000 triangles all along the deal in %s', (vue) => {
    const game = create({ vue });
    for (let i = 0; i < 60; i++) {
      expect(new RecordingRenderer3D(VIEW).record(game).stats().triangles, `${i}`).toBeLessThanOrEqual(85_000);
      advance(game, 0.05);
    }
  });

  it.each([['by day', testTheme], ['in the evening', darkTestTheme]])('keeps its cards readable in the light %s, and apart from the cloth', (_, theme) => {
    const { mood } = new RecordingRenderer3D({ ...VIEW, theme }).record(started()).look!;
    for (const lit of [1, 0]) {
      const seen = (color: typeof PAPER, material: 'matte' | 'felt' = 'matte') => shade(mood!, [0, 1, 0], color, { lit, air: lit ? 1 : 0.8, material });
      for (const ink of [INKS.black, INKS.red]) {
        expect(contrast(seen(ink), seen(PAPER))).toBeGreaterThan(4.5);
        expect(contrast(seen(ink), seen(SHADED))).toBeGreaterThan(3.5);
      }
      // Which cards are free is seen in every light, and at every level of quality.
      expect(contrast(seen(PAPER), seen(SHADED))).toBeGreaterThan(1.3);
      expect(contrast(seen(PAPER), seen(patience.look.cloth, 'felt'))).toBeGreaterThan(3);
    }
  });

  it.runIf(skin).each([['by day', testTheme], ['in the evening', darkTestTheme]])('keeps its linen cards readable under the lamp %s', (_, theme) => {
    const { mood, set } = new RecordingRenderer3D({ ...VIEW, theme }).record(started({ vue: 'lampe' })).look!;
    expect(set).toBe(`${patience.id}-lampe`);
    const seen = (color: typeof PAPER, material: 'matte' | 'satin' | 'felt' = 'matte') => shade(mood!, [0, 1, 0], color, { lit: 1, air: 1, material });
    for (const ink of [SALON.ink.black, SALON.ink.red3d]) {
      expect(contrast(seen(ink), seen(SALON.card.paper, 'satin'))).toBeGreaterThan(4.5);
      expect(contrast(seen(ink), seen(SALON.card.shaded))).toBeGreaterThan(3.5);
    }
    expect(contrast(seen(SALON.card.paper, 'satin'), seen(SALON.card.shaded))).toBeGreaterThan(1.3);
    expect(contrast(seen(SALON.card.shaded), seen(SALON.table.felt, 'felt'))).toBeGreaterThan(3);
    // An empty place.
    expect(contrast(seen(skin!.flat.line, 'felt'), seen(SALON.table.felt, 'felt'))).toBeGreaterThanOrEqual(3);
  });

  describe.runIf(skin)('in 2D under the lamp', () => {
    afterEach(() => { vi.restoreAllMocks(); });
    it.each([['by day', testTheme], ['in the evening', darkTestTheme]])('is the baize alone, and shows each empty place, %s', (_, theme) => {
      const first = vi.spyOn(patience.look, 'ground2d');
      const game = started({ vue: 'lampe' });
      game.view!.show('2d');
      const r = Object.defineProperty(createRecordingRenderer({ ...VIEW }), 'theme', { value: theme });
      game.render(r);
      expect(first).not.toHaveBeenCalled();
      const { cloth, line, back } = skin!.flat;
      const [ground] = r.calls.filter(({ method }) => method === 'clear').map(({ args }) => args[0] as typeof PAPER);
      expect(contrast(paperOf(theme), ground)).toBeGreaterThan(3);
      // None of the colours of the first look is left.
      const used = new Set(r.calls.flatMap(({ args }) => args.filter(Array.isArray).map((color) => JSON.stringify(color))));
      const { look } = patience;
      for (const color of [mix(look.cloth, look.line, 0.75), look.line, look.back.ground, look.back.line]) {
        if (![line, back.ground, back.line].some((own) => JSON.stringify(own) === JSON.stringify(color))) expect(used).not.toContain(JSON.stringify(color));
      }
      // The edge of a place on the cloth and on its hollow, then its mark.
      const [red, green, blue, opacity] = woodsOf(theme).shades[1];
      const hollow = mix(ground, [red, green, blue, 1], opacity);
      for (const [sign, under] of [[line, ground], [line, hollow], [mix(cloth, line, 0.75), hollow]]) expect(contrast(sign, under)).toBeGreaterThanOrEqual(3);
      const empty = places.filter(({ bare }, i) => !bare && game.state.piles[i].length === 0);
      const edges = r.calls.filter(({ method, args }) => method === 'rect' && args[4] === line).map(({ args }) => [args[0], args[1]]);
      expect(edges).toEqual(empty.map(({ x, y }) => [x, y]));
    });
  });

  it('has a tutorial that can be played, whose steps point at their card in both views, and never say that all is lost', () => {
    expect(checkTutorial(module)).toEqual([]);
    for (const { start, target } of patience.tutorial) for (const vue of views) {
      const said: string[] = [];
      const game = createPatience(patience, { ...contextOf({ vue }, 1), prepared: start!.prepared, did: (action) => said.push(action) });
      advance(game, 3);
      expect(game.status.value).toBe(patience.words.start);
      const pile = places.findIndex(({ x, y }) => x === target!.x && y === target!.y);
      const box = game.target3d!(target!)!;
      const middle = point(game, pile, 1);
      expect(middle.x).toBeGreaterThan(box.x);
      expect(middle.x).toBeLessThan(box.x + box.width);
      expect(middle.y).toBeGreaterThan(box.y);
      expect(middle.y).toBeLessThan(box.y + box.height);
    }
  });
}
