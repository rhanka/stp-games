import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, GameShape, Outcome, TutorialStep } from '../../core/contract';
import { worded } from '../../core/words';
import { FluidRenderer } from '../../gl3d/fluid';
import { box } from './box';
import { createHand, VIEW } from './controls';
import { look } from './look';
import { createFlat } from './flat';
import { type Banner, drawRun, drawStation, drawThumb, layoutOf, nameOfTrick, touchedAt, UPRIGHT } from './hud';
import { clamp, DT } from './maths';
import type { Mode, Play, Run } from './mode';
import { allStars, HEROES, load, nothing, save } from './progress';
import { createRide, JUMP, type Level, REST, type Ride, step } from './rules';
import { createSounds } from './sounds';
import { createSlope, type Plan, type Slope } from './slope';
import { texts } from './texts';
import { createScene, type Scene } from './view3d';

/** Seconds at the finish, before the page tells the result. */
const AFTER = 2.6;
/** For the lessons: a wide, soft slope. `sky`: high in the air, waiting for the hand. */
const LESSON: Plan = { seed: 5, word: '.'.repeat(80), steep: 0.24, half: 14, sway: 14 };

const lesson = (index: number, prepared: string, action?: string): TutorialStep =>
  ({ ...texts.tutorial[index], start: { prepared, options: { niveau: 'facile' } }, ...(action && { action }) });

const meta: GameMeta = {
  id: 'poudre-d-escampette',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  view: VIEW,
  // The whole height of a phone held flat, near enough: one unit is then one CSS pixel, and the signs keep the size of a finger.
  wide: { height: 340 },
  categories: ['adresse'],
  educational: false,
  energy: 'very-lively',
  // The whole screen: a thumb plays from its very edge.
  fingers: 2,
  // The free ride: the ball always wins in the end.
  endless: true,
  parts: { option: 'mode', first: 'descente' },
  options: [
    { id: 'mode', label: texts.options.mode, default: 'descente', choices: (['descente', 'libre', 'jour'] as const).map((value) => ({ value, label: texts.modes[value] })) },
    { id: 'niveau', label: texts.options.level, default: 'facile', choices: (['facile', 'moyen', 'difficile'] as const).map((value) => ({ value, label: texts.levels[value] })) },
    { id: 'vue', label: texts.options.view, default: '3d', choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }] },
  ],
  tutorial: [lesson(0, 'slope', 'turned'), lesson(1, 'slope', 'jumped'), lesson(2, 'sky', 'spun'), lesson(3, 'slope')],
};

function createClassic(ctx: GameContext): GameInstance {
  const { prepared, did, options, part } = ctx;
  const mode = part as Mode;
  const level = options.niveau as Level;
  const solid = options.vue !== '2d';
  const learning = prepared !== undefined;
  // A lesson never reads nor writes what the player has won.
  const saved = learning ? nothing() : load();
  const runs = mode.runs(saved, level, () => ctx.random());
  let chosen = Math.max(0, runs.findIndex(({ id }) => id === saved.run));
  let hero = Math.max(0, HEROES.findIndex(({ id }) => id === saved.hero));
  const stars = allStars(saved);
  const missingHero = () => Math.max(0, HEROES[hero].needs - stars);

  let run!: Run;
  let slope!: Slope;
  let ride!: Ride;
  let scene: Scene | null = null;
  let play: Play | null = null;
  let clock = 0;
  let ended: Outcome | null = null;
  let left = AFTER;
  /** In the air, a lesson waits for the hand. */
  let frozen = false;
  let layout = UPRIGHT;
  let shape: Pick<GameShape, 'width' | 'height'> = VIEW;
  const flat = createFlat();
  const hand = createHand();
  const sounds = createSounds(ctx.sound);
  const command = { ...REST };
  const banner: Banner = { text: '', more: '', age: 0, gold: false };
  const status = signal(worded(texts.ready));
  const score = signal<number | null>(null);
  /** During a run, the banners and the signs say on the picture what the status says to a screen reader. */
  const written = signal(false);
  const tension = signal(0);
  /** Seconds since the last touch at the station, and whether the ball was told to be close. */
  let still = 0;
  let close = false;
  const outcome = signal<Outcome | null>(null);

  const board = () => (ride = createRide(slope, HEROES[hero].id, level));
  const show = (index: number) => {
    chosen = (index + runs.length) % runs.length;
    run = learning ? { ...runs[0], plan: LESSON, hour: 'morning' } : runs[chosen];
    slope = createSlope(run.plan);
    board();
    if (!solid) return;
    scene = createScene(ride, run.hour);
    scene.eye.fit(shape.width, shape.height);
  };
  const tell = (text: string, more = '', gold = false) => {
    Object.assign(banner, { text, more, gold, age: 0 });
    if (!learning) status.value = more ? `${text} ${more}` : text;
  };

  /** Why this start is refused, or nothing. */
  const shut = () => (run.missing ? `${run.name}. ${texts.locked(run.missing)}` : missingHero() ? `${texts.heroes[HEROES[hero].id][0]}. ${texts.locked(missingHero())}` : '');
  const start = () => {
    const reason = shut();
    if (reason) {
      ctx.sound?.('error');
      status.value = reason;
      return;
    }
    play = learning ? QUIET : mode.start(run, ride, level, saved);
    status.value = texts.going;
    written.value = !learning;
    score.value = 0;
    ctx.sound?.('step');
    if (learning) return;
    saved.hero = HEROES[hero].id;
    if (runs.length > 1) saved.run = run.id;
    save(saved);
  };
  const choose = (index: number, who: number) => {
    ctx.sound?.('tap');
    if (who !== hero) {
      hero = (who + HEROES.length) % HEROES.length;
      board();
    } else if (runs.length > 1) show(index);
    status.value = shut() || `${run.name}, ${texts.heroes[HEROES[hero].id][0]}. ${worded(texts.ready)}`;
  };

  show(chosen);
  if (learning) {
    start();
    if (prepared === 'sky') {
      const { rider } = ride;
      Object.assign(rider, { s: 60, x: slope.centre(60), vs: 17, air: true, vy: 6.5, flight: 1 });
      rider.y = slope.ground(rider.x, 60) + 5.5;
      frozen = true;
    }
  }

  function read(now: Play) {
    for (const event of ride.events) {
      if (event.type === 'land' && event.trick) tell(nameOfTrick(event.trick), `+${event.trick.points}`, true);
      else if (event.type === 'fall') tell(texts.oops[ride.falls % texts.oops.length]);
      else if (event.type === 'wobble') tell(texts.shaky);
      else if (event.type === 'gate') {
        if (!event.passed) tell(texts.missed);
        if (!learning) status.value = event.passed ? now.small : `${texts.missed}. ${now.small}`;
      }
      else if (event.type === 'jump' && command.jump) did?.('jumped');
    }
    if (now.news) tell(now.news, '', true);
    if (now.danger > 0.75 && !close) status.value = texts.close;
    close = now.danger > (close ? 0.5 : 0.75);
    if (!did || !hand.pulled) return;
    did(ride.rider.air && ride.rider.flight > JUMP ? 'spun' : 'turned');
    hand.pulled = false;
  }

  return {
    status, written, score, outcome, tension,
    // A run ends by itself. The free ride can stop when the skier goes straight on the snow, with the ball far behind.
    atRest: () => (play ? play.ball !== null && !ended && !outcome.peek() && !ride.rider.air && ride.rider.fall === 0 && Math.abs(command.steer) < 0.3 && play.danger < 0.4 : still > 0.5),
    input(event) {
      if (outcome.peek()) return;
      still = 0;
      if (play) {
        // In signs, so that a pull is as long for the thumb on any screen.
        hand.input(event.type === 'pointer' ? { ...event, x: event.x / layout.unit, y: event.y / layout.unit } : event);
        return;
      }
      if (event.type === 'action' && event.phase === 'down') {
        const { action } = event;
        if (action === 'primary') start();
        else if (action !== 'secondary') choose(chosen + Number(action === 'right') - Number(action === 'left'), hero + Number(action === 'down') - Number(action === 'up'));
      } else if (event.type === 'pointer' && event.phase === 'down') {
        const touched = touchedAt(layout, event.x, event.y);
        if (touched === 'go') start();
        else if (touched) choose(chosen + Number(touched === 'run+') - Number(touched === 'run-'), hero + Number(touched === 'hero+') - Number(touched === 'hero-'));
      }
    },
    update(dt) {
      if (outcome.peek()) return;
      clock += dt;
      banner.age += dt;
      still += dt;
      if (banner.age > 1.5) banner.text = '';
      if (frozen && !hand.busy && !hand.pulled) return;
      frozen = false;
      if (play) {
        hand.step(command, ride.rider.air);
        if (command.spin || command.flip) command.grab = false;
        step(ride, command);
        play.step(ride);
        sounds(ride, play);
        read(play);
        score.value = play.score(ride);
        tension.value = clamp(slope.length === Infinity ? play.danger : ride.rider.s / slope.length, 0, 1);
        ended ??= play.end(ride, saved);
        if (ended && (left -= DT) <= 0) outcome.value = ended;
      }
      scene?.step(ride, dt, play);
    },
    fit(next) {
      shape = next;
      layout = layoutOf(next);
      flat.fit(next.width, next.height);
      scene?.eye.fit(next.width, next.height);
    },
    field: () => (scene ? scene.eye.field(ride) : flat.field()),
    render(r) {
      if (!scene) flat.draw(r, ride, run.hour, play, clock, mode);
      if (!play) drawStation(r, layout, run, runs.length, HEROES[hero].id, missingHero());
      else {
        drawRun(r, layout, ride, play, banner);
        drawThumb(r, layout, hand.ring);
      }
    },
    ...(solid && { render3d: (r3) => scene!.draw(r3, ride, play, mode) }),
    dispose: () => hand.release(),
  };
}

/** A lesson has no goal, and no end. */
const QUIET: Play = { ghost: null, ball: null, danger: 0, large: '', small: '', news: null, step() {}, score: () => 0, end: () => null };

/** Per-run release switches for the teen mountain runs (release order: combe -> bosses -> park). */
const TEEN_RUNS = { combe: true, bosses: false, park: false } as const;
type TeenMode = keyof typeof TEEN_RUNS;
const CLASSIC_MODES = ['descente', 'libre', 'jour'] as const;
const TEEN_MODES: readonly TeenMode[] = (['combe', 'bosses', 'park'] as const).filter((mode) => TEEN_RUNS[mode]);

const { alpine } = texts;
const alpineLesson = (
  steps: readonly { text: string; keys?: string }[],
  specs: readonly (readonly [string, string?])[],
): TutorialStep[] => steps.map((step, i) => ({
  ...step,
  ...(specs[i]?.[0] && { start: { prepared: specs[i][0] } }),
  ...(specs[i]?.[1] && { action: specs[i][1] }),
}));

const sharedTeenMeta: Partial<GameMeta> = {
  fingers: undefined, hands: 'one', endless: undefined, transientRound: true,
  upright: { width: 360 }, around: true,
  look: { ...look, music: undefined, effects: true },
};

const allTeenPartMeta: Readonly<Record<TeenMode, Partial<GameMeta>>> = {
  combe: {
    ...sharedTeenMeta,
    summary: alpine.summary,
    rules: [...alpine.rules, alpine.combeExtra],
    tutorial: alpineLesson(alpine.combeLesson, [['lesson:steer', 'turned'], ['lesson:jump', 'jumped'], ['lesson:trick', 'tricked'], ['lesson:steer']]),
  },
  bosses: {
    ...sharedTeenMeta,
    summary: alpine.bossesSummary,
    rules: [...alpine.rules, alpine.bossesExtra],
    tutorial: alpineLesson(alpine.bossesLesson, [['lesson:absorb', 'absorbed'], ['lesson:steer', 'turned'], ['lesson:trick', 'tricked'], ['lesson:absorb']]),
  },
  park: {
    ...sharedTeenMeta,
    summary: alpine.parkSummary,
    rules: [...alpine.rules, alpine.parkExtra],
    tutorial: alpineLesson(alpine.parkLesson, [['lesson:jump', 'jumped'], ['lesson:trick', 'tricked'], ['lesson:rail', 'railed'], ['lesson:jump']]),
  },
};

const teenPartMeta: Readonly<Record<string, Partial<GameMeta>>> = Object.fromEntries(
  TEEN_MODES.map((mode) => [mode, allTeenPartMeta[mode]]),
);

const teenLabels: Readonly<Record<TeenMode, string>> = {
  combe: alpine.mountain,
  bosses: alpine.bosses,
  park: alpine.park,
};

const teenChoices = TEEN_MODES.map((value) => ({ value, label: teenLabels[value] }));

const teenOptions = TEEN_MODES.length > 0 ? [
  { ...meta.options![0], choices: [...meta.options![0].choices, ...teenChoices] },
  { ...meta.options![1], when: { option: 'mode', value: CLASSIC_MODES[0], more: CLASSIC_MODES.slice(1) } },
  {
    id: 'materiel', label: alpine.gear, default: 'skis', remember: true as const,
    when: { option: 'mode', value: TEEN_MODES[0], ...(TEEN_MODES.length > 1 ? { more: TEEN_MODES.slice(1) } : {}) },
    choices: [{ value: 'skis', label: alpine.skis }, { value: 'board', label: alpine.board }],
  },
  meta.options![2],
] : meta.options!;

const teenMeta: Partial<GameMeta> = TEEN_MODES.length > 0 ? {
  parts: { option: 'mode', first: 'descente', meta: teenPartMeta },
  options: teenOptions,
} : {};

const variants = new WeakMap<GameModule, [GameModule?, GameModule?]>();
const module: GameModule = {
  meta: {
    ...meta,
    ...teenMeta,
  },
  forAge(age, loaded) {
    const teen = TEEN_MODES.length > 0 && age !== '3-6' && age !== '7-10';
    let pages = variants.get(loaded);
    if (!pages) variants.set(loaded, pages = []);
    return pages[Number(teen)] ??= { ...loaded, meta: { ...loaded.meta, ...(teen ? teenMeta : meta) } };
  },
  create(ctx) {
    const mode = ctx.options.mode;
    if (mode === 'combe' || mode === 'bosses' || mode === 'park') {
      if (!TEEN_RUNS[mode]) throw new Error(`Run ${mode} is disabled`);
      return (ctx.part as (context: GameContext) => GameInstance)(ctx);
    }
    return createClassic(ctx);
  },
  scene: FluidRenderer,
  cover: { box, area: { x: 0, y: 40, size: 336 }, play({ press, wait }) { press('primary'); wait(3.4); } },
};
export default module;
