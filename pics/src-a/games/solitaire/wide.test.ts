/** Solitaire on a screen held flat: docs/WIDE_SCREENS.md. The share of the stage and the budget are in src/shell/wide.test.ts. */
import { describe, expect, it } from 'vitest';
import type { GameShape } from '../../core/contract';
import { createRandom } from '../../core/random';
import { STEP, advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { placeWide } from '../../shell/placeBoard';
import { createDeal } from './deals';
import module from './index';
import lampe from './parts/lampe';
import { CARD, planOf, WIDE } from './layout';
import { type Card, deal, DECK, type Move, placedCount, play, type State } from './rules';
import { solve } from './solver';
import { createGame, createView3D, type SolitaireGame } from './testing/seen';

const { meta } = module;
const UPRIGHT: GameShape = { ...meta.view, wide: false, over: { left: 0, right: 0 } };
const SCREENS = [[568, 320], [640, 360], [667, 375], [740, 360], [844, 390], [1024, 768], [1280, 800]] as const;
/** The column of a view that turns: three round buttons, the last one there once the table has turned, then the switch. src/shell/ViewControls.tsx and theme/round.css. */
const PILL = { width: 100, height: 52 };
const [ROUND, STEP_DOWN, COLUMN] = [48, 60, 232];
const stageOf = (across: number, tall: number) => {
  const column = { width: PILL.width, height: COLUMN };
  const { shape, scale, message } = placeWide({ width: across - 24, height: tall - 24 }, WIDE.height, column, true, meta.wide!.paper);
  const rounds = [0, 1, 2].map((i) => ({ x: shape.width - (PILL.width + ROUND) / 2 / scale, y: (56 + i * STEP_DOWN) / scale, size: ROUND / scale }));
  return { shape, scale, message, rounds, pill: { x: shape.width - PILL.width / scale, y: shape.over.right - (PILL.height + 8) / scale } };
};
type Stage = ReturnType<typeof stageOf>;
const draw = (game: SolitaireGame, { shape, scale }: Stage) => {
  const r = Object.assign(createRecordingRenderer(shape), { pixels: scale });
  if (game.view!.shown.peek() !== '2d') createRecordingRenderer3D(shape).record(game);
  game.render(r);
  return r;
};
const create = (vue: string, options: Record<string, string> = {}, seed = 1) => createGame(createTestContext({ seed, meta, options: { vue, ...options } }));
const start = (vue: string, stage: Stage, options?: Record<string, string>, seed?: number) => {
  const game = create(vue, options, seed);
  game.fit!(stage.shape);
  draw(game, stage);
  advance(game, 3);
  return game;
};

describe.each(SCREENS)('a screen of %i x %i', (across, tall) => {
  const stage = stageOf(across, tall);
  const { shape, scale, message, pill, rounds } = stage;
  const plan = planOf(shape, scale);

  it('has buttons of 44 px, words of 12 px, and nothing under the page', () => {
    for (const vue of ['2d', '3d']) {
      const game = start(vue, stage);
      const words = draw(game, stage).calls.filter(({ method }) => method === 'text');
      expect(words.length).toBeGreaterThan(2);
      for (const { args } of words) expect((args[3] as number) * scale, `${vue} ${args[0]}`).toBeGreaterThanOrEqual(11.99);
      for (const [id, box] of Object.entries(plan.buttons)) {
        expect(Math.min(box.width, box.height) * scale, id).toBeGreaterThanOrEqual(43.99);
        expect(box.y).toBeGreaterThanOrEqual(shape.over.left);
        expect(box.y + box.height).toBeLessThanOrEqual(shape.height);
        if (box.x + box.width > pill.x) expect(box.y * scale).toBeGreaterThanOrEqual(shape.over.right * scale - 8.01);
      }
      const { undo, hint } = plan.buttons;
      expect(undo.x === hint.x ? hint.y + hint.height < undo.y : undo.x + undo.width < hint.x).toBe(true);
      // The drawing and the finger agree.
      tap(game, hint.x + hint.width / 2, hint.y + 2);
      expect(game.status.value).not.toBe(create(vue).status.value);
    }
    const measured = createRecordingRenderer();
    for (const word of ['Annuler', 'Indice', 'Ranger', 'Arrêter', 'Undo', 'Hint', 'Finish', 'Stop'])
      expect(measured.measureText(word, Math.max(12 / scale, 10), { weight: 'bold' }) + 25, word).toBeLessThan(plan.buttons.hint.width);
  });

  it('keeps its buttons where they are when the column of the page is a few pixels higher or lower', () => {
    for (const more of [-6, 6]) {
      const { buttons } = planOf({ ...shape, over: { ...shape.over, right: shape.over.right + more / scale } }, scale);
      expect(buttons, String(more)).toEqual(plan.buttons);
    }
    expect(plan.buttons.hint.x === plan.buttons.undo.x).toBe(tall <= 360);
  });

  it('gives 44 px to each column, out of the message, of the buttons, and of the button of the view', () => {
    const run = (count: number) => Array.from({ length: count }, (_, i) => 51 - i);
    for (const vue of ['2d', '3d', 'lampe']) for (const [down, up] of [[6, 1], [6, 7], [6, 12], [6, 13], [0, 13]]) for (const index of [0, 5, 6]) {
      const rest = DECK.filter((card) => card <= 51 - up);
      const columns = Array.from({ length: 7 }, (_, i) => (i === index ? { down: rest.slice(0, down), up: run(up) } : { down: [], up: [rest[down + i]] }));
      const state: State = { ...deal(DECK, 1), columns, stock: [], waste: [] };
      /** The corners of each card, without the lower ones of a card that the next one covers, and how low the rank and the suit of the last one of the column go. `foot`: a lower corner of that last card. */
      let points: { x: number; y: number; foot?: boolean }[];
      const last = run(up).at(-1)!;
      const isCovered = (card: Card) => columns.some((column) => [...column.down, ...column.up].slice(0, -1).includes(card));
      const { layout } = plan;
      if (vue === '2d') {
        points = layout.placementsOf(state).flatMap(({ card, x, y }) => [
          { x, y }, { x: x + CARD.width, y },
          ...(isCovered(card) ? [] : [{ x, y: y + CARD.height, foot: card === last }, { x: x + CARD.width, y: y + CARD.height, foot: card === last }]),
          ...(card === last ? [{ x: x + CARD.width, y: y + 18 }] : []),
        ]);
        expect(layout.pitch * scale).toBeGreaterThanOrEqual(43.99);
      } else {
        const view = createView3D({
          scene: () => ({
            state, placements: [], flights: new Map(), lifted: null, picked: [], targets: [], aimed: null, stockAimed: false, cursor: null, shake: null, buttons: [], won: null,
          }),
          held: () => null, showsHelp: false,
        }, vue === 'lampe' ? lampe : undefined);
        view.fit(shape, plan, scale);
        for (let i = 0; i < 180; i++) view.update(STEP, false);
        const { order, placed, project3d, room } = view.inside;
        const long = vue === 'lampe' ? lampe.shape.length : CARD.height / CARD.width;
        points = order().flatMap((card: Card) => [-0.5, 0.5].flatMap((a) => [
          ...(isCovered(card) ? [-0.5] : [-0.5, 0.5]).map((d) => ({ ...project3d(placed(card), a, d * long), foot: d > 0 && card === last })),
          ...(card === last ? [project3d(placed(card), a, (vue === 'lampe' ? 20.7 : 22.3) / CARD.width - long / 2)] : []),
        ]));
        for (const y of [room.layout.STOCK.y, 82]) for (let i = 0; i < 6; i++) {
          expect((view.seen(room.layout.columnX(i + 1) + 1, y + 1).x - view.seen(room.layout.columnX(i) + 1, y + 1).x) * scale).toBeGreaterThanOrEqual(44);
        }
      }
      const boxes = Object.values(plan.buttons);
      for (const { x, y, foot = false } of points) {
        const at = `${vue} ${down}+${up} in ${index}: ${x} ${y}`;
        // The message goes no lower than its own band.
        if (y * scale < message.top + message.height) expect(x * scale, at).toBeGreaterThanOrEqual(message.width!);
        expect(x, at).toBeGreaterThanOrEqual(0);
        expect(x, at).toBeLessThanOrEqual(shape.width);
        expect(y, at).toBeGreaterThanOrEqual(-0.5);
        expect(y, at).toBeLessThanOrEqual(shape.height);
        // Under the switch, the foot of the last card of the longest columns alone: never its rank, nor any other card.
        if (!foot || up < 12) expect(x > pill.x && y > pill.y && y < shape.over.right, at).toBe(false);
        // These buttons are discs, for the finger too. The third one brings a turned table back: it is not there while the cards are at these places.
        expect(rounds.slice(0, vue === '2d' ? 3 : 2).some((round) => Math.hypot(x - round.x - round.size / 2, y - round.y - round.size / 2) < round.size / 2), at).toBe(false);
        expect(boxes.some((box) => x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height), at).toBe(false);
      }
    }
  });
});

/** Plays a move by touch, at the place where the cards are seen now. */
function playByTouch(game: SolitaireGame, stage: Stage | null, state: State, move: Move): void {
  const flat = game.view!.shown.peek() === '2d';
  const { layout } = flat ? (stage ? planOf(stage.shape, stage.scale) : planOf(UPRIGHT, 1)) : game.solid.inside.room;
  const seen = (x: number, y: number) => (flat ? { x, y } : game.seen(x, y));
  if (move.type !== 'move') {
    const { x, y } = seen(layout.STOCK.x + 24, layout.STOCK.y + 33);
    return tap(game, x, y);
  }
  const [home, end] = [layout.positionOf(state, move.from), layout.landingOf(state, move.to, cardAt(state, move))];
  const from = seen(home.x + 20, home.y + 5);
  const [a, b] = [seen(home.x + 24, home.y + 33), seen(end.x + 24, end.y + 33)];
  game.input({ type: 'pointer', phase: 'down', ...from });
  for (const t of [0.3, 0.7, 1]) game.input({ type: 'pointer', phase: 'move', x: from.x + (b.x - a.x) * t, y: from.y + (b.y - a.y) * t });
  game.input({ type: 'pointer', phase: 'up', x: from.x + b.x - a.x, y: from.y + b.y - a.y });
}
const cardAt = (state: State, { from }: Extract<Move, { type: 'move' }>): Card =>
  (from.pile === 'waste' ? state.waste.at(-1)! : from.pile === 'foundation' ? from.suit * 13 + state.foundations[from.suit] - 1 : state.columns[from.index].up.at(-from.count)!);

it.each(['2d', '3d'])('is won in %s while the screen turns after every few moves', (vue) => {
  const stages = [stageOf(1280, 800), null, stageOf(568, 320), null, stageOf(740, 360)];
  let state = createDeal(createRandom(11), 'gagnable', 1);
  const game = create(vue, { donne: 'gagnable', tirage: 'une' }, 11);
  let stage: Stage | null = null;
  solve(state, 3000)!.forEach((move, i) => {
    if (i % 7 === 0) {
      stage = stages[(i / 7) % stages.length];
      game.fit!(stage?.shape ?? UPRIGHT);
      draw(game, stage ?? { ...stages[0]!, shape: UPRIGHT, scale: 336 / 360 });
    }
    advance(game, 2);
    playByTouch(game, stage, state, move);
    state = play(state, move)!;
    expect(game.score.value, `${i} ${JSON.stringify(move)}`).toBe(placedCount(state));
  });
  advance(game, 3);
  expect(game.outcome.value?.result).toBe('won');
});

it('puts the cards back when the screen turns during a drag, and the finger then holds nothing', () => {
  const stage = stageOf(1280, 800);
  for (const vue of ['2d', '3d']) {
    const [game, still] = [start(vue, stage), start(vue, stage)];
    const { layout } = vue === '2d' ? planOf(stage.shape, stage.scale) : game.solid.inside.room;
    const at = vue === '2d' ? { x: layout.columnX(0) + 20, y: 90 } : game.seen(layout.columnX(0) + 20, 95);
    game.input({ type: 'pointer', phase: 'down', ...at });
    game.input({ type: 'pointer', phase: 'move', x: at.x + 60, y: at.y + 90 });
    game.fit!(UPRIGHT);
    game.fit!(stage.shape);
    game.input({ type: 'pointer', phase: 'up', x: at.x + 60, y: at.y + 90 });
    advance(game, 2);
    advance(still, 2);
    expect(JSON.stringify(draw(game, stage).calls)).toBe(JSON.stringify(draw(still, stage).calls));
    expect(game.score.value).toBe(0);
  }
});

it('reaches the button in the place of the hint with the keys', () => {
  const stage = stageOf(1280, 800);
  const game = start('2d', stage, { donne: 'gagnable' }, 21);
  let state = createDeal(createRandom(21), 'gagnable', 1);
  for (const move of solve(state, 3000)!) {
    if (game.status.value.startsWith('Tout est visible')) break;
    playByTouch(game, stage, state, move);
    state = play(state, move)!;
    advance(game, 1);
  }
  const words = draw(game, stage).texts();
  expect(words).toContain('Ranger');
  expect(words).not.toContain('Indice');
  for (let i = 0; i < 40 && !/^Bouton/.test(game.status.value); i++) press(game, 'down');
  for (let i = 0; i < 3 && !/Ranger/.test(game.status.value); i++) press(game, 'right');
  expect(game.status.value).toMatch(/^Bouton Ranger/);
  press(game, 'primary');
  advance(game, 60);
  expect(game.outcome.value?.result).toBe('won');
});

it('shows the hint pressed under the finger', () => {
  const stage = stageOf(1280, 800);
  const game = start('2d', stage);
  const { hint } = planOf(stage.shape, stage.scale).buttons;
  const before = JSON.stringify(draw(game, stage).calls);
  game.input({ type: 'pointer', phase: 'down', x: hint.x + 9, y: hint.y + 9 });
  expect(JSON.stringify(draw(game, stage).calls)).not.toBe(before);
  game.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0 });
  expect(JSON.stringify(draw(game, stage).calls)).toBe(before);
});
