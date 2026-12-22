import { computed, signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { padAt, VIEW } from './layout';
import { progress, TRACE_TIME } from './progress';
import { createWorld, type Direction, hurry, isOver, requestHop, rowAt, stepWorld } from './rules';
import { createStage } from './stage';
import { fr as texts } from './texts';
import { createFlatView, createPortraits } from './view';
import { createView3D } from './view3d';
import { worldOf, WORLDS } from './worlds';

const meta: GameMeta = {
  id: 'petit-saut',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  view: VIEW,
  options: [
    { id: 'monde', label: texts.options.world, choices: WORLDS.map(({ id }) => ({ value: id, label: texts.worlds[id] })), default: 'jardin' },
    {
      id: 'rythme',
      label: texts.options.pace,
      choices: [{ value: 'calme', label: texts.paces.calme }, { value: 'vif', label: texts.paces.vif }],
      default: 'calme',
    },
    {
      id: 'vue',
      label: texts.options.view,
      choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }],
      default: '3d',
    },
  ],
};

/** A shorter drag counts as a tap. */
const TAP_SLOP = 16;
/** A longer drag needs one side this many times the other, as for the swipes of the core. */
const STRAIGHT = 1.5;
/** Seconds during which the status says that the way is closed. */
const NOTICE_TIME = 2.5;

function create(ctx: GameContext): GameInstance {
  const data = worldOf(ctx.options.monde);
  const words = data.texts.fr;
  const world = createWorld(ctx.random, ctx.options.rythme === 'vif' ? 'vif' : 'calme', data.course);
  const { hero } = progress.current;
  const record = progress.current.best[data.id];
  const stage = createStage(world, () => hero);
  const init = { data, stage, texts, record };
  const solid = ctx.options.vue === '3d' ? createView3D(world, { ...init, look: 'doux', hero }) : null;
  const flat = solid ? null : createFlatView(world, { ...init, hero: () => hero, portraits: createPortraits() });

  const describe = (): string => {
    if (world.end) return world.end.cause === 'cart' ? texts.heroes[hero].rest : words.splash;
    const ahead = rowAt(world, world.hog.row + 1);
    return words.ahead[ahead.kind === 'path' && (ahead.ice || ahead.belt) ? 'special' : ahead.kind];
  };

  const status = signal(describe());
  const hint = signal(texts.hint);
  const best = signal(0);
  const outcome = signal<Outcome | null>(null);
  /** Row at the camera of the flat view; it glides after the hero. */
  let camera = 0;
  let gesture: { x: number; y: number; pad: Direction | null } | null = null;
  /** The shell reports a swipe right after the pointer events that were already handled here. */
  let swipeHandled = false;
  /** Seconds left for the message about a closed way. */
  let notice = 0;
  /** Lanterns already written on the device. */
  let kept = 0;
  const opened: string[] = [];

  /** Writes what the round has brought. A very short one leaves no trace, nor does a tutorial. */
  function keep(): void {
    if (world.time < TRACE_TIME || ctx.did) return;
    const { lanterns } = world.tally;
    for (const id of progress.add(data.id, world.best, lanterns - kept)) opened.push(texts.heroes[id].name);
    kept = lanterns;
  }

  function conclude(): Outcome {
    keep();
    return {
      result: 'finished',
      score: world.best,
      message: texts.outcome({
        splash: world.end?.cause === 'water',
        rows: world.best,
        lanterns: world.tally.lanterns,
        record: record > 0 && world.best > record ? words.record : null,
        opened,
      }),
    };
  }

  function hop(direction: Direction): void {
    if (world.end) {
      hurry(world);
      return;
    }
    if (requestHop(world, direction) !== 'blocked') return;
    notice = NOTICE_TIME;
    status.value = texts.blocked;
  }

  function input(event: InputEvent): void {
    if (outcome.value) return;
    if (event.type === 'action') {
      if (event.phase === 'up' || event.action === 'secondary') return;
      hop(event.action === 'primary' ? 'up' : event.action);
    } else if (event.type === 'swipe') {
      if (!swipeHandled) hop(event.direction);
      swipeHandled = false;
    } else if (event.phase === 'down') {
      const pad = padAt(event.x, event.y);
      gesture = { x: event.x, y: event.y, pad };
      if (pad) hop(pad);
    } else if (event.phase === 'cancel') {
      gesture = null;
    } else if (event.phase === 'up' && gesture) {
      const { x, y, pad } = gesture;
      gesture = null;
      swipeHandled = true;
      if (pad) return;
      const dx = event.x - x;
      const dy = event.y - y;
      if (Math.hypot(dx, dy) < TAP_SLOP) hop('up');
      else if (Math.abs(dx) >= Math.abs(dy) * STRAIGHT) hop(dx < 0 ? 'left' : 'right');
      else if (Math.abs(dy) >= Math.abs(dx) * STRAIGHT) hop(dy < 0 ? 'up' : 'down');
    }
  }

  function update(dt: number): void {
    if (outcome.value) return;
    swipeHandled = false;
    const { landings, lanterns } = world.tally;
    stepWorld(world, dt);
    stage.update(dt);
    const landed = world.tally.landings !== landings;
    // A hop kept for the landing can itself meet a closed way.
    if (landed) notice = world.hog.bump === null ? 0 : NOTICE_TIME;
    else notice = Math.max(0, notice - dt);
    solid?.follow(dt);
    camera += (world.hog.row - camera) * (1 - Math.exp(-6 * dt));
    if (!world.end && notice > 0) status.value = texts.blocked;
    else if (world.end || landed || !world.hog.hop) status.value = describe();
    best.value = world.best;
    if (world.best > 0) hint.value = '';
    // At once: the page can be closed at any time.
    if (world.tally.lanterns !== lanterns) keep();
    if (isOver(world)) outcome.value = conclude();
  }

  return {
    status,
    score: computed(() => best.value),
    outcome,
    hint,
    input,
    update,
    render(r) {
      const pressed = gesture?.pad ?? null;
      if (solid) solid.drawOver(r, pressed);
      else flat!.draw(r, r.reducedMotion ? world.hog.row : camera, pressed);
    },
    render3d: solid ? (r3) => solid.draw(r3) : undefined,
    dispose() {
      gesture = null;
      if (!outcome.peek()) keep();
    },
  };
}

const module: GameModule = { meta, create };
export default module;
