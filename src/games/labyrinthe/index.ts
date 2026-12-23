import { computed, signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { worded } from '../../core/words';
import { SceneRenderer } from '../../gl3d/renderer';
import { padAt, VIEW } from './layout';
import { createWorld, queueDirection, stepWorld, STIR_TIME, type Dir, type LevelId, type World } from './rules';
import { fr, type Texts } from './texts';
import { drawScene } from './view';
import { createView3D } from './view3d';

const texts: Texts = fr;

const meta: GameMeta = {
  id: 'labyrinthe',
  title: 'Labyrinthe de lucioles',
  summary: 'Guide une luciole dans un jardin de haies : ramasse les lumières et évite les phalènes éveillées.',
  learning: 'S’orienter dans un labyrinthe, garder une direction en tête et reconnaître les habitudes de chacun.',
  rules: [
    [
      'Glisse le doigt ou touche une flèche du bas : la luciole garde la direction jusqu’au prochain carrefour.',
      'Utilise les flèches du clavier : la luciole garde la direction jusqu’au prochain carrefour.',
    ],
    'Ramasse toutes les petites étoiles du jardin pour finir une vague. Il y a deux vagues en Facile, trois en Moyen et en Difficile.',
    'Chaque lumière vaut un point, chaque fleur du soir deux points et chaque vague finie cinq points de plus.',
    'Margot, la phalène aux gros pois sombres, garde les lumières : elle vole vers la lumière non ramassée la plus proche d’elle, pas directement vers toi. Mais elle s’ennuie vite : après quelques secondes au-dessus d’une lumière, elle s’envole au loin, et tu peux la ramasser tranquillement.',
    'Oscar, la phalène aux grosses rayures claires, suit ta piste parfumée, avec quelques cases de retard sur tes pas.',
    'Rosalie, la phalène aux grosses taches sombres, se promène vers un endroit du jardin choisi au loin, sans te chercher.',
    'Mira, la phalène aux ailes festonnées, guette les fleurs du soir et tourne autour d’elles. Elle s’ennuie aussi : après quelques secondes, elle s’envole au loin et laisse la place libre.',
    'La fleur du soir endort toutes les phalènes éveillées, sur place, quelques instants : elles ne bougent plus, tu peux passer sans risque. Juste avant leur réveil, leurs ailes tremblent. Puis elles repartent dans leur sens.',
    'Touché par une phalène éveillée, tu perds une vie. Trois vies au départ, une vie rendue à chaque vague finie, puis la nuit douce pour tout le monde.',
  ],
  players: 1,
  // One way at a time: a finger that rests would turn the firefly once more after an arrow.
  hands: 'one',
  categories: ['adresse', 'reflexion'],
  // The firefly and the moths fly by themselves, but two or three waves end the round.
  energy: 'lively',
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
/** Seconds a flower message stays up, long enough for a child to read it. */
const NOTICE_TIME = 1.4;

const isDir = (value: string): value is Dir =>
  value === 'up' || value === 'down' || value === 'left' || value === 'right';

function conclude(world: World): Outcome {
  if (world.result === 'won') {
    return { result: 'won', score: world.score, message: texts.wonOutcome };
  }
  return { result: 'lost', score: world.score, message: texts.lostOutcome(world.totalCollected, world.score) };
}

function create(ctx: GameContext): GameInstance {
  const level: LevelId = ctx.options.niveau === 'moyen' || ctx.options.niveau === 'difficile' ? ctx.options.niveau : 'facile';
  const world = createWorld(ctx.random, level);
  const solid = ctx.options.vue === '3d' ? createView3D(world) : null;
  const status = signal(worded(texts.ready));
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
  let clock = 0;
  let notice = '';
  let noticeUntil = -1;

  function turn(dir: Dir): void {
    queueDirection(world, dir);
  }

  function refreshStatus(): void {
    if (world.announce === 'bonusStart') {
      notice = texts.bonusStart;
      noticeUntil = clock + NOTICE_TIME;
    } else if (world.announce === 'bonusEnd') {
      notice = texts.bonusEnd;
      noticeUntil = clock + NOTICE_TIME;
    }
    if (world.phase === 'ready') status.value = worded(texts.ready);
    else if (world.phase === 'caught' && world.caughtBy) status.value = texts.caught(texts.mothNames[world.caughtBy]);
    else if (world.phase === 'rest') {
      status.value = world.pending === 'nextWave' ? texts.waveClear : texts.respawn;
    } else if (world.phase === 'over') {
      status.value = world.result === 'won' ? texts.wonStatus : texts.lostStatus;
    } else if (clock < noticeUntil) status.value = notice;
    else if (world.announce === 'waveClear') status.value = texts.waveClear;
    else if (world.lightsLeft !== lastLights) status.value = texts.lightsLeft(world.lightsLeft);
    else if (lastPhase !== world.phase) status.value = texts.lightsLeft(world.lightsLeft);
  }

  /** What the last step brings. The lights are silent: there is one at each place. */
  function hear(asleep: number): void {
    if (world.announce === 'waveClear') ctx.sound?.('step');
    else if (world.phase === 'caught' && lastPhase !== 'caught') ctx.sound?.('error');
    else if (world.announce === 'bonusStart') ctx.sound?.('pickup');
    // The moths stir, and soon fly again.
    else if (asleep > STIR_TIME && world.bonusTimeLeft <= STIR_TIME) ctx.sound?.('warn');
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
      // A held pad press turns at once, like a held arrow key: the wish is
      // remembered until the next opening. A slide starting on the pad can
      // still take over with its own direction once it stretches out.
      if (pad) turn(pad);
      gesture = { x: event.x, y: event.y, anchorX: event.x, anchorY: event.y, pad, turned: false };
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
      gesture.pad = null;
    } else if (event.phase === 'cancel') {
      gesture = null;
    } else if (event.phase === 'up' && gesture) {
      const current = gesture;
      gesture = null;
      swipeStale = current.turned || current.pad !== null;
      if (current.turned) return;
      if (current.pad) {
        // Released on the pad: the direction was already taken on the press,
        // and the shell's copy of this gesture as a swipe is stale, so it
        // cannot steal the next tap.
        return;
      }
      if (Math.hypot(event.x - current.x, event.y - current.y) < TAP_SLOP && world.phase === 'ready') {
        turn(world.player.heading);
      }
    }
  }

  function update(dt: number): void {
    if (outcome.value) return;
    clock += dt;
    const asleep = world.bonusTimeLeft;
    stepWorld(world, dt);
    hear(asleep);
    refreshStatus();
    lastPhase = world.phase;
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

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  // The catalogue picture, in 2D like every one: the firefly takes a turn, and the first moth to wake flies across the garden.
  cover: {
    seed: 9,
    area: { x: 24, y: 36, size: 246 },
    play({ press, wait }) {
      press('right');
      wait(9);
      press('left');
      wait(1);
      press('up');
      wait(1.6);
    },
  },
};
export default module;
