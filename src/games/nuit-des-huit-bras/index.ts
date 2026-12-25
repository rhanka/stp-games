import { signal } from '@preact/signals';
import type { Chapter, GameContext, GameInstance, GameMeta, GameModule, GameShape, Outcome } from '../../core/contract';
import { worded } from '../../core/words';
import { FluidRenderer } from '../../gl3d/fluid';
import type { Pace } from './arms';
import { isAfar } from './beam';
import { box } from './box';
import { createHands } from './controls';
import { drawFlat } from './flat';
import { FLAT, fieldOf, type Frame, frameOf, VIEW } from './frame';
import { drawHud } from './hud';
import { LIVES, stepWorld } from './rules';
import { SCREENS } from './screens';
import { createSounds } from './sounds';
import { texts } from './texts';
import { createScene } from './view3d';
import { createWorld, type World } from './world';

/** Nights of a round, and seconds of the picture once a screen is lit, then of the last one. */
const NIGHTS = 3;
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

function create({ options, random, sound, prepared }: GameContext): GameInstance {
  const pace = options.allure as Pace;
  const solid = options.vue !== '2d';
  const scene = solid ? createScene() : null;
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
  const follow = (y: number) => {
    seen = y;
    frame = frameOf(shape, seen);
  };
  const enter = (index: number, night: number) => {
    world = createWorld(index, pace, night, world?.lives ?? LIVES, world?.score ?? 0, 1 + Math.floor(random() * 1e6));
    const { id } = SCREENS[index];
    status.value = texts.begin[id];
    chapter.value = { name: night > 0 ? `${texts.screens[id]}, ${texts.night(night + 1).toLowerCase()}` : texts.screens[id], count: `${index + 1}/${SCREENS.length}` };
    goal = world.keeper.y;
    follow(world.keeper.y);
    scene?.fit(frame);
  };
  // "2" is the third screen, "2:1" the same with one lamp lit: for the pictures and the tests.
  const [first, lit] = (prepared ?? '0').split(':').map(Number);
  enter(first || 0, 0);
  for (let i = 0; i < (lit || 0); i++) world.lit[i] = true;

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

  return {
    status, hint, score, outcome, tension, chapter,
    input(event) {
      if (!outcome.peek()) hands.input(event, shape.width);
    },
    update(dt) {
      if (outcome.peek()) return;
      if (looking && held < 2) {
        held += dt;
        return;
      }
      stepWorld(world, hands.ask(world), random);
      sounds(world.news);
      tell();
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
      missed += world.oil.filter(Boolean).length;
      if (last) {
        if (missed === 0) world.lives = Math.min(LIVES, lives + 1);
        missed = 0;
      }
      enter(last ? 0 : index + 1, last ? night + 1 : night);
    },
    fit(next) {
      shape = next;
      follow(seen);
      scene?.fit(frame);
    },
    field: () => fieldOf(frame),
    render(r) {
      if (!scene) drawFlat(r, world, frame);
      if (!isAfar(world)) drawHud(r, world, frame, hands);
    },
    ...(scene && { render3d: (r3) => {
      looking = r3.settled === false;
      scene.draw(r3, world, frame);
      r3.busy = world.keeper.stance === 'air' || world.arms.states.some(({ phase }) => phase === 'act');
    } }),
    dispose: () => hands.release(),
  };
}

const module: GameModule = {
  meta, create, scene: FluidRenderer,
  cover: { box, prepared: '0:1', area: { x: 0, y: 40, size: 336 }, play({ wait }) { wait(0.5); } },
};
export default module;
