import { computed, signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { padAt, VIEW } from './layout';
import { createWorld, type Direction, isOver, requestHop, rowAt, stepWorld, type World } from './rules';
import { drawScene } from './view';
import { createView3D } from './view3d';

const meta: GameMeta = {
  id: 'petit-saut',
  title: 'Petit Saut',
  summary: 'Aide un petit hérisson à traverser des prés, des chemins et des ruisseaux, un saut à la fois.',
  learning: 'Observer un rythme, anticiper un déplacement et choisir le bon moment pour agir.',
  rules: [
    'Touche le décor, ou presse Entrée, pour sauter en avant.',
    'Glisse le doigt, ou utilise les flèches, pour choisir la direction.',
    'Sur un chemin, passe entre les charrettes.',
    'Sur un ruisseau, saute de tronc en tronc : ils te portent.',
    'Dans la prairie, rien ne presse : prends le temps de regarder.',
    'Le score est la rangée la plus lointaine atteinte.',
  ],
  players: 1,
  view: VIEW,
  // Carts and logs move, always more of them, and one bump ends the round.
  energy: 'very-lively',
  endless: true,
  options: [
    {
      id: 'rythme',
      label: 'Rythme',
      choices: [{ value: 'calme', label: 'Calme' }, { value: 'vif', label: 'Vif' }],
      default: 'calme',
    },
    {
      id: 'vue',
      label: 'Vue',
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

// Every status fits on one line at 360 px: 38 characters at most.

const AHEAD = {
  meadow: 'Prairie devant : un endroit sûr.',
  path: 'Chemin devant : évite les charrettes.',
  stream: 'Ruisseau devant : saute sur un tronc.',
} as const;

const BLOCKED = 'Passage fermé : essaie un autre côté.';

function describe(world: World): string {
  if (world.end) return world.end.cause === 'cart' ? 'Le hérisson se met en boule.' : 'Plouf ! Le hérisson flotte en boule.';
  return AHEAD[rowAt(world, world.hog.row + 1).kind];
}

function conclude(world: World): Outcome {
  const { best } = world;
  const start = world.end?.cause === 'water'
    ? 'Plouf ! Le hérisson flotte, tout va bien.'
    : 'Bien à l’abri dans sa boule, le hérisson fait une pause.';
  const reached = best === 0 ? 'La balade commence à peine.' : `Tu as traversé ${best} rangée${best > 1 ? 's' : ''}.`;
  return { result: 'finished', score: best, message: `${start} ${reached}` };
}

function create(ctx: GameContext): GameInstance {
  const world = createWorld(ctx.random, ctx.options.rythme === 'vif' ? 'vif' : 'calme');
  const solid = ctx.options.vue === '3d' ? createView3D(world) : null;
  const status = signal(describe(world));
  const best = signal(0);
  const outcome = signal<Outcome | null>(null);
  /** Row at the camera; it glides after the hedgehog. */
  let camera = 0;
  let gesture: { x: number; y: number; pad: Direction | null } | null = null;
  /** The shell reports a swipe right after the pointer events that were already handled here. */
  let swipeHandled = false;
  /** Seconds left for the message about a closed way. */
  let notice = 0;

  function hop(direction: Direction): void {
    if (requestHop(world, direction) !== 'blocked') return;
    notice = NOTICE_TIME;
    status.value = BLOCKED;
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
    const { hop: before } = world.hog;
    stepWorld(world, dt);
    const landed = before !== null && world.hog.hop !== before;
    // A hop kept for the landing can itself meet a closed way.
    if (landed) notice = world.hog.bump === null ? 0 : NOTICE_TIME;
    else notice = Math.max(0, notice - dt);
    solid?.follow(dt);
    camera += (world.hog.row - camera) * (1 - Math.exp(-6 * dt));
    if (!world.end && notice > 0) status.value = BLOCKED;
    else if (world.end || landed || !world.hog.hop) status.value = describe(world);
    best.value = world.best;
    if (isOver(world)) outcome.value = conclude(world);
  }

  return {
    status,
    score: computed(() => best.value),
    outcome,
    input,
    update,
    atRest: () => !world.end && !world.hog.hop && rowAt(world, world.hog.row).kind === 'meadow',
    render(r) {
      const pressed = gesture?.pad ?? null;
      if (solid) solid.drawOver(r, pressed);
      else drawScene(r, world, r.reducedMotion ? world.hog.row : camera, pressed);
    },
    render3d: solid ? (r3) => solid.draw(r3) : undefined,
    dispose() {
      gesture = null;
    },
  };
}

const module: GameModule = { meta, create };
export default module;
