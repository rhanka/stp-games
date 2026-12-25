/**
 * Chacun sa part : some food, some friends, and knives. It is cut as one wants, as long as everybody gets the same with nothing left; then the
 * share is written as a fraction of one whole. A mistake is shown with the pieces themselves, side by side.
 */
import { signal } from '@preact/signals';
import type { Action, Chapter, GameContext, GameInstance, GameMeta, GameModule, GameShape, InputEvent, Outcome, Rect, TutorialStep } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { box } from './box';
import { headOf, type Move, resume, wordOf } from './kept';
import { outlineOf, placesOf, rectOf, same, slotRect, type Target, targetAt, targetsOf, VIEW, WIDE } from './layout';
import {
  createRound, cut, type Fraction, give, giveAll, helpOf, isDone, isWon, KNIVES, type Level, LEVELS, marksOf, type Page, pageOf, type Piece, samePiece, serve, start, type State, takeBack, undo, WHOLE, write,
} from './rules';
import { advanceBody, arrange, BLADE, CALL, chosenOf, GLAD, land, LOOK, type Shown, tallOf, topOf, widthOf, writes } from './scene';
import { sideOf } from './tart';
import { said, type Texts, texts } from './texts';
import { createOver, createView2D } from './view';
import { createView3D } from './view3d';
import { taskOf, voice } from './voice';

/** A slide shorter than this is still a touch. */
const SLIDE = 12;
const parseLevel = (value: string | undefined): Level => LEVELS.find((level) => level === value) ?? 'moyen';

/** Seconds without a touch or a key, before the paper says what could be done. */
const WAITS = 14;

/** The page of the tutorial: one tart for two. */
const LESSON: Page = { level: 'facile', food: 'tarte', goods: [WHOLE], guests: ['lapin', 'renard'], writings: 1 };
const LESSONS = ['couper', 'donner', 'servir', 'ecrire', 'verifier'];
const UPRIGHT = placesOf();
export const tutorialOf = ({ tutorial }: Texts): TutorialStep[] => tutorial.map(({ text, keys }, i) => ({
  text, keys, ...[
    { start: { prepared: 'couper' }, target: UPRIGHT.knife(KNIVES.facile.length, 0), action: 'cut' },
    { start: { prepared: 'donner' }, target: UPRIGHT.buttons.all, action: 'give' },
    { start: { prepared: 'servir' }, target: UPRIGHT.buttons.serve, action: 'serve' },
    { start: { prepared: 'ecrire' }, target: UPRIGHT.number(1), action: 'number' },
    { start: { prepared: 'verifier' }, target: UPRIGHT.check, action: 'check' },
  ][i],
}));
/** Where the tutorial begins: what the steps before would have done. */
function prepared(name: string): State {
  let state = start([LESSON, LESSON]);
  if (name === 'couper') return state;
  state = cut(state, state.board.table[0], 2)!;
  if (name === 'donner') return state;
  const gift = giveAll(state, state.board.table[0]);
  if ('state' in gift) state = gift.state;
  return name === 'servir' ? state : serve(state).state;
}

const meta: GameMeta = {
  id: 'chacun-sa-part',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: [...texts.rules],
  players: 1,
  // A finger that holds a piece while another one serves, or turns the page, would let it go in the next one.
  hands: 'one',
  view: VIEW,
  wide: WIDE,
  categories: ['calcul'],
  // Only equal shares are served, and only a fraction of that length is accepted: neither a count of the pieces nor the numbers of the order are.
  educational: true,
  energy: 'calm',
  options: [
    { id: 'niveau', label: texts.optionLevel, choices: LEVELS.map((value) => ({ value, label: texts.levels[value] })), default: 'moyen' },
    { id: 'vue', label: texts.optionView, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
  tutorial: tutorialOf(texts),
};

function create(ctx: GameContext): GameInstance {
  const lesson = LESSONS.find((name) => name === ctx.prepared);
  const kept = ctx.prepared && !lesson ? resume(ctx.prepared) : null;
  const slotsOf = (places: Shown['places']) => [slotRect(places, 'top'), slotRect(places, 'bottom')] as const;
  const shown: Shown = {
    state: lesson ? prepared(lesson) : kept?.state ?? start(createRound(ctx.random, parseLevel(ctx.options.niveau))),
    places: UPRIGHT, slots: slotsOf(UPRIGHT), smiles: [], guided: false,
    bodies: [], chosen: null, held: false, phase: 'share', age: 0, versus: null, blade: null, top: 0, bottom: 0, slot: 'top', strip: null, stripName: '', marks: null,
    star: false, lines: [], edition: 0, calling: -1, callers: 'pieces', focus: null, pressed: null, time: 0,
  };
  const status = signal('');
  /** The paper of the scene holds all that is said: a message of the page would come over the counter on a wide screen. */
  const written = signal(true);
  const score = signal(shown.state.stars);
  const outcome = signal<Outcome | null>(null);
  const chapter = signal<Chapter>({ name: texts.page, count: '' });
  /** The round as it is kept: '' until something is done. */
  const saves = signal(kept ? ctx.prepared! : '');
  const head = headOf(shown.state.pages);
  const words = [...(kept?.words ?? [])];
  const keep = (move: Move) => {
    words.push(wordOf(move));
    saves.value = `${head}${words.join(' ')}.`;
  };
  /** Seconds since the last touch or key. */
  let still = 0;
  /** The round after the page that is done. */
  let next: State | null = null;

  const page = () => pageOf(shown.state);
  /** For a screen reader. */
  const tell = (text: string) => { status.value = text; };
  /** On the paper, and for a screen reader, which hears `more` as well. */
  const note = (lines: readonly string[], more = '') => {
    shown.lines = lines;
    shown.edition++;
    tell([...lines, more].filter(Boolean).join(' '));
  };

  /** All that the last answer began: a new move or a new page ends it. */
  const clearAnswer = () => Object.assign(shown, { versus: null, strip: null, marks: null, calling: -1, callers: 'pieces' });
  const enter = (phase: Shown['phase']) => Object.assign(shown, { phase, age: 0 });
  /** `news`: what is said before the rest. */
  const openPage = (news = '') => {
    clearAnswer();
    enter('share');
    Object.assign(shown, { bodies: [], chosen: null, held: false, blade: null, top: 0, bottom: 0, slot: 'top', star: false, pressed: null });
    const { at, pages } = shown.state;
    shown.smiles = page().guests.map(() => -Infinity);
    shown.guided = at === 0 && !lesson;
    arrange(shown);
    land(shown);
    chapter.value = { name: texts.page, count: `${at + 1}/${pages.length}` };
    const what = shown.guided ? texts.guide : texts.first;
    note([news || what]);
    tell([news, texts.pageOf(at + 1, pages.length), texts.order(page()), what].filter(Boolean).join(' '));
  };
  const askShare = () => {
    enter('write');
    clearAnswer();
    Object.assign(shown, { chosen: null, focus: shown.focus && { kind: 'number', index: 0 } });
    arrange(shown);
    shown.edition++;
    shown.lines = [];
    tell(`${texts.ask(page().food)} ${hears(0)}`);
  };

  // What some pieces are, for those who listen: how many, and how they were cut. Never their fraction.
  const seen = (pieces: readonly Piece[]) => texts.seen(page(), pieces);
  const hears = (friend: number) => texts.atGuest(page().guests[friend], seen(shown.state.board.plates[friend]));
  const rowOf = (good: number) => shown.state.board.table.filter((piece) => piece.good === good);

  // Sharing ----------------------------------------------------------------------------------------------------------

  /** A move that is done. What was shown of the last mistake goes. */
  const moved = (state: State, sound: 'card' | 'move', text: string) => {
    shown.state = state;
    shown.chosen = null;
    clearAnswer();
    arrange(shown);
    ctx.sound?.(sound);
    note([text]);
  };
  const refuse = (text: string) => {
    ctx.sound?.('tap');
    note([text]);
  };
  const cutWith = (parts: number) => {
    const piece = chosenOf(shown);
    if (!piece) return refuse(texts.empty);
    const after = cut(shown.state, piece, parts);
    if (!after) return refuse(texts.small);
    const { x, y, whole, deep } = shown.bodies.find((body) => samePiece(body.piece, piece))!;
    keep({ kind: 'cut', piece, to: parts });
    moved(after, 'card', texts.cut(parts));
    shown.blade = { lane: { x, y, whole, deep }, length: piece.length / WHOLE, parts, across: sideOf(page().food, { ...piece, length: piece.length / parts, path: [parts] }) !== 'all', age: 0 };
    if (parts === 2) ctx.did?.('cut');
  };
  /** The same size again, to go on giving. */
  const chooseLike = (piece: Piece) => { shown.chosen = shown.state.board.table.find(({ length }) => length === piece.length) ?? null; };
  const giveTo = (friend: number, piece: Piece) => {
    const guest = page().guests[friend];
    const after = give(shown.state, piece, friend);
    if (!after) {
      arrange(shown);
      return refuse(texts.full(guest));
    }
    keep({ kind: 'give', piece, to: friend });
    moved(after, 'move', texts.gaveTo(guest));
    shown.smiles[friend] = shown.time;
    chooseLike(piece);
  };
  const giveToAll = () => {
    const piece = chosenOf(shown);
    if (!piece) return refuse(texts.empty);
    const gift = giveAll(shown.state, piece);
    if ('missing' in gift) return refuse(texts.missing(gift.missing));
    if ('full' in gift) return refuse(texts.full(page().guests[gift.full]));
    keep({ kind: 'all', piece });
    moved(gift.state, 'move', texts.gave);
    shown.smiles.fill(shown.time);
    chooseLike(piece);
    ctx.did?.('give');
    // The first page is won in two touches: once all is given, it is served.
    if (shown.guided && !chosenOf(shown)) serveAll();
  };
  const takeFrom = (friend: number) => {
    const after = takeBack(shown.state, friend);
    if (!after) return refuse(texts.empty);
    const piece = shown.state.board.plates[friend].at(-1)!;
    keep({ kind: 'back', friend });
    moved(after, 'card', texts.took(page().guests[friend]));
    shown.chosen = after.board.table.find((one) => samePiece(one, piece)) ?? null;
  };
  const stepBack = () => {
    const after = undo(shown.state);
    if (!after) return refuse(texts.start);
    keep({ kind: 'undo' });
    moved(after, 'card', texts.undone);
  };
  const serveAll = () => {
    const { state, answer } = serve(shown.state);
    keep({ kind: 'serve' });
    clearAnswer();
    if (answer.kind === 'fair' && page().writings === 0) return finish(state, answer.star, 'told', texts.told(page()));
    shown.state = state;
    if (answer.kind === 'fair') {
      shown.chosen = null;
      enter('fair');
      ctx.sound?.('pickup');
      note([texts.fair]);
      ctx.did?.('serve');
      return;
    }
    const often = state.misses > 1;
    ctx.sound?.('tap');
    shown.calling = 0;
    if (answer.kind === 'left') return note([texts.left(answer.count), ...(often ? [texts.share] : [])]);
    const { most, least } = answer;
    shown.callers = [least];
    shown.versus = { most, least };
    arrange(shown);
    note([texts.unequal(page().guests[most], page().guests[least]), ...(often ? [texts.equal] : [])], `${hears(most)} ${hears(least)}`);
  };
  /** The page is done: a last look at it, then the next one. */
  const finish = (after: State, star: boolean, phase: 'told' | 'named', text: string) => {
    next = after;
    enter(phase);
    Object.assign(shown, { chosen: null, star, focus: null });
    if (phase === 'told') {
      shown.marks = marksOf(shown.state);
      arrange(shown);
    }
    ctx.sound?.('pickup');
    score.value = after.stars;
    note([text]);
    ctx.did?.(phase === 'told' ? 'serve' : 'check');
  };
  /** The piece of this row that is nearest to the finger. */
  const nearest = (good: number, x: number, y: number): Piece | null => {
    let [found, near, nearUp]: [Piece | null, number, number] = [null, Infinity, Infinity];
    for (const body of shown.bodies) {
      if (body.piece.good !== good || !shown.state.board.table.some((piece) => samePiece(piece, body.piece))) continue;
      const away = Math.max(body.x - x, x - body.x - widthOf(body));
      // Of two halves at the same place, the one behind or the one in front. The table between them, less than one unit, decides nothing.
      const up = Math.max(0, topOf(body) - y, y - topOf(body) - tallOf(body));
      if (away < near - 0.01 || (away < near + 0.01 && up < nearUp - 1)) [found, near, nearUp] = [body.piece, away, up];
    }
    return found;
  };
  const choose = (piece: Piece) => {
    shown.chosen = piece;
    ctx.sound?.('tap');
    note([texts.chosen], `${texts.seen(page(), [piece])}.`);
  };

  // Writing -----------------------------------------------------------------------------------------------------------

  const number = (value: number) => {
    const { slot } = shown;
    shown[slot] = value;
    // Above, then below: a new try is written over the last one in the same way.
    if (slot === 'top') shown.slot = 'bottom';
    else if (shown.top === 0) shown.slot = 'top';
    ctx.sound?.('tap');
    tell(texts.atSlot(slot === 'top', value));
    if (value === 2) ctx.did?.('number');
  };
  const verify = () => {
    const { top, bottom, state } = shown;
    if (top === 0 || bottom === 0) return refuse(texts.both);
    const { food } = page();
    const fraction: Fraction = { top, bottom };
    const { state: after, answer } = write(state, fraction);
    if (answer.verdict === 'again') return refuse(texts.again);
    if (answer.verdict === 'same') return refuse(texts.same);
    clearAnswer();
    keep({ kind: 'write', top, bottom });
    if (answer.verdict !== 'right') {
      shown.state = after;
      shown.slot = 'top';
      shown.strip = fraction;
      shown.stripName = said(fraction);
      const { misses } = after;
      if (misses > 1) shown.marks = marksOf(after);
      ctx.sound?.('tap');
      return note([texts[answer.verdict](fraction, food), ...(misses > 2 ? [texts.counted(shown.marks!, food)] : misses > 1 ? [texts.count(food)] : [])]);
    }
    if (after.step === 'other') {
      ctx.sound?.('pickup');
      shown.state = after;
      // One whole is cut as the numbers say, below what they mean.
      Object.assign(shown, { top: 0, bottom: 0, slot: 'top', marks: fraction });
      return note([texts.other(fraction)]);
    }
    shown.marks = fraction;
    finish(after, answer.star, 'named', state.named ? texts.twice(state.named, fraction) : texts.named(fraction, page()));
  };
  const turnPage = () => {
    if (!next) return;
    if (isDone(next)) {
      outcome.value = { result: isWon(next) ? 'won' : 'finished', message: texts.won(next.stars, next.pages.length) };
      return;
    }
    shown.state = next;
    next = null;
    openPage();
  };

  // Touch and keys -----------------------------------------------------------------------------------------------------

  const act = (target: Target, at: { readonly x: number; readonly y: number } | null) => {
    const { table } = shown.state.board;
    switch (target.kind) {
      case 'guest': return table.length === 0 ? takeFrom(target.index) : giveTo(target.index, chosenOf(shown)!);
      case 'row': {
        const row = rowOf(target.index);
        if (row.length === 0) return refuse(table.length === 0 ? texts.empty : texts.atRow(page().food, target.index + 1, ''));
        // A finger points at a piece; a key takes the next one.
        return choose(at ? nearest(target.index, at.x, at.y)! : row[(row.findIndex((piece) => samePiece(piece, shown.chosen)) + 1) % row.length]);
      }
      case 'knife': return cutWith(KNIVES[page().level][target.index]);
      case 'all': return giveToAll();
      case 'serve': return serveAll();
      case 'undo': return stepBack();
      case 'number': return number(target.index + 1);
      case 'check': return verify();
      default:
        shown.slot = target.kind;
        ctx.sound?.('tap');
        tell(texts.atSlot(target.kind === 'top', shown[target.kind]));
    }
  };
  /** Ends what is only looked at. True when a touch does nothing else than that. */
  const settle = (): boolean => {
    const { phase, age } = shown;
    if (phase === 'fair') {
      if (age > 0.5) askShare();
      return true;
    }
    if (phase === 'named' || phase === 'told') {
      if (age > 0.6) turnPage();
      return true;
    }
    return false;
  };

  let from = { x: 0, y: 0 };
  const release = () => {
    shown.pressed = null;
    if (!shown.held) return;
    shown.held = false;
    arrange(shown);
  };
  /** The piece goes with the finger, a little above it. */
  const carry = (x: number, y: number) => {
    const body = shown.bodies.find(({ piece }) => samePiece(piece, shown.chosen));
    if (body) Object.assign(body, { x: x - widthOf(body) / 2, y: y - 16 + body.y - topOf(body) - tallOf(body) / 2, lift: 0.3, t: 1, wait: 0 });
  };
  const slide = (x: number, y: number) => {
    if (!shown.held) {
      if (shown.pressed?.kind !== 'row' || Math.hypot(x - from.x, y - from.y) <= SLIDE) return;
      const piece = nearest(shown.pressed.index, from.x, from.y);
      if (!piece) return;
      choose(piece);
      shown.held = true;
    }
    carry(x, y);
  };
  const touch = ({ x, y, phase }: Extract<InputEvent, { type: 'pointer' }>) => {
    if (phase === 'down') {
      shown.focus = null;
      from = { x, y };
      if (!settle()) shown.pressed = targetAt(shown.places, page(), writes(shown), x, y);
    } else if (phase === 'cancel') release();
    else if (shown.pressed) {
      slide(x, y);
      if (phase === 'move') return;
      const { pressed, held, chosen } = shown;
      const there = targetAt(shown.places, page(), writes(shown), x, y);
      release();
      if (held) {
        if (there?.kind === 'guest') giveTo(there.index, chosen!);
      } else if (same(there, pressed)) act(pressed, { x, y });
      // From a tray down to the counter: the friend gives a piece back.
      else if (pressed.kind === 'guest' && there?.kind === 'row') takeFrom(pressed.index);
    }
  };

  const middleOf = (target: Target): [number, number] => {
    const at: Rect = rectOf(shown.places, target, page());
    return [at.x + at.width / 2, at.y + at.height / 2];
  };
  const firstFocus = (): Target => (writes(shown) ? { kind: 'number', index: 0 } : { kind: 'knife', index: 0 });
  /** The nearest target on that side: what is straight ahead comes first. */
  const move = (action: Action) => {
    const all = targetsOf(page(), writes(shown));
    if (!shown.focus || !all.some((target) => same(target, shown.focus))) {
      shown.focus = firstFocus();
      return;
    }
    const [x, y] = middleOf(shown.focus);
    let near = Infinity;
    const [dx, dy] = [action === 'right' ? 1 : action === 'left' ? -1 : 0, action === 'down' ? 1 : action === 'up' ? -1 : 0];
    // Straight to the side first; on a screen held flat, also from the counter to the columns beside it.
    const beside = all.some((target) => {
      const [tx, ty] = middleOf(target);
      return (tx - x) * dx >= 8 && Math.abs(ty - y) <= 30;
    });
    const most = shown.places.wide && !beside ? Infinity : 30;
    for (const target of all) {
      const [tx, ty] = middleOf(target);
      const ahead = (tx - x) * dx + (ty - y) * dy;
      const aside = Math.abs((tx - x) * dy) + Math.abs((ty - y) * dx);
      if (ahead < 8 || (dx !== 0 && aside > most) || ahead + 0.6 * aside >= near) continue;
      near = ahead + 0.6 * aside;
      shown.focus = target;
    }
  };
  const tellFocus = () => {
    const target = shown.focus!;
    switch (target.kind) {
      case 'guest': return tell(hears(target.index));
      case 'row': return tell(texts.atRow(page().food, target.index + 1, seen(rowOf(target.index))));
      case 'knife': return tell(texts.atKnife(KNIVES[page().level][target.index]));
      case 'number': return tell(texts.atNumber(target.index + 1));
      case 'top': case 'bottom': return tell(texts.atSlot(target.kind === 'top', shown[target.kind]));
      default: return tell(texts.atButton(texts[target.kind]));
    }
  };
  const press = (action: Action) => {
    if (action === 'secondary') {
      if (!writes(shown)) return stepBack();
      // The last number that was written goes.
      const filled = shown[shown.slot] > 0 ? shown.slot : shown.slot === 'bottom' ? 'top' : 'bottom';
      shown[filled] = 0;
      shown.slot = filled;
      ctx.sound?.('tap');
      return tell(texts.atSlot(filled === 'top', 0));
    }
    if (action !== 'primary') {
      move(action);
      return tellFocus();
    }
    if (!shown.focus || !targetsOf(page(), writes(shown)).some((target) => same(target, shown.focus))) {
      shown.focus = firstFocus();
      return tellFocus();
    }
    act(shown.focus, null);
  };

  const input = (event: InputEvent) => {
    if (outcome.value || event.type === 'swipe') return;
    still = 0;
    if (event.type === 'pointer') return touch(event);
    if (event.phase === 'up' || settle()) return;
    press(event.action);
  };

  const update = (dt: number) => {
    if (outcome.value) return;
    shown.time += dt;
    if (!lesson && (still += dt) >= WAITS && still - dt < WAITS) help();
    shown.age += dt;
    for (const body of shown.bodies) advanceBody(body, dt);
    if (shown.calling >= 0 && (shown.calling += dt) >= CALL) shown.calling = -1;
    if (shown.blade && (shown.blade.age += dt) >= BLADE) shown.blade = null;
    if (shown.phase === 'fair' && shown.age >= GLAD) askShare();
    else if ((shown.phase === 'named' || shown.phase === 'told') && shown.age >= LOOK) turnPage();
  };

  /** What could be done now, for who has stopped: never the answer. */
  const help = () => {
    if (shown.phase === 'write' || shown.phase === 'share') note([texts.helps[helpOf(shown.state, chosenOf(shown))]]);
  };

  openPage(kept ? (kept.earlier ? texts.earlier : '') : ctx.prepared && !lesson ? texts.damaged : '');
  if (kept && kept.state.step !== 'share') {
    askShare();
    land(shown);
    if (kept.state.step === 'other') {
      shown.marks = kept.state.named;
      note([texts.other(kept.state.named!)]);
    } else if (kept.earlier) note([texts.earlier]);
  }
  if (lesson === 'ecrire' || lesson === 'verifier') {
    askShare();
    land(shown);
    Object.assign(shown, { top: 1, bottom: lesson === 'verifier' ? 2 : 0, slot: 'bottom' });
  }
  const view3d = ctx.options.vue === '3d' ? createView3D(shown) : null;
  return {
    status, written, score, outcome, chapter, saves, input, update,
    task: () => taskOf(shown),
    fit(shape: GameShape) {
      release();
      shown.places = placesOf(shape);
      shown.slots = slotsOf(shown.places);
      shown.blade = null;
      arrange(shown);
      land(shown);
    },
    field: () => outlineOf(shown.places),
    // The steps of the tutorial point at the places of the upright box.
    target3d(target: Rect) {
      const one = targetsOf(page(), writes(shown)).find((each) => {
        const { x, y } = rectOf(UPRIGHT, each, page());
        return x === target.x && y === target.y;
      });
      return one ? rectOf(shown.places, one, page()) : null;
    },
    render: view3d ? createOver(shown) : createView2D(shown),
    render3d: view3d ? (r3) => view3d.draw(r3) : undefined,
    dispose: release,
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  voice,
  cover: {
    box,
    seed: 3,
    options: { niveau: 'facile', vue: '2d' },
    area: { x: 3, y: 0, size: 330 },
    play({ press, wait }) {
      // The first knife, then one piece for the first friend.
      press('primary');
      press('primary');
      wait(0.6);
    },
  },
};
export default module;
