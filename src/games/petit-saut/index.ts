import { computed, signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import type { Look } from './art/twin';
import { chapterAt, type Idea } from './chapters';
import { type Answer, createChooser, drawChooseButton } from './chooser';
import { CHOOSE, inside, padAt, VIEW } from './layout';
import type { HeroId } from './heroes';
import { isOpen, progress, TRACE_TIME } from './progress';
import { createWorld, type Direction, hurry, isOver, isSpecial, requestHop, rowAt, stepWorld } from './rules';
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
  // Carts and logs move, always more of them, and one bump ends the round.
  energy: 'very-lively',
  endless: true,
  options: [
    { id: 'monde', label: texts.options.world, choices: WORLDS.map(({ id }) => ({ value: id, label: texts.worlds[id] })), default: 'jardin' },
    {
      id: 'aspect',
      label: texts.options.look,
      choices: [{ value: 'pixels', label: texts.looks.pixels }, { value: 'doux', label: texts.looks.doux }],
      default: 'pixels',
      when: { option: 'vue', value: '3d' }, // the flat view has one look
    },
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
  let { hero } = progress.current;
  const record = progress.current.best[data.id];
  const stage = createStage(world, () => hero);
  const init = { data, stage, texts, record };
  const look: Look = ctx.options.aspect === 'doux' ? 'doux' : 'pixels';
  const portraits = createPortraits();
  const solid = ctx.options.vue === '3d' ? createView3D(world, { ...init, look, hero }) : null;
  const flat = solid ? null : createFlatView(world, { ...init, hero: () => hero, portraits });
  const openChooser = () => createChooser({ data, look, texts, progress: progress.current, portraits });
  // In 3D, the first round of a visit starts with the heroes. The next ones start at once, with the same hero.
  let chooser = solid && !progress.introduced && !ctx.did ? openChooser() : null;
  if (chooser) progress.introduced = true;
  /** A hero can be chosen until the first hop. */
  const canChoose = () => !chooser && world.tally.hops === 0 && !world.end;

  const describe = (): string => {
    if (chooser) return texts.showing(texts.heroes[chooser.shown].name, isOpen(progress.current, chooser.shown));
    if (world.end) return world.end.cause === 'cart' ? texts.heroes[hero].rest : words.splash;
    const ahead = rowAt(world, world.hog.row + 1);
    return words.ahead[ahead.kind !== 'meadow' && isSpecial(ahead) ? 'special' : ahead.kind];
  };

  const nameOf = (idea: Idea) => (idea === 'twist' || idea === 'veil' ? words.chapters[idea] : texts.ideas[idea]);
  /** Number of the chapter that the help names, or -1. */
  let told = -1;
  /** Efforts and rests have one number for both: the player counts the gates. */
  const tellChapter = () => {
    const { outline } = world;
    const at = chapterAt(outline, world.hog.row);
    if (at === told) return;
    told = at;
    const { idea, also } = outline.chapters[at];
    hint.value = idea === 'calm' ? texts.ideas.calm : texts.chapter(Math.ceil(at / 2), nameOf(idea), also && nameOf(also));
  };

  const status = signal(describe());
  const hint = signal(chooser ? texts.chooseHint : texts.hint);
  const best = signal(0);
  const outcome = signal<Outcome | null>(null);
  /** Row at the camera of the flat view; it glides after the hero. */
  let camera = 0;
  let gesture: { x: number; y: number; pad: Direction | null } | null = null;
  /** The shell reports a swipe right after the pointer events that were already handled here. */
  let swipeHandled = false;
  /** Seconds left for the message about a closed way. */
  let notice = 0;
  /** An input that no step has shown yet, such as the choice of a hero. */
  let fresh = false;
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

  /** Shows the heroes, or goes back to the start with the one that was taken. */
  function choose(open: boolean, taken: HeroId = hero): void {
    chooser = open ? openChooser() : null;
    if (taken !== hero) {
      hero = taken;
      progress.choose(hero);
      solid?.setHero(hero);
    }
    hint.value = open ? texts.chooseHint : texts.hint;
    status.value = describe();
  }

  /** What the player answers while the heroes are shown. */
  function answer(result: Answer): void {
    if (result) choose(false, result.take);
    else status.value = describe();
  }

  function hop(direction: Direction): void {
    if (chooser) {
      answer(chooser.press(direction));
      return;
    }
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
      if (event.phase === 'up') return;
      fresh = true;
      if (event.action === 'secondary') {
        if (chooser) choose(false);
        else if (canChoose()) choose(true);
        return;
      }
      hop(event.action === 'primary' ? 'up' : event.action);
    } else if (event.type === 'swipe') {
      if (!swipeHandled && chooser) {
        if (event.direction === 'left' || event.direction === 'right') hop(event.direction === 'left' ? 'right' : 'left');
      } else if (!swipeHandled) {
        hop(event.direction);
      }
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
      if (Math.hypot(dx, dy) < TAP_SLOP) {
        if (chooser) answer(chooser.tap(x, y));
        else if (canChoose() && inside(CHOOSE, x, y)) choose(true);
        else hop('up');
      } else if (chooser) {
        // The heroes follow the finger: a slide to the left brings the next one.
        if (Math.abs(dx) >= Math.abs(dy) * STRAIGHT) hop(dx < 0 ? 'right' : 'left');
      } else if (Math.abs(dx) >= Math.abs(dy) * STRAIGHT) hop(dx < 0 ? 'left' : 'right');
      else if (Math.abs(dy) >= Math.abs(dx) * STRAIGHT) hop(dy < 0 ? 'up' : 'down');
    }
  }

  function update(dt: number): void {
    if (outcome.value) return;
    swipeHandled = false;
    fresh = false;
    // The world waits while the heroes are shown.
    if (chooser) {
      chooser.update(dt);
      return;
    }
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
    if (world.best > 0) tellChapter();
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
    // On firm ground, with nothing asked and no finger down. A flight from a spring and a slide are hops; belts and backs are no meadow.
    atRest: () => !fresh && !gesture && !world.end && !world.hog.hop && rowAt(world, world.hog.row).kind === 'meadow',
    render(r) {
      const pressed = gesture?.pad ?? null;
      if (chooser) {
        chooser.draw(r, pressed, solid === null);
        return;
      }
      if (solid) solid.drawOver(r, pressed);
      else flat!.draw(r, r.reducedMotion ? world.hog.row : camera, pressed);
      if (canChoose()) drawChooseButton(r, texts);
    },
    render3d: solid ? (r3) => (chooser ? chooser.draw3d(r3) : solid.draw(r3)) : undefined,
    dispose() {
      gesture = null;
      if (!outcome.peek()) keep();
    },
  };
}

const module: GameModule = { meta, create };
export default module;
