import { profileStore } from '../../core/storage';
import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameModule, Outcome, Renderer } from '../../core/contract';
import { createTouch } from '../../core/touch';
import { SceneRenderer } from '../../gl3d/renderer';
import { levelOfDay, readLevel, STAGE, starsFor } from '../../tiles/game';
import { BUTTONS, type ButtonId, cardBoxes, inside, mapOf, PER_CHAPTER, upright, VIEW, WIDE } from '../../tiles/layout';
import { beside, DX, DY } from '../../tiles/rules';
import { createStore } from '../../tiles/store';
import { texts as shared } from '../../tiles/texts';
import { drawCard, drawHead, drawKeys, drawMap, drawStar } from '../../tiles/ui';
import { drawBox } from './box';
import { DAYS, LEVELS } from './levels';
import { awake, rulesOf } from './rules';
import { solver } from './solver';
import { texts } from './texts';
import { C, drawFlat, evening, facade, layoutFor, marks } from './view2d';
import { street } from './view3d';

const id = 'bonne-nuit-la-maison';
const store = createStore(id, profileStore);
const directions = { up: 0, right: 1, down: 2, left: 3 } as const;
const buttons = upright.buttons;
const lesson = facade(upright, rulesOf(readLevel(LEVELS[0]).board));

// A save is a starting address and the switches pressed, never arbitrary
// lights. Replaying even a damaged list of legal moves stays solvable.
function create(ctx: GameContext): GameInstance {
  const solid = ctx.options.vue !== '2d';
  const teaching = !!ctx.did;
  const daily = !teaching && ctx.options.partie === 'jour';
  const path = !daily && !teaching;
  const validDate = (s: string) => {
    if (!/^\d{4}-\d\d-\d\d$/.test(s)) return false;
    const ms = Date.parse(s + 'T00:00:00Z');
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === s;
  };
  const known = path ? store.stars() : [];
  const unlocked = (i: number) => i < 3 || known.slice(i - 3).some(Boolean);
  const parts = (ctx.prepared ?? '').split('/');
  const [address, done, earned, used, moves] = parts;
  const doneCount = Number(done), earnedCount = Number(earned);
  let resumed = !teaching && parts.length === 5 && /^[012]$/.test(done) && /^[0-6]$/.test(earned)
    && /^[01]$/.test(used) && /^[a-y]*$/.test(moves)
    && (daily ? validDate(address) && doneCount === 0 && earnedCount === 0
      : /^\d+$/.test(address) && Number(address) < LEVELS.length && unlocked(Number(address))
        && earnedCount >= doneCount && earnedCount <= 3 * doneCount);
  let day = daily && resumed ? address : new Date().toLocaleDateString('sv');
  const first = () => Math.max(0, LEVELS.findIndex((_, i) => !known[i]));
  let level = path ? resumed ? Number(address) : first() : 0;
  let played = 0;
  let stars = 0;
  let layout = upright;
  let mapBoxes = mapOf(layout);
  let cardBtns = cardBoxes(layout);
  let cursor = -1;
  let hint = -1;
  let focus: ButtonId | 'next' | 'retry' | null = null;
  let map = -1;
  let card = false;
  let settled = false;
  let pause = 0;
  let log = '';
  let helped = false;
  const ids = BUTTONS.filter(key => path || key !== 'map');
  const status = signal('');
  const seenInScene = signal(false);
  const written = seenInScene;
  const outcome = signal<Outcome | null>(null);
  const chapter = signal({ name: '', count: '' });
  const saves = signal('');
  const say = (line: string, seen = false) => {
    status.value = line;
    seenInScene.value = seen;
  };

  function house() {
    const { board, best } = daily ? levelOfDay(DAYS, day, true) : readLevel(LEVELS[level]);
    const h = rulesOf(board);
    const eye = facade(layout, h);
    return { best, h, eye, scene: street(layout, eye, h), solve: solver(h), s: evening(h, h.start) };
  }
  let room = house();
  const page = (i: number) => Math.floor(i / PER_CHAPTER);
  const gains = () => starsFor(log.length, room.best, helped);
  const save = () => {
    if (!teaching) saves.value = [daily ? day : level, played, stars, Number(helped), log].join('/');
  };
  const announce = () => {
    chapter.value = daily ? { name: shared.day, count: '' } : { name: shared.level, count: `${level+1}/${LEVELS.length}` };
    say(daily ? texts.aim : level === 0 ? texts.first : texts.tips[page(level)]);
  };
  const coords = (i: number) => [Math.floor(i / room.h.board.width)+1, i%room.h.board.width+1] as const;
  const describe = (i: number) => {
    const state = awake(room.s.state, i) ? texts.lit : texts.dark;
    const what = room.h.change(i) ? state : [texts.nursery, state].join(', ');
    say(shared.aimed(...coords(i), what), true);
  };
  function start(index: number) {
    cancel();
    level = index;
    room = house();
    map = cursor = hint = -1;
    card = settled = helped = false;
    pause = 0;
    log = '';
    focus = null;
    announce();
    save();
  }

  function change(next: number) {
    hint = -1;
    room.s.state = next;
    room.s.rest = 0;
    save();
    if (!next) say(texts.sleeping);
    else if (cursor >= 0) describe(cursor);
    else say(shared.counted(texts.counted, log.length), true);
  }
  function press(i: number) {
    if (!room.h.change(i)) {
      if (room.h.windows.includes(i)) say(texts.locked);
      return;
    }
    log += String.fromCharCode(97 + i);
    ctx.sound?.('wood', 0, awake(room.s.state, i) ? 2 : 5);
    change(room.h.press(room.s.state, i));
    ctx.did?.('move');
  }
  function undo() {
    if (!log) return say(shared.nothing);
    const i = log.charCodeAt(log.length-1) - 97;
    log = log.slice(0, -1);
    change(room.h.press(room.s.state, i));
    ctx.sound?.('flip');
    ctx.did?.('undo');
  }
  function help() {
    if (hint >= 0) return press(hint);
    const next = room.solve(room.s.state)?.[0];
    if (next === undefined) return;
    hint = next;
    helped = true;
    say(texts.hint(...coords(hint)));
    save();
    ctx.did?.('hint');
  }
  function win() {
    settled = true;
    // Use a separate timer for the pause after closing so the moon animation keeps its position.
    pause = 0;
    say(shared.solved[gains()-1]);
    cancel();
    cursor = hint = -1;
    ctx.sound?.('bell', 0, 3);
    if (teaching) {
      ctx.did?.('done');
      return;
    }
    if (daily) store.winDay(day, gains());
    else {
      known[level] = Math.max(known[level] ?? 0, gains());
      store.win(level, gains());
    }
  }
  function finish() {
    if (daily || played+1 === STAGE) {
      saves.value = '';
      outcome.value = { result: 'won', message: daily ? shared.dayDone(gains()) : shared.stage(stars + gains(), 3*STAGE) };
    } else {
      card = true;
      focus = 'next';
    }
  }

  const select = (i: number) => {
    if (i < 0 || i >= LEVELS.length) return;
    map = i;
    say(shared.mapLevel(i+1, known[i] ?? 0), true);
  };
  function activate(key: string) {
    if (key === 'next') {
      played++;
      stars += gains();
      const next = LEVELS.findIndex((_, i) => i > level && !known[i]);
      start(next >= 0 ? next : LEVELS.every((_, i) => known[i]) ? (level+1)%LEVELS.length : first());
    } else if (key === 'retry') start(level);
    else if (key === 'map') {
      cancel();
      focus = null;
      select(level);
    } else if (key === 'back') {
      cancel();
      map = -1;
      say(room.s.state ? texts.aim : texts.sleeping);
    } else if (key === 'before' || key === 'after') {
      cancel();
      select((page(map) + (key === 'before' ? -1 : 1))*PER_CHAPTER);
    } else if (key.startsWith('level:')) {
      const i = Number(key.slice(6));
      if (unlocked(i)) start(i);
      else say(shared.closed);
    } else if (key === 'again') {
      if (!log) return;
      log = '';
      change(room.h.start);
      ctx.sound?.('flip');
    } else if (key === 'undo') undo();
    else if (key === 'hint') help();
    else if (key.startsWith('pane:')) press(Number(key.slice(5)));
  }

  function key(action: Action) {
    const dir = action === 'primary' || action === 'secondary' ? null : directions[action];
    if (map >= 0) {
      if (dir !== null) select(map + DX[dir] + 5*DY[dir]);
      else activate(action === 'secondary' ? 'back' : 'level:' + map);
      return;
    }
    if (card) {
      if (action === 'primary') activate(focus ?? 'next');
      else if (action === 'left' || action === 'right') {
        focus = focus === 'next' ? 'retry' : 'next';
        say(shared.chosen(shared.buttons[focus]), true);
      }
      return;
    }
    if (settled) return;
    if (!room.s.state && action !== 'secondary') return;
    if (action === 'secondary') {
      if (focus) {
        focus = null;
        if (cursor >= 0) describe(cursor);
        else say(shared.counted(texts.counted, log.length), true);
        return;
      }
      return undo();
    }
    if (action === 'primary') {
      if (focus) activate(focus);
      else press(cursor >= 0 ? cursor : middle());
      return;
    }
    if (focus) {
      if (dir === 1 || dir === 3) focus = ids[(ids.indexOf(focus as ButtonId)+DX[dir]+ids.length)%ids.length];
      else focus = null;
    } else if (cursor < 0) cursor = middle();
    else if (dir !== null) {
      let i = beside(room.h.board, cursor, dir);
      while (i >= 0 && room.h.board.tiles[i] === '#') i = beside(room.h.board, i, dir);
      if (i >= 0) cursor = i;
      else if (dir === 2) focus = 'hint';
    }
    if (focus) say(shared.chosen(shared.buttons[focus]), true);
    else if (cursor >= 0) describe(cursor);
  }
  function middle() {
    const { width, height } = room.h.board;
    return Math.floor(height/2)*width + Math.floor(width/2);
  }

  function hit(x: number, y: number): string | null {
    if (map >= 0) {
      for (const k of ['before', 'back', 'after'] as const) {
        if (k === 'before' && page(map) === 0) continue;
        if (k === 'after' && page(map) === texts.chapters.length - 1) continue;
        if (inside(mapBoxes[k], x, y, 3)) return k;
      }
      const at = mapBoxes.levels.findIndex(b => inside(b, x, y, 3));
      return at < 0 || page(map)*PER_CHAPTER + at >= LEVELS.length ? null : 'level:' + (page(map)*PER_CHAPTER + at);
    }
    if (card) return (['next', 'retry'] as const).find(k => inside(cardBtns[k], x, y, 4)) ?? null;
    if (settled) return null;
    const button = ids.find(k => inside(layout.buttons[k], x, y, 3));
    if (button) return button;
    const i = room.eye.pick(x, y);
    return room.h.windows.includes(i) ? 'pane:' + i : null;
  }
  const fingers = [0, 1].map(() => ({ touch: createTouch(hit), origin: null as string | null, recheck: false }));
  function cancel(keepPanes = false) {
    for (const f of fingers) {
      if (keepPanes && f.origin?.startsWith('pane:') && f.touch.target === f.origin) {
        f.recheck = true;
        continue;
      }
      f.touch.cancel();
      f.origin = null;
      f.recheck = false;
    }
  }
  if (resumed) {
    let state = room.h.start;
    for (const letter of moves) {
      const i = letter.charCodeAt(0)-97;
      if (!room.h.change(i)) {
        resumed = false;
        break;
      }
      state = room.h.press(state, i);
    }
    if (resumed) {
      played = doneCount;
      stars = earnedCount;
      log = moves;
      helped = used === '1';
      room.s = evening(room.h, state);
    } else {
      level = path ? first() : 0;
      day = new Date().toLocaleDateString('sv');
      room = house();
    }
  } else if (teaching && ctx.prepared === 'corner') {
    log = 'a';
    cursor = 0;
    room.s = evening(room.h, room.h.press(room.h.start, 0));
  }
  announce();
  if (resumed) {
    say(room.s.state ? shared.saved : texts.sleeping);
    save();
  }
  const aims: number[] = [];
  const headData = { counted: texts.counted, count: 0, best: 0, stars: 0 };
  const keysData = {
    focus: null as string | null,
    pressed: null as string | null,
    strong: (k: ButtonId) => k === 'hint',
    flat: (k: ButtonId) => (!room.s.state ? k !== 'undo' : !log && (k === 'undo' || k === 'again')),
  };
  const mapState = { at: 0, chapter: 0 };
  const reward = (pen: Renderer, x: number, y: number, size: number, won: boolean) =>
    drawStar(pen, x, y, size*(won ? 1 : 0.52), won ? C.tile : C.fold);
  const makeMapData = () => ({
    ...mapBoxes, size: layout.size, all: known, map: mapState,
    last: texts.chapters.length-1, count: LEVELS.length, chapters: texts.chapters,
    isOpen: unlocked, pressed: null as string | null, now: level, stage: STAGE, reward,
  });
  let mapData = makeMapData();
  return {
    chapter: teaching ? undefined : chapter, status, written, saves, score: signal(null), outcome,
    input(event) {
      if (outcome.value || event.type === 'swipe') return;
      if (event.type === 'action') {
        if (event.phase === 'down') {
          const beforeHouse = room.h;
          const beforeState = room.s.state;
          const beforeLog = log;
          const beforeMap = map;
          const beforeCard = card;
          cancel(true);
          key(event.action);
          if (room.h !== beforeHouse || room.s.state !== beforeState || log !== beforeLog || map !== beforeMap || card !== beforeCard || settled) {
            cancel();
          }
        }
        return;
      }
      const { phase, x, y } = event;
      const f = fingers[event.finger ?? 0];
      if (phase === 'down') {
        cursor = -1;
        if (!card) focus = null;
        f.recheck = false;
        f.touch.down(x, y);
        const target = f.touch.target;
        const other = fingers[1 - (event.finger ?? 0)].origin;
        // Reject a second finger on UI buttons, and only allow windows or undo while falling asleep.
        if (target && ((!room.s.state && map < 0 && !card && target !== 'undo' && !target.startsWith('pane:'))
          || (!target.startsWith('pane:') && other !== null && !other.startsWith('pane:')))) {
          f.touch.cancel();
          f.origin = null;
          return;
        }
        f.origin = target;
      } else if (phase === 'move') {
        f.touch.move(x, y);
        if (f.touch.target !== f.origin) f.touch.cancel();
      } else {
        const original = f.origin;
        const recheck = f.recheck;
        f.origin = null;
        f.recheck = false;
        if (phase === 'cancel') f.touch.cancel();
        else if (f.touch.up(x, y) === original && original && (!recheck || hit(x, y) === original)) activate(original);
      }
    },
    update(dt) {
      if (outcome.value || map >= 0 || card) return;
      room.s.update(dt);
      // A second finger may still be about to release. Let it finish even
      // if the first one happened to switch off the very last light.
      if (room.s.state || fingers.some(f => f.touch.target)) return;
      if (!settled && room.s.closed && room.s.rest >= 0.49) win();
      else if (settled && !teaching) {
        pause += dt;
        if (pause >= 0.765) finish();
      }
    },
    fit(shape) {
      cancel(map < 0 && !card && !settled);
      layout = layoutFor(shape);
      mapBoxes = mapOf(layout);
      cardBtns = cardBoxes(layout);
      mapData = makeMapData();
      room.eye = facade(layout, room.h);
      room.scene = street(layout, room.eye, room.h);
    },
    field: () => room.eye.outlineOf(),
    target3d(target) {
      const b = BUTTONS.find(k => buttons[k].x === target.x && buttons[k].y === target.y);
      if (b) return layout.buttons[b];
      const i = lesson.pick(target.x + target.width/2, target.y + target.height/2);
      return i < 0 ? null : room.eye.around(i);
    },
    render3d: solid ? r => room.scene.draw(r, room.s) : undefined,
    render(r) {
      const { h, s, eye, best } = room;
      if (!solid) drawFlat(r, eye, h, s);
      const pressed = fingers[0].touch.target ?? fingers[1].touch.target;
      if (map >= 0) {
        mapState.at = map;
        mapState.chapter = page(map);
        mapData.pressed = pressed;
        mapData.now = level;
        drawMap(r, mapData);
        return;
      }
      aims.length = 0;
      for (const f of fingers) {
        const k = f.touch.target;
        if (k?.startsWith('pane:')) aims.push(Number(k.slice(5)));
      }
      // While a finger is down, preview only the held windows.
      if (!aims.length && cursor >= 0 && !focus) aims.push(cursor);
      marks(r, eye, h, s, aims, hint, layout);
      headData.count = log.length;
      headData.best = best;
      headData.stars = gains();
      drawHead(r, layout, headData);
      if (card) drawCard(r, layout.card, layout.size, cardBtns, shared.solved[gains()-1], gains(), focus, pressed);
      else if (!settled) {
        keysData.focus = focus;
        keysData.pressed = pressed;
        drawKeys(r, layout, ids, keysData);
      }
    },
    dispose: cancel,
  };
}

const t = texts.tutorial;
const game: GameModule = {
  scene: SceneRenderer, create,
  cover: { box: drawBox, area: { x: 0, y: 70, size: 360 }, play: ({ wait }) => wait(0.1) },
  meta: {
    id, title: texts.title, summary: texts.summary, learning: texts.learning, rules: texts.rules,
    players: 1, fingers: 2, educational: true, categories: ['pousser'], energy: 'calm',
    view: VIEW, wide: WIDE, around: true,
    options: [
      { id: 'partie', label: shared.modes.label, choices: [{ value: 'chemin', label: shared.modes.path }, { value: 'jour', label: shared.modes.day }], default: 'chemin' },
      { id: 'vue', label: shared.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
    tutorial: [
      { ...t[0], start: {}, target: lesson.around(0), action: 'move' },
      { ...t[1], start: { prepared: 'corner' }, target: lesson.around(0), action: 'move' },
      { ...t[2], start: { prepared: 'corner' }, target: buttons.undo, action: 'undo' },
      { ...t[3], start: {}, target: buttons.hint, action: 'hint' },
      { ...t[4], start: {}, target: lesson.around(4), action: 'done' },
    ],
  },
};
export default game;
