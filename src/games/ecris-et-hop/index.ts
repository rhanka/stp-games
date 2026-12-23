/**
 * Écris, et hop ! : pieces of words make things, and the right things get a snail past six obstacles, or through six stories of the book. A
 * wrong word shows what was really written; nothing is lost, and every thing that was drawn is in the garden of the end.
 */
import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome, TutorialStep } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { boxRects, BUTTONS, FRAME, HINT, rowsOf, SAID, same, type Target, targetAt, textWidth, thoughtRect, trayRect, VIEW } from './layout';
import { openBook, storyOf } from './book';
import { type MakeBook, whole } from './stories/kit';
import { memory } from './memory';
import { type Answer, ask as askHint, boxesOf, clear, createRound, drawRound, drop, hop, type Ideas, isDone, isFollowed, isOpen, isWon, type Level, MOST, pick, piecesOf, rethink, type Round, start, type State, thoughtOf, wait } from './rules';
import { ENDING, PASS, POP, type Shown } from './stage';
import { language } from '../../core/i18n';
import { asked, questionOf, type Texts, texts } from './texts';
import { bubbleOf, onRail, READING, render2d, renderOver } from './view';
import { createView3D } from './view3d';
import { taskOf, voice } from './voice';
import { accentOf, type Lang, partsOf, trayOf } from './words';

/** Seconds: the snail and its obstacle come in; the garden before the end. */
const ENTER = 0.55;
const LAST = 2;
/** A word goes back to the tray after this long, when it made something. */
const WORD = 0.3;

const parseLevel = (value: string | undefined): Level => (value === 'images' || value === 'deux' ? value : 'libre');

/** The pieces to touch are at the same places of their tray in both languages. */
export const tutorialOf = ({ tutorial, lang }: Texts): TutorialStep[] => tutorial.map(({ text, keys, tray }, i) => ({
  text, keys, start: { options: { langue: lang }, prepared: tray },
  ...[{ target: HINT, action: 'hint' }, { target: trayRect(1, 8), action: 'start' }, { target: trayRect(4, 8), action: 'word' }, { target: BUTTONS.go, action: 'hop' }, { target: trayRect(6, tray.split('|')[1].split(',').length), action: 'word' }, { target: thoughtRect(null), action: 'think' }][i],
}));

const meta: GameMeta = {
  id: 'ecris-et-hop',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: [...texts.rules],
  players: 1,
  // A finger that is still down would take a piece of the next obstacle after a key.
  hands: 'one',
  view: VIEW,
  categories: ['reflexion'],
  // The word is the tool: nothing gets the snail past an obstacle but a word that is read, or written, piece by piece.
  educational: true,
  // The stories of the book: one part, that comes with the game. No option names it, so the page shows no choice.
  parts: { option: 'histoires', first: 'histoires' },
  energy: 'calm',
  options: [
    { id: 'niveau', label: texts.optionLevel, choices: (['images', 'libre', 'deux'] as const).map((value) => ({ value, label: texts.levels[value] })), default: 'libre' },
    { id: 'langue', label: texts.optionLang, choices: (['fr', 'en'] as const).map((value) => ({ value, label: texts.langs[value] })), default: language },
    { id: 'vue', label: texts.optionView, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
  tutorial: tutorialOf(texts),
};

/** A position of the tutorial: see `tutorial` in texts.ts. */
function prepare(text: string, lang: Lang): State {
  const [obstacle, pieces, picked, closed] = text.split('|');
  const one = (id: string) => trayOf(lang, id);
  const round: Round = { lang, level: 'libre', trays: [{ ...one(obstacle), pieces: pieces.split(',') }, one('nuit')], shown: [[], []], snails: [1, 1] };
  return { ...start(round, closed ? {} : { 0: 0 }), picked: picked === '0' ? [] : picked.split(',').map(Number) };
}

/**
 * The bubbles that were open in the round that has just been left, and what is in them. A change of view creates the same round again: the
 * thoughts come back with it. Any other round forgets them.
 */
let left: { readonly round: string; readonly ideas: Ideas } | null = null;

/** `all`: the stories that a round can have. */
function open(ctx: GameContext, lang: Lang, all: readonly string[]): State {
  if (ctx.prepared) return prepare(ctx.prepared, lang);
  const level = parseLevel(ctx.options.niveau);
  const round = ctx.part ? createRound(ctx.random, level, lang, drawRound(ctx.random, lang, all, memory.of)) : createRound(ctx.random, level, lang);
  const ideas = left?.round === JSON.stringify(round) ? left.ideas : {};
  left = null;
  return start(round, ideas);
}

function create(ctx: GameContext): GameInstance {
  const lang: Lang = ctx.options.langue === 'en' || ctx.options.langue === 'fr' ? ctx.options.langue : language;
  const all = openBook(...whole(ctx.part as MakeBook | undefined));
  const first = open(ctx, lang, all);
  const places = () => Array.from({ length: 9 }, () => ({ x: 0, y: 0, width: 0, height: 0, set: 0 }));
  /** Where each tile must go now. */
  const goals = places();
  const shown: Shown = {
    state: first, obstacle: first.round.trays[0].obstacle, entering: 1, thought: null, boxes: 0, pieces: [], tiles: places(), goals,
    focus: null, pressed: null, used: null, passing: 0, last: false, star: false, standing: [], label: null, echo: null, doubt: -1, smoke: -1, garden: 0, time: 0,
  };
  const status = signal('');
  /** The scene draws what this status says: the page shows the question alone, in `hint`. */
  const written = signal(true);
  let question = questionOf(first.round.trays[0].obstacle);
  /** The player is in front of this story: it is no longer a new one. */
  const meet = () => { if (shown.obstacle && ctx.part && !ctx.prepared) memory.add(shown.obstacle, all); };
  const outcome = signal<Outcome | null>(null);
  const hint = signal('');
  /** Stars. */
  const score = signal(0);
  /** The round after the snail has gone past. */
  let next: State | null = null;
  /** Said after the sentence of now, each one after its seconds. */
  const later: { after: number; readonly tell: () => void }[] = [];

  // The tiles ------------------------------------------------------------------------------------------------------

  const aim = () => {
    const { state, pieces, used, echo } = shown;
    const word = onRail(shown);
    shown.boxes = isDone(state) || (used && !echo) ? 0 : Math.max(boxesOf(state), word.length);
    pieces.forEach((_, i) => {
      const { x, y, width, height } = trayRect(i, pieces.length);
      Object.assign(goals[i], { x: x + width / 2, y: y + height / 2, width, height, set: 0 });
    });
    word.forEach((piece, k) => {
      const { x, y, width, height } = boxRects(shown.boxes)[k];
      Object.assign(goals[piece], { x: x + width / 2, y: y + height / 2, width: width - 2 * FRAME, height: height - 2 * FRAME, set: 1 });
    });
  };
  const land = () => shown.tiles.forEach((tile, i) => Object.assign(tile, goals[i]));
  const say = (text: string, drawn = false) => {
    const { state, used } = shown;
    status.value = text;
    written.value = drawn;
    hint.value = !isDone(state) && state.misses > 0 && !used ? texts.hint : drawn ? question : '';
  };
  /** The snail waits for a word. */
  const ask = () => say(isOpen(shown.state) ? asked(question, thoughtOf(shown.state), lang) : question, true);
  /** After any change of the round. */
  const refresh = () => {
    const { state } = shown;
    const done = isDone(state);
    shown.thought = done || !isOpen(state) ? null : thoughtOf(state);
    const pieces = done ? [] : piecesOf(state);
    const other = pieces.length !== shown.pieces.length || pieces.some((piece, i) => piece !== shown.pieces[i]);
    shown.pieces = pieces;
    aim();
    if (other) land();
  };

  /** The bubble has just opened, for the player or by itself. */
  const show = () => {
    if (shown.focus?.kind === 'hint') shown.focus = { kind: 'thought' };
    refresh();
    ask();
  };

  // The round ------------------------------------------------------------------------------------------------------

  /** After the snail has gone past: the next one, the next obstacle, or the garden. */
  const proceed = () => {
    if (!next) return;
    const same = next.at === shown.state.at;
    const { used } = shown;
    shown.state = next;
    next = null;
    told = false;
    shown.used = null;
    shown.passing = 0;
    shown.star = false;
    shown.label = shown.echo = null;
    later.length = 0;
    shown.focus = null;
    if (same) {
      // A thing already used stays there, for the second snail to see.
      if (used) shown.standing.push({ thing: used, spot: shown.standing.length, age: 1, hop: -1 });
      shown.entering = 0.4;
      question = questionOf(shown.obstacle!, true);
      ask();
    } else {
      shown.standing = [];
      shown.entering = 0;
      shown.obstacle = isDone(shown.state) ? null : shown.state.round.trays[shown.state.at].obstacle;
      if (shown.obstacle) {
        question = questionOf(shown.obstacle);
        ask();
        meet();
      } else say(texts.arrived);
    }
    refresh();
  };

  const react = (answer: Answer, picked: readonly number[]) => {
    const { kind, word, text, thing, accentAdded } = answer;
    if (kind === 'empty' || kind === 'alone') {
      say(texts[kind]);
      if (kind === 'alone') shown.doubt = 0;
      return;
    }
    shown.echo = { picked, kind: kind === 'nothing' || kind === 'backwards' ? kind : 'word', age: 0 };
    const label = (where: 'thing' | 'cloud' | Shown['standing'][number]) => {
      const at = accentAdded ? [...word].findIndex((letter, i) => letter !== text[i]) : -1;
      const mark = at < 0 ? -1 : textWidth(text.slice(0, at), SAID) + textWidth(text[at], SAID) / 2;
      shown.label = { word, plain: text, mark, accent: at < 0 ? '' : accentOf(word[at]), where, age: 0 };
    };
    if (kind === 'helps' && thing) {
      shown.used = thing;
      shown.passing = 0;
      shown.last = storyOf(shown.obstacle) !== null && !isFollowed(shown.state);
      label('thing');
      say(texts.helps(thing, lang));
      ctx.did?.('hop');
      return;
    }
    shown.doubt = 0;
    if (kind === 'appears' && thing) {
      const one = { thing, spot: shown.standing.length, age: 0, hop: -1 };
      shown.standing.push(one);
      label(one);
      say(texts.appears(thing, lang));
      if (accentAdded) {
        later.push({ after: 2.4, tell: () => say(texts.appears(thing, lang)) });
        say(texts.accent(word));
      }
    } else if (kind === 'again' && thing) {
      const one = shown.standing.find((standing) => standing.thing === thing);
      if (one) {
        one.hop = 0;
        label(one);
      }
      say(texts.again);
    } else if (kind === 'real' || kind === 'rare') {
      label('cloud');
      say(texts[kind]);
    } else {
      shown.smoke = 0;
      say(kind === 'backwards' ? texts.backwards : texts.nothing);
    }
  };

  const act = (target: Target) => {
    const { state } = shown;
    if (target.kind === 'go') {
      const { picked } = state;
      const { state: after, answer } = hop(state);
      if (answer.kind === 'helps') {
        next = after;
        score.value = after.stars;
        shown.star = after.stars > state.stars;
        shown.state = { ...state, picked: [] };
      } else shown.state = after;
      react(answer, picked);
      // The mistake has opened the bubble: said once the mistake is read.
      if (!isOpen(state) && isOpen(shown.state)) later.push({ after: 3.5, tell: ask });
    } else if (target.kind === 'clear') {
      shown.state = clear(state);
      if (state.picked.length === 0) say(texts.empty);
      else ask();
    } else if (target.kind === 'hint') {
      const after = askHint(state);
      if (!after) return; // it has opened under the finger
      shown.state = after;
      show();
      ctx.did?.('hint');
      return;
    } else if (target.kind === 'thought') {
      const after = rethink(state);
      if (!after) {
        say(texts.only);
        return;
      }
      shown.state = after;
      ask();
      ctx.did?.('think');
    } else {
      const slot = target.kind === 'slot' ? target.index : state.picked.indexOf(target.index);
      const after = slot >= 0 ? drop(state, slot) : pick(state, target.index);
      if (!after) {
        if (state.picked.length >= MOST) say(texts.full);
        return;
      }
      shown.state = after;
      ask();
      if (slot < 0) {
        // For the tutorial: a word that helps is there, or its beginning.
        const word = after.picked.map((i) => shown.pieces[i]);
        const ways = state.round.trays[state.at].helps.map(partsOf).filter((parts) => word.every((piece, i) => piece === parts[i]));
        if (ways.length > 0) ctx.did?.(ways.some((parts) => parts.length === word.length) ? 'word' : 'start');
      }
    }
    refresh();
  };

  /** The word has done its work: the story ends. */
  const conclude = () => {
    shown.passing = Math.max(shown.passing, PASS);
    shown.label = null;
    say(storyOf(shown.obstacle)!.told[language][2]);
    told = true;
  };
  let told = false;

  /** Ends what moves. True when a touch does nothing else than that. */
  const settle = (): boolean => {
    if (shown.used) {
      if (told ? shown.passing > PASS + 0.2 : shown.passing > POP + 0.15) (shown.last && !told ? conclude : proceed)();
      return true;
    }
    if (!shown.obstacle) return true;
    shown.entering = 1;
    shown.label = null;
    while (later.length > 0) later.shift()!.tell();
    if (shown.echo) {
      shown.echo = null;
      aim();
    }
    land();
    return false;
  };

  // Input ----------------------------------------------------------------------------------------------------------

  const find = (x: number, y: number) => {
    const { state, pieces, boxes } = shown;
    return targetAt(x, y, pieces.length, state.picked.length, boxes, bubbleOf(shown));
  };
  let from = { x: 0, y: 0 };
  const release = () => { shown.pressed = null; };

  const move = (action: 'up' | 'down' | 'left' | 'right') => {
    const rows = rowsOf(shown.pieces.length, isOpen(shown.state));
    if (!shown.focus) {
      shown.focus = { kind: 'piece', index: 0 };
      return;
    }
    const row = rows.findIndex((targets) => targets.some((target) => same(target, shown.focus)));
    const column = rows[row].findIndex((target) => same(target, shown.focus));
    if (action === 'left' || action === 'right') {
      const { length } = rows[row];
      shown.focus = rows[row][(column + (action === 'left' ? length - 1 : 1)) % length];
      return;
    }
    const other = rows[row + (action === 'up' ? -1 : 1)];
    if (other) shown.focus = other[Math.round((column * (other.length - 1)) / Math.max(1, rows[row].length - 1))];
  };

  /** Says what the arrows point at. Only the keyboard comes here: a finger sees what it touches. */
  const tellFocus = () => {
    const { focus, pieces, state } = shown;
    if (focus?.kind === 'piece') say(texts.atPiece(pieces[focus.index], state.picked.includes(focus.index)));
    else if (focus?.kind === 'go' || focus?.kind === 'clear') say(texts.atButton(texts[focus.kind]));
    else if (focus?.kind === 'hint') say(texts.atButton(texts.idea));
    else if (focus?.kind === 'thought') say(texts.atThought);
  };

  const input = (event: InputEvent) => {
    if (outcome.value || event.type === 'swipe') return;
    if (event.type === 'action') {
      if (event.phase === 'up') return;
      if (settle()) return;
      if (event.action === 'primary') act((shown.focus ??= { kind: 'piece', index: 0 }));
      else if (event.action === 'secondary') {
        const { length } = shown.state.picked;
        if (length > 0) act({ kind: 'slot', index: length - 1 });
        else say(texts.empty);
      } else {
        move(event.action);
        tellFocus();
      }
      return;
    }
    if (event.phase === 'down') {
      shown.focus = null;
      from = event;
      shown.pressed = settle() ? null : find(event.x, event.y);
    } else if (event.phase === 'cancel') release();
    else if (shown.pressed) {
      // A small slide is still a touch.
      const stays = Math.hypot(event.x - from.x, event.y - from.y) <= 12 || same(find(event.x, event.y), shown.pressed);
      if (event.phase === 'move') {
        if (!stays) release();
        return;
      }
      const target = shown.pressed;
      release();
      if (stays) act(target);
    }
  };

  const update = (dt: number) => {
    if (outcome.value) return;
    shown.time += dt;
    const { tiles, label, echo, standing } = shown;
    const near = 1 - Math.exp(-dt * 22);
    for (let i = 0; i < shown.pieces.length; i++) {
      const [tile, goal] = [tiles[i], goals[i]];
      tile.x += (goal.x - tile.x) * near;
      tile.y += (goal.y - tile.y) * near;
      tile.width += (goal.width - tile.width) * near;
      tile.height += (goal.height - tile.height) * near;
      tile.set += (goal.set - tile.set) * near;
    }
    if (shown.entering < 1) shown.entering = Math.min(1, shown.entering + dt / ENTER);
    // A step of the tutorial waits for the player, however long.
    else if (!ctx.prepared && !shown.used && !isOpen(shown.state)) {
      shown.state = wait(shown.state, dt);
      if (!isDone(shown.state) && isOpen(shown.state)) show();
    }
    if (label) label.age += dt;
    if (shown.doubt >= 0) shown.doubt += dt;
    if (shown.smoke >= 0) shown.smoke += dt;
    for (let i = 0; i < standing.length; i++) {
      standing[i].age += dt;
      if (standing[i].hop >= 0) standing[i].hop += dt;
    }
    if (echo) {
      echo.age += dt;
      if (echo.age > (echo.kind === 'word' ? WORD : echo.kind === 'nothing' ? echo.picked.length * READING + 0.2 : 1.5)) {
        shown.echo = null;
        aim();
      }
    }
    if (later.length > 0 && (later[0].after -= dt) <= 0) later.shift()!.tell();
    if (shown.used) {
      shown.passing += dt;
      if (shown.passing >= PASS + (shown.last ? ENDING : 0)) proceed();
      else if (shown.last && !told && shown.passing >= PASS) conclude();
    } else if (!shown.obstacle) {
      shown.garden += dt;
      if (shown.garden >= LAST) {
        const { state } = shown;
        outcome.value = { result: isWon(state) ? 'won' : 'finished', message: texts.won(state.written.map(({ word }) => word), state.stars, state.round.trays.length) };
      }
    }
  };

  refresh();
  ask();
  land();
  meet();
  const view3d = ctx.options.vue === '3d' ? createView3D(shown) : null;
  return {
    status,
    written,
    score,
    outcome,
    hint,
    task: () => taskOf(shown),
    input,
    update,
    render: view3d ? (r) => renderOver(r, shown) : (r) => render2d(r, shown),
    render3d: view3d ? (r3) => view3d.draw(r3) : undefined,
    dispose() {
      release();
      if (!ctx.prepared) left = { round: JSON.stringify(first.round), ideas: shown.state.ideas };
    },
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  voice,
  cover: {
    seed: 303,
    area: { x: 3, y: 48, size: 330 },
    play({ tap, wait }) {
      // "ba", "teau": the boat, with the snail on it.
      for (const index of [0, 3]) {
        const { x, y, width, height } = trayRect(index, 6);
        tap(x + width / 2, y + height / 2);
      }
      wait(0.3);
      tap(BUTTONS.go.x + 40, BUTTONS.go.y + 20);
      wait(1.2);
    },
  },
};
export default module;
