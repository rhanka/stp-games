/**
 * À sa place ! : a text, a room, and things to put where the text says. The room then shows what was understood: a mistake is seen in it and
 * in the text, side by side, and is put right with the hands.
 */
import { signal } from '@preact/signals';
import type { Action, Chapter, GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome, TutorialStep } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { PAPER, type Range } from './page';
import { CHECK, same, SPOT_RECTS, spotAt, type Target, TRAY_TOP, trayRect, VIEW } from './room';
import { check, createRound, falseSentence, isDone, isWon, type Level, LEVELS, missing, type Page, pageOf, place, sentencesOf, start, type State } from './rules';
import { advanceBody, CALL, carry, createBody, land, LIGHTING, send, type Shown } from './scene';
import { taskOf, type Texts, texts } from './texts';
import { createOver, createView2D } from './view';
import { createView3D } from './view3d';
import { differs, factsOf, placeWords, say, type Segment, type Sentence, type Spot, SPOTS, textOf } from './words';

/** Seconds that a page stays once it is right, after its last sentence. */
const STAYS = 1.1;
/** Seconds for a sentence of a story that is shown, and for its end. */
const TOLD = 1.5;
/** A slide shorter than this is still a touch. */
const SLIDE = 12;
/** Units above the finger: where it holds the thing. */
const HELD = 12;
/** Seconds that a short message stays on its paper, if nothing is touched. */
const SAID = 4;

const parseLevel = (value: string | undefined): Level => LEVELS.find((level) => level === value) ?? 'phrase';

/** The page of the tutorial: the cat goes under the table, and the ball is on the bed already. */
const LESSON: Page = {
  level: 'phrase', things: ['chat', 'ballon'], goal: ['table:sous', 'lit:sur'], aside: null,
  sentences: [{ kind: 'is', how: 'est', thing: 'chat', spot: 'table:sous' }, { kind: 'is', how: 'est', thing: 'ballon', spot: 'lit:sur' }],
};
export const tutorialOf = ({ tutorial }: Texts): TutorialStep[] => tutorial.map(({ text, keys }, i) => ({
  text, keys, ...[
    { start: { prepared: 'lire' }, target: trayRect(0, 2), action: 'pick' },
    { start: { prepared: 'poser' }, target: SPOT_RECTS['table:sous'], action: 'place' },
    { start: { prepared: 'verifier' }, target: CHECK, action: 'check' },
  ][i],
}));

const meta: GameMeta = {
  id: 'a-sa-place',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: [...texts.rules],
  players: 1,
  // A finger that is still down would act on what a key has begun: the story, the right page or the next one.
  hands: 'one',
  view: VIEW,
  categories: ['reflexion'],
  // The room is made from the text and from nothing else: only a sentence that is understood puts a thing at its place.
  educational: true,
  energy: 'calm',
  options: [
    { id: 'niveau', label: texts.optionLevel, choices: LEVELS.map((value) => ({ value, label: texts.levels[value] })), default: 'phrase' },
    { id: 'vue', label: texts.optionView, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
  tutorial: tutorialOf(texts),
};

/** Letters of the parts of a sentence that have this role. */
function rolesOf(segments: readonly Segment[], sentence: number, role: Segment['role']): Range[] {
  let from = 0;
  return segments.flatMap((segment) => {
    const range = { sentence, from, to: (from += segment.text.length) };
    return segment.role === role ? [range] : [];
  });
}

function create(ctx: GameContext): GameInstance {
  const { lang } = texts;
  let first = start(ctx.prepared ? [LESSON, LESSON] : createRound(ctx.random, parseLevel(ctx.options.niveau)));
  if (ctx.prepared) first = { ...first, placed: ctx.prepared === 'verifier' ? LESSON.goal : [null, 'lit:sur'] };
  const shown: Shown = {
    state: first, bodies: [], sentences: [], task: '', edition: 0, under: [], lit: [], right: [], framed: -1, strip: null, chosen: ctx.prepared === 'poser' ? 0 : -1, dragging: false, over: null,
    gone: [], focus: null, pressed: null, passing: -1, star: false, replay: null, calling: -1, time: 0,
  };
  const status = signal('');
  /** The scene shows or writes all that is said: a message of the page would come over the text on a wide screen. */
  const written = signal(true);
  const score = signal(0);
  const outcome = signal<Outcome | null>(null);
  const chapter = signal<Chapter>({ name: texts.page, count: '' });
  /** The round after the page that is right. */
  let next: State | null = null;

  /** For a screen reader: the scene shows it already. */
  const tell = (text: string) => { status.value = text; };
  const things = () => pageOf(shown.state).things;
  const wholeText = () => shown.sentences.join(' ');
  /** What is underlined in the text, for those who listen. */
  const underlined = () => (shown.under.length > 0 ? ` ${texts.underlined(shown.under.map(({ sentence, from, to }) => shown.sentences[sentence].slice(from, to)))}` : '');
  const tellText = () => tell(wholeText() + underlined());
  /** What to do comes first, then the text. */
  const tellPage = () => tell(`${shown.task && `${shown.task} `}${texts.pageOf(shown.state.at + 1, shown.state.pages.length)} ${wholeText()}`);

  // The page --------------------------------------------------------------------------------------------------------

  /** Sends every thing where the round says it is. */
  const settleBodies = () => shown.bodies.forEach((body, i) => send(body, i, shown.bodies.length, shown.state.placed[i]));
  /** With the most help, the sentences that speak of the chosen thing are lit. A clue is never: it would tell which thing it is. */
  const light = () => {
    const { chosen, state } = shown;
    const thing = things()[chosen];
    shown.lit = chosen < 0 || state.help < 2 || pageOf(state).level === 'indices' ? []
      : sentencesOf(state).flatMap((sentence, i) => (say(sentence, lang).some(({ of }) => of === thing) ? [i] : []));
  };
  /** A move, a check or a new page ends all that the last answer began, the story that is told as well. */
  const clearAnswer = () => {
    if (shown.under.length > 0) shown.edition++;
    Object.assign(shown, { under: [], right: [], framed: -1, strip: null, replay: null });
  };
  const openPage = () => {
    const { state } = shown;
    const { length } = things();
    shown.sentences = sentencesOf(state).map((sentence) => textOf(say(sentence, lang)));
    // The tutorial has its own sentence.
    shown.task = ctx.prepared ? '' : taskOf(texts, state);
    shown.edition++;
    clearAnswer();
    Object.assign(shown, { bodies: things().map((_, i) => createBody(i, length)), gone: things().map(() => false), lit: [], passing: -1, star: false, calling: -1, pressed: null, over: null, dragging: false });
    settleBodies();
    shown.bodies.forEach(land);
    chapter.value = { name: texts.page, count: `${state.at + 1}/${state.pages.length}` };
    tellPage();
  };

  /** Things that still are on the tray. */
  const waiting = () => things().flatMap((_, i) => (shown.state.placed[i] === null && !shown.gone[i] ? [i] : []));
  /** Says it on a paper of the scene: under what the room shows after a mistake, or alone for a moment. */
  const write = (text: string) => {
    const { strip } = shown;
    shown.strip = strip?.lines.length === 3 ? { ...strip, lines: [strip.lines[0], strip.lines[1], text] } : { lines: [text], from: 0, to: 0, low: waiting().length > 0, left: SAID };
    shown.edition++;
    tell(text);
  };
  /** The next touch says that a short message was read. */
  const hush = () => {
    if (shown.strip && shown.strip.left < Infinity) shown.strip = null;
  };

  // What the player does ----------------------------------------------------------------------------------------------

  const choose = (index: number) => {
    shown.chosen = index;
    light();
    ctx.sound?.('tap');
    tell(texts.chosen(things()[index]));
    if (ctx.prepared && index === 0) ctx.did?.('pick');
  };
  /** Nothing is chosen any more. What was chosen stays where it is, and this is said. */
  const leave = () => {
    const { chosen } = shown;
    shown.chosen = -1;
    light();
    if (chosen >= 0) tell(texts.stays(things()[chosen]));
  };
  const put = (index: number, spot: Spot | null) => {
    const { state } = shown;
    const after = place(state, index, spot);
    if (after === state) {
      leave();
      return settleBodies();
    }
    shown.chosen = -1;
    light();
    shown.state = after;
    clearAnswer();
    settleBodies();
    ctx.sound?.(spot ? 'move' : 'card');
    // Where the text speaks of one thing, the one that was there goes back to the tray: the line over the text says why.
    const sent = things().findIndex((_, i) => i !== index && state.placed[i] !== null && after.placed[i] === null);
    const task = ctx.prepared ? '' : sent >= 0 ? texts.alone(things()[sent]) : taskOf(texts, after);
    if (task !== shown.task) shown.edition++;
    shown.task = task;
    tell(`${sent >= 0 ? `${task} ` : ''}${spot ? (missing(after) === 0 ? texts.ready : texts.placed) : texts.back}`);
    if (ctx.prepared && spot === LESSON.goal[index]) ctx.did?.('place');
  };

  /** After a mistake: the sentence that is not true in the room, and what the room says instead. */
  const showWrong = (thing: number, early: boolean) => {
    const { state } = shown;
    const page = pageOf(state);
    const sentences = sentencesOf(state);
    const name = things()[thing];
    const spot = state.placed[thing]!;
    const goal = page.goal[thing];
    const lines = texts.yours(name, spot);
    const text = lines.join(' ');
    if (page.level === 'indices') {
      const often = state.misses > 1;
      const help = !often ? texts.clue : goal ? texts.think(goal) : texts.fewer;
      shown.under = sentences.flatMap((sentence, i) => rolesOf(say(sentence, lang), i, goal ? 'spot' : 'clue'));
      if (often && !goal) {
        // The text speaks of one thing: the two others go.
        shown.gone = page.goal.map((one) => one === null);
        shown.state = { ...state, placed: page.goal.map(() => null) };
        settleBodies();
      }
      shown.strip = { lines: [...lines, help], from: 0, to: 0, low: waiting().length > 0, left: Infinity };
      shown.edition++;
      return tell(`${text} ${help}${underlined()}`);
    }
    const [now, wanted] = [placeWords(spot, lang), placeWords(goal!, lang)];
    const from = lines[1].length - 1 - now.length;
    const [a, b] = differs(now, wanted);
    const help = page.level !== 'histoire' ? texts.reread : state.misses > 1 ? texts.again : early ? texts.early : texts.ends(name);
    shown.strip = { lines: [...lines, help], from: from + a, to: from + b, low: false, left: Infinity };
    shown.edition++;
    if (page.level === 'histoire') {
      if (state.misses > 1) {
        shown.replay = { step: -1, age: TOLD };
        shown.bodies.forEach((body, i) => send(body, i, shown.bodies.length, null));
        tell(`${text} ${texts.story}`);
      } else tell(`${text} ${help}`);
      return;
    }
    shown.framed = falseSentence(state);
    shown.right = sentences.flatMap((sentence, i) => {
      const facts = factsOf(sentence);
      return facts.length > 0 && facts.every((fact) => state.placed[page.things.indexOf(fact.thing)] === fact.spot) ? [i] : [];
    });
    const words = shown.sentences[shown.framed];
    const place = wordsOfPlace(sentences[shown.framed], name);
    shown.under = place ? [{ sentence: shown.framed, from: place[0], to: place[1] }] : [];
    tell(`${text} ${texts.rereadThis} ${words}${underlined()}`);
  };
  /** The letters that say where this thing is, in a sentence. */
  const wordsOfPlace = (sentence: Sentence, thing: string): [number, number] | null => {
    let from = 0;
    for (const { text, role, of } of say(sentence, lang)) {
      if (role === 'spot' && of === thing) return [from, from + text.length];
      from += text.length;
    }
    return null;
  };

  const verify = () => {
    leave();
    const { state: after, answer } = check(shown.state);
    if (answer.verdict === 'missing') {
      ctx.sound?.('tap');
      return write(texts.missing(missing(shown.state)));
    }
    if (answer.verdict === 'again') {
      ctx.sound?.('tap');
      return write(texts.unmoved);
    }
    clearAnswer();
    if (answer.verdict === 'wrong') {
      shown.state = after;
      ctx.sound?.('tap');
      return showWrong(answer.thing, answer.early);
    }
    // What lies on the tray and is not in the text does not matter any more.
    next = after;
    shown.passing = 0;
    shown.star = answer.star;
    shown.focus = null;
    score.value = after.stars;
    ctx.sound?.('pickup');
    tell(texts.right);
    ctx.did?.('check');
  };
  const turnPage = () => {
    if (!next) return;
    const { stars, pages } = next;
    if (isDone(next)) {
      shown.passing = Math.max(shown.passing, 99);
      outcome.value = { result: isWon(next) ? 'won' : 'finished', message: texts.won(stars, pages.length) };
      return;
    }
    shown.state = next;
    next = null;
    openPage();
  };
  const endReplay = () => {
    shown.replay = null;
    shown.lit = [];
    settleBodies();
    tell(`${texts.again} ${wholeText()}`);
  };

  /** A place alone is not enough: the things say that one of them is to be chosen. */
  const call = () => {
    shown.calling = 0;
    write(texts.first);
  };

  const act = (target: Target) => {
    const { state, chosen } = shown;
    if (target.kind === 'text') tellText();
    else if (target.kind === 'check') verify();
    else if (target.kind === 'thing') {
      if (chosen === target.index) leave();
      else choose(target.index);
    } else if (chosen >= 0) put(chosen, target.spot);
    else {
      const there = state.placed.indexOf(target.spot);
      if (there >= 0) choose(there);
      else call();
    }
  };

  /** Ends what moves. True when a touch does nothing else than that. */
  const settle = (): boolean => {
    if (shown.passing >= 0) {
      if (shown.passing > 0.6) turnPage();
      return true;
    }
    if (shown.replay) {
      if (shown.replay.step > 0) endReplay();
      return true;
    }
    return false;
  };

  // The finger --------------------------------------------------------------------------------------------------------

  const within = (x: number, y: number, at: { x: number; y: number; width: number; height: number }) => x >= at.x && x <= at.x + at.width && y >= at.y && y <= at.y + at.height;
  const targetAt = (x: number, y: number): Target | null => {
    if (within(x, y, PAPER)) return { kind: 'text' };
    if (within(x, y, CHECK)) return { kind: 'check' };
    const index = waiting().find((i) => within(x, y, trayRect(i, things().length)));
    if (index !== undefined) return { kind: 'thing', index };
    const spot = spotAt(x, y, 6);
    return spot && { kind: 'spot', spot };
  };
  /** The thing that the finger holds, if it slides now. */
  const heldBy = (target: Target | null): number => (target?.kind === 'thing' ? target.index : target?.kind === 'spot' ? shown.state.placed.indexOf(target.spot) : -1);
  let from = { x: 0, y: 0 };
  const release = () => {
    shown.pressed = null;
    if (!shown.dragging) return;
    shown.dragging = false;
    shown.over = null;
    leave();
    settleBodies();
  };
  const slide = (x: number, y: number) => {
    if (!shown.dragging) {
      const held = heldBy(shown.pressed);
      if (held < 0 || Math.hypot(x - from.x, y - from.y) <= SLIDE) return;
      choose(held);
      shown.dragging = true;
    }
    carry(shown.bodies[shown.chosen], x, y);
    shown.over = spotAt(x, y - HELD, 20);
  };
  const touch = (event: Extract<InputEvent, { type: 'pointer' }>) => {
    const { x, y, phase } = event;
    if (phase === 'down') {
      shown.focus = null;
      from = { x, y };
      if (settle()) return;
      hush();
      shown.pressed = targetAt(x, y);
      // Beside everything: the chosen thing goes back to the tray.
      if (shown.pressed) return;
      if (shown.chosen < 0) call();
      else if (y > TRAY_TOP) put(shown.chosen, null);
    } else if (phase === 'cancel') release();
    else if (shown.pressed) {
      slide(x, y);
      if (phase === 'move') return;
      const { pressed, dragging, over, chosen } = shown;
      if (dragging) {
        shown.dragging = false;
        shown.over = null;
        // Let go over the tray, it goes back there; anywhere else, to where it was.
        put(chosen, over ?? (y > TRAY_TOP ? null : shown.state.placed[chosen]));
      } else if (Math.hypot(x - from.x, y - from.y) <= SLIDE || same(targetAt(x, y), pressed)) act(pressed);
      shown.pressed = null;
    }
  };

  // The keyboard ------------------------------------------------------------------------------------------------------

  const targets = (): Target[] => [{ kind: 'text' }, ...SPOTS.map((spot): Target => ({ kind: 'spot', spot })), ...waiting().map((index): Target => ({ kind: 'thing', index })), { kind: 'check' }];
  const middleOf = (target: Target): [number, number] => {
    const at = target.kind === 'text' ? PAPER : target.kind === 'check' ? CHECK : target.kind === 'spot' ? SPOT_RECTS[target.spot] : trayRect(target.index, things().length);
    return [at.x + at.width / 2, at.y + at.height / 2];
  };
  /** The nearest target on that side: what is straight ahead comes first. */
  const move = (action: Action) => {
    const all = targets();
    if (!shown.focus || !all.some((target) => same(target, shown.focus))) {
      shown.focus = all.find(({ kind }) => kind === 'thing') ?? all[all.length - 1];
      return;
    }
    const [x, y] = middleOf(shown.focus);
    let near = Infinity;
    const [dx, dy] = [action === 'right' ? 1 : action === 'left' ? -1 : 0, action === 'down' ? 1 : action === 'up' ? -1 : 0];
    for (const target of all) {
      const [tx, ty] = middleOf(target);
      const ahead = (tx - x) * dx + (ty - y) * dy;
      const aside = Math.abs((tx - x) * dy) + Math.abs((ty - y) * dx);
      if (ahead < 8 || (dx !== 0 && aside > 70) || ahead + 2 * aside >= near) continue;
      near = ahead + 2 * aside;
      shown.focus = target;
    }
  };
  const tellFocus = () => {
    const { focus, state } = shown;
    if (!focus) return;
    if (focus.kind === 'text') tellText();
    else if (focus.kind === 'check') tell(texts.atButton(texts.check));
    else if (focus.kind === 'thing') tell(texts.atThing(things()[focus.index]));
    else tell(texts.atSpot(focus.spot, things()[state.placed.indexOf(focus.spot)] ?? null));
  };
  const press = (action: Action) => {
    if (action === 'secondary') {
      const there = shown.focus?.kind === 'spot' ? shown.state.placed.indexOf(shown.focus.spot) : -1;
      if (shown.chosen >= 0) {
        if (shown.state.placed[shown.chosen] === null) leave();
        else put(shown.chosen, null);
      } else if (there >= 0) put(there, null);
      return;
    }
    if (action !== 'primary') {
      move(action);
      return tellFocus();
    }
    if (!shown.focus || !targets().some((target) => same(target, shown.focus))) move('down');
    const target = shown.focus!;
    const { placed } = shown.state;
    act(target);
    if (shown.passing >= 0) return;
    // The next thing to do is under the key: a free spot, always the same one, then what is left on the tray.
    if (target.kind === 'thing' && shown.chosen >= 0) shown.focus = { kind: 'spot', spot: SPOTS.find((spot) => !placed.includes(spot))! };
    else if (target.kind === 'spot' && shown.state.placed !== placed) shown.focus = missing(shown.state) > 0 && waiting().length > 0 ? { kind: 'thing', index: waiting()[0] } : { kind: 'check' };
  };

  const input = (event: InputEvent) => {
    if (outcome.value || event.type === 'swipe') return;
    if (event.type === 'pointer') return touch(event);
    if (event.phase === 'up') return;
    if (settle()) return;
    hush();
    press(event.action);
  };

  const update = (dt: number) => {
    if (outcome.value) return;
    shown.time += dt;
    shown.bodies.forEach((body) => advanceBody(body, dt));
    if (shown.calling >= 0 && (shown.calling += dt) >= CALL) shown.calling = -1;
    if (shown.strip && (shown.strip.left -= dt) <= 0) shown.strip = null;
    if (shown.passing >= 0) {
      shown.passing += dt;
      if (shown.passing >= shown.sentences.length * LIGHTING + STAYS) turnPage();
    }
    const { replay } = shown;
    if (!replay) return;
    replay.age += dt;
    if (replay.age < TOLD) return;
    const sentences = sentencesOf(shown.state);
    do replay.step++;
    while (replay.step < sentences.length && factsOf(sentences[replay.step]).length === 0);
    if (replay.step >= sentences.length) return endReplay();
    replay.age = 0;
    shown.lit = [replay.step];
    for (const { thing, spot } of factsOf(sentences[replay.step])) {
      const i = things().indexOf(thing);
      send(shown.bodies[i], i, shown.bodies.length, spot);
    }
    ctx.sound?.('move');
    tell(shown.sentences[replay.step]);
  };

  openPage();
  const view3d = ctx.options.vue === '3d' ? createView3D(shown) : null;
  return {
    status, written, score, outcome, chapter, input, update,
    render: view3d ? createOver(shown) : createView2D(shown),
    render3d: view3d ? (r3) => view3d.draw(r3) : undefined,
    dispose: release,
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  cover: {
    seed: 4,
    options: { niveau: 'details', vue: '2d' },
    area: { x: 3, y: 112, size: 330 },
    play({ press, wait }) {
      // One thing after the other, on the first spots.
      for (let i = 0; i < 2; i++) {
        press('primary');
        for (let k = 0; k <= i * 2; k++) press(k % 2 ? 'right' : 'down');
        press('primary');
        wait(0.5);
      }
    },
  },
};
export default module;
