import { computed, signal } from '@preact/signals';
import type { Action, GameContext, GameInstance, GameShape, Outcome } from '../../core/contract';
import { Framed } from '../../gl/framed';
import { drawButton, faceOf } from '../../gl/ivory';
import { cellAt, holds, layoutFor, stoneOf, UPRIGHT, VIEW } from '../../grids/layout';
import { bit } from '../../grids/logic';
import { drawButtons, drawHint, drawPath, drawShade, drawSheet, hintWidth, type Stone } from '../../grids/panel';
import { createSolidView } from '../../grids/solid';
import { texts as shared } from '../../grids/texts';
import { neighbour, opposite, rotate, sides } from '../../lines/flow';
import { period, turn, won } from './rules';
import { texts } from './texts';
import { drawFlat, pollen } from './view';
import { solid } from './view3d';
import { flower, Water } from './water';

// Keep the whole old Hint target away from the turn button, even on a double tap.
const upright = {
  ...UPRIGHT,
  panelButtons: UPRIGHT.panelButtons.map((box, i) => i ? box : { ...box, width: UPRIGHT.buttons[0].width }),
};
export const gardenLayout = (shape: GameShape) => shape.wide ? layoutFor(shape, [texts.restart, '11/11'], 2) : upright;
const bold = { weight: 'bold' } as const;

export const groups = ['jet', 'bords', 'pierres', 'potager'];
const encode = (ports: ArrayLike<number>) => Array.from(ports, (m) => m.toString(16)).join('');
const decode = (text: string) => [...text].map((c) => parseInt(c, 16));
interface Resume {
  group: number; level: number; left: number;
  history: string[]; directions?: string; count: number; helped: boolean; state: string;
}

function resume(ctx: GameContext, levels: string[], group: number, series: number): Resume | null {
  if (!ctx.prepared?.startsWith('{')) return null;
  try {
    const s: Resume = JSON.parse(ctx.prepared);
    if (typeof s.helped !== 'boolean' || s.group !== group || !Number.isInteger(s.level) || !levels[s.level] ||
        !Number.isInteger(s.left) || s.left < 1 || s.left > series || !Array.isArray(s.history) ||
        s.history.length > 200 || !Number.isSafeInteger(s.count) || s.count < s.history.length ||
        (s.directions !== undefined && (typeof s.directions !== 'string' || !/^[+-]*$/.test(s.directions) ||
          s.directions.length !== s.history.length))) return null;
    const { puzzle } = new Water(levels[s.level]);
    const valid = (text: string) => typeof text === 'string' && text.length === puzzle.initial.length &&
      decode(text).every((m, at) => puzzle.fixed[at] ? puzzle.initial[at] === m :
        [0, 1, 2, 3].some((i) => rotate(puzzle.initial[at], i) === m));
    if (!valid(s.state)) return null;
    let next = decode(s.state);
    let directions = '';
    for (let i = s.history.length - 1; i >= 0; i--) {
      if (!valid(s.history[i])) return null;
      const before = decode(s.history[i]);
      if (won(puzzle, before)) return null;
      const at = before.findIndex((m, j) => m !== next[j]);
      if (at < 0 || before.some((m, j) => j !== at && m !== next[j])) return null;
      const sign = s.directions?.[i] ?? (rotate(before[at]) === next[at] ? '+' : '-');
      if (rotate(before[at], sign === '+' ? 1 : -1) !== next[at]) return null;
      directions = sign + directions;
      next = before;
    }
    s.directions = directions;
    return s;
  } catch {
    return null;
  }
}

export function create(ctx: GameContext): GameInstance {
  const lesson = ctx.prepared === 'lesson' || ctx.prepared === 'bud';
  const levels = lesson ? ['3x3:oTl/oto/.lo:01111302:1,0'] : ctx.part as string[];
  const group = Math.max(0, groups.indexOf(ctx.options.jardin));
  const name = texts.names[group];
  const offset = group * 16;
  const marks = /^[012]{64}$/.test(ctx.progress ?? '') ? [...ctx.progress!].map(Number) : Array<number>(64).fill(0);
  function nextGarden(after = -1) {
    for (let n = 1; n <= levels.length; n++) {
      const i = (after + n) % levels.length;
      if (!marks[offset + i]) return i;
    }
    return -1;
  }
  const series = [4, 3, 2, 2][group];
  const saved = resume(ctx, levels, group, series);
  let left = saved?.left ?? series;
  let level = saved?.level ?? (lesson || ctx.did ? 0 : nextGarden());
  if (level < 0) level = Math.floor(ctx.random() * levels.length);
  let water = new Water(levels[level]);
  const progress = signal(marks.some(Boolean) ? marks.join('') : '');
  function finish(usedHint: boolean) {
    water.finish = 0;
    water.cursor = -1;
    marks[offset + level] = Math.max(marks[offset + level], usedHint ? 1 : 2);
    progress.value = marks.join('');
  }
  if (saved) {
    const ports = decode(saved.state);
    water.connect(ports);
    if (won(water.puzzle, ports)) finish(saved.helped);
  }
  if (ctx.prepared === 'bud') {
    const ports = water.puzzle.solution.slice();
    ports[0] = rotate(ports[0], -1);
    water.connect(ports);
  }
  const history = saved ? [...saved.history] : [];
  const directions = [...(saved?.directions ?? '')];
  let count = saved?.count ?? 0;
  let helped = saved?.helped ?? false;
  let settled = 0;
  const saves = signal(saved ? ctx.prepared! : '');
  const outcome = signal<Outcome | null>(null);
  const chapter = signal({ name, count: `${level + 1}/16` });
  const status = signal(texts.start);
  const written = signal(false);
  const framed = new Framed();
  let layout: typeof UPRIGHT = upright;
  let [restart, tally] = layout.brushes(2);
  const scene = signal(createSolidView(solid, water.board));
  const eye = () => scene.peek().camera;
  if (ctx.options.vue === '2d') eye().show('2d', true);
  let calm = false;
  let disposed = false;
  let keys = false;
  let cursor = 0;
  let buttons = -1;
  let path: Stone[] | null = null;
  let focus = 0;
  let pressed = -1;
  let finger = -1;

  function say(text: string, shown = false) {
    written.value = shown || layout.wide;
    status.value = text;
  }
  function describe(at: number) {
    const { puzzle: g, values, network } = water;
    const m = values[at];
    const kind = !m ? 0 : at === g.source ? 1 : g.fixed[at] ? 2 : flower(m) ? 3 : 4;
    const ports = sides.flatMap((s, k) => m & s ? [texts.directions[k]] : []);
    return [texts.place(Math.floor(at / g.columns) + 1, at % g.columns + 1), texts.kinds[kind] + '.',
      ...(!m ? [] : [ports.join(', ') + '.', network.distance[at] >= 0 ? texts.wet : texts.dry]),
      ...(network.leaks[at] ? [texts.leak] : [])].join(' ');
  }
  function save() {
    const data: Resume = { group, level, left, count, helped, state: encode(water.values),
      history: history.slice(-200), directions: directions.slice(-200).join('') };
    saves.value = JSON.stringify(data);
  }
  function cancel() {
    pressed = finger = -1;
    water.cursor = keys && buttons < 0 && !path && !water.hint && water.finish < 0 ? cursor : -1;
  }
  function close() {
    path = null;
    water.hint = null;
    buttons = -1;
    cancel();
    say(keys ? describe(cursor) : texts.start, keys);
  }
  function open(index: number) {
    level = index;
    history.length = directions.length = count = 0;
    settled = 0;
    helped = false;
    cursor = 0;
    water = new Water(levels[level]);
    const view = createSolidView(solid, water.board);
    if (eye().shown.peek() === '2d') view.camera.show('2d', true);
    view.fit(layout);
    scene.value = view;
    chapter.value = { name, count: `${level + 1}/16` };
    close();
    save();
  }
  function spin(at: number, direction = 1) {
    const { puzzle: g, values } = water;
    const ports = turn(g, [...values], at, direction);
    if (!ports) {
      if (values[at]) {
        water.knock = at;
        water.shake = 0.23;
        ctx.sound?.('thud');
        say(keys ? `${texts.fixed} ${describe(at)}` : texts.fixed, keys);
        ctx.did?.('fixed');
      }
      return;
    }
    history.push(encode(values));
    directions.push(direction > 0 ? '+' : '-');
    count++;
    cursor = at;
    water.connect(ports, at, direction);
    close();
    ctx.sound?.('tap');
    ctx.did?.('turn');
    if (!won(g, ports)) {
      save();
      return;
    }
    finish(helped);
    save();
    ctx.did?.('won');
  }
  function hint() {
    const { puzzle: g, values } = water;
    const step = g.order.find(({ at }) => values[at] !== g.solution[at]);
    if (!step) return;
    const { at } = step;
    // A proof can use a neighbour before the child has turned it.
    // Only point to a side that this move changes and that already agrees with the goal.
    let reason: keyof typeof texts.why = 'trial';
    const why: number[] = [];
    for (const side of sides) {
      if (!((values[at] ^ g.solution[at]) & side)) continue;
      const to = neighbour(g.columns, values.length, at, side);
      if (to < 0 || !values[to]) {
        reason = 'edge';
      } else {
        if (values[to] !== g.solution[to]) continue;
        reason = values[to] & opposite(side) ? 'join' : 'closed';
        why.push(to);
      }
      break;
    }
    let turns = 1;
    while (turns < period(values[at]) && rotate(values[at], turns) !== g.solution[at]) turns++;
    const text = texts.why[reason] + ' ' + texts.taps(turns);
    water.hint = { rule: reason, cells: [{ at, mask: bit(g.solution[at]) }], why, text };
    cursor = at;
    water.cursor = -1;
    focus = 1;
    helped = true;
    save();
    say(describe(at) + ' ' + text, true);
    ctx.sound?.('card');
    ctx.did?.('hint');
  }
  function announcePath() {
    const s = path?.[focus];
    say(s ? shared.stone(s.name, true, s.mark, s.here) : shared.close, true);
  }
  function act(index: number) {
    if (path) {
      if (index === path.length) close();
      else {
        left = series;
        open(index);
      }
    } else if (water.hint) {
      if (index === 0) {
        while (water.values[cursor] !== water.puzzle.solution[cursor]) spin(cursor);
      } else if (index === 2) spin(cursor);
      else {
        close();
        if (keys) {
          buttons = 1;
          cancel();
          say(shared.hint, true);
        }
      }
    } else if (index === 0) {
      const last = history.pop();
      if (!last) return say(shared.nothing);
      const state = decode(last);
      const at = state.findIndex((m, i) => water.values[i] !== m);
      if (at < 0) return;
      const direction = directions.pop() === '-' ? 1 : -1;
      count--;
      water.connect(state, at, direction);
      ctx.sound?.('move');
      ctx.did?.('undo');
      say(shared.undone);
      save();
    } else if (index === 1) hint();
    else if (index === 2) {
      path = levels.map((_, i) => ({ name: String(i + 1), mark: marks[offset + i] as Stone['mark'], here: level === i, open: true }));
      focus = level;
      announcePath();
    } else if (index === 3) open(level);
    else spin(index - 4);
  }

  function key(action: Action) {
    const dx = Number(action === 'right') - Number(action === 'left');
    const dy = Number(action === 'down') - Number(action === 'up');
    const primary = action === 'primary', secondary = action === 'secondary';
    if (path || water.hint) {
      if (secondary) return close();
      if (primary) return act(focus);
      focus = Math.max(0, Math.min(path?.length ?? 1, focus + dx + dy * (path ? layout.path.columns : 1)));
      if (path) announcePath();
      else say(focus ? shared.close : shared.doIt, true);
    } else if (buttons >= 0) {
      if (primary) return act(buttons);
      if (secondary || (buttons === 3 && dy < 0)) return close();
      if (buttons === 3) buttons = dx > 0 ? 1 : 0;
      else buttons = dy < 0 ? 3 : Math.max(0, Math.min(2, buttons + dx));
      say([shared.undo, shared.hint, shared.path, texts.restart][buttons], true);
    } else {
      if (primary || secondary) return spin(cursor, secondary ? -1 : 1);
      const { columns, rows } = water.puzzle;
      const step = scene.peek().step(dx, dy);
      const col = cursor % columns + step.columns;
      const row = Math.floor(cursor / columns) + step.rows;
      if (col >= 0 && col < columns && row >= 0 && row < rows) cursor = row * columns + col;
      else if (dy > 0) buttons = 3;
      cancel();
      say(buttons < 0 ? describe(cursor) : texts.restart, true);
    }
  }

  const spot = { x: 0, y: 0 };
  function hit(x: number, y: number) {
    if (path) {
      x -= layout.path.left;
      return holds(layout.path.close, x, y) ? path.length : path.findIndex((_, i) => holds(stoneOf(layout.path, i), x, y));
    }
    if (water.hint) {
      const index = layout.panelButtons.findIndex((box) => holds(box, x, y));
      if (index >= 0 || holds(layout.panel, x, y)) return index;
    }
    if (!water.hint && holds(restart, x, y)) return 3;
    const control = layout.buttons.findIndex((box) => holds(box, x, y));
    if (!water.hint && control >= 0) return control;
    if (eye().shown.peek() === '2d') {
      spot.x = (x - layout.sheet.left) / layout.sheet.zoom;
      spot.y = (y - layout.sheet.top) / layout.sheet.zoom;
    } else if (!scene.peek().flatten(x, y, spot)) return water.hint ? 1 : -1;
    const at = cellAt(water.board, spot.x, spot.y);
    if (water.hint) return at === cursor ? 2 : 1;
    return at < 0 ? -1 : at + 4;
  }

  return {
    status, written, score: signal(null), outcome, progress, saves, chapter,
    view: {
      keepTouch: () => pressed >= 0,
      shown: computed(() => scene.value.camera.shown.value),
      moved: computed(() => scene.value.camera.moved.value),
      turn(event) { cancel(); eye().turn(event); },
      show(view) { cancel(); eye().show(view, true); },
    },
    fit(shape) {
      cancel();
      layout = gardenLayout(shape);
      [restart, tally] = layout.brushes(2);
      scene.peek().fit(layout);
      written.value = layout.wide || keys || !!path || !!water.hint;
    },
    field: () => scene.peek().outline(),
    target3d(target) {
      return target.y === UPRIGHT.buttons[1].y ? layout.buttons[1] : scene.peek().seenRect(target);
    },
    input(event) {
      if (disposed || outcome.peek()) return;
      if (event.type === 'pointer' && finger >= 0 && (event.phase === 'down' || (event.finger ?? 0) !== finger)) return;
      if (eye().input(event, (x, y) => !path && !water.hint && hit(x, y) < 0)) return cancel();
      if (water.finish >= 0) return;
      if (event.type === 'action' && event.phase === 'down') {
        keys = true;
        cancel();
        key(event.action);
      }
      if (event.type !== 'pointer') return;
      const { phase, x, y } = event;
      if (phase === 'down') {
        keys = false;
        buttons = -1;
        cancel();
        finger = event.finger ?? 0;
        pressed = hit(x, y);
        if (!path && !water.hint && pressed >= 4) water.cursor = pressed - 4;
      } else if (phase === 'cancel' || hit(x, y) !== pressed) cancel();
      else if (phase === 'up') {
        const index = pressed;
        cancel();
        if (index >= 0) act(index);
      }
    },
    update(dt) {
      if (disposed || outcome.peek()) return;
      if (pressed < 0) eye().update(dt, calm);
      water.advance(dt, calm, (i) => {
        if (!calm || flower(water.values[i])) ctx.sound?.(flower(water.values[i]) ? 'bell' : 'pop', 0, Math.min(10, water.network.distance[i]));
      });
      if (water.finish < 0) return;
      water.finish += dt;
      if (!calm && water.since.some((age) => age < 0.36)) return;
      if (settled === 0) {
        ctx.sound?.('splash');
        for (const note of [0, 2, 4]) ctx.sound?.('bell', 0.1, note);
        say(texts.done);
      }
      settled += dt;
      if (settled < 0.9) return;
      const next = nextGarden(level);
      if (--left && next >= 0) open(next);
      else {
        saves.value = '';
        outcome.value = { result: 'won', message: texts.won };
      }
    },
    render3d(r) {
      calm = r.reducedMotion;
      scene.peek().draw(r, water);
    },
    render(r) {
      calm = r.reducedMotion;
      const ink = eye().ink;
      if (ink > 0) {
        r.opacity(ink);
        drawFlat(layout.wide ? framed.on(r, layout.sheet) : r, water);
        r.opacity(1);
      }
      if (path) {
        drawShade(r);
        const page = layout.wide ? framed.on(r, { ...VIEW, left: layout.path.left, top: 0, zoom: 1 }) : r;
        drawPath(page, name, texts.choose, path, keys ? focus : -1, pressed, layout.path);
      } else if (water.hint) drawHint(r, layout, water.hint.text, hintWidth(layout), keys ? focus : -1, pressed);
      else if (water.finish < 0) {
        drawButtons(r, layout, history.length > 0, false, buttons, pressed);
        const color = faceOf(r.theme, 'ready').ink;
        const y = drawButton(r, restart, 'ready', pressed === 3, buttons === 3);
        r.text(texts.restart, restart.x + restart.width / 2, y, layout.letter || 15, color, bold);
        drawSheet(r, tally);
        const size = layout.letter || 17;
        const mid = tally.y + tally.height / 2 - 1;
        const label = water.tally(calm);
        const width = r.measureText(label, size, bold);
        const x = tally.x + (tally.width - width - 1.5 * size) / 2;
        r.text(label, x + size * 1.5 + width / 2, mid, size, color, bold);
        const centre = x + size * 0.62;
        for (let i = 0; i < 5; i++) {
          const a = i * Math.PI * 0.4;
          r.circle(centre + size * 0.38 * Math.cos(a), mid + size * 0.38 * Math.sin(a), size * 0.24, color);
        }
        r.circle(centre, mid, size * 0.25, pollen);
      }
    },
    dispose() { disposed = true; },
  };
}
