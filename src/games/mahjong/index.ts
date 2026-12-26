import { signal } from '@preact/signals';
import type { GameContext, GameCover, GameInstance, GameMeta, GameModule, GameShape, InputEvent, Outcome } from '../../core/contract';
import { createRandom } from '../../core/random';
import { SceneRenderer } from '../../gl3d/renderer';
import { type Cursor, fitBoard, moveCursor, nearestCursor, planBoard, sameTarget, type Target, targetAt, VIEW, WIDE_PAPER } from './board';
import { LAYOUT_IDS, LAYOUT_SLOTS, type LayoutId } from './layouts';
import { Motion } from './motion';
import { createLayout, createRound, deal, isFree, type Layout, play, type Request, type RoundEvent, searchPlan } from './rules';
import { createSounds } from './sounds';
import { nameOf, texts } from './texts';
import { choosePairs, type SetId } from './tiles';
import { drawScene2D, LOOK_2D, type Scene, type TileSkin } from './view';
import { createView3D, LOOK_3D } from './view3d';

const meta: GameMeta = {
  id: 'mahjong',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  hands: 'one',
  categories: ['plateaux'],
  // Nothing moves by itself: there is all the time needed.
  energy: 'calm',
  view: VIEW,
  wide: { height: VIEW.height, paper: WIDE_PAPER },
  skins: { option: 'decor', only: ['laque', 'doux'] },
  options: [
    {
      id: 'plateau',
      label: texts.options.layout,
      choices: LAYOUT_IDS.map((id) => ({ value: id, label: texts.size(texts.layouts[id], LAYOUT_SLOTS[id].length) })),
      default: 'nid',
    },
    {
      id: 'tuiles',
      label: texts.options.tiles,
      choices: (['images', 'familles'] as const).map((id) => ({ value: id, label: texts.sets[id], ages: id === 'images' ? ['3-6', '7-10'] : ['11-14', '15'] })),
      default: 'images',
    },
    {
      id: 'decor',
      label: texts.options.decor,
      choices: [
        { value: 'salon', label: texts.decors.salon, ages: ['15'] },
        { value: 'laque', label: texts.decors.laque, ages: ['11-14'] },
        { value: 'doux', label: texts.decors.doux, ages: ['3-6', '7-10'] },
      ],
      default: 'salon',
    },
    {
      id: 'vue',
      label: texts.options.view,
      choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }],
      default: '3d',
    },
  ],
};

/** A finger that slides less than this still plays what it touched first. */
const SLOP = 14;
/** Random games tried at each step, when the way to the end is not known any more. */
const GAMES_PER_STEP = 2;
/** Seconds between the last animation and the end of the round. */
const REST = 0.25;

const layouts = new Map<LayoutId, Layout>();
function layoutOf(id: LayoutId): Layout {
  let layout = layouts.get(id);
  if (!layout) layouts.set(id, (layout = createLayout(LAYOUT_SLOTS[id])));
  return layout;
}

function create(ctx: GameContext): GameInstance {
  const layout = layoutOf((ctx.options.plateau ?? 'nid') as LayoutId);
  const pairs = choosePairs((ctx.options.tuiles ?? 'images') as SetId, layout.slots.length / 2, ctx.random);
  const board = deal(layout, pairs, ctx.random);
  // The search has its own numbers, so that a shuffle does not depend on how long the player thinks.
  const searchRandom = createRandom(Math.floor(ctx.random() * 2 ** 32));
  const round = createRound(board);
  const solid = ctx.options.vue === '3d';
  const skin = ctx.skin as TileSkin | undefined;
  let plan = planBoard({ ...VIEW, wide: false, over: { left: 0, right: 0 } });
  let frame = fitBoard(layout.slots, solid ? LOOK_3D : LOOK_2D, plan);
  const view3d = solid ? createView3D(frame, skin) : null;
  const motion = new Motion(board, frame);
  const listen = createSounds(ctx.sound);

  const status = signal(texts.start);
  const hint = signal(texts.help.free);
  const score = signal<number | null>(0);
  const outcome = signal<Outcome | null>(null);
  let gesture: { x: number; y: number; first: Target } | null = null;
  let pressed: Target | null = null;
  let cursor: Cursor | null = null;
  /** Where the cursor was before its tile left. */
  let spot = { x: VIEW.width / 2, y: VIEW.height / 2 };
  let rest = 0;

  const scene: Scene = {
    round,
    motion,
    skin,
    get frame() {
      return frame;
    },
    get pressed() {
      return pressed;
    },
    get cursor() {
      return cursor;
    },
  };

  function fit(shape: GameShape): void {
    gesture = pressed = null;
    plan = planBoard(shape);
    frame = fitBoard(layout.slots, solid ? LOOK_3D : LOOK_2D, plan);
    view3d?.resize(frame);
  }

  function field(): readonly number[] {
    const { x, y, width, height } = plan.tray;
    return [x, y, x + width, y, x + width, y + height, x, y + height];
  }

  function describe(event: RoundEvent): string {
    const left = board.left / 2;
    switch (event.type) {
      case 'picked': return texts.picked(nameOf(texts, board.kinds[event.tile]));
      case 'dropped': return texts.dropped;
      case 'blocked': return event.over ? texts.covered : texts.squeezed;
      case 'removed': return left === 1 ? texts.last : texts.left(left);
      case 'returned': return texts.returned;
      case 'moved': return event.back ? texts.unshuffled : texts.shuffled;
      case 'hinted': return event.sure ? texts.sureHint : texts.unsureHint;
      case 'refused': return event.what === 'table' ? texts.table : texts.nothingToUndo;
      case 'stuck': return texts.stuck;
      case 'won': return texts.won;
    }
  }

  function request(asked: Request, at: { x: number; y: number } | null): void {
    const { version } = board;
    const events = play(round, asked, ctx.random);
    for (const event of events) {
      motion.follow(event, at);
      status.value = describe(event);
    }
    listen(events);
    score.value = (layout.slots.length - board.left) / 2;
    // The first pair is the lesson: after it, the status is enough.
    if (score.value > 0) hint.value = '';
    else hint.value = round.selected >= 0 ? texts.help.twin : texts.help.free;
    if (cursor && board.version !== version) placeCursor(asked);
  }

  /** Once tiles have moved, the cursor goes to the nearest free tile, or to the way out when no pair is left. */
  function placeCursor(asked: Request): void {
    if (board.left === 0) cursor = null;
    else if (round.stuck) cursor = { type: 'button', button: 'shuffle' };
    else if (cursor?.type === 'button' && asked.type !== 'shuffle') return;
    else if (cursor?.type !== 'tile' || !isFree(board, cursor.tile)) cursor = nearestCursor(board, frame, spot.x, spot.y);
  }

  function rememberSpot(): void {
    if (cursor?.type !== 'tile') return;
    const { x, y, z } = layout.slots[board.slotOf[cursor.tile]];
    spot = {
      x: frame.x + (x / 2 + 0.5 + (z + 1) * frame.liftX) * frame.scale,
      y: frame.y + ((y / 2 + 0.5) * frame.depth - (z + 1) * frame.liftY) * frame.scale,
    };
  }

  function act(target: Target, at: { x: number; y: number } | null): void {
    rememberSpot();
    if (target.type === 'tile') request(target, at);
    else if (target.type === 'button') request({ type: target.button }, at);
    else request({ type: 'table' }, at);
  }

  /** The target of the first touch as long as the finger stays near, then what is under the finger. */
  function targetOf(x: number, y: number): Target {
    const { first, ...from } = gesture!;
    return Math.hypot(x - from.x, y - from.y) <= SLOP ? first : targetAt(board, frame, x, y);
  }

  function input(event: InputEvent): void {
    if (outcome.value || board.left === 0) return;
    if (event.type === 'pointer') {
      if (event.phase === 'down') {
        cursor = null;
        const first = targetAt(board, frame, event.x, event.y);
        if (first.type !== 'button') motion.land();
        gesture = { x: event.x, y: event.y, first };
        pressed = first;
      } else if (gesture && event.phase === 'move') {
        const target = targetOf(event.x, event.y);
        if (!sameTarget(target, pressed)) pressed = target;
      } else if (gesture && event.phase === 'up') {
        const target = targetOf(event.x, event.y);
        gesture = pressed = null;
        act(target, { x: event.x, y: event.y });
      } else if (event.phase === 'cancel') {
        gesture = pressed = null;
      }
    } else if (event.type === 'action' && event.phase === 'down') {
      if (event.action === 'secondary') {
        rememberSpot();
        request({ type: round.selected >= 0 ? 'table' : 'undo' }, null);
      } else if (!cursor) {
        // The first key only shows the cursor.
        cursor = round.stuck ? { type: 'button', button: 'shuffle' } : nearestCursor(board, frame, frame.plan.width / 2, frame.plan.height / 2);
      } else if (event.action === 'primary') {
        act(cursor, null);
      } else {
        cursor = moveCursor(board, frame, cursor, event.action);
      }
    }
  }

  function update(dt: number): void {
    if (outcome.value) return;
    motion.step(dt);
    if (!board.plan) searchPlan(board, searchRandom, GAMES_PER_STEP);
    if (board.left > 0 || !motion.settled) return;
    rest += dt;
    if (rest < REST) return;
    outcome.value = { result: 'won', score: score.value ?? 0, message: texts.outcome(layout.slots.length / 2, round.hints, round.shuffles) };
  }

  return {
    status,
    hint,
    score,
    outcome,
    fit,
    field,
    input,
    update,
    render(r) {
      if (view3d) view3d.drawOver(r, scene);
      else drawScene2D(r, scene);
    },
    render3d: view3d ? (r3) => view3d.draw(r3, scene) : undefined,
    dispose() {
      gesture = pressed = null;
    },
  };
}

/** Twin rabbits on the top of the nest, one of them picked. */
const cover: GameCover = {
  seed: 20,
  options: { plateau: 'nid', tuiles: 'images' },
  area: { x: 72, y: 66, size: 192 },
  play({ tap, wait }) {
    wait(1);
    tap(140, 160);
    wait(0.5);
  },
};

const module: GameModule = { meta, create, cover, scene: SceneRenderer };
export default module;
