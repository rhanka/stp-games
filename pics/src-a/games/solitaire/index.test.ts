import { describe, expect, it } from 'vitest';
import type { GameContext, GameInstance } from '../../core/contract';
import { advance, createEar, createRecordingRenderer, createTestContext, type DrawCall, press, tap, type TestContextInit, testTheme } from '../../core/testing';
import { contrast, mix } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { woodsOf } from '../../gl/wood';
import { inkOf, paperOf } from './cards';
import { createDeal } from './deals';
import module from './index';
import { AIM, BUTTON, buttonX, CARD, flat, TABLEAU_Y, TOP_Y } from './layout';
import { cardName, capitalise, SUIT_NAMES } from './names';
import {
  bestTarget, cardOf, cardsAt, type Column, DECK, finishMoves, hiddenCount, isWon, type Move, placedCount, play, type Source, type State, SUITS, type Target,
  targetsOf, usefulTargets,
} from './rules';
import { solve } from './solver';
import { drawScene, ICON, type Scene } from './view';
import { energyOf } from '../../shell/catalogue/organise';

const { meta } = module;
const { columnX, foundationX, landingOf, pitch: PITCH, placementsOf, positionOf, STOCK, stepsOf, upY } = flat;
const CSS_SCALE = 336 / 360;
/** These tests read the 2D drawing. view3d.test.ts plays the same rounds in both views. */
const flatContext = (init: TestContextInit) => createTestContext({ ...init, options: { vue: '2d', ...init.options } });

type Options = Record<string, string>;
function start(seed: number, options: Options = {}, sound?: GameContext['sound']): { game: GameInstance; state: State } {
  const game = module.create(flatContext({ seed, meta, options, sound }));
  const context = flatContext({ seed, meta, options });
  const state = createDeal(context.random, context.options.donne === 'gagnable' ? 'gagnable' : 'hasard', context.options.tirage === 'trois' ? 3 : 1);
  return { game, state };
}

const button = (id: 'undo' | 'middle' | 'hint') => ({ x: buttonX(id) + BUTTON.width / 2, y: BUTTON.y + BUTTON.height / 2 });
const pushButton = (game: GameInstance, id: 'undo' | 'middle' | 'hint') => tap(game, button(id).x, button(id).y);
const tapStock = (game: GameInstance) => tap(game, STOCK.x + 24, STOCK.y + 33);

/** Where a finger takes the cards of a source: the middle of their visible strip. */
function grip(state: State, from: Source): { x: number; y: number } {
  const { x, y } = positionOf(state, from);
  return { x: x + 20, y: y + 11 };
}

/** The events of src/core/input.ts for a quick drag: down, moves, up, and then the swipe. */
function drag(game: GameInstance, from: { x: number; y: number }, dx: number, dy: number): void {
  game.input({ type: 'pointer', phase: 'down', ...from });
  for (const t of [0.3, 0.7, 1]) game.input({ type: 'pointer', phase: 'move', x: from.x + dx * t, y: from.y + dy * t });
  game.input({ type: 'pointer', phase: 'up', x: from.x + dx, y: from.y + dy });
  game.input({ type: 'swipe', direction: Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up' });
}

function dragTo(game: GameInstance, state: State, from: Source, to: Target): void {
  const home = positionOf(state, from);
  const end = landingOf(state, to, cardsAt(state, from)[0]);
  drag(game, grip(state, from), end.x - home.x, end.y - home.y);
}

function draw(game: GameInstance, reducedMotion = false) {
  const r = createRecordingRenderer({ ...meta.view, reducedMotion });
  game.render(r);
  return r;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** What the game must show for a state: at rest, two games in the same state draw the same picture. */
const picture = (game: GameInstance) => JSON.stringify(draw(game, true).calls);

/** Finds the first deal and source that satisfy a condition. */
function find(condition: (state: State, from: Source, targets: Target[]) => boolean, options: Options = {}, sound?: GameContext['sound']) {
  for (let seed = 1; seed < 400; seed++) {
    const { game, state } = start(seed, options, sound);
    for (let index = 0; index < 7; index++) {
      const from: Source = { pile: 'column', index, count: 1 };
      if (condition(state, from, targetsOf(state, from))) return { game, state, from, targets: targetsOf(state, from) };
    }
  }
  throw new Error('No such deal');
}

describe('touch', () => {
  it('sends a tapped card to its best place, on release only', () => {
    const { game, state, from } = find((s, f, targets) => targets.length === 1 && targets[0].pile === 'column' && s.columns[(f as { index: number }).index].down.length > 0);
    advance(game, 2);
    const before = picture(game);
    const { x, y } = grip(state, from);
    game.input({ type: 'pointer', phase: 'down', x, y });
    expect(game.status.value).toBe('Touche une carte ou la pioche.');
    game.input({ type: 'pointer', phase: 'up', x, y });
    expect(game.status.value).toContain(' sur ');
    advance(game, 1);
    expect(picture(game)).not.toBe(before);
    pushButton(game, 'undo');
    advance(game, 1);
    expect(game.status.value).toBe('Coup annulé.');
    expect(picture(game)).toBe(before);
  });

  it('cancels a press that slides away, and ignores a hovering mouse and a lone swipe', () => {
    const { game, state, from } = find((_, __, targets) => targets.length === 1 && targets[0].pile === 'column');
    advance(game, 2);
    const before = picture(game);
    const { x, y } = grip(state, from);
    drag(game, { x, y }, 4, 260);
    advance(game, 1);
    game.input({ type: 'pointer', phase: 'move', x: 100, y: 100 });
    game.input({ type: 'swipe', direction: 'left' });
    for (const id of ['undo', 'hint'] as const) drag(game, button(id), 0, -120);
    drag(game, { x: STOCK.x + 20, y: STOCK.y + 30 }, 0, 200);
    game.input({ type: 'pointer', phase: 'down', x, y });
    game.input({ type: 'pointer', phase: 'move', x: x + 60, y });
    game.input({ type: 'pointer', phase: 'cancel', x: x + 60, y });
    advance(game, 1);
    expect(picture(game)).toBe(before);
    pushButton(game, 'undo');
    expect(game.status.value).toBe('Rien à annuler.');
  });

  it('shows every legal target while a card is dragged, and marks the one that would take it', () => {
    const { game, state, from, targets } = find((_, __, found) => found.length === 2 && found.every(({ pile }) => pile === 'column'));
    advance(game, 2);
    const { x, y } = grip(state, from);
    const home = positionOf(state, from);
    const to = targets[1] as { pile: 'column'; index: number };
    const end = landingOf(state, to, cardsAt(state, from)[0]);
    game.input({ type: 'pointer', phase: 'down', x, y });
    game.input({ type: 'pointer', phase: 'move', x: x + end.x - home.x, y: y + end.y - home.y });
    const outlines = draw(game).calls.flatMap((call) =>
      call.method === 'rect' && same(call.args[4], woodsOf(testTheme).mark) && call.args[5]?.stroke !== undefined ? [{ x: call.args[0], width: call.args[5].stroke }] : []);
    for (const target of targets as (typeof to)[]) {
      expect(outlines).toContainEqual({ x: columnX(target.index), width: target.index === to.index ? 4 : 2.5 });
    }
    game.input({ type: 'pointer', phase: 'up', x: x + end.x - home.x, y: y + end.y - home.y });
    expect(game.status.value.toLowerCase()).toBe(
      `${cardName(cardsAt(state, from)[0])} sur ${cardName(state.columns[to.index].up[0])}.`.toLowerCase());
  });

  it('refuses a card that has no place, with its name', () => {
    const { game, state, from } = find((_, __, targets) => targets.length === 0);
    const { x, y } = grip(state, from);
    tap(game, x, y);
    expect(game.status.value).toBe(`Pas de place pour : ${cardName(cardsAt(state, from)[0])}`);
    expect(game.score.value).toBe(0);
  });

  it('keeps the drawing stable with a missing middle button', () => {
    const { game } = start(3);
    advance(game, 2);
    const before = picture(game);
    pushButton(game, 'middle');
    expect(picture(game)).toBe(before);
  });
});

/** Plays one move of a solution by touch: a tap when it leads to the same place, else a drag. */
function playByTouch(game: GameInstance, state: State, move: Move, preferTap: boolean): void {
  if (move.type !== 'move') tapStock(game);
  else if (preferTap && same(bestTarget(state, move.from), move.to)) {
    const { x, y } = grip(state, move.from);
    tap(game, x, y);
  } else dragTo(game, state, move.from, move.to);
}

describe('undo', () => {
  it('takes back every kind of move, down to the deal', () => {
    const kinds = new Set<string>();
    for (const [seed, tirage] of [[1, 'une'], [2, 'trois'], [3, 'une'], [4, 'trois']] as const) {
      const options = { donne: 'gagnable', tirage };
      const { game, state } = start(seed, options);
      advance(game, 2);
      let current = state;
      const pictures: string[] = [];
      const play1 = (move: Move) => {
        pictures.push(picture(game));
        playByTouch(game, current, move, pictures.length % 2 === 0);
        advance(game, 1);
        const next = play(current, move)!;
        kinds.add(move.type === 'move' ? `${move.from.pile}-${move.to.pile}${hiddenCount(next) < hiddenCount(current) ? '-turn' : ''}` : move.type);
        current = next;
      };
      for (const move of solve(state, 3000)!) {
        // On the way, take a card back from a foundation as soon as a column accepts it.
        const back = SUITS.map((suit): Source => ({ pile: 'foundation', suit })).find((from) => usefulTargets(current, from).length > 0);
        if (back && !kinds.has('foundation-column')) {
          const here = current;
          play1({ type: 'move', from: back, to: targetsOf(current, back)[0] });
          expect(game.score.value).toBe(placedCount(here) - 1);
          pushButton(game, 'undo');
          advance(game, 1);
          expect(picture(game)).toBe(pictures.pop());
          current = here;
        }
        if (isWon(play(current, move)!)) break;
        play1(move);
      }
      while (pictures.length > 0) {
        pushButton(game, 'undo');
        advance(game, 1);
        expect(picture(game)).toBe(pictures.pop());
      }
      expect(game.score.value).toBe(0);
      pushButton(game, 'undo');
      expect(game.status.value).toBe('Rien à annuler.');
    }
    for (const kind of ['draw', 'recycle', 'waste-column', 'waste-foundation', 'column-column', 'column-column-turn', 'column-foundation', 'foundation-column']) {
      expect([...kinds], kind).toContain(kind);
    }
  }, 60_000);
});

describe('full rounds', () => {
  it.each([['une', 11], ['trois', 12]] as const)('is won by touch, draws of %s', (tirage, seed) => {
    const { game, state } = start(seed, { tirage, donne: 'gagnable' });
    let current = state;
    let count = 0;
    for (const move of solve(state, 3000)!) {
      expect(game.outcome.value).toBeNull();
      playByTouch(game, current, move, count++ % 2 === 0);
      current = play(current, move)!;
      expect(game.score.value).toBe(placedCount(current));
      expect(game.status.value.length).toBeLessThanOrEqual(38);
      advance(game, 0.1);
    }
    expect(isWon(current)).toBe(true);
    expect(game.outcome.value).toBeNull(); // the last card is still on its way
    advance(game, 3);
    expect(game.outcome.value).toEqual({ result: 'won', message: `Bravo, les quatre familles sont rangées en ${count} coups.` });
  });

  /** Finds its way with the status alone, as a player who cannot see the board would. */
  function reach(game: GameInstance, row: RegExp, place: RegExp): void {
    press(game, 'right');
    for (let i = 0; i < 60 && !row.test(game.status.value); i++) press(game, 'down');
    for (let i = 0; i < 8 && !place.test(game.status.value); i++) press(game, 'right');
    expect(game.status.value).toMatch(place);
  }
  const TOP = /^(Pioche|Carte retournée|Aucune carte|Famille)/;

  function playByKeyboard(game: GameInstance, state: State, move: Move): void {
    if (move.type !== 'move') {
      reach(game, TOP, /^Pioche/);
      press(game, 'primary');
      return;
    }
    const { from, to } = move;
    const cards = cardsAt(state, from);
    if (from.pile === 'waste') reach(game, TOP, /^Carte retournée/);
    else if (from.pile === 'foundation') reach(game, TOP, new RegExp(`^Famille de ${SUIT_NAMES[from.suit]}`));
    else {
      reach(game, /^Colonne/, new RegExp(`^Colonne ${from.index + 1}\\b`));
      const wanted = ` : ${cardName(cards[0])}`;
      // Coming from the top row, the cursor holds the whole run.
      while (/cartes/.test(game.status.value)) press(game, 'down');
      for (let i = 0; i < 13 && !game.status.value.endsWith(wanted); i++) press(game, 'up');
      expect(game.status.value.endsWith(wanted)).toBe(true);
    }
    press(game, 'primary');
    const last = to.pile === 'column' ? state.columns[to.index].up.at(-1) : undefined;
    const place = to.pile === 'foundation' ? 'vers sa famille ?' : last === undefined ? 'sur la colonne vide ?' : `sur ${cardName(last)} ?`;
    for (let i = 0; i < 8 && !game.status.value.endsWith(place); i++) press(game, 'right');
    expect(game.status.value.endsWith(place)).toBe(true);
    press(game, 'primary');
  }

  it('is won by keyboard alone, automatic finish included', () => {
    const { game, state } = start(21, { donne: 'gagnable' });
    let current = state;
    let finished = false;
    for (const move of solve(state, 3000)!) {
      if (finishMoves(current)) {
        expect(game.status.value).toBe('Tout est visible : touche « Ranger ».');
        reach(game, /^Bouton/, /^Bouton Ranger/);
        press(game, 'primary');
        finished = true;
        break;
      }
      playByKeyboard(game, current, move);
      current = play(current, move)!;
      expect(game.score.value).toBe(placedCount(current));
      expect(game.status.value.length).toBeLessThanOrEqual(38);
    }
    expect(finished).toBe(true);
    expect(placedCount(current)).toBeLessThan(52);
    advance(game, 60);
    expect(game.score.value).toBe(52);
    expect(game.outcome.value?.result).toBe('won');
  });

  it('can be cancelled by keyboard: X puts the cards back, then takes back the last move', () => {
    const { game, state, from } = find((_, __, targets) => targets.length === 1 && targets[0].pile === 'column');
    advance(game, 2);
    const index = (from as { index: number }).index;
    reach(game, /^Colonne/, new RegExp(`^Colonne ${index + 1}\\b`));
    const before = picture(game);
    press(game, 'primary');
    expect(game.status.value).toMatch(/ sur .* \?$/);
    press(game, 'secondary');
    expect(picture(game)).toBe(before);
    press(game, 'primary');
    press(game, 'primary');
    advance(game, 1);
    expect(picture(game)).not.toBe(before);
    press(game, 'secondary');
    expect(game.status.value).toBe('Coup annulé.');
    expect(cardsAt(state, from)).toHaveLength(1);
  });

  it('stops the automatic finish on a press, and offers it again', () => {
    const { game, state } = start(21, { donne: 'gagnable' });
    let current = state;
    for (const move of solve(state, 3000)!) {
      if (finishMoves(current)) break;
      playByTouch(game, current, move, false);
      current = play(current, move)!;
    }
    pushButton(game, 'middle');
    advance(game, 0.3);
    expect(game.status.value).toBe('Les cartes se rangent toutes seules.');
    tap(game, 100, 300);
    const placed = game.score.value;
    advance(game, 2);
    expect(game.score.value).toBe(placed);
    expect(draw(game).texts()).toContain('Ranger');
    pushButton(game, 'middle');
    advance(game, 60);
    expect(game.outcome.value?.result).toBe('won');
  });

  it('follows the hints to a win or to a kind way out', () => {
    const results = new Set<string>();
    for (let seed = 1; seed <= 14; seed++) {
      const { game } = start(seed, { tirage: seed % 2 ? 'une' : 'trois' });
      for (let i = 0; i < 1500 && !game.outcome.value; i++) {
        for (let wait = 0; wait < 60 && !draw(game).texts().includes('Arrêter'); wait++) {
          pushButton(game, 'hint');
          if (game.status.value !== 'Je cherche une idée…') break;
          advance(game, 0.1);
        }
        expect(game.status.value.length).toBeLessThanOrEqual(38);
        const texts = draw(game).texts();
        if (texts.includes('Ranger')) {
          pushButton(game, 'middle');
          advance(game, 60);
        } else if (texts.includes('Arrêter')) {
          advance(game, 0.5);
          expect(game.status.value).toBe('Plus de coup utile. Annule ou arrête.');
          pushButton(game, 'middle');
          advance(game, 1);
        } else {
          // The hint puts the cursor on the card or on the stock.
          const drawing = game.status.value === 'Idée : touche la pioche.';
          press(game, 'primary');
          if (!drawing) press(game, 'primary');
        }
      }
      expect(game.outcome.value, `seed ${seed}`).not.toBeNull();
      results.add(game.outcome.value!.result);
    }
    expect([...results].sort()).toEqual(['finished', 'won']);
  }, 60_000);
});

describe('legibility at 360 x 640', () => {
  interface Area { left: number; top: number; right: number; bottom: number }
  const textArea = (r: Renderer, call: Extract<DrawCall, { method: 'text' }>): Area => {
    const [value, x, y, size, , options] = call.args;
    const width = r.measureText(value, size, options);
    const left = options?.align === 'left' ? x : x - width / 2;
    return { left, right: left + width, top: y - size * 0.38, bottom: y + size * 0.38 };
  };
  const shapeArea = (call: DrawCall): Area | null => {
    if (call.method === 'rect') {
      const [x, y, width, height] = call.args;
      return { left: x, top: y, right: x + width, bottom: y + height };
    }
    if (call.method === 'circle') {
      const [x, y, radius] = call.args;
      return { left: x - radius, top: y - radius, right: x + radius, bottom: y + radius };
    }
    if (call.method === 'line') {
      const [x1, y1, x2, y2, width] = call.args;
      return { left: Math.min(x1, x2) - width / 2, right: Math.max(x1, x2) + width / 2, top: Math.min(y1, y2) - width / 2, bottom: Math.max(y1, y2) + width / 2 };
    }
    if (call.method === 'poly') {
      const xs = call.args[0].filter((_, i) => i % 2 === 0);
      const ys = call.args[0].filter((_, i) => i % 2 === 1);
      return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
    }
    return null;
  };
  const overlap = (a: Area, b: Area) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

  /** No text under 12 CSS px, outside the view, or below something drawn later. */
  function expectLegible(calls: readonly DrawCall[], r: Renderer): void {
    calls.forEach((call, i) => {
      if (call.method !== 'text') return;
      expect(call.args[3] * CSS_SCALE).toBeGreaterThanOrEqual(12);
      const area = textArea(r, call);
      expect(area.left).toBeGreaterThanOrEqual(0);
      expect(area.right).toBeLessThanOrEqual(meta.view.width);
      for (const later of calls.slice(i + 1)) {
        const shape = later.method === 'text' ? textArea(r, later) : shapeArea(later);
        if (shape && overlap(area, shape)) expect.fail(`"${call.args[0]}" at ${area.left}, ${area.top} is under a ${later.method} ${JSON.stringify(later.args)}`);
      }
    });
  }

  /** The longest column that the rules allow, a full fan and a slot of each kind. */
  function crowded(): State {
    const run = Array.from({ length: 12 }, (_, i) => cardOf(i % 2 ? 1 : 0, 13 - i));
    const rest = DECK.filter((card) => !run.includes(card));
    const columns: Column[] = [{ down: rest.slice(0, 6), up: run }, { down: [], up: [] }, ...[6, 7, 8, 9, 10].map((i): Column => ({ down: [], up: [rest[i]] }))];
    return { drawCount: 3, stock: [], waste: rest.slice(11), foundations: [0, 0, 0, 0], columns };
  }

  const sceneOf = (state: State): Scene => ({
    state, placements: placementsOf(state), flights: new Map(), lifted: null, picked: [], targets: [], aimed: null, stockAimed: false, cursor: null, shake: null,
    buttons: [], won: null,
  });

  it('keeps every rank readable in the longest column, inside the view', () => {
    const state = crowded();
    const r = createRecordingRenderer(meta.view);
    drawScene(r, sceneOf(state));
    expect(r.texts().filter((text) => ['R', 'D', 'V', '10'].includes(text)).length).toBeGreaterThanOrEqual(4);
    expectLegible(r.calls, r);
    expect(stepsOf(state.columns[0]).up).toBeGreaterThanOrEqual(23);
    expect(upY(state.columns[0], 11) + CARD.height).toBeLessThanOrEqual(BUTTON.y - 4);
  });

  it('shows rank and suit on each card, each suit with its own outline', () => {
    const shapes = SUITS.map((suit) => {
      const r = createRecordingRenderer(meta.view);
      drawScene(r, sceneOf({ ...crowded(), waste: [], columns: [{ down: [], up: [cardOf(suit, 10)] }, ...Array.from({ length: 6 }, () => ({ down: [], up: [] }))] }));
      const strip = r.calls.filter((call) => {
        const area = shapeArea(call);
        return (call.method === 'poly' || call.method === 'circle') && area!.top >= TABLEAU_Y && area!.bottom <= TABLEAU_Y + 23 && area!.right <= columnX(0) + CARD.width;
      });
      expect(strip.length).toBeGreaterThan(0);
      return strip.map((call) => (call.method === 'poly' ? call.args[0] : call.args.slice(0, 3)));
    });
    expect(new Set(shapes.map((shape) => JSON.stringify(shape))).size).toBe(4);
  });

  it.each([false, true])('shows the sign of each empty foundation on its slot, dark theme: %s', (dark) => {
    const { shades, feltDark } = woodsOf({ dark });
    const r = { ...createRecordingRenderer(meta.view), theme: { ...testTheme, dark } };
    drawScene(r, sceneOf({ ...crowded(), foundations: [0, 0, 0, 0] }));
    const slot = mix(feltDark, [0, 0, 0, 1], shades[1][3]);
    for (const suit of SUITS) {
      const x = foundationX(suit);
      const signs = r.calls.filter((call) => {
        const area = shapeArea(call);
        return (call.method === 'poly' || call.method === 'circle') && area!.left > x && area!.right < x + CARD.width && area!.top > TOP_Y && area!.bottom < TOP_Y + CARD.height;
      });
      expect(signs.length).toBeGreaterThan(0);
      for (const call of signs) {
        const color = call.args.find((arg) => Array.isArray(arg) && arg.length === 4 && arg.every((part) => part <= 1)) as unknown as Color;
        expect(contrast(mix(slot, [color[0], color[1], color[2], 1], color[3]), slot)).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('stays legible during a round, with the cursor, the hint and every button', () => {
    for (const tirage of ['une', 'trois']) {
      const { game, state } = start(21, { donne: 'gagnable', tirage });
      let current = state;
      for (const move of solve(state, 3000)!) {
        if (finishMoves(current)) break;
        playByTouch(game, current, move, true);
        current = play(current, move)!;
        advance(game, 1);
        press(game, 'down');
        const r = draw(game);
        expectLegible(r.calls, r);
      }
      pushButton(game, 'hint');
      const r = draw(game);
      expect(r.texts()).toEqual(expect.arrayContaining(['Annuler', 'Ranger', 'Indice']));
      expectLegible(r.calls, r);
    }
  });

  it('keeps 6 units around the label and the icon of each button', () => {
    expect(ICON.gap).toBeGreaterThanOrEqual(6);
    const r = createRecordingRenderer(meta.view);
    for (const label of ['Annuler', 'Indice', 'Ranger', 'Arrêter']) {
      expect(2 * 6 + ICON.width + ICON.gap + r.measureText(label, 13, { weight: 'bold' })).toBeLessThanOrEqual(BUTTON.width);
    }
    const { game } = start(5);
    advance(game, 2);
    const drawn = draw(game);
    for (const call of drawn.calls) {
      if (call.method !== 'text' || !['Annuler', 'Indice'].includes(call.args[0])) continue;
      const area = textArea(drawn, call);
      const x = buttonX(call.args[0] === 'Annuler' ? 'undo' : 'hint');
      expect(area.left - ICON.gap - ICON.width - x).toBeGreaterThanOrEqual(6);
      expect(x + BUTTON.width - area.right).toBeGreaterThanOrEqual(6);
    }
  });

  it('offers targets of 44 CSS px, or the same with the aim assistance', () => {
    for (const size of [PITCH, CARD.height, BUTTON.width, BUTTON.height, 2 * AIM]) expect(size * CSS_SCALE).toBeGreaterThanOrEqual(44);
    expect(foundationX(3) + CARD.width).toBeLessThanOrEqual(meta.view.width);
    expect(TOP_Y + CARD.height).toBeLessThan(TABLEAU_Y);
    // The canvas is limited by its width in the 494 CSS px left by the shell.
    expect(meta.view.height * CSS_SCALE).toBeLessThanOrEqual(490);
  });

  it('takes the nearest card with a legal place when the finger is slightly off', () => {
    const { game, state, from } = find((s, f, targets) => targets.length === 1 && targets[0].pile === 'column' && s.columns[(f as { index: number }).index].down.length > 1);
    const { x, y } = positionOf(state, from);
    tap(game, x + 24, y - 12); // on the back of the hidden card above
    expect(game.status.value.startsWith(capitalise(cardName(cardsAt(state, from)[0])))).toBe(true);
    expect(game.status.value).toContain(' sur ');
  });

  it('has a contrast of 4.5 in the light and the dark theme', () => {
    const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
    // sRGB values of the dark block of the design system theme.
    const dark: Theme = {
      ...testTheme, dark: true, surface: oklch(0.19, 0.014, 250), raised: oklch(0.21, 0.015, 250), text: oklch(0.96, 0.005, 250), textMuted: oklch(0.66, 0.018, 250),
      error: oklch(0.64, 0.19, 25), accent: oklch(0.62, 0.15, 242), accentText: oklch(0.17, 0.012, 250),
    };
    const luminance = (color: Color) => {
      const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * linear(color[0]) + 0.7152 * linear(color[1]) + 0.0722 * linear(color[2]);
    };
    const contrast = (a: Color, b: Color) => {
      const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
      return (high + 0.05) / (low + 0.05);
    };
    expect(contrast(hex(0xffffff), hex(0x767676))).toBeCloseTo(4.54, 1);
    for (const theme of [testTheme, dark]) {
      const name = theme.dark ? 'dark' : 'light';
      expect(contrast(inkOf(theme, cardOf(1, 5)), paperOf(theme)), `red, ${name}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(inkOf(theme, cardOf(0, 5)), paperOf(theme)), `black, ${name}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.textMuted, theme.raised), `quiet button, ${name}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(theme.accentText, theme.accent), `strong button, ${name}`).toBeGreaterThanOrEqual(4.5);
    }
    expect(mix(testTheme.text, testTheme.error, 0)).toEqual(testTheme.text);
  });

  function oklch(l: number, c: number, h: number): Color {
    const a = c * Math.cos((h * Math.PI) / 180);
    const b = c * Math.sin((h * Math.PI) / 180);
    const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const gamma = (x: number) => {
      const v = Math.min(1, Math.max(0, x));
      return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
    };
    return [
      gamma(4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S),
      gamma(-1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S),
      gamma(-0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S),
      1,
    ];
  }

  it('fits the longest sentences on one line', () => {
    for (const text of ['Valet de carreau sur dame de trèfle ?', 'Pas de place pour : valet de carreau', 'Colonne 3, 12 cartes : dame de carreau', 'Carte retournée : valet de carreau']) {
      expect(text.length, text).toBeLessThanOrEqual(38);
    }
  });
});

it('is calm for the time limits', () => {
  expect(energyOf(module.meta)).toBe('calm');
});

describe('sounds', () => {
  it('gives one sound to a card that moves, to one that joins its family and to a refusal', () => {
    const ear = createEar();
    const { game, state } = start(11, { donne: 'gagnable' }, ear.sound);
    expect(ear.of(() => { advance(game, 3); })).toEqual([]); // the deal
    expect(ear.of(() => pushButton(game, 'undo'))).toEqual(['error']);
    let current = state;
    const heard = new Set<string>();
    for (const move of solve(state, 3000)!) {
      const next = play(current, move)!;
      const ready = finishMoves(next) !== null && hiddenCount(next) === 0;
      const effect = ready ? 'step' : move.type === 'move' && move.to.pile === 'foundation' ? 'pickup' : 'card';
      const played = () => ear.of(() => {
        playByTouch(game, current, move, false);
        advance(game, 1);
      });
      expect(played(), move.type).toEqual([effect]);
      if (heard.size === 0) {
        expect(ear.of(() => pushButton(game, 'undo'))).toEqual(['card']);
        played();
      }
      heard.add(effect);
      current = next;
      if (ready) break;
    }
    expect([...heard].sort()).toEqual(['card', 'pickup', 'step']);
  });

  it('plays the automatic finish as one movement', () => {
    const ear = createEar();
    const { game, state } = start(21, { donne: 'gagnable' }, ear.sound);
    let current = state;
    let last: string[] = [];
    for (const move of solve(state, 3000)!) {
      if (finishMoves(current)) break;
      last = ear.of(() => playByTouch(game, current, move, false));
      current = play(current, move)!;
    }
    expect(last).toEqual(['step']);
    expect(ear.of(() => {
      pushButton(game, 'middle');
      advance(game, 60);
    })).toEqual(['card']);
    expect(game.outcome.value?.result).toBe('won');
  });

  it('refuses a card without a place, tapped or dragged, and says nothing when one is put back', () => {
    const ear = createEar();
    const none = find((_, __, targets) => targets.length === 0, {}, ear.sound);
    const at = grip(none.state, none.from);
    expect(ear.of(() => tap(none.game, at.x, at.y))).toEqual(['error']);
    expect(ear.of(() => drag(none.game, at, 60, 200))).toEqual(['error']);
    const one = find((_, __, targets) => targets.length === 1 && targets[0].pile === 'column', {}, ear.sound);
    expect(ear.of(() => drag(one.game, grip(one.state, one.from), 4, 260))).toEqual([]);
  });
});
