import { computed, signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { spoken } from '../../core/i18n';
import { worded, type Words } from '../../core/words';
import { ScaledRenderer } from '../../gl3d/scaled';
import type { Look } from './art/twin';
import { chapterAt, type Idea } from './chapters';
import { createChooser, drawChooseButton } from './chooser';
import { createCounter, type Feats } from './feats';
import { CELL, FIELD_HEIGHT, isOnChoose, layoutFor, padAt, UPRIGHT, VIEW, within } from './layout';
import { createMood } from './mood';
import { PATH, PRINTS, printsOf, stepOf, stepsDone } from './path';
import { isWorldOpen, progress, TRACE_TIME } from './progress';
import { createWorld, type Direction, GIANT, GOAL_ROW, hurry, isCracking, isOver, isSpecial, requestHop, rowAt, stepWorld, toldRow, trapAhead } from './rules';
import { createSounds } from './sounds';
import { createStage } from './stage';
import { texts, nameOf } from './texts';
import { isFlat } from './traps';
import { createFlatView, createPortraits } from './view';
import { createView3D } from './view3d';
import { WORLD_IDS } from './worlds/ids';
import { jardin } from './worlds/jardin';
import { addWorlds, areWorldsMissing } from './worlds/known';
import type { PlayWorld, WorldData } from './worlds/world';

const meta: GameMeta = {
  id: 'petit-saut',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  view: VIEW,
  wide: { height: VIEW.height },
  // Carts and logs move, always more of them, and one bump ends the round.
  energy: 'very-lively',
  endless: true,
  // The garden is in the game. The others come one by one, or all together a little later: later.ts.
  parts: { option: 'monde', only: WORLD_IDS.slice(1) },
  options: [
    { id: 'monde', label: texts.options.world, choices: WORLD_IDS.map((id) => ({ value: id, label: stepOf('world', id) < 0 ? texts.worlds[id] : texts.worldAt(texts.worlds[id], stepOf('world', id) + 1) })), default: 'jardin' },
    {
      id: 'jeu',
      label: texts.options.game,
      choices: [{ value: 'balade', label: texts.games.balade }, { value: 'niveau-1', label: texts.games['niveau-1'] }, { value: 'geant', label: texts.games.geant }],
      default: 'balade',
    },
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
      default: 'vif',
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
/** Seconds during which the help tells what has just been won. */
const NEWS_TIME = 4;

function create(ctx: GameContext): GameInstance {
  const wanted = (ctx.part as PlayWorld | undefined) ?? jardin;
  // A world of the path that is still closed: the round takes place in the garden, and says so.
  const closed = !isWorldOpen(progress.current, wanted.id);
  const data = closed ? jardin : wanted;
  const words = spoken(data.texts);
  const giants = ctx.options.jeu === 'geant';
  const goal = ctx.options.jeu === 'niveau-1' ? GOAL_ROW : null;
  const world = createWorld(ctx.random, ctx.options.rythme === 'vif' ? 'vif' : 'calme', data.course, giants ? 'geant' : 'balade', goal);
  // The camp changes them, before the first hop only.
  let { hero, hat, trail } = progress.current;
  const wake = () => trail;
  const former = progress.current.tossed;
  const record = giants || goal !== null ? 0 : progress.current.best[data.id];
  let layout = UPRIGHT;
  const stage = createStage(world, () => hero, wake);
  const listen = createSounds(ctx.sound, world);
  const feel = createMood(world);
  /** The music follows this clock; the rules never read the music. */
  const beats = data.tempo ? data.tempo / 60 : 0;
  const pulse = () => {
    const heard = beats > 0 && ctx.beat?.();
    return heard ? 1 - (heard.place % 1) : 0;
  };
  const init = { data, stage, texts, record, trail: wake, pulse };
  const look: Look = ctx.options.aspect === 'doux' ? 'doux' : 'pixels';
  const portraits = createPortraits();
  const solid = ctx.options.vue === '3d' ? createView3D(world, { ...init, look, hero, hat }) : null;
  const flat = solid ? null : createFlatView(world, { ...init, hero: () => hero, hat: () => hat, portraits, layout: () => layout });
  /** The other worlds, for the path. They can be late, or not come: each round and each visit of the camp asks again. */
  const askWorlds = () => {
    if (!areWorldsMissing()) return;
    ctx.later?.().then((others) => {
      addWorlds(others as WorldData[]);
      if (chooser) help.value = chooser.hint;
    }, () => {});
  };
  const openChooser = () => createChooser({ data, look, texts, store: progress, portraits, layout });
  // In 3D, the first round of a visit starts with the camp. The next ones start at once, with the same clothes.
  let chooser = solid && !progress.introduced && !ctx.did ? openChooser() : null;
  if (chooser) progress.introduced = true;
  /** The camp can be opened until the first hop. */
  const canChoose = () => !chooser && world.tally.hops === 0 && !world.end;

  const describe = (): string => {
    if (chooser) return chooser.status;
    if (world.end?.cause === 'time') return texts.timeUp;
    if (world.end?.cause === 'goal') return texts.goal;
    if (world.giant) {
      if (world.mode === 'balade' && world.giant.left < GIANT.warn) return texts.smaller;
      return world.mode === 'geant' && world.tally.hops > 0 ? texts.minute(Math.ceil(world.giant.left)) : texts.giant(words.giant);
    }
    if (world.flight) return world.flight.landing ? texts.landing : texts.flying;
    if (world.end) return world.end.cause === 'cart' ? texts.heroes[hero].rest : words.splash;
    if (world.hog.sun > 0) return texts.sun;
    if (isCracking(world)) return texts.cracking;
    const ahead = toldRow(world);
    if (ahead.kind !== 'meadow' && ahead.trap && (!isFlat(ahead.trap) || ahead.trap.mime)) {
      const now = trapAhead(world);
      // Once the beetle is gone, its row is as good as the ground.
      return now ? texts.trapNow[now] : isFlat(ahead.trap) ? words.ahead.meadow : words.traps[ahead.trap.kind]!;
    }
    if (goal !== null && ahead === world.rows[goal]) return texts.finishAhead;
    return words.ahead[ahead.kind !== 'meadow' && isSpecial(ahead) ? 'special' : ahead.kind];
  };

  const ideaOf = (idea: Idea) => (idea === 'twist' || idea === 'veil' ? words.chapters[idea] : texts.ideas[idea]);
  /** Number of the chapter that the help names, or -1. */
  let told = -1;
  /** Efforts and rests have one number for both: the player counts the gates. */
  const tellChapter = () => {
    const { outline } = world;
    const at = chapterAt(outline, world.hog.row);
    if (at === told || news > 0 || world.flight || world.giant || world.end || (at === 0 && goal !== null)) return;
    told = at;
    const { idea, also } = outline.chapters[at];
    help.value = idea === 'calm' ? texts.ideas.calm : texts.chapter(Math.ceil(at / 2), ideaOf(idea), also && ideaOf(also));
  };

  const counter = createCounter();
  const firstHint = closed ? texts.closedWorld(stepOf('world', wanted.id) + 1) : giants ? texts.giantHint : goal !== null ? texts.levelHint(goal) : texts.hint;
  const status = signal(describe());
  const help = signal<Words>(chooser ? texts.chooseHint : firstHint);
  const hint = computed(() => worded(help.value));
  /** The card of the camp says what the status says, except in the house: it names one thing, and the status counts them all. */
  const onCard = () => chooser !== null && chooser.page !== 'house';
  const written = signal(onCard());
  const best = signal(0);
  askWorlds();
  /** What the moment adds to the tension of the music. */
  const mood = signal(feel());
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
  /** Seconds left for the help about what has just been won. */
  let news = 0;
  /** The help has told of the kite that carries the hero. */
  let aloft = false;
  /** What is already written on the device. */
  const kept: { lanterns: number; prints: number; feats: Feats } = { lanterns: 0, prints: 0, feats: { ...counter.feats } };
  const opened: string[] = [];

  /** Writes what the round has brought. A very short one leaves no trace, nor does a tutorial. */
  function keep(): void {
    if (world.time < TRACE_TIME || ctx.did) return;
    const { lanterns } = world.tally;
    const { tossed } = world.tally;
    // Niveau 1 never updates balade records, row-unlocks or row footprints; lanterns gathered stay shared with their lantern footprints, as outside records.
    const row = giants || goal !== null ? 0 : world.best;
    const prints = giants ? Math.floor(tossed / PRINTS.tossed) : printsOf(row, lanterns);
    const { rewards, missions } = progress.add({
      world: data.id, row, tossed: giants ? tossed : 0, lanterns: lanterns - kept.lanterns, prints: prints - kept.prints, feats: counter.feats, before: kept.feats,
    });
    kept.lanterns = lanterns;
    kept.prints = prints;
    Object.assign(kept.feats, counter.feats);
    for (const reward of rewards) opened.push(nameOf(texts, reward));
    const told = [...rewards.map((reward) => texts.rewardOpen(nameOf(texts, reward))), ...missions.map(({ id }) => texts.missionDone(texts.missions[id]))];
    if (told.length === 0 || world.end) return;
    help.value = told[0];
    news = NEWS_TIME;
  }

  /** The next step of the path and how near it is, at the end of the message. */
  function nextStep(): string | null {
    const { prints } = progress.current;
    const step = PATH[stepsDone(prints)];
    return step ? texts.nextStep(nameOf(texts, step.reward), step.at - prints) : null;
  }

  function conclude(): Outcome {
    keep();
    progress.renew();
    if (giants) {
      const { tossed } = world.tally;
      return { result: 'finished', score: tossed, message: texts.minuteOver({ record: former > 0 && tossed > former, opened, next: nextStep() }) };
    }
    const won = world.end?.cause === 'goal';
    return {
      result: won ? 'won' : 'finished',
      score: world.best,
      message: texts.outcome({
        won,
        splash: world.end?.cause === 'water',
        moved: world.best > 0,
        lanterns: world.tally.lanterns,
        record: record > 0 && world.best > record ? texts.places[data.id] : null,
        opened,
        next: nextStep(),
      }),
    };
  }

  /** Shows the camp, or goes back to the start with what was taken there. */
  function choose(open: boolean): void {
    if (open) askWorlds();
    chooser = open ? openChooser() : null;
    const { current } = progress;
    if (current.hero !== hero || current.hat !== hat) solid?.setHero(current.hero, current.hat);
    ({ hero, hat, trail } = current);
    help.value = chooser?.hint ?? firstHint;
    status.value = describe();
    written.value = onCard();
  }

  /** What the player answers in the camp: true to play. */
  function answer(play: boolean): void {
    if (play) {
      choose(false);
      return;
    }
    status.value = describe();
    help.value = chooser!.hint;
    written.value = onCard();
  }

  /** The column drawn there on the row of the hero. */
  const columnAt = (x: number) => (solid ? solid.columnAt(x) : within(layout.flat, x, 0).x / CELL - 0.5);

  function hop(direction: Direction): void {
    if (chooser) {
      answer(chooser.press(direction));
      return;
    }
    if (world.end) {
      hurry(world);
      return;
    }
    const did = requestHop(world, direction);
    // What gives way is not closed any more.
    if (did === 'pushed') notice = 0;
    if (did !== 'blocked') return;
    notice = NOTICE_TIME;
    ctx.sound?.('tap');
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
      const pad = padAt(event.x, event.y, layout);
      gesture = { x: event.x, y: event.y, pad };
      if (pad) hop(pad);
    } else if (event.phase === 'cancel') {
      gesture = null;
    } else if (event.phase === 'up' && gesture) {
      const { x, y, pad } = gesture;
      gesture = null;
      swipeHandled = true;
      if (pad) return;
      const straight = [event.x - x, event.y - y] as const;
      const [dx, dy] = solid && !chooser ? solid.unslant(...straight) : straight;
      if (Math.hypot(dx, dy) < TAP_SLOP) {
        if (chooser) answer(chooser.tap(x, y));
        else if (canChoose() && isOnChoose(layout, x, y)) choose(true);
        else if (world.flight) hop(columnAt(x) < world.flight.aim ? 'left' : 'right');
        else hop('up');
      } else if (chooser) {
        // The shelf follows the finger: a slide to the left brings the next one.
        if (Math.abs(dx) >= Math.abs(dy) * STRAIGHT) hop(dx < 0 ? 'right' : 'left');
      } else if (Math.abs(dx) >= Math.abs(dy) * STRAIGHT) hop(dx < 0 ? 'left' : 'right');
      else if (Math.abs(dy) >= Math.abs(dx) * STRAIGHT) hop(dy < 0 ? 'up' : 'down');
    }
  }

  function update(dt: number): void {
    if (outcome.value) return;
    swipeHandled = false;
    fresh = false;
    // The world waits while the camp is shown.
    if (chooser) {
      chooser.update(dt);
      return;
    }
    const { landings, lanterns, pushes, giants: grown } = world.tally;
    stepWorld(world, dt);
    listen();
    stage.update(dt);
    news = Math.max(0, news - dt);
    const counted = counter.observe(world, dt);
    const landed = world.tally.landings !== landings;
    // A hop kept for the landing can itself meet a closed way.
    if (landed) notice = world.hog.bump === null || world.tally.pushes !== pushes ? 0 : NOTICE_TIME;
    else notice = Math.max(0, notice - dt);
    solid?.follow(dt);
    // From what is seen, not from the moment of the start: the name of a chapter never stays under a kite.
    if (world.flight && !aloft) {
      help.value = texts.kite;
      news = NEWS_TIME;
    }
    aloft = world.flight !== null;
    if (world.tally.giants !== grown) {
      help.value = texts.seed;
      news = NEWS_TIME;
    }
    camera += ((world.flight?.row ?? world.hog.row) - camera) * (1 - Math.exp(-6 * dt));
    // What the sleeper is about to do, why the beetle bars the way, or that it does not any more, matters more than a way that is closed.
    const roused = trapAhead(world);
    if (!world.end && notice > 0 && roused !== 'stir' && roused !== 'gaze' && roused !== 'mime' && roused !== 'way' && roused !== 'free') status.value = texts.blocked;
    else if (world.end || landed || !world.hog.hop) status.value = describe();
    best.value = giants ? world.tally.tossed : world.best;
    mood.value = feel();
    if (world.best > 0) tellChapter();
    // At once: the page can be closed at any time.
    if (world.tally.lanterns !== lanterns || (counted && progress.finishes(data.id, counter.feats, kept.feats))) keep();
    if (isOver(world)) outcome.value = conclude();
  }

  return {
    status,
    score: computed(() => best.value),
    outcome,
    hint,
    written,
    // A calm round has a calmer version of the music of its world.
    place: world.pace === 'calme' ? `${data.id} calme` : data.id,
    pulse: data.tempo ? { tempo: data.tempo, now: () => world.time * beats } : undefined,
    tension: computed(() => Math.min(1, Math.max(0, best.value / (goal ?? 80) + mood.value))),
    fit(shape) {
      layout = layoutFor(shape);
      solid?.fit(layout);
      chooser?.fit(layout);
    },
    field() {
      const { flat, width } = layout;
      if (solid && !chooser) return solid.field();
      // The heroes of the camp stand from one side to the other.
      const [from, to] = chooser ? [0, width] : [flat.left, width - flat.left];
      const foot = layout.wide ? layout.height : FIELD_HEIGHT;
      return [from, 0, to, 0, to, foot, from, foot];
    },
    input,
    update,
    // On firm ground, with nothing asked and no finger down. A flight from a spring and a slide are hops; belts and backs are no meadow.
    // Under a kite, the row below the hero can be one. A giant has a few seconds left, one minute at most: it goes to the end of them.
    atRest: () => !fresh && !gesture && !world.end && !world.flight && (!world.giant || world.tally.hops === 0) && !world.hog.hop && rowAt(world, world.hog.row).kind === 'meadow',
    render(r) {
      const pressed = gesture?.pad ?? null;
      if (chooser) {
        chooser.draw(r, pressed, solid === null);
        return;
      }
      if (solid) solid.drawOver(r, pressed);
      else flat!.draw(r, r.reducedMotion ? world.flight?.row ?? world.hog.row : camera, pressed);
      if (canChoose()) drawChooseButton(r, texts, layout);
    },
    render3d: solid ? (r3) => (chooser ? chooser.draw3d(r3) : solid.draw(r3)) : undefined,
    dispose() {
      gesture = null;
      if (outcome.peek()) return;
      keep();
      progress.renew();
    },
  };
}

const module: GameModule = { meta, create, scene: ScaledRenderer };
export default module;
