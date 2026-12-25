import { signal } from '@preact/signals';
import type { Chapter, GameContext, GameInstance, GameMeta, GameModule, GameShape, LateView, Outcome, ShownView } from '../../core/contract';
import { worded } from '../../core/words';
import { FluidRenderer } from '../../gl3d/fluid';
import type { Pace } from './arms';
import { isAfar, LATER } from './beam';
import { box } from './box';
import { createHands } from './controls';
import { FLAT, fieldOf, type Frame, frameOf, VIEW } from './frame';
import { drawHud } from './hud';
import { comeBack, LIVES, stepWorld } from './rules';
import { isWon, type Kept, lampsOf, NIGHTS, read, rises, write, writeNext } from './save';
import { ROWS, SCREENS } from './screens';
import { createSounds } from './sounds';
import { texts } from './texts';
import { createScene } from './view3d';
import { createWorld, type World } from './world';

/** Seconds that a screen kept in its new form waits for later.ts, at the most. */
const WAIT = 4;
/** Seconds of the picture once a screen is lit, then of the last one. */
const AFTER = [2.2, 6] as const;

const meta: GameMeta = {
  id: 'nuit-des-huit-bras',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  view: VIEW,
  wide: { height: FLAT },
  around: true,
  categories: ['adresse'],
  educational: false,
  energy: 'very-lively',
  fingers: 2,
  options: [
    { id: 'allure', label: texts.options.pace, default: 'brise', choices: (['brise', 'grand-vent', 'tempete'] as const).map((value) => ({ value, label: texts.paces[value] })) },
    { id: 'vue', label: texts.options.view, default: '3d', choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }] },
  ],
};

function create({ options, random, sound, prepared, later }: GameContext): GameInstance {
  const shown = signal<ShownView>(options.vue === '2d' ? '2d' : '3d');
  /** The tower never turns. */
  const moved = signal(false);
  /** The view that is wanted: 2D may have to wait for its file. */
  let wanted = shown.peek();
  let file: 'here' | 'coming' | 'failed' = 'failed';
  const late = signal<LateView | null>(null);
  const tellLate = () => { late.value = LATER.flat || wanted === '3d' ? null : { phase: file === 'coming' ? 'coming' : 'failed', held: shown.peek() === '2d' }; };
  /**
   * Asks for later.ts, with the flat view and the last picture: at the start, at each screen, and when the player asks again. Without the last picture the
   * last screen stays in view; a round that has no other view than 2D is held by the shell, with its button.
   */
  const bring = () => {
    if (LATER.flat && LATER.afar) file = 'here';
    else if (file !== 'coming') {
      file = 'coming';
      (later?.() ?? Promise.reject(new Error('no later.ts'))).then(() => { file = 'here'; }, () => { file = 'failed'; }).then(() => {
        if (LATER.flat && wanted === '2d') shown.value = '2d';
        tellLate();
        // The player stays in the view that is there.
        if (!LATER.flat && shown.peek() === '3d') wanted = '3d';
      });
    }
    tellLate();
  };
  const show = (view: '2d' | '3d') => {
    wanted = view;
    if (view === '3d' || LATER.flat) shown.value = view;
    bring();
  };
  const pace = options.allure as Pace;
  const scene = createScene();
  const hands = createHands();
  const sounds = createSounds(sound);
  let shape: Pick<GameShape, 'width' | 'height' | 'wide'> = { ...VIEW, wide: false };
  /** The height that the camera follows, on a flat screen. */
  let seen = 0;
  let frame!: Frame;
  let world!: World;
  let lamps = 0;
  /** Flasks left behind during this night. */
  let missed = 0;

  /** The round as it can be taken up again: from the first flame on, at each change and every five seconds. */
  const saves = signal('');
  let told5 = 0;

  const status = signal('');
  const hint = signal('');
  const score = signal<number | null>(0);
  const outcome = signal<Outcome | null>(null);
  const tension = signal(0);
  const chapter = signal<Chapter>({ name: '', count: '' });

  /** In the wide view: where the eye goes. It moves from storey to storey and rests between, so that the scenery can stay a still picture. */
  let goal = 0;
  /** The device is being judged in its first frames: nothing goes meanwhile, two seconds at the most. */
  let looking = false;
  let held = 0;
  /** A kept screen waits for its new form. */
  let wait = 0;
  const follow = (y: number) => {
    seen = y;
    frame = frameOf(shape, seen);
  };
  const enter = (index: number, night: number, kept?: Kept) => {
    world = createWorld(index, pace, night, kept?.lives ?? world?.lives ?? LIVES, kept?.score ?? world?.score ?? 0, 1 + Math.floor(random() * 1e6));
    if (kept) {
      kept.lit.forEach((is, i) => { world.lit[i] = is; });
      kept.oil.forEach((is, i) => { world.oil[i] = is; });
      world.clock = kept.clock;
      world.taught = true;
      comeBack(world);
      world.keeper.y = ROWS - world.state.hero.y;
      world.keeper.x = world.state.hero.x;
    }
    const { id } = SCREENS[index];
    status.value = texts.begin[id];
    if (kept && isWon(kept)) [world.done, status.value] = [0, texts.shining];
    bring();
    // Its new form or the known one: a screen keeps the one that it has begun with, even when the file comes later.
    wait = 0;
    if (rises(index, night) && (!kept || kept.tide)) {
      if (LATER.tide) status.value = LATER.tide.start(world);
      else if (kept) [wait, status.value] = [WAIT, texts.waits];
    }
    chapter.value = { name: night > 0 ? `${texts.screens[id]}, ${texts.night(night + 1).toLowerCase()}` : texts.screens[id], count: `${index + 1}/${SCREENS.length}` };
    goal = world.keeper.y;
    follow(world.keeper.y);
    scene.fit(frame);
  };
  // "2" is the third screen, "2:1" the same with one lamp lit: for the pictures and the tests.
  const kept = prepared === undefined ? null : read(prepared);
  if (kept) {
    enter(kept.index, kept.night, kept);
    [missed, lamps, saves.value] = [kept.missed, lampsOf(kept), prepared!];
  } else {
    const [, first, lit] = /^([0-3])(?::(\d))?$/.exec(prepared ?? '') ?? [];
    enter(Number(first ?? 0), 0);
    if (prepared && !first) status.value = texts.broken;
    for (let i = 0; i < Math.min(Number(lit ?? 0), world.lit.length - 1); i++) world.lit[i] = true;
  }

  const told = () => {
    const { taught, keeper, index, night } = world;
    if (index > 0 || night > 0 || world.lit[0]) return '';
    if (!taught) return keeper.y > 18 && keeper.x < 9 ? worded(texts.teach.jump) : keeper.y > 15.2 ? worded(texts.teach.climb) : texts.teach.fire;
    return keeper.flame ? texts.teach.light : '';
  };
  const tell = () => {
    const { news } = texts;
    for (const one of world.news) {
      if (one === 'lit') { lamps++; status.value = news.lit(world.lit.filter((is) => !is).length); }
      else if (one === 'out') status.value = news.out;
      else if (one === 'flame') status.value = news.flame;
      else if (one === 'life') status.value = news.life(world.lives);
      else if (one === 'loose') status.value = news.loose;
      else if (one === 'sign') status.value = news.sign[world.arms.last!.arm.kind];
      else if (one === 'swell') status.value = news.swell;
      else if (one === 'gust') status.value = world.wind < 0 ? news.gust.left : news.gust.right;
      else if (one === 'done' && world.index === SCREENS.length - 1) status.value = texts.shining;
    }
  };

  /** Before the next screen: what was left behind on this one, and the life that a night without any left gives back. */
  const after = () => {
    const last = world.index === SCREENS.length - 1;
    const left = missed + world.oil.filter(Boolean).length;
    return { index: last ? 0 : world.index + 1, night: world.night + Number(last), lives: last && left === 0 ? Math.min(LIVES, world.lives + 1) : world.lives, missed: last ? 0 : left };
  };
  const keep = () => {
    if (!world.taught || world.lives <= 0) return;
    if (world.done < 0) {
      const five = Math.floor(world.clock / 5);
      if (five === told5 && !world.news.some((one) => one === 'lit' || one === 'oil' || one === 'life' || one === 'flame' || one === 'out')) return;
      told5 = five;
      saves.value = write(world, missed);
    } else if (world.news.includes('done')) {
      const { index, night, lives, missed: left } = after();
      // Won: whoever leaves during the last picture finds it again, then the end and its points.
      saves.value = night < NIGHTS ? writeNext(index, night, lives, world.score, left) : write(world, missed);
    }
  };

  return {
    status, hint, score, outcome, tension, chapter, saves,
    input(event) {
      if (!outcome.peek()) hands.input(event, shape.width);
    },
    update(dt) {
      if (outcome.peek()) return;
      if (shown.peek() === '2d' && !LATER.flat) {
        hands.settle();
        return;
      }
      if (looking && held < 2 && shown.peek() === '3d') {
        held += dt;
        hands.settle();
        return;
      }
      if (wait > 0) {
        wait = file === 'coming' ? wait - dt : 0;
        if (wait <= 0) status.value = texts.begin[SCREENS[world.index].id];
        if (LATER.tide) [status.value, wait] = [LATER.tide.start(world), 0];
        hands.settle();
        return;
      }
      stepWorld(world, hands.ask(world), random);
      const words = LATER.tide?.step(world);
      sounds(world.news);
      tell();
      if (words) status.value = words;
      keep();
      hint.value = told();
      score.value = world.score;
      // Each lamp brings an instrument in; the last night has them all.
      tension.value = world.night === NIGHTS - 1 ? 1 : (world.index + world.lit.filter(Boolean).length / world.lit.length) / SCREENS.length;
      if (Math.abs(world.keeper.y - goal) > 2.4) goal = world.keeper.y;
      if (shape.wide && seen !== goal) follow(Math.abs(goal - seen) < 0.01 ? goal : seen + (goal - seen) * (1 - Math.exp(-5 * dt)));
      const { index, night, done, lives } = world;
      if (lives <= 0) {
        outcome.value = night > 0 ? { result: 'finished', score: world.score, message: texts.finished(night) } : { result: 'lost', score: world.score, message: texts.lost(lamps) };
        return;
      }
      const last = index === SCREENS.length - 1;
      if (done < AFTER[Number(last)]) return;
      if (last && night === NIGHTS - 1) {
        outcome.value = { result: 'won', score: world.score, message: texts.won };
        return;
      }
      // All the flasks of a night give a life back.
      const next = after();
      [world.lives, missed] = [next.lives, next.missed];
      enter(next.index, next.night);
    },
    fit(next) {
      shape = next;
      follow(seen);
      scene.fit(frame);
    },
    field: () => fieldOf(frame),
    render(r) {
      if (shown.peek() === '2d') LATER.flat?.(r, world, frame);
      if (!isAfar(world)) drawHud(r, world, frame, hands);
    },
    render3d(r3) {
      looking = r3.settled === false;
      scene.draw(r3, world, frame);
      r3.busy = world.keeper.stance === 'air' || world.arms.states.some(({ phase }) => phase === 'act');
    },
    view: {
      shown, moved, late, ask: bring,
      turn(event) {
        if ('key' in event && event.key === 'switch' && event.phase === 'down') show(wanted === '3d' ? '2d' : '3d');
      },
      show(view) {
        // At once: when 3D is lost there is nothing else to show, even before the flat view has come.
        shown.value = view;
        show(view);
      },
    },
    dispose: () => hands.release(),
  };
}

const module: GameModule = {
  meta, create, scene: FluidRenderer,
  cover: { box, prepared: '0:1', area: { x: 0, y: 40, size: 336 }, play({ wait }) { wait(0.5); } },
};
export default module;
