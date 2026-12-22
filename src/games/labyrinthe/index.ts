import { computed, signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { padAt, VIEW } from './layout';
import { createWorld, queueDirection, stepWorld, type Dir, type LevelId, type World } from './rules';
import { fr, type Texts } from './texts';
import { drawScene } from './view';
import { createView3D } from './view3d';

const texts: Texts = fr;

const meta: GameMeta = {
  id: 'labyrinthe',
  title: 'Labyrinthe de lucioles',
  summary: 'Guide une luciole dans un jardin de haies : ramasse les lumières et évite les phalènes endormies.',
  learning: 'S’orienter dans un labyrinthe, garder une direction en tête et reconnaître les habitudes de chacun.',
  rules: [
    'Glisse le doigt, touche une flèche du bas ou utilise les flèches du clavier : la luciole garde la direction jusqu’au prochain carrefour.',
    'Ramasse toutes les petites étoiles du jardin pour finir une vague. Il y en a trois vagues.',
    'Jeanne, la phalène rayée de pois, fonce toujours vers toi.',
    'Gaspard, la phalène à rayures, vise un peu devant toi : là où tu vas aller.',
    'Rosalie, la phalène à pois, se promène où bon lui semble ; Léopold, la phalène festonnée, ne s’approche que par petits bonds.',
    'La fleur de lune endort les phalènes quelques instants : ailes basses, yeux fermés, tu peux les attraper.',
    'Touché par une phalène éveillée, tu perds une vie. Trois vies, puis la nuit douce pour tout le monde.',
  ],
  players: 1,
  view: VIEW,
  options: [
    {
      id: 'niveau',
      label: 'Niveau',
      choices: [
        { value: 'facile', label: 'Facile' },
        { value: 'moyen', label: 'Moyen' },
        { value: 'difficile', label: 'Difficile' },
      ],
      default: 'facile',
    },
    {
      id: 'vue',
      label: 'Vue',
      choices: [
        { value: '2d', label: '2D' },
        { value: '3d', label: '3D' },
      ],
      default: '3d',
    },
  ],
};

/** A shorter drag counts as a tap. */
const TAP_SLOP = 14;
/** A drag segment turns once it is this long, in logical units, then the anchor moves on. */
const SEGMENT = 24;
/** Seconds of the last picture before the outcome is set. */
const END_TIME = 1.2;

const isDir = (value: string): value is Dir =>
  value === 'up' || value === 'down' || value === 'left' || value === 'right';

function conclude(world: World): Outcome {
  if (world.result === 'won') {
    return { result: 'won', score: world.score, message: texts.wonOutcome };
  }
  return { result: 'lost', score: world.score, message: texts.lostOutcome(world.collected, world.score) };
}

function create(ctx: GameContext): GameInstance {
  const level: LevelId = ctx.options.niveau === 'moyen' || ctx.options.niveau === 'difficile' ? ctx.options.niveau : 'facile';
  const world = createWorld(ctx.random, level);
  const solid = ctx.options.vue === '3d' ? createView3D(world) : null;
  const status = signal(texts.ready);
  const score = signal(world.score);
  const outcome = signal<Outcome | null>(null);
  const held = new Set<Dir>();
  let gesture: { x: number; y: number; anchorX: number; anchorY: number; pad: Dir | null; turned: boolean } | null = null;
  /**
   * The shell reports a swipe right after the pointer events already handled here.
   * When this gesture already turned the firefly, that swipe repeats it and is ignored.
   * A new pointer down clears the flag, so a fast swipe can never cost the next tap.
   */
  let swipeStale = false;
  let endTimer = 0;
  let lastLights = world.lightsLeft;
  let lastPhase = world.phase;

  function turn(dir: Dir): void {
    queueDirection(world, dir);
  }

  function refreshStatus(): void {
    if (world.phase === 'ready') status.value = texts.ready;
    else if (world.phase === 'caught' && world.caughtBy) status.value = texts.caught(texts.mothNames[world.caughtBy]);
    else if (world.phase === 'rest') {
      status.value = world.pending === 'nextWave' ? texts.waveClear : texts.respawn;
    } else if (world.phase === 'over') {
      status.value = world.result === 'won' ? texts.wonStatus : texts.lostStatus;
    } else if (world.announce === 'bonusStart') status.value = texts.bonusStart;
    else if (world.announce === 'bonusEnd') status.value = texts.bonusEnd;
    else if (world.announce === 'mothEaten') status.value = texts.mothEaten(world.announcePoints);
    else if (world.announce === 'waveClear') status.value = texts.waveClear;
    else if (world.lightsLeft !== lastLights) status.value = texts.lightsLeft(world.lightsLeft);
    else if (lastPhase !== world.phase) status.value = texts.lightsLeft(world.lightsLeft);
  }

  function input(event: InputEvent): void {
    if (outcome.value) return;
    if (event.type === 'action') {
      if (event.phase === 'up') {
        if (isDir(event.action)) held.delete(event.action);
        return;
      }
      if (isDir(event.action)) {
        held.add(event.action);
        swipeStale = false;
        turn(event.action);
      } else if (event.action === 'primary' && world.phase === 'ready') {
        turn(world.player.heading);
      }
      return;
    }
    if (event.type === 'swipe') {
      if (!swipeStale && !gesture) turn(event.direction);
      swipeStale = false;
      return;
    }
    if (event.phase === 'down') {
      swipeStale = false;
      const pad = padAt(event.x, event.y);
      gesture = { x: event.x, y: event.y, anchorX: event.x, anchorY: event.y, pad, turned: pad !== null };
      if (pad) turn(pad);
    } else if (event.phase === 'move') {
      if (!gesture) return;
      const dx = event.x - gesture.anchorX;
      const dy = event.y - gesture.anchorY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SEGMENT) return;
      const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
      turn(dir);
      gesture.anchorX = event.x;
      gesture.anchorY = event.y;
      gesture.turned = true;
    } else if (event.phase === 'cancel') {
      gesture = null;
    } else if (event.phase === 'up' && gesture) {
      const current = gesture;
      gesture = null;
      swipeStale = current.turned;
      if (current.pad || current.turned) return;
      if (Math.hypot(event.x - current.x, event.y - current.y) < TAP_SLOP && world.phase === 'ready') {
        turn(world.player.heading);
      }
    }
  }

  function update(dt: number): void {
    if (outcome.value) return;
    lastPhase = world.phase;
    stepWorld(world, dt);
    refreshStatus();
    lastLights = world.lightsLeft;
    score.value = world.score;
    if (world.phase === 'over') {
      endTimer += dt;
      if (endTimer >= END_TIME) outcome.value = conclude(world);
    }
  }

  return {
    status,
    score: computed(() => score.value),
    outcome,
    input,
    update,
    render(r) {
      const pressed = gesture?.pad ?? [...held].at(-1) ?? null;
      if (solid) solid.drawOver(r, pressed);
      else drawScene(r, world, pressed);
    },
    render3d: solid ? (r3) => solid.draw(r3) : undefined,
    dispose() {
      gesture = null;
      held.clear();
    },
  };
}

const module: GameModule = { meta, create };
export default module;
