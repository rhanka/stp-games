import { computed, signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { worded } from '../../core/words';
import { FluidRenderer } from '../../gl3d/fluid';
import { FIELD_HEIGHT, HEDGE, layoutFor, mazeLayout, padAt, UPRIGHT, VIEW } from './layout';
import { createWorld, queueDirection, stepWorld, STIR_TIME, type Dir, type LevelId, type World } from './rules';
import type { Skin } from './skin';
import { texts, type Texts } from './texts';
import { drawScene } from './view';
import { createView3D } from './view3d';
import { LOOK } from './wait';

const meta: GameMeta = {
  id: 'labyrinthe',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  // One way at a time: a finger that rests would turn the firefly once more after an arrow.
  hands: 'one',
  categories: ['adresse', 'reflexion'],
  // The firefly and the moths fly by themselves, but two or three waves end the round.
  energy: 'lively',
  view: VIEW,
  wide: { height: VIEW.height },
  parts: { option: 'decor', only: ['foret'] },
  options: [
    {
      id: 'niveau',
      label: texts.level,
      choices: [
        { value: 'facile', label: texts.levels.easy },
        { value: 'moyen', label: texts.levels.medium },
        { value: 'difficile', label: texts.levels.hard },
      ],
      default: 'facile',
    },
    {
      id: 'decor',
      label: texts.setting,
      choices: [
        { value: 'jardin', label: texts.settings.garden },
        { value: 'foret', label: texts.settings.forest, ages: ['11-14', '15'] },
      ],
      default: 'jardin',
    },
    {
      id: 'vue',
      label: texts.view,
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

/** Seconds before the end of a rest: more than a late frame can add to the clock of the round. */
const NEARLY = 0.25;
/** Seconds after which it is said: a firefly that leaves almost at once needs no word. */
const SOON = 0.4;

const isDir = (value: string): value is Dir =>
  value === 'up' || value === 'down' || value === 'left' || value === 'right';

function conclude(world: World, say: Texts): Outcome {
  if (world.result === 'won') {
    return { result: 'won', score: world.score, message: say.wonOutcome };
  }
  return { result: 'lost', score: world.score, message: say.lostOutcome(world.totalCollected, world.score) };
}

function create(ctx: GameContext): GameInstance {
  const level: LevelId = ctx.options.niveau === 'moyen' || ctx.options.niveau === 'difficile' ? ctx.options.niveau : 'facile';
  const world = createWorld(ctx.random, level);
  const skin = (ctx.part as Skin | undefined) ?? null;
  const say: Texts = { ...texts, ...skin?.words };
  const solid = ctx.options.vue === '3d' ? createView3D(world, skin) : null;
  let layout = UPRIGHT;
  const status = signal(worded(say.ready));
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

  /** The 3D view still looks at the device, which can stop the pictures for a moment: nobody flies meanwhile. */
  let looking = solid !== null;
  let looked = 0;
  const waits = () => looking && looked < LOOK && world.phase === 'ready';
  /** The last way that was asked too early: the firefly takes it as soon as it can. */
  let asked: Dir | null = null;
  let askedFor = 0;
  /** Steps since the last picture. */
  let steps = 0;

  function turn(dir: Dir): void {
    asked = waits() ? dir : null;
    // Its arrow is lit at once, even when the firefly has to wait.
    if (asked) world.player.desired = asked;
    else queueDirection(world, dir);
  }

  function refreshStatus(): void {
    if (world.announce === 'bonusStart') {
      notice = say.bonusStart;
      noticeUntil = clock + NOTICE_TIME;
    } else if (world.announce === 'bonusEnd') {
      notice = say.bonusEnd;
      noticeUntil = clock + NOTICE_TIME;
    }
    if (world.phase === 'ready') status.value = asked && askedFor > SOON ? say.soon : worded(say.ready);
    else if (world.phase === 'caught' && world.caughtBy) status.value = say.caught(say.mothNames[world.caughtBy]);
    else if (world.phase === 'rest') {
      status.value = world.pending === 'nextWave' ? say.waveClear : say.respawn;
    } else if (world.phase === 'over') {
      status.value = world.result === 'won' ? say.wonStatus : say.lostStatus;
    } else if (clock < noticeUntil) status.value = notice;
    else if (world.announce === 'waveClear') status.value = say.waveClear;
    else if (world.lightsLeft !== lastLights) status.value = say.lightsLeft(world.lightsLeft);
    else if (lastPhase !== world.phase) status.value = say.lightsLeft(world.lightsLeft);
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
      const pad = padAt(event.x, event.y, layout);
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
    if (waits()) {
      looked += dt;
      // After a very long frame, the clock of the round is late: its last steps count for more.
      if (asked) askedFor += ++steps > 4 ? 4 * dt : dt;
    } else if (asked) turn(asked);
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
      if (endTimer >= END_TIME) outcome.value = conclude(world, say);
    }
  }

  return {
    status,
    score: computed(() => score.value),
    outcome,
    fit(shape) {
      layout = layoutFor(shape);
      solid?.fit(layout);
      // The arrow under a finger is no longer there.
      gesture = null;
    },
    field() {
      if (solid) return solid.field();
      if (!layout.wide) return [0, 0, VIEW.width, 0, VIEW.width, FIELD_HEIGHT, 0, FIELD_HEIGHT];
      const { x, y, width, height, cellX, cellY } = mazeLayout(world.maze.cols, world.maze.rows, layout);
      const [left, top, right, foot] = [x - (cellX * HEDGE) / 2, y - (cellY * HEDGE) / 2, x + width + (cellX * HEDGE) / 2, y + height + (cellY * HEDGE) / 2];
      return [left, top, right, top, right, foot, left, foot];
    },
    input,
    update,
    render(r) {
      const pressed = gesture?.pad ?? [...held].at(-1) ?? null;
      if (solid) solid.drawOver(r, pressed);
      else drawScene(r, world, pressed, layout, skin);
    },
    render3d: solid ? (r3) => {
      const looks = r3.settled === false;
      // It looks again after a lost WebGL context: with all its time. Known: not when the first look had run out of time without an answer.
      if (looks && !looking) looked = 0;
      looking = looks;
      steps = 0;
      solid.draw(r3);
      // The pictures become lighter while everybody is still: before the start, and in a rest until it is nearly over.
      r3.busy = outcome.peek() === null && !waits() && (world.phase !== 'rest' || world.restDuration - world.phaseTime < NEARLY);
    } : undefined,
    dispose() {
      gesture = null;
      held.clear();
    },
  };
}

const module: GameModule = {
  meta,
  create,
  scene: FluidRenderer,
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
