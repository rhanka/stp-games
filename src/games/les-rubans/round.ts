import { signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, Outcome, Rect } from '../../core/contract';
import { createTouch } from '../../core/touch';
import { Framed } from '../../gl/framed';
import { drawButton, faceOf } from '../../gl/ivory';
import { seenStep } from '../../gl3d/board/keys';
import { holds, stoneOf, VIEW } from '../../grids/layout';
import { drawButtons, drawHint, drawPath, drawShade, hintWidth, type Stone } from '../../grids/panel';
import { texts as shared } from '../../grids/texts';
import { trace, type Point } from '../../lines/trace';
import { centre, indexOf, plan } from './layout';
import { journey } from './progress';
import { count, hint, joined, lay, type Paths, read, spool, start, valid, won } from './rules';
import { solve } from './solve';
import { texts as t } from './texts';
import { drawFlat, ink, ivory, type Picture, silk } from './view';
import { drawScene } from './view3d';

const UNDO_LIMIT = 50;
const FIRST = '00130420101234404144';
const bold = { weight: 'bold' } as const;
const buttonNames = [shared.undo, shared.hint, shared.path, t.reset];

function restore(text: string | undefined, levels: string[], n: number) {
  if (!text?.startsWith('[')) return;
  try {
    const [code, paths, history] = JSON.parse(text);
    if (!levels.includes(code)) return;
    const grid = read(n, code);
    const safe = (p: Paths) => Array.isArray(p) && p.every(Array.isArray) && valid(grid, p) && !won(grid, p);
    if (!safe(paths)) return;
    const clean = (p: Paths) => p.map(line => line.length > 1 ? line : []);
    const recent: Paths[] = Array.isArray(history) ? history.slice(-UNDO_LIMIT) : [];
    return { index: levels.indexOf(code), paths: clean(paths), history: recent.every(safe) ? recent.map(clean) : [] };
  } catch { return; }
  return undefined;
}

export function create(ctx: GameContext): GameInstance {
  const { prepared } = ctx;
  const lesson = !!ctx.did && !!prepared;
  const levels = lesson || !ctx.part ? [FIRST] : ctx.part as string[];
  const n = levels[0].length / 4;
  const marks = journey(n, lesson ? '' : ctx.progress);
  const progress = signal(marks.initial);
  const position = restore(prepared, levels, n);
  const saved = position && !marks.done(position.index) ? position : undefined;
  const next = levels.findIndex((_, i) => !marks.done(i));
  let level = saved?.index ?? Math.max(0, next);
  const gridAt = (index: number) => read(n, levels[index]);
  let grid = gridAt(level);
  let answer = solve(grid).answer;
  const empty = (): Paths => grid.pairs.map(() => []);
  let history: Paths[] = saved?.history ?? [];
  let paths: Paths = saved?.paths ?? empty();
  let cursor = 0, keys = false, calm = false, closed = false;
  if (prepared === 'cover') paths = answer.map((line, i) => i === 3 ? [] : line);
  if (prepared === 'undo') {
    history = [paths];
    paths = lay(paths, 2, [5, 6]);
  }
  if (prepared === 'last') {
    paths = lay(answer, 2, [5, 6]);
    cursor = 6;
  }
  const table = plan(n);
  const { board, orbit } = table;
  if (ctx.options.vue === '2d') orbit.show('2d', true);
  const framed = new Framed();
  const status = signal(t.start), written = signal(false);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const name = () => ({ name: n + ' × ' + n, count: (level + 1) + '/' + levels.length });
  const chapter = signal(name());
  let mode: 'board' | 'buttons' | 'hint' | 'path' = 'board';
  let focus = 0;
  let interrupted = false;
  let guide: ReturnType<typeof hint> | null = null;
  let stones: Stone[] = [];
  interface Hand {
    i: number;
    before: Paths;
    move: ReturnType<typeof trace>;
    keyboard: boolean;
    point: Point;
    near?: Point;
  }
  let hand: Hand | null = null;
  const moved = () => hand && paths.some((line, i) => {
    const old = hand!.before[i];
    return line.length !== old.length || line.some((at, j) => at !== old[j]);
  });
  const say = (text: string, visible = false) => {
    written.value = !visible;
    status.value = text;
  };
  const totals = () => {
    const { done, free } = count(grid, paths);
    return t.totals(done, paths.length, free);
  };
  const place = (at: number) => t.place(Math.floor(at / n) + 1, at % n + 1);
  function describe(extra = '') {
    const pin = spool(grid, cursor);
    const i = pin >= 0 ? pin : paths.findIndex(line => line.includes(cursor));
    const kind = pin >= 0 ? t.spool(t.names[pin]) : i < 0 ? t.free : paths[i].at(-1) === cursor ? t.end : t.cloth;
    const twin = pin >= 0 ? grid.pairs[pin].find(at => at !== cursor) : undefined;
    const details = [extra, place(cursor), kind, pin >= 0 ? '' : t.names[i], twin === undefined ? '' : t.twin + ' ' + place(twin),
      hand ? t.held : i >= 0 && joined(grid, paths, i) ? t.joined : '', totals()];
    say(details.filter(Boolean).join('. '));
  }
  function save() {
    if (outcome.peek() || marks.done(level)) return;
    const previous = hand && moved() ? [...history, hand.before] : history;
    if (previous.length || paths.some(line => line.length) || level !== next) {
      saves.value = JSON.stringify([levels[level], paths, previous.slice(-UNDO_LIMIT)]);
    } else saves.value = '';
  }
  save();

  function remember(before: Paths) {
    history.push(before);
    if (history.length > UNDO_LIMIT) history.shift();
  }
  function release() {
    const changedBoard = moved();
    const held = hand;
    hand = null;
    if (!held || !changedBoard) {
      if (keys) describe();
      return;
    }
    remember(held.before);
    changed();
    if (held.i === 2 && paths[2][0] === 5 && paths[2][1] === 6) ctx.did?.('stretch');
  }
  function changed() {
    if (won(grid, paths)) {
      progress.value = marks.finish(level);
      saves.value = '';
      outcome.value = { result: 'won', message: t.result };
      say(t.won, true);
      ctx.sound?.('capture');
      ctx.did?.('won');
      return;
    }
    save();
    const gaps = count(grid, paths).done === grid.pairs.length ? t.gaps : '';
    if (keys) describe(gaps.replace(/\.$/, ''));
    else say(gaps || totals(), true);
  }
  function cancel() {
    touch.cancel();
    if (hand) paths = hand.before;
    hand = null;
    save();
  }
  function begin(at: number, point: Point, near?: Point) {
    cursor = at;
    const pick = start(grid, paths, at);
    if (!pick) {
      if (keys) describe();
      else say(t.start, true);
      return;
    }
    const { i, path } = pick;
    const move = trace(n, path, point, (to, tip) => {
      const pin = spool(grid, to);
      return (tip === path[0] || spool(grid, tip) < 0) && (pin < 0 || pin === i);
    });
    hand = { i, move, keyboard: keys, before: paths, point, near };
    if (path.length < paths[i].length) {
      paths = lay(paths, i, path);
      if (keys) save();
    }
    ctx.sound?.('pickup');
    if (keys) describe();
  }
  function drag(point: Point) {
    if (!hand || indexOf(n, point) < 0) return;
    if (hand.near && Math.hypot(hand.near.x - point.x, hand.near.y - point.y) < 0.15) return;
    hand.near = undefined;
    const { i, move, before } = hand;
    hand.point = point;
    const line = move(point);
    const tip = line.at(-1)!;
    if (tip === cursor) {
      if (keys) {
        const pin = spool(grid, indexOf(n, point));
        describe(pin < 0 ? t.blocked : t.blocked + '. ' + t.spool(t.names[pin]));
      }
      return;
    }
    const old = paths;
    cursor = tip;
    paths = lay(before, i, line);
    const cut = paths.findIndex((path, k) => k !== i && path.length < old[k].length);
    const paired = joined(grid, paths, i);
    ctx.sound?.(paired ? 'bell' : cut >= 0 ? 'card' : 'step');
    if (keys) {
      if (paired) release();
      else {
        save();
        describe(cut < 0 ? '' : t.cut + ' ' + t.names[cut]);
      }
    }
  }

  function undo() {
    const pending = moved();
    if (hand) cancel();
    if (!pending) {
      const last = history.pop();
      if (!last) return say(shared.nothing, true);
      paths = last;
      save();
    }
    ctx.sound?.('move');
    ctx.did?.('undo');
    say(shared.undone + ' ' + totals(), true);
  }
  function close() {
    mode = 'board';
    guide = null;
    focus = 0;
    if (keys) describe();
    else say(totals(), true);
  }
  const hintText = () => guide ? t.guide(t.names[guide.i], guide.wrong) : '';
  function controlName() {
    if (mode === 'buttons') say(buttonNames[focus]);
    if (mode === 'hint') say(focus ? shared.close : shared.doIt);
    if (mode === 'path') {
      const stone = stones[focus];
      say(stone ? shared.stone(stone.name, true, stone.mark, stone.here) : shared.close);
    }
  }
  function act(index: number) {
    if (mode === 'path') {
      if (index === level) return actReset();
      if (index < levels.length) {
        level = index;
        grid = gridAt(level);
        answer = solve(grid).answer;
        paths = empty();
        history = [];
        cursor = 0;
        chapter.value = name();
        if (marks.done(level)) saves.value = '';
        save();
      }
      close();
      return;
    }
    if (mode === 'hint') {
      const step = guide!;
      close();
      if (!index) {
        remember(paths);
        paths = lay(paths, step.i, step.wrong ? [] : step.line);
        cursor = step.line[0];
        ctx.sound?.('pop');
        changed();
      }
      return;
    }
    if (index === 0) return undo();
    if (index === 3) return actReset();
    ctx.sound?.('card');
    if (index === 1) {
      guide = hint(paths, answer);
      if (!guide) return;
      mode = 'hint';
      focus = 0;
      const line = guide.wrong ? paths[guide.i] : guide.line;
      say(hintText() + ' ' + [...line.map(place), shared.doIt].join('. '));
      ctx.did?.('hint');
    } else {
      stones = levels.map((_, i): Stone => ({ name: String(i + 1), here: i === level, open: true, mark: marks.done(i) ? 1 : 0 }));
      mode = 'path';
      focus = level;
      controlName();
    }
  }
  function actReset() {
    if (!paths.some(path => path.length)) {
      if (mode === 'path') close();
      return;
    }
    remember(paths);
    paths = empty();
    save();
    cursor = 0;
    close();
    ctx.sound?.('wood');
  }

  function buttons(): readonly Rect[] {
    const l = table.layout;
    if (mode === 'hint') return l.panelButtons;
    if (mode === 'path') return [...stones.map((_, i) => stoneOf(l.path, i)), l.path.close].map(b => ({ ...b, x: b.x + l.path.left }));
    return [...l.buttons, l.brushes(2)[1]];
  }
  const touch = createTouch((x, y) => {
    const hit = buttons().findIndex(b => holds(b, x, y));
    return hit < 0 ? null : String(hit);
  });
  function press(action: Action) {
    keys = true;
    const dx = Number(action === 'right') - Number(action === 'left');
    const dy = Number(action === 'down') - Number(action === 'up');
    if (action === 'secondary') {
      if (mode === 'board') undo();
      else close();
      return;
    }
    if (mode !== 'board') {
      if (action === 'primary') return act(focus);
      if (mode === 'buttons' && dy < 0) return close();
      const stride = mode === 'path' ? table.layout.path.columns : 1;
      focus = Math.max(0, Math.min(buttons().length - 1, focus + dx + dy * stride));
      controlName();
      return;
    }
    if (action === 'primary') {
      if (hand) release();
      else begin(cursor, centre(n, cursor));
      return;
    }
    const step = seenStep(board, orbit.camera.pose.yaw, dx, dy);
    const p = centre(n, cursor);
    p.x += step.columns;
    p.y += step.rows;
    const at = indexOf(n, p);
    if (at >= 0) {
      if (hand) drag(p);
      else {
        cursor = at;
        describe();
      }
    } else if (dy > 0 && !hand) {
      mode = 'buttons';
      focus = 0;
      controlName();
    } else describe(t.blocked);
  }
  // After the last grid, let the player choose a replay explicitly.
  if (next < 0 && prepared !== 'cover') act(2);
  const picture = (): Picture => ({
    board, grid, paths, finished: !!outcome.peek(), guide,
    cursor: !outcome.peek() && mode === 'board' && (keys || hand) ? cursor : -1,
    active: hand?.i ?? -1, point: hand?.point,
  });
  return {
    status, written, chapter, progress, saves, outcome, score: signal(null),
    view: {
      shown: orbit.shown, moved: orbit.moved,
      show(v) { if (!hand?.keyboard) cancel(); orbit.show(v, true); },
      turn(event) { if (event.phase === 'down' && !hand?.keyboard) cancel(); orbit.turn(event); },
    },
    fit(shape) { if (!hand?.keyboard) cancel(); table.fit(shape); },
    field: table.field, target3d: table.target,
    input(event) {
      if (closed || outcome.peek()) return;
      if (event.type === 'action' && event.phase === 'down') {
        const touching = interrupted || (hand && !hand.keyboard);
        interrupted = false;
        touch.cancel();
        if (touching) cancel();
        if (touching && (event.action === 'secondary' || event.action === 'primary')) return;
        press(event.action);
      }
      if (event.type !== 'pointer' || event.finger === 1) return;
      const { x, y, phase } = event;
      if (phase === 'down') {
        interrupted = false;
        if (hand?.keyboard) release();
        else if (hand) cancel();
        keys = false;
        touch.down(x, y);
        if (touch.target !== null || mode === 'path' || mode === 'hint') return;
        touch.cancel();
        mode = 'board';
        const point = table.pick(x, y, grid);
        const at = indexOf(n, point);
        // Give small spools and loose ends the empty space beside them.
        if (!start(grid, paths, at)) {
          let best = 0.76, nearest = -1;
          for (const cell of [...grid.pairs.flat(), ...paths.map(path => path.at(-1) ?? -1)]) {
            if (cell < 0) continue;
            const c = centre(n, cell);
            const distance = Math.hypot(point.x - c.x, point.y - c.y);
            if (distance < best) { best = distance; nearest = cell; }
          }
          if (nearest >= 0) return begin(nearest, centre(n, nearest), point);
        }
        if (at >= 0) begin(at, point);
        return;
      }
      if (hand?.keyboard) return;
      if (phase === 'cancel') {
        // A one-hand session cancels the pointer just before delivering the key.
        interrupted = !!hand;
        return cancel();
      }
      if (!hand) {
        if (phase === 'move') touch.move(x, y);
        if (phase === 'up') {
          const target = touch.up(x, y);
          if (target !== null) act(Number(target));
        }
      } else {
        drag(table.pick(x, y, grid));
        if (phase === 'up') release();
      }
    },
    update(dt) {
      interrupted = false;
      if (closed || outcome.peek()) return;
      if (!hand || hand.keyboard) orbit.update(dt, calm);
    },
    render3d(r) {
      calm = r.reducedMotion;
      if (calm) orbit.update(0, true);
      drawScene(r, orbit.camera, picture());
    },
    render(r) {
      calm = r.reducedMotion;
      const l = table.layout;
      if (orbit.ink > 0) {
        r.opacity(orbit.ink);
        drawFlat(l.wide ? framed.on(r, l.sheet) : r, picture());
        r.opacity(1);
      }
      if (outcome.peek()) return;
      const pressed = Number(touch.target ?? -1);
      const selected = keys && mode !== 'board' ? focus : -1;
      if (mode === 'path') {
        drawShade(r);
        const page = l.wide ? framed.on(r, { ...VIEW, left: l.path.left, top: 0, zoom: 1 }) : r;
        drawPath(page, shared.path, t.again, stones, selected, pressed, l.path);
      } else if (mode === 'hint') drawHint(r, l, hintText(), hintWidth(l), selected, pressed);
      else {
        drawButtons(r, l, history.length > 0, false, selected, pressed);
        const [meter, reset] = l.brushes(2);
        const face = paths.some(path => path.length) ? 'ready' : 'flat';
        const y = drawButton(r, reset, face, pressed === 3, selected === 3);
        r.text(t.reset, reset.x + reset.width / 2, y, l.letter || 16, faceOf(r.theme, face).ink, bold);
        const columns = meter.width / (n + 0.3) < 17 ? Math.ceil(n / 2) : n;
        const size = Math.min(22, meter.width / (columns + 0.3));
        const middle = meter.y + meter.height / 2;
        for (let i = 0; i < n; i++) {
          const x = meter.x + meter.width / 2 + (i % columns - (columns - 1) / 2) * size;
          const cy = middle + (columns === n ? 0 : i < columns ? -size / 2 : size / 2);
          r.circle(x, cy, size * 0.46, ink);
          r.circle(x, cy, size * 0.4, ivory);
          if (!joined(grid, paths, i)) {
            r.circle(x, cy, size * 0.24, ink);
            continue;
          }
          r.circle(x, cy, size * 0.35, silk[i]);
          r.line(x - size * 0.21, cy, x - size * 0.04, cy + size * 0.15, size * 0.1, ivory);
          r.line(x - size * 0.04, cy + size * 0.15, x + size * 0.2, cy - size * 0.16, size * 0.1, ivory);
        }
      }
    },
    dispose() { closed = true; },
  };
}
