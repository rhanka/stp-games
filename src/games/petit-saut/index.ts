import { computed, signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { padAt, VIEW } from './layout';
import { createWorld, type Direction, isOver, requestHop, rowAt, stepWorld, type World } from './rules';
import { drawScene } from './view';

const meta: GameMeta = {
  id: 'petit-saut',
  title: 'Petit Saut',
  summary: 'Aide un petit hérisson à traverser prés, chemins et ruisseaux, un saut à la fois.',
  learning: 'Observer un rythme, anticiper un déplacement et choisir le bon moment pour agir.',
  rules: [
    'Touche le décor pour sauter en avant.',
    'Glisse le doigt, ou utilise les boutons fléchés, pour choisir la direction.',
    'Sur un chemin, passe entre les charrettes.',
    'Sur un ruisseau, saute de tronc en tronc : ils te portent.',
    'Dans la prairie, rien ne presse : prends le temps de regarder.',
    'Le score est la rangée la plus lointaine atteinte.',
  ],
  players: 1,
  view: VIEW,
  options: [
    {
      id: 'rythme',
      label: 'Rythme',
      choices: [{ value: 'calme', label: 'Calme' }, { value: 'vif', label: 'Vif' }],
      default: 'calme',
    },
  ],
};

/** A shorter drag counts as a tap. */
const TAP_SLOP = 16;

const AHEAD = {
  meadow: 'Devant : la prairie. Prends ton temps.',
  path: 'Devant : un chemin. Laisse passer la charrette, puis saute.',
  stream: 'Devant : un ruisseau. Saute sur un tronc.',
} as const;

const BLOCKED = 'Le passage est fermé de ce côté. Essaie une autre direction.';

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
  const status = signal(describe(world));
  const best = signal(0);
  const outcome = signal<Outcome | null>(null);
  /** Row at the camera; it glides after the hedgehog. */
  let camera = 0;
  let gesture: { x: number; y: number; pad: Direction | null } | null = null;
  /** The shell reports a swipe right after the pointer events that were already handled here. */
  let swipeHandled = false;

  function hop(direction: Direction): void {
    if (requestHop(world, direction) === 'blocked') status.value = BLOCKED;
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
      else if (Math.abs(dx) > Math.abs(dy)) hop(dx < 0 ? 'left' : 'right');
      else hop(dy < 0 ? 'up' : 'down');
    }
  }

  function update(dt: number): void {
    if (outcome.value) return;
    swipeHandled = false;
    const wasHopping = world.hog.hop !== null;
    const wasEnding = world.end !== null;
    stepWorld(world, dt);
    camera += (world.hog.row - camera) * (1 - Math.exp(-6 * dt));
    if (!wasEnding && (world.end || wasHopping)) status.value = world.hog.bump === null ? describe(world) : BLOCKED;
    best.value = world.best;
    if (isOver(world)) outcome.value = conclude(world);
  }

  return {
    status,
    score: computed(() => best.value),
    outcome,
    input,
    update,
    render: (r) => drawScene(r, world, r.reducedMotion ? world.hog.row : camera, gesture?.pad ?? null),
    dispose() {
      gesture = null;
    },
  };
}

const module: GameModule = { meta, create };
export default module;
