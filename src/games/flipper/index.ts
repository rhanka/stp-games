import { batch, computed, signal } from '@preact/signals';
import type { Chapter, GameContext, GameInstance, GameModule, LateView, Outcome, ShownView, TutorialStep } from '../../core/contract';
import { worded } from '../../core/words';
import { createHands, waits } from './hands';
import { FLAT, type TablePart } from './part';
import { type Ball, compile } from './physics';
import { ORIGIN, UNIT, VIEW } from './place';
import { SteelRenderer } from './steel3d';
import { createRound } from './rules';
import { READY } from './tables/ready';
import { texts as TEXTS } from './texts';
import type { View2D } from './view2d';
import { createView3D } from './view3d';

/** Seconds: what is said when a step is done, a ball that comes back or is lost, then the wait before the end. */
const DONE = 3.4;
const NEWS = 2;
const OVER = 0.6;
/** From 3D to 2D and back: the ball waits. */
const CROSSING = 0.25;
/** Seconds that the balls of one round wait at the most, all together, while the 3D view finds the pictures that the device can draw. */
const LOOK = 2;
/** Seconds after which it is said: a ball that leaves almost at once needs no word. */
const SOON = 0.4;

/**
 * Tutorial scenes with a ball that plays. The ball that rolls down a lane, or falls in the middle, comes back to the same place when it is
 * lost. That of `goal` stands still on the right flipper until a flipper rises: at that very place, any touch sends it to the first goal. A table
 * whose first goal is elsewhere brings its own: `aim` in part.ts.
 */
const SCENES: Readonly<Record<string, Partial<Ball>>> = {
  left: { x: -3.7, z: 14.6, vz: 2 },
  right: { x: 2.9, z: 14.6, vz: 2 },
  goal: { x: 0.401, z: 18.594, vx: -7.35, vz: 4.45 },
  push: { x: -0.6, z: 9, vz: -6 },
};

const step = (index: number, prepared: string, target: TutorialStep['target'], action: string, options = {}): TutorialStep =>
  ({ ...TEXTS.tutorial[index], start: { prepared, options }, target, action });

function create(ctx: GameContext): GameInstance {
  const { options, prepared, did } = ctx;
  const { table, story, scene: scenery, flat: picture, sounds, aim } = ctx.part as TablePart;
  // The tutorial's staged shots are calibrated for the slower practice physics.
  const world = compile(table, did ? 'calm' : 'classic');
  const round = createRound(world, Math.floor(ctx.random() * 2 ** 31), did !== undefined);
  const { sim } = round;
  let listen: (() => void) | undefined;
  let show: ReturnType<NonNullable<typeof FLAT.show>> | undefined;
  const flatAt = (x: number, _y: number, z: number, out: [number, number]) => {
    out[0] = ORIGIN.x + UNIT * x;
    out[1] = ORIGIN.y + UNIT * z;
    return true;
  };
  // Both follow the round, so that each one is right as soon as it is shown. The flat one comes in a file of its own.
  let flat: View2D | null = null;
  let file: 'absent' | 'coming' | 'failed' = 'absent';
  const late = signal<LateView | null>(null);
  const tellLate = () => {
    late.value = flat || wanted === 0 || file === 'absent' ? null : { phase: file, held: ink === 1 };
  };
  /** Makes the flat view, or asks for its file. */
  const bring = () => {
    if (!flat && FLAT.make) flat = FLAT.make(round, picture);
    if (!flat && file !== 'coming') {
      file = 'coming';
      (ctx.later?.() ?? Promise.reject(new Error('no flat view'))).then(bring).catch((error) => {
        console.warn('The flat view has not come.', error);
        file = 'failed';
        tellLate();
        if (ink === 1) return;
        // The player stays in the view that is there.
        wanted = 0;
        shown.value = nameOf();
      });
    }
    tellLate();
  };
  const solid = createView3D(round, scenery);
  /** How much of the flat view is over the one in 3D, from 0 to 1, and where it goes. */
  let ink = options.vue === '2d' ? 1 : 0;
  let wanted = ink;
  let calm = false;
  const nameOf = (): ShownView => (ink === 0 ? '3d' : ink === 1 ? '2d' : 'both');
  const shown = signal<ShownView>(nameOf());
  /** The table never turns. */
  const moved = signal(false);
  bring();

  /** The 3D view still looks at the device, which can stop the pictures for a moment: no ball rolls meanwhile. */
  let looking = false;
  let looked = 0;
  const held = () => looking && ink < 1 && looked < LOOK;
  /** A pull that was let go too early: the ball leaves as soon as it can. */
  let asked: number | null = null;
  let askedFor = 0;
  /** Steps since the last picture. */
  let steps = 0;
  const launch = (pull: number) => {
    if (asked === null) askedFor = 0; // the wait of another pull
    asked = held() && waits(sim) ? pull : null;
    return asked === null && sim.launch(pull);
  };

  const hands = createHands({
    sim: { balls: sim.balls, hold: sim.hold, launch, nudge(dx, dz) {
      const pushed = sim.nudge(dx, dz);
      if (pushed) {
        flat?.push(dx, dz);
        solid.push(dx, dz);
      }
      return pushed;
    } },
    together: options.doigts === 'ensemble',
    launched: () => did?.('launched'),
    pushed: () => did?.('pushed'),
  });

  const aims = prepared === 'goal' ? aim : undefined;
  const scene = prepared === undefined ? undefined : aims?.ball ?? SCENES[prepared];
  /** The world waits for the first flipper. */
  let frozen = false;
  const setScene = () => {
    sim.balls.length = 0;
    sim.add(scene);
    round.save = Infinity; // a lost ball comes back, as often as it takes
    frozen = prepared === 'goal';
  };
  if (scene) setScene();

  const total = round.balls;
  /** A sentence that takes the place of the usual one for some seconds. */
  const news = { text: '', left: 0 };
  const praise = { text: '', left: 0 };
  const celebration = { text: '', left: 0 };
  let end = OVER;
  const risen = [false, false];

  const stepText = () => story.steps[table.story[round.step].id];
  const statusNow = () => {
    if (asked !== null && askedFor > SOON) return TEXTS.status.soon;
    if (celebration.left > 0) return celebration.text;
    if (news.left > 0) return news.text;
    if (round.final > 0 && show?.final) return show.final;
    if (waits(sim)) return worded(TEXTS.status.ready(total - round.balls + 1, total));
    return TEXTS.status.step(stepText().name, doneNow(), round.total);
  };
  const doneNow = () => round.total - round.left.reduce((sum, { count }) => sum + count, 0);
  const chapterNow = (): Chapter => ({ name: stepText().name, count: `${doneNow()}/${round.total}` });
  const hintNow = () => {
    if (praise.left > 0) return praise.text;
    const { goal } = stepText();
    if (typeof goal === 'string') return goal;
    return goal[Math.max(0, round.left.findIndex(({ count }) => count > 0))];
  };
  const status = signal(statusNow());
  const hint = signal(hintNow());
  const score = signal<number | null>(0);
  const chapter = signal(chapterNow());
  const outcome = signal<Outcome | null>(null);
  const stars = signal(0);
  const loose = signal(false);

  const say = (what: typeof news, text: string, seconds: number) => {
    what.text = text;
    what.left = seconds;
  };
  function read() {
    for (const e of round.events) {
      if (e.type === 'saved') {
        if (scene) setScene();
        else say(news, TEXTS.status.saved, NEWS);
      } else if (e.type === 'lost' && round.balls > 0) say(news, TEXTS.status.lost(round.balls), NEWS);
      else if (e.type === 'loose' && !round.told && show?.loose) say(news, show.loose, NEWS);
      else if (e.type === 'goal') did?.('goal');
      else if (e.type === 'step') say(praise, story.steps[table.story[e.step].id].done ?? '', DONE);
      else if (e.type === 'told') say(praise, story.told, DONE);
      else if (e.type === 'story-bonus') say(celebration, TEXTS.storyBonus(e.points), DONE);
    }
  }

  return {
    status, score, hint, chapter, outcome, stars,
    // The table of the round, for the music of the place: `musicAt` in look.ts.
    place: table.id,
    atRest: () => !round.over && !round.loose && asked === null && hands.pull === null && waits(sim),
    tension: computed(() => (loose.value ? 1 : chapter.value && round.step / table.story.length)),
    input(event) {
      if (outcome.peek()) return;
      if (event.type === 'action') hands.key(event.action, event.phase);
      else if (event.type === 'swipe') hands.swipe(event.direction);
      else {
        const { phase, x, y, finger = 0 } = event;
        if (phase === 'down') hands.down(finger, x, y);
        else if (phase === 'move') hands.move(finger, x, y);
        else hands.up(finger, x, y, phase === 'cancel');
      }
    },
    between: solid.between,
    update(dt) {
      solid.before();
      if (late.peek()?.held) return;
      if (ink !== wanted && (flat || wanted === 0)) {
        const step = calm ? 1 : dt / CROSSING;
        ink = wanted > ink ? Math.min(1, ink + step) : Math.max(0, ink - step);
        shown.value = nameOf();
        if (ink !== wanted) return;
      }
      if (outcome.peek()) return;
      hands.update(dt);
      if (held()) {
        looked += dt;
        // After a very long frame, the clock of the round is late: its last steps count for more.
        if (asked !== null) askedFor += ++steps > 4 ? 4 * dt : dt;
        if (!waits(sim)) return;
      } else if (asked !== null && launch(asked)) {
        asked = null;
        did?.('launched');
      }
      if (frozen && !sim.flippers.some(({ held }) => held)) return;
      frozen = false;
      round.update();
      listen ??= FLAT.sounds?.(ctx, round, (id) => world.byId[id]?.kind, sounds);
      listen?.();
      show ??= FLAT.show?.(round);
      flat?.see();
      solid.see();
      show?.see();
      flat?.update(dt);
      solid.update(dt);
      show?.update(dt);
      news.left = Math.max(0, news.left - dt);
      praise.left = Math.max(0, praise.left - dt);
      celebration.left = Math.max(0, celebration.left - dt);
      read();
      for (const n of [0, 1]) {
        const up = sim.flippers[n].a > 0;
        if (up && !risen[n]) did?.(n ? 'right' : 'left');
        risen[n] = up;
      }
      status.value = statusNow();
      hint.value = hintNow();
      batch(() => {
        score.value = round.score;
        stars.value = Math.min(3, round.stories);
      });
      loose.value = round.loose;
      const now = chapterNow();
      if (now.name !== chapter.peek().name || now.count !== chapter.peek().count) chapter.value = now;
      if (round.over && (end -= dt) <= 0) {
        outcome.value = { result: 'lost', message: TEXTS.ended(stepText().name), score: round.score };
      }
    },
    render(r) {
      calm = r.reducedMotion;
      if (ink > 0 && flat) {
        if (ink < 1) r.opacity(ink);
        flat.render(r, hands.pull);
        if (ink < 1) r.opacity(1);
      }
      if (ink === 0 || ink === 1) show?.flat(r, ink === 1 ? flatAt : solid.at);
    },
    render3d(r3) {
      calm = r3.reducedMotion;
      looking = r3.settled === false;
      steps = 0;
      solid.render(r3, hands.pull ?? asked);
      r3.busy = !held() && !waits(sim) && outcome.peek() === null;
    },
    target3d: (target) => (shown.peek() === '2d' ? aims?.target ?? null : solid.seen(aims?.target ?? target)),
    view: {
      shown, moved, late,
      ask: bring,
      turn(event) {
        if (!('key' in event) || event.key !== 'switch' || event.phase !== 'down') return;
        wanted = 1 - wanted;
        if (wanted === 0 && !flat) ink = 0; // there is nothing to cross from
        if (wanted === 1) bring();
        else tellLate();
        shown.value = ink === wanted ? nameOf() : 'both'; // both are drawn from the next frame on
      },
      show(view) {
        ink = wanted = view === '2d' ? 1 : 0;
        if (wanted === 1) bring();
        else tellLate();
        shown.value = view;
      },
    },
    dispose: () => {},
  };
}

const storyOption = { id: 'table', remember: true as const, label: TEXTS.options.table, default: READY[0].value, choices: [...READY] };

const module: GameModule = {
  meta: {
    id: 'flipper',
    title: TEXTS.title,
    summary: TEXTS.summary,
    learning: TEXTS.learning,
    rules: [...TEXTS.rules],
    credits: [
      { text: TEXTS.credits.music, href: 'https://creativecommons.org/licenses/by-nc/4.0/' },
      { text: TEXTS.credits.instruments, href: './music/CREDITS.md' },
    ],
    players: 1,
    view: VIEW,
    categories: ['adresse'],
    // Aim and reflexes, with a story as the reward.
    educational: false,
    // The ball never stops, and the hands follow it.
    energy: 'lively',
    fingers: 2,
    endless: true,
    parts: { option: storyOption.id, first: storyOption.default, levels: false },
    options: [
      ...(READY.length > 1 ? [storyOption] : []), // a single story is no choice
      {
        id: 'doigts', label: TEXTS.options.doigts, default: 'cotes',
        choices: (['cotes', 'ensemble'] as const).map((value) => ({ value, label: TEXTS.options[value] })),
      },
      { id: 'vue', label: TEXTS.options.vue, default: '3d', choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }] },
    ],
    tutorial: [
      step(0, 'launcher', { x: 276, y: 392, width: 82, height: 190 }, 'launched'),
      step(1, 'left', { x: 48, y: 372, width: 122, height: 200 }, 'left'),
      step(2, 'right', { x: 176, y: 372, width: 112, height: 200 }, 'right'),
      step(3, 'goal', { x: 36, y: 292, width: 96, height: 106 }, 'goal', { doigts: 'ensemble' }),
      step(4, 'push', { x: 60, y: 152, width: 230, height: 260 }, 'pushed'),
      TEXTS.tutorial[5],
    ],
  },
  create,
  ...(READY.length > 1 && { selection: { options: [storyOption.id] } }),
  scene: SteelRenderer,
  cover: {
    seed: 3,
    area: { x: 40, y: 0, size: 280 },
    play({ press, wait }) {
      press('primary');
      wait(2.2);
      press('primary');
      wait(0.05);
    },
  },
};

export default module;
