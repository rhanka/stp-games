/**
 * Quart de tour: a cube to turn with a finger, to solve against nobody, and to learn. Its rules are in rules.ts, the way to solve it in method.ts, and
 * what follows a learner in coach.ts. Here: the finger, the keys, the clock and the parts of a lesson.
 */
import { computed, signal } from '@preact/signals';
import type { Chapter, GameContext, GameInstance, GameMeta, GameModule, GameShape, InputEvent, Outcome } from '../../core/contract';
import { createRandom } from '../../core/random';
import { createTouch } from '../../core/touch';
import { SceneRenderer } from '../../gl3d/renderer';
import { createCoach } from './coach';
import { type Box, type Layout, layoutOf, VIEW } from './layout';
import { FIRST_TURNS, hidden, isPast, lessonCube, type LessonId, LESSONS, PARTS } from './lessons';
import { progressOf, type Step } from './method';
import {
  type Cube, costOfAll, CUBIES, type Depth, FRAMES, inverse, isSolved, isWhole, type Move, moveOf, movesOf, nameOf, PLACES, placesOf, puzzle, scramble, shortest, sidesOf,
  SOLVED, turned, turnedBy, TURNS, undoing, type Vec, WHOLE,
} from './rules';
import { type Place, store } from './store';
import { en as english, texts, turnWords } from './texts';
import { drawFlat, drawOver, type Eye, flatEye, type Shown } from './view';
import { createView3D } from './view3d';
import { goal, type Message, spokenOf, voice } from './voice';

const { options: names } = texts;
/** Of a finger, before it is sure that it turns something. */
const SURE = 8;
const QUARTER = Math.PI / 2;
/** How much the speed of a finger that leaves counts, in seconds. */
const FLICK = 0.09;
/** Seconds. A shorter swipe is one quarter, however far it goes: a hand that is sure of itself goes across the whole cube. */
const QUICK = 0.35;
const SNAP = 15;
const JOY = 1.4;
const PAUSE = 1.3;
/** Seconds of a turn that is shown, then between two of them, and to read before the first one. */
const SHOW = { turn: 0.62, between: 0.22, read: 2.2 };
const LOOK_TIME = 15;
const PUZZLES = [1, 2, 2, 3, 3, 4, 4] as const;
const PAD = ['L', 'U', 'R', 'F', 'D', 'B'] as const;
/** What the arrow keys go through, with the turn of the up arrow: what is in front goes up, or to the right. */
const RING = ['R', 'U\'', 'F', 'L\'', 'D', 'B\'', 'M\'', 'E', 'S'] as const;
const RING_WHOLE = ['x', 'z', 'y'] as const;

const base = { x: 0, y: 0, ...VIEW };
const firstLayout = layoutOf(base, false, false);
const TARGETS = {
  row: { x: 100, y: 236, width: 72, height: 60 },
  beside: { x: 10, y: 392, width: 60, height: 56 },
  undo: firstLayout.buttons[0],
  help: firstLayout.buttons[1],
};
const PREPARED = 'R U F\' L|';

const meta: GameMeta = {
  id: 'cube',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: [...texts.rules],
  players: 1,
  hands: 'one',
  view: VIEW,
  wide: { height: VIEW.height },
  categories: ['reflexion'],
  // The lessons teach a method step by step, and every position asks to picture a solid from three of its sides.
  educational: true,
  // Nothing moves by itself: the clock counts, and never ends a round.
  energy: 'calm',
  options: [
    { id: 'mode', label: names.mode, choices: [{ value: 'jouer', label: names.play }, { value: 'apprendre', label: names.learn }, { value: 'defis', label: names.tasks }], default: 'jouer' },
    {
      id: 'melange', label: names.depth, when: { option: 'mode', value: 'jouer' }, default: 'facile',
      choices: [{ value: 'facile', label: names.easy }, { value: 'moyen', label: names.medium }, { value: 'difficile', label: names.hard }],
    },
    { id: 'lecon', label: names.lesson, when: { option: 'mode', value: 'apprendre' }, default: 'suite', choices: [{ value: 'suite', label: names.follow }, ...LESSONS.map((id) => ({ value: id, label: texts.steps[id] }))] },
    { id: 'defi', label: names.task, when: { option: 'mode', value: 'defis' }, default: 'tours', choices: [{ value: 'tours', label: names.few }, { value: 'jour', label: names.daily }] },
    { id: 'observer', label: names.look, when: { option: 'mode', value: 'jouer' }, default: 'non', choices: [{ value: 'non', label: names.now }, { value: 'oui', label: names.later }] },
    { id: 'signes', label: names.marks, default: 'discrets', choices: [{ value: 'discrets', label: names.quiet }, { value: 'forts', label: names.strong }] },
    { id: 'boutons', label: names.pad, default: 'non', choices: [{ value: 'non', label: names.hidden }, { value: 'oui', label: names.visible }] },
    { id: 'vue', label: names.view, default: '3d', choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }] },
  ],
  tutorial: [
    { ...texts.tutorial[0], start: { prepared: PREPARED }, target: TARGETS.row, action: 'turn' },
    { ...texts.tutorial[1], start: { prepared: PREPARED }, target: TARGETS.beside, action: 'cube' },
    { ...texts.tutorial[2], start: { prepared: `${PREPARED}R` }, target: TARGETS.undo, action: 'undo' },
    { ...texts.tutorial[3], start: { prepared: PREPARED }, target: TARGETS.help, action: 'help' },
  ],
};

/** The day of the device, for the cube that everybody has. */
const today = () => new Date().toLocaleDateString('sv');
const seedOfDay = (day: string) => [...day].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0, 7);

/**
 * The page starts a round again by leaving it and making a new one at once: then the player wants another cube, and not the one that was kept. The same
 * round made again, when 3D fails, draws the same first number: it goes on.
 */
let leaving: number | null = null;

interface Drag { x: number; y: number; hit: ReturnType<Eye['pick']>; turning: null | { move: Omit<Move, 'quarters'>; ux: number; uy: number; perUnit: number }; angle: number; speed: number; last: number; time: number }

function create(ctx: GameContext): GameInstance {
  const { options } = ctx;
  const first = ctx.random();
  const isTutorial = ctx.did !== undefined || ctx.prepared !== undefined;
  const mode = isTutorial ? 'jouer' : options.mode;
  const learns = mode === 'apprendre';
  const puzzles = mode === 'defis' && options.defi !== 'jour';
  const timed = !learns && !puzzles;
  const padded = options.boutons === 'oui';
  const place: Place = mode === 'defis' ? `daily-${today()}` : (options.melange as Depth);
  const random = ctx.random;

  // What is drawn.
  const s: Shown = {
    cube: SOLVED, spin: null, strong: options.signes === 'forts', lit: null, arrow: null, chosen: null, buttons: [], focus: null, pressed: null, told: null, clock: null, joy: -1, time: 0,
  };
  let layout: Layout = layoutOf(base, padded, learns);
  const free = { ...base };
  const solid = options.vue === '3d' ? createView3D() : null;
  const eye: Eye = solid ?? flatEye(() => layout.cube);
  solid?.fit(layout.cube);

  // What is said.
  const message = signal<Message>(goal);
  const keys = signal('');
  const lines = computed(() => message.value(texts));
  const aside = signal(learns); // the scene writes it itself
  const status = computed(() => keys.value || (aside.value ? lines.value.join(' ') : lines.value[0]));
  const hint = computed(() => (keys.value || aside.value ? '' : lines.value[1] ?? ''));
  const outcome = signal<Outcome | null>(null);
  const chapter = signal<Chapter>({ name: texts.title, count: '' });
  const say = (next: Message) => {
    message.value = next;
    keys.value = '';
  };

  // The round.
  const coach = createCoach();
  let history: Move[] = [];
  let turns = 0;
  let helps = 0;
  let seconds = 0;
  let running = false;
  let looking = 0;
  /** How much help was asked for this idea: the step, what is seen, what to do, then a turn. */
  let help = 0;
  let wrong = false;
  /** In a lesson done together: the words name the next turn. */
  let named = false;
  /** The turn of the shortest way, when it is short enough to be known. */
  let direct: Move | null = null;
  /** What comes once the cube is still, after some seconds. */
  let wait = 0;
  let then: (() => void) | null = null;
  const after = (time: number, next: () => void) => { wait = time; then = next; };

  // A lesson.
  const lesson: LessonId = LESSONS.find((id) => id === options.lecon) ?? (learns ? LESSONS.find((id) => !store.lessons().includes(id)) : undefined) ?? LESSONS[LESSONS.length - 1];
  let part = 0;
  /** Of the first lesson: which kind of piece, or which piece, is asked for. */
  let asked = 0;
  let wanted: { cube: Cube; at: Vec } | null = null;
  /** The piece under the arrow keys. */
  let aim = -1;
  /** Turns that are shown, one after the other. */
  let queue: Move[] = [];
  let slow = false;
  // Puzzles.
  let round = 0;
  let from: Cube = SOLVED;

  const partOf = () => PARTS[part];
  const touches = () => learns && lesson === 'pieces' && partOf() !== 'watch';
  const colorsOf = (t: typeof texts, colors: readonly number[]) => colors.map((color) => t.colors[color]);
  const atPiece = (colors: readonly number[]) => (at: Vec) => {
    const held = placesOf(at);
    return held.length === colors.length && held.every((one) => colors.includes(s.cube[one]));
  };

  /** On the three sides that are seen, or on the small drawing of the six. */
  const isSeen = (colors: readonly number[]) => layout.net !== null || !solid || CUBIES.some((at) => atPiece(colors)(at) && placesOf(at).some((one) => one < 27));

  /** Everything that follows from the state: buttons, words over the scene, arrow. */
  let record = timed && !isTutorial ? store.best(place) : null;
  const refresh = () => {
    const { buttons } = texts;
    const watch = learns && partOf() === 'watch';
    const list: { id: string; label: string; look: 'ready' | 'flat' | 'strong' }[] = watch
      ? [{ id: 'again', label: buttons.again, look: 'ready' }, { id: 'next', label: buttons.next, look: 'strong' }]
      : [
        { id: 'undo', label: buttons.undo, look: history.length > 0 && !touches() ? 'ready' : 'flat' },
        { id: 'help', label: buttons.help, look: 'strong' },
        ...(learns ? [{ id: 'next', label: buttons.pass, look: 'ready' as const }] : puzzles ? [{ id: 'ready', label: buttons.ready, look: history.length > 0 ? 'ready' as const : 'flat' as const }] : []),
      ];
    // Two buttons share the room of the three.
    const boxes = list.length === 3 ? layout.buttons : layout.pair;
    s.buttons = [
      ...list.map((button, i) => ({ ...button, box: boxes[i] })),
      ...(watch || touches() ? [] : layout.pad.map((box, i) => {
        const name = `${PAD[i % 6]}${i < 6 ? '' : '\''}`;
        return { id: `turn:${name}`, label: name, look: 'ready' as const, box };
      })),
    ];
    const { idea, rest } = coach;
    const guided = learns && (watch || partOf() === 'together');
    const helped = idea !== null && (guided || help >= 2);
    if (lesson !== 'pieces' || !learns) {
      // Nothing is hidden: the piece stays bright, and the others go dark only while it is spoken of.
      s.lit = helped && idea.at && idea.colors.length > 1 && (help === 2 || (guided && rest.length === idea.moves.length)) && isSeen(idea.colors) ? atPiece(idea.colors) : null;
      s.arrow = direct ?? (!watch && idea !== null && (help >= 3 || partOf() === 'together' && learns) ? rest[0] ?? null : null);
    }
    const step = idea?.step ?? 'cross';
    // On a wide box a message of the page would lie over the cube: the game writes all of them in its column. In the help, the page speaks.
    const panel = learns || (layout.wide && (!isTutorial || help > 0));
    aside.value = panel;
    s.told = panel ? {
      name: learns ? texts.steps[lesson] : help > 0 ? texts.steps[step] : '', part: learns ? part : -1, lines: layout.wide && keys.value ? [keys.value] : lines.value, wrong,
      series: idea && (guided || help >= 3) ? rest.map((move) => (isWhole(move) ? '↻' : nameOf(move))) : [],
    } : null;
    const used = costOfAll(history);
    s.clock = learns ? null : puzzles
      ? { time: `${round + 1}/${PUZZLES.length}`, turns: texts.turns(used, PUZZLES[round]), best: '' }
      : { time: looking > 0 ? String(Math.ceil(looking)) : texts.time(seconds), turns: texts.turns(turns), best: record ? texts.best(texts.time(record.time)) : '' };
    const name = learns ? texts.steps[lesson] : puzzles ? names.task : texts.title;
    const count = learns ? `${LESSONS.indexOf(lesson) + 1}/${LESSONS.length}` : puzzles ? `${round + 1}/${PUZZLES.length}` : '';
    if (chapter.value.name !== name || chapter.value.count !== count) chapter.value = { name, count };
  };

  const keep = () => {
    if (timed && !isTutorial && (turns > 0 || history.length > 0)) store.save(place, isSolved(s.cube) ? null : { cube: s.cube, time: seconds, turns, helps, history });
  };

  const setCube = (cube: Cube) => {
    s.cube = from = cube;
    s.spin = null;
    history = [];
    turns = 0;
    help = 0;
    wrong = false;
    direct = null;
    coach.forget();
  };

  /** What the coach sees and asks, in both languages. */
  const seen: Message = (t) => (coach.idea ? [t.see[coach.idea.kind], t.todo[coach.idea.kind]] : t.done);
  const nextTurn: Message = (t) => (coach.idea && coach.rest.length > 0 ? [t.todo[coach.idea.kind], turnWords(t, nameOf(coach.rest[0]))] : t.done);
  const where: Message = (t) => {
    const { step, right } = progressOf(s.cube);
    return step === 'done' ? t.solved : t.where(coach.idea?.step ?? step, right);
  };
  const frozen = (make: Message): Message => { const [fr, en] = [spokenOf(make).fr, spokenOf(make).en]; return (t) => (t === english ? en : fr); };

  // Lessons, part by part.
  const lessonDone = () => {
    if (!isTutorial) store.learn(lesson);
    const next = LESSONS[LESSONS.indexOf(lesson) + 1];
    outcome.value = { result: 'finished', message: texts.finished(texts.steps[lesson], next ? texts.steps[next] : null) };
  };
  const nextPart = () => {
    if (part === PARTS.length - 1) return lessonDone();
    part++;
    startPart();
  };
  const showTurns = (moves: readonly Move[], pause = SHOW.read) => {
    slow = true;
    queue = [...moves];
    wait = pause;
    then = null;
  };
  const showFirst = () => {
    const scenes = [texts.first.centres, texts.first.edges, texts.first.corners];
    if (asked === scenes.length) return after(PAUSE, nextPart);
    const kind = asked;
    say((t) => [t.first.centres, t.first.edges, t.first.corners][kind]);
    s.lit = (at) => sidesOf(at) === kind + 1;
    showTurns(FIRST_TURNS[kind], SHOW.read + 0.6);
  };
  const askPiece = () => {
    s.lit = null;
    aim = -1;
    if (partOf() === 'together') {
      if (asked === 3) return after(0, nextPart);
      const kind = asked;
      say((t) => [t.first.touch[kind]]);
    } else {
      const colors = placesOf(wanted!.at).map((one) => wanted!.cube[one]);
      say((t) => t.first.find(colorsOf(t, colors)));
    }
  };
  const startPart = () => {
    asked = 0;
    queue = [];
    slow = false;
    then = null;
    if (lesson === 'pieces') {
      if (partOf() === 'watch') {
        setCube(SOLVED);
        showFirst();
      } else {
        wanted = partOf() === 'alone' ? hidden(random, part - 2) : null;
        setCube(wanted?.cube ?? turnedBy(SOLVED, FIRST_TURNS.flat()));
        askPiece();
      }
    } else {
      setCube(lessonCube(random, lesson, part));
      if (partOf() === 'alone') say((t) => t.lesson[lesson].alone);
      else if (partOf() === 'watch') {
        say((t) => t.lesson[lesson].watch);
        after(SHOW.read, showIdea);
      } else guide();
    }
    refresh();
  };
  /** Shown: the next idea, all of its turns. */
  const showIdea = () => {
    if (isPast(s.cube, lesson as Step)) {
      say((t) => t.done);
      return after(PAUSE, nextPart);
    }
    const idea = coach.ask(s.cube)!;
    say(frozen(seen));
    showTurns(idea.moves, SHOW.read);
  };
  const guide = () => {
    named = false;
    coach.ask(s.cube);
    wrong = false;
    say(frozen(seen));
  };

  const solvedRound = () => {
    running = false;
    s.joy = 0;
    help = 0;
    ctx.sound?.('pop');
    say((t) => t.solved);
    after(JOY, () => {
      s.joy = -1;
      if (puzzles) {
        if (++round === PUZZLES.length) outcome.value = { result: 'won', message: texts.puzzlesWon(PUZZLES.length) };
        else startPuzzle();
        return;
      }
      if (isTutorial) {
        outcome.value = { result: 'won', message: texts.solved[0] };
        return;
      }
      // A round that the coach has helped is won, and is no record.
      const before = helps > 0 ? null : store.beat(place, { time: seconds, turns });
      record = store.best(place);
      store.save(place, null);
      outcome.value = { result: 'won', message: texts.won(texts.time(seconds), turns, before !== null && seconds < before.time) };
    });
  };
  const startPuzzle = () => {
    setCube(puzzle(random, PUZZLES[Math.min(round, PUZZLES.length - 1)]));
    const count = PUZZLES[round];
    say((t) => t.puzzle(count));
  };

  /** After a turn of the player, or one shown by the coach. */
  const follow = (move: Move, right: boolean, isUndo: boolean, isAside: boolean) => {
    // The eye goes around the cube: the way is worked out again when it is asked for.
    direct = null;
    if (learns) {
      if (lesson === 'pieces') return;
      if (partOf() === 'watch') return;
      if (isPast(s.cube, lesson)) {
        coach.forget();
        help = 0;
        wrong = false;
        say((t) => t.done);
        ctx.sound?.('pickup');
        return after(PAUSE, nextPart);
      }
    } else if (isSolved(s.cube)) return solvedRound();
    if (puzzles) {
      if (isWhole(move)) return;
      help = 0;
      const left = PUZZLES[round] - costOfAll(history);
      // The last turn may still go on: a second quarter of the same layer is the same turn.
      if (left <= 0) say((t) => t.puzzleOver);
      else if (isUndo) say((t) => t.puzzle(PUZZLES[round]));
      return;
    }
    const guided = learns && partOf() === 'together';
    // The player looks around: what the words call the front or the right is not the same any more.
    if (isAside && (guided || help > 0)) {
      if (wrong || coach.rest.length !== coach.idea?.moves.length) return say((t) => [t.around, ...(coach.rest[0] ? [turnWords(t, nameOf(coach.rest[0]))] : [])]);
      coach.forget();
      if (guided) return guide();
      coach.ask(s.cube);
      return say(frozen(help === 1 ? where : help === 2 ? seen : nextTurn));
    }
    if (!right) {
      wrong = true;
      const way = coach.mistake?.kind === 'way';
      if (guided || help > 0) say((t) => [way ? t.wrongWay : t.wrongLayer, way ? turnWords(t, nameOf(coach.rest[0] ?? move)) : t.takeBack]);
      if (!coach.idea && guided) guide();
      return;
    }
    if (guided) {
      if (!coach.idea) return guide();
      // In the middle of a series: what was said of the turn before is over.
      if (wrong || named) say(frozen(nextTurn));
      wrong = false;
      return;
    }
    wrong = false;
    if (help === 0) {
      if (isUndo) say((t) => [t.taken]);
      return;
    }
    if (coach.idea) return say(frozen(nextTurn));
    // The idea is done. The next one waits to be asked for.
    help = 1;
    coach.ask(s.cube);
    say(frozen(where));
  };

  /** Plays a turn whose layers are already `angle` on their way. */
  const commit = (move: Move, angle = 0, { isUndo = false, byCoach = false } = {}) => {
    const signed = move.quarters === 3 && angle <= 0 ? -1 : move.quarters;
    s.cube = turned(s.cube, move);
    s.spin = { move, angle: angle - signed * QUARTER, held: false };
    if (isUndo) {
      if (!isWhole(move)) turns--;
    } else {
      history.push(move);
      if (!isWhole(move)) turns++;
    }
    if (!isWhole(move) && timed && !running) {
      running = true;
      looking = 0;
    }
    ctx.sound?.('tap');
    if (!byCoach) ctx.did?.(isUndo ? 'undo' : isWhole(move) ? 'cube' : 'turn');
    const [asked] = coach.rest;
    const isAside = coach.idea !== null && isWhole(move) && !(isWhole(asked) && asked.axis === move.axis);
    const right = coach.played(move);
    follow(move, right, isUndo, isAside);
    keep();
    refresh();
  };
  const canTurn = (move: Omit<Move, 'quarters'>) => s.joy < 0 && !(learns && partOf() === 'watch') && then === null && (move.layers === WHOLE || !touches());

  const undo = () => {
    const last = history[history.length - 1];
    if (!last || s.joy >= 0 || touches() || then) return say((t) => [t.nothing]);
    history.pop();
    commit(inverse(last), 0, { isUndo: true });
  };

  /** One step of help more each time, always worked out from the cube as it is. */
  const askHelp = () => {
    if (s.joy >= 0 || then) return;
    ctx.did?.('help');
    helps++;
    if (touches()) {
      const at = partOf() === 'alone' ? wanted!.at : null;
      const colors = at && placesOf(at).map((one) => wanted!.cube[one]);
      s.lit = colors ? atPiece(colors) : (piece) => sidesOf(piece) === asked + 1;
      return;
    }
    if (puzzles) {
      const left = PUZZLES[round] - costOfAll(history);
      const way = shortest(s.cube, Math.max(0, left));
      direct = way?.[0] ?? null;
      if (direct) {
        const name = nameOf(direct);
        say((t) => [turnWords(t, name)]);
      } else say((t) => (left > 0 ? t.puzzleFar : t.puzzleOver));
      return;
    }
    // A light mix is a few turns from its end: the method of the lessons would make a long way of it.
    if (timed && place === 'facile') {
      if (direct) return commit(direct, 0, { byCoach: true });
      direct = shortest(s.cube, TURNS.facile)?.[0] ?? null;
      if (direct) {
        const name = nameOf(direct);
        help = 0;
        coach.forget();
        return say((t) => [t.near, turnWords(t, name)]);
      }
    }
    const idea = coach.ask(s.cube);
    if (!idea) return;
    if (learns && partOf() === 'together') {
      const { colors } = idea;
      named = true;
      return say(frozen((t) => [colors.length > 0 ? t.look(colorsOf(t, colors)) : t.see[idea.kind], turnWords(t, nameOf(coach.rest[0]))]));
    }
    help = Math.min(4, help + 1);
    if (help === 1) say(frozen(where));
    else if (help === 2) say(frozen((t) => (idea.colors.length > 1 ? [t.look(colorsOf(t, idea.colors)), t.see[idea.kind]] : [t.see[idea.kind], t.todo[idea.kind]])));
    else if (help === 3) say(frozen(nextTurn));
    else {
      help = 3;
      commit(coach.rest[0], 0, { byCoach: true });
      if (coach.idea) say((t) => [t.shown]);
    }
  };

  /** A piece was touched, in the first lesson. */
  const touchPiece = (at: Vec) => {
    if (then) return;
    const together = partOf() === 'together';
    const colors = placesOf(at).map((one) => s.cube[one]);
    const right = together ? sidesOf(at) === asked + 1 : placesOf(wanted!.at).length === colors.length && placesOf(wanted!.at).every((one) => colors.includes(wanted!.cube[one]));
    s.lit = atPiece(colors);
    if (!right) {
      ctx.sound?.('error');
      return say((t) => t.first.is(colorsOf(t, colors)));
    }
    ctx.sound?.('pickup');
    say((t) => [t.first.yes]);
    after(PAUSE, () => {
      if (!together) return nextPart();
      asked++;
      askPiece();
    });
  };

  const act = (id: string) => {
    if (id.startsWith('turn:')) {
      const move = moveOf(id.slice(5));
      if (canTurn(move)) commit(move);
    } else if (id === 'undo') undo();
    else if (id === 'help') askHelp();
    else if (id === 'next') nextPart();
    else if (id === 'again') startPart();
    else if (id === 'ready' && history.length > 0) {
      setCube(from);
      say((t) => t.puzzle(PUZZLES[round]));
    }
    refresh();
  };
  const touch = createTouch<string>((x, y) => s.buttons.find(({ box }) => x >= box.x - 3 && x <= box.x + box.width + 3 && y >= box.y - 3 && y <= box.y + box.height + 3)?.id ?? null);

  // The finger on the cube, or beside it.
  let drag: Drag | null = null;
  /** The finger came down on a button: only then does its release press one. */
  let pressing = false;
  const [a, b] = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  const decide = (d: Drag, dx: number, dy: number): Drag['turning'] => {
    let turning: Drag['turning'] = null;
    if (d.hit && !touches()) {
      const { face, normal, at } = PLACES[d.hit.place];
      const { point } = d.hit;
      let best = 0;
      for (const way of [FRAMES[face].across, FRAMES[face].down]) {
        eye.spot(face, point, a);
        eye.spot(face, point.map((v, i) => v + way[i]) as unknown as Vec, b);
        const [vx, vy] = [b.x - a.x, b.y - a.y];
        const length = Math.hypot(vx, vy);
        const share = Math.abs(dx * vx + dy * vy) / length;
        if (share <= best) continue;
        best = share;
        // The layer turns around the axis that is square to the face and to the way of the finger.
        const around = [normal[1] * way[2] - normal[2] * way[1], normal[2] * way[0] - normal[0] * way[2], normal[0] * way[1] - normal[1] * way[0]];
        const axis = around.findIndex((v) => v !== 0) as Move['axis'];
        turning = { move: { axis, layers: 1 << (at[axis] + 1) }, ux: vx / length, uy: vy / length, perUnit: around[axis] / (length * (solid ? 1.5 : 1.9)) };
      }
    } else {
      const sideways = Math.abs(dx) >= Math.abs(dy);
      const perUnit = 1.25 / (eye.side * 0.5);
      // To the left of the middle, the cube tips towards the player or away; to the right, to the side: the face under the finger follows it.
      const tips = d.x < eye.middle.x + eye.side * 0.1;
      turning = sideways ? { move: { axis: 1, layers: WHOLE }, ux: 1, uy: 0, perUnit } : { move: { axis: tips ? 0 : 2, layers: WHOLE }, ux: 0, uy: 1, perUnit: tips ? perUnit : -perUnit };
    }
    return turning && canTurn(turning.move) ? turning : null;
  };
  const slide = (x: number, y: number) => {
    if (!drag) return;
    const [dx, dy] = [x - drag.x, y - drag.y];
    if (!drag.turning) {
      if (Math.hypot(dx, dy) < SURE) return;
      const turning = decide(drag, dx, dy);
      if (!turning) {
        drag = null;
        return;
      }
      ctx.sound?.('pickup');
      drag.turning = turning;
      // What it took to be sure does not count: the layer leaves from its place.
      const sure = SURE * 0.6 * Math.sign(dx * turning.ux + dy * turning.uy);
      drag.x += turning.ux * sure;
      drag.y += turning.uy * sure;
    }
    const { ux, uy, perUnit, move } = drag.turning;
    // Half a circle at most: further, the finger is out of the cube, and a whole circle would be nothing.
    drag.angle = Math.max(-2 * QUARTER, Math.min(2 * QUARTER, ((x - drag.x) * ux + (y - drag.y) * uy) * perUnit));
    s.spin = { move, angle: drag.angle, held: true };
  };
  const letGo = (counts: boolean) => {
    const last = drag;
    drag = null;
    if (!last?.turning) return;
    const { move } = last.turning;
    const most = last.time < QUICK ? 1 : 2;
    const quarters = counts ? Math.max(-most, Math.min(most, Math.round((last.angle + Math.max(-1, Math.min(1, last.speed * FLICK))) / QUARTER))) : 0;
    const whole = ((quarters % 4) + 4) % 4;
    if (whole === 0) {
      s.spin = { move, angle: last.angle - quarters * QUARTER, held: false };
      return;
    }
    commit({ ...move, quarters: whole });
    s.spin = { move, angle: last.angle - quarters * QUARTER, held: false };
  };

  // The keys.
  const ring = (): string[] => [...(canTurn({ axis: 0, layers: 1 }) ? RING : []), ...s.buttons.filter(({ id }) => !id.startsWith('turn:')).map(({ id }) => id), ...RING_WHOLE];
  const chooseBy = (by: number) => {
    if (touches()) {
      // The pieces that can be seen, and the buttons after them.
      const pieces = CUBIES.filter((at) => at.some((v) => v === 1));
      const all = pieces.length + s.buttons.length;
      aim = aim < 0 ? (by > 0 ? 0 : all - 1) : (aim + by + all) % all;
      s.focus = s.buttons[aim - pieces.length]?.id ?? null;
      const at = pieces[aim];
      s.lit = at ? (one) => one === at || one.every((v, i) => v === at[i]) : null;
      keys.value = at ? texts.key.piece(colorsOf(texts, placesOf(at).map((one) => s.cube[one]))) : texts.key.button(s.buttons[aim - pieces.length].label);
      return;
    }
    const all = ring();
    const now = s.focus ? all.indexOf(s.focus) : -1;
    s.focus = all[now < 0 ? (by > 0 ? 0 : all.length - 1) : (now + by + all.length) % all.length];
    const button = s.buttons.find(({ id }) => id === s.focus);
    s.chosen = button ? null : moveOf(s.focus);
    keys.value = button ? texts.key.button(button.label) : texts.layer(turnWords(texts, s.focus)).keys;
  };
  const press = (action: 'up' | 'down' | 'left' | 'right' | 'primary' | 'secondary') => {
    if (action === 'left' || action === 'right') return chooseBy(action === 'left' ? -1 : 1);
    if (action === 'secondary') return undo();
    if (touches()) {
      const at = CUBIES.filter((one) => one.some((v) => v === 1))[aim];
      if (action !== 'primary') {
        const turn = action === 'up' ? 'y' : 'y\'';
        commit(moveOf(turn));
        // Another piece is now under the same place.
        s.lit = null;
        aim = -1;
        keys.value = turnWords(texts, turn);
      } else if (s.focus) act(s.focus);
      else if (at) touchPiece(at);
      return;
    }
    if (s.focus === null) return chooseBy(1);
    if (s.buttons.some(({ id }) => id === s.focus)) {
      if (action === 'primary') act(s.focus);
      return;
    }
    const move = moveOf(s.focus);
    if (canTurn(move)) commit(action === 'down' ? inverse(move) : move);
  };

  const settle = () => {
    if (s.spin && !s.spin.held) s.spin = null;
  };
  const input = (event: InputEvent) => {
    if (outcome.value || event.type === 'swipe') return;
    if (event.type === 'action') {
      if (event.phase === 'up') return;
      settle();
      press(event.action);
      refresh();
      return;
    }
    const { phase, x, y } = event;
    if (phase === 'down') {
      if (!slow || s.spin === null) settle();
      s.focus = s.chosen = null;
      if (keys.value) keys.value = '';
      touch.down(x, y);
      pressing = touch.target !== null;
      drag = !pressing && !(slow && s.spin) ? { x, y, hit: eye.pick(x, y), turning: null, angle: 0, speed: 0, last: 0, time: 0 } : null;
    } else if (phase === 'move') {
      touch.move(x, y);
      slide(x, y);
    } else if (phase === 'cancel') {
      touch.cancel();
      letGo(false);
    } else {
      const id = touch.up(x, y);
      slide(x, y);
      const tapped = drag && !drag.turning ? drag.hit : null;
      letGo(true);
      if (tapped && touches()) touchPiece(PLACES[tapped.place].at);
      else if (id && pressing) act(id);
    }
    s.pressed = pressing ? touch.target : null;
    refresh();
  };

  const update = (dt: number) => {
    if (outcome.value) return;
    s.time += dt;
    if (drag?.turning) {
      drag.time += dt;
      // A finger that stops before it leaves has no speed.
      drag.speed += ((drag.angle - drag.last) / dt - drag.speed) * Math.min(1, dt * 18);
      drag.last = drag.angle;
      return tick(dt);
    }
    if (s.spin) {
      const { angle } = s.spin;
      const left = slow ? Math.max(0, Math.abs(angle) - (QUARTER / SHOW.turn) * dt) : Math.abs(angle) * Math.exp(-SNAP * dt) - 0.25 * dt;
      s.spin = left <= 0.004 ? null : { ...s.spin, angle: Math.sign(angle) * left };
      if (!s.spin && slow) wait = SHOW.between;
      return tick(dt);
    }
    if (s.joy >= 0) s.joy = Math.min(1, s.joy + dt / (JOY - 0.1));
    if (wait > 0) wait -= dt;
    else if (queue.length > 0) {
      const [move] = queue;
      queue = queue.slice(1);
      commit(move, 0, { byCoach: true });
      if (queue.length === 0) after(0.5, learns && lesson === 'pieces' ? () => { asked++; showFirst(); } : showIdea);
    } else if (then) {
      const next = then;
      then = null;
      next();
      refresh();
    }
    tick(dt);
  };
  /** The clock, once a second for what is drawn. */
  const tick = (dt: number) => {
    if (!timed || s.joy >= 0) return;
    const before = Math.floor(looking > 0 ? looking : seconds);
    if (looking > 0) {
      looking -= dt;
      if (looking <= 0) {
        running = true;
        say((t) => t.looked);
        if (layout.wide) refresh();
      }
    } else if (running) seconds += dt;
    if (Math.floor(looking > 0 ? looking : seconds) !== before) refresh();
  };

  // The start.
  if (ctx.prepared !== undefined) {
    const [start, played] = ctx.prepared.split('|').map(movesOf);
    setCube(turnedBy(SOLVED, start));
    for (const move of played) {
      s.cube = turned(s.cube, move);
      history.push(move);
      turns++;
    }
  } else if (learns) startPart();
  else if (puzzles) startPuzzle();
  else {
    const isNew = leaving !== null && leaving !== first;
    const saved = isNew || isTutorial ? null : store.saved(place);
    if (saved) {
      setCube(saved.cube);
      ({ turns, helps } = saved);
      seconds = saved.time;
      history = [...saved.history];
      from = turnedBy(saved.cube, undoing(history));
      running = turns > 0;
      say((t) => t.back);
    } else {
      setCube(turnedBy(SOLVED, scramble(mode === 'defis' ? createRandom(seedOfDay(place)) : random, mode === 'defis' ? TURNS.difficile : TURNS[place as Depth])));
      if (mode === 'defis') say((t) => t.daily);
      else if (options.observer === 'oui') {
        looking = LOOK_TIME;
        say((t) => t.looking);
      }
    }
  }
  refresh();

  /** The box of a screen held flat, or null: the page then leaves `free` to the scene. */
  let shape: GameShape | null = null;
  const lay = () => {
    layout = layoutOf(shape ? { x: 0, y: 0, ...shape } : free, padded, learns, !solid);
    solid?.fit(layout.cube, shape ?? undefined);
    refresh();
  };
  const arrange = (next: Box) => {
    if (shape || (next.x === free.x && next.y === free.y && next.width === free.width && next.height === free.height)) return;
    Object.assign(free, { x: next.x, y: next.y, width: next.width, height: next.height });
    lay();
  };
  const partNames = texts.parts;
  return {
    status,
    score: signal(null),
    outcome,
    hint,
    written: aside,
    chapter: learns || puzzles ? chapter : undefined,
    task: () => spokenOf(message.value),
    fit(next) {
      shape = next.wide ? next : null;
      lay();
    },
    field: eye.outline,
    input,
    update,
    render: solid ? (r) => drawOver(r, s, layout, eye, partNames) : (r) => drawFlat(r, s, layout, eye, partNames),
    render3d: solid ? (r3) => {
      arrange(r3.free);
      solid.draw(r3, s);
    } : undefined,
    target3d(target) {
      const { cube } = layout;
      const button = (id: string) => s.buttons.find((one) => one.id === id)?.box ?? null;
      if (target.y === TARGETS.row.y) {
        eye.spot(2, [0, -0.2, 1.5], a);
        return { x: a.x - eye.side * 0.13, y: a.y - eye.side * 0.13, width: eye.side * 0.26, height: eye.side * 0.26 };
      }
      if (target.y === TARGETS.beside.y) return { x: cube.x + 6, y: cube.y + cube.height - 62, width: 60, height: 56 };
      return button(target.x === TARGETS.undo.x ? 'undo' : 'help');
    },
    dispose() {
      touch.cancel();
      drag = null;
      keep();
      leaving = first;
      queueMicrotask(() => { leaving = null; });
    },
  };
}

const module: GameModule = {
  scene: SceneRenderer,
  meta,
  create,
  voice,
  cover: { options: { melange: 'moyen' }, seed: 4, area: { x: 50, y: 116, size: 260 }, play: ({ wait }) => wait(0.2) },
};
export default module;
