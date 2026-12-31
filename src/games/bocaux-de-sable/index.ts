import { legacySandProgress, mergeSandProgress } from '../../core/sandProgress';
import { registerSaveFormat } from '../../shell/savedProgress';
import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameModule, Outcome } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { BUTTONS, inside, layoutOf, upright, VIEW, WIDE } from '../../tiles/layout';
import { texts as shared } from '../../tiles/texts';
import { box } from './box';
import { hud } from './hud';
import { duration, type Flight, flowTime, plan } from './layout';
import { fixed, listedBoard, modeOf, modes, oldRound } from './levels';
import { generateLevel } from './make';
import { lastMode, markWon, wonRungs } from './progress';
import { capacity, kind, type Move, moves, pour, quantity, read, search, visible, won } from './rules';
import { texts } from './texts';
import { flat } from './view2d';
import { solid } from './view3d';

const lesson = 'aabb/bbcc/ccaa//';
const targets = plan(upright, 5).spots;
const digits = '0123456789a';

function create(ctx: GameContext): GameInstance {
  const prepared = ctx.prepared ?? '';
  const teaching = ['teach', 'teachPour', 'teachUndo'].includes(prepared);
  const legacy = oldRound(prepared);
  const mode = legacy?.mode ?? modeOf(ctx.options.chapitre);
  const requested = Number(ctx.options.niveau);
  const level = legacy?.level ?? (Number.isSafeInteger(requested) && requested > 0 && requested <= 1_000_000 ? requested : 1);
  const saved = /^v1\/([0-2])\/(\d+)\/(?:(1|2)\/)?([\s\S]*)$/.exec(prepared);
  const restored = saved && Number(saved[1]) === mode && Number(saved[2]) === level;
  const priorWins = legacy?.priorWins ?? (restored ? Number(saved[3] ?? 0) : 0);
  const board = teaching ? lesson : level <= fixed[mode] ? listedBoard(mode, level, ctx.part)
    : generateLevel(mode, level, listedBoard(mode, fixed[mode], ctx.part));
  const progress = signal(ctx.progress ?? '');
  const showLevels = signal(false);
  const outcome = signal<Outcome | null>(null);
  const saves = signal('');
  const status = signal(texts.start[mode]);
  const written = signal(false);
  const chapter = teaching ? undefined : signal({ name: shared.level, count: String(level) });
  const say = (line: string, shown = false) => {
    status.value = line;
    written.value = shown;
  };

  let state = read(board);
  let p = plan(upright, state.jars.length);
  let picked = -1, cursor = 0, held = -1, hover = -1;
  let keys = false, blocked = false;
  const history: Flight[] = [];
  const queue: Flight[] = [];
  let pending: ReturnType<typeof search> | undefined;
  let path: Move[] | undefined;
  let guide: Move | undefined;
  let log = '';
  let askedHint = false;

  const save = () => {
    if (!teaching) saves.value = ['v1', mode, level, ...(priorWins ? [priorWins] : []), log].join('/');
  };
  function stuck(line: string) {
    blocked = true;
    pending = undefined;
    say(line);
  }
  function changed() {
    save();
    picked = -1;
    guide = undefined;
    blocked = false;
    pending = undefined;
    askedHint = false;
    say(shared.counted(texts.count, history.length), true);
    if (won(state)) return;
    if (!moves(state).length) stuck(texts.stuck);
    else if (!path?.length && history.length) pending = search(state);
  }

  function append(move: Move, animate: boolean) {
    if (won(state)) return false;
    const next = pour(state, move);
    if (!next) return false;
    const { from, to } = move;
    const f = { from, to, before: state, amount: quantity(state, from, to), time: 0 };
    history.push(f);
    if (animate) queue.push(f);
    log += digits[from] + digits[to];
    state = next;
    return true;
  }

  function reset(historyText = '') {
    state = read(board);
    history.length = queue.length = 0;
    log = '';
    for (let i = 0; i + 1 < historyText.length; i += 2) {
      if (!append({ from: digits.indexOf(historyText[i]), to: digits.indexOf(historyText[i + 1]) }, false)) break;
    }
    held = hover = -1;
    cursor = 0;
    path = undefined;
    changed();
    if (!blocked) say(log !== historyText ? texts.damaged : history.length ? shared.saved : texts.start[mode]);
  }

  reset(legacy?.log ?? (restored ? saved[4] : prepared === 'teachUndo' ? '03' : ''));
  if (prepared === 'teachPour') picked = 0;
  if (prepared && !teaching && !restored && !legacy) say(texts.damaged);

  function undo() {
    const last = history.pop();
    if (!last) {
      picked = -1;
      say(shared.nothing);
      return;
    }
    state = last.before;
    log = log.slice(0, -2);
    queue.length = 0;
    path = undefined;
    changed();
    ctx.sound?.('wood');
    ctx.did?.('undo');
  }

  function play(from: number, to: number) {
    if (won(state)) return;
    if (!append({ from, to }, true)) {
      say(!state.jars[from] ? texts.empty : state.jars[to].length === capacity(state, to) ? texts.full :
        to === state.neck && state.lock ? texts.neck(texts.patterns[kind(state.lock)]) : texts.wrong);
      ctx.sound?.('bump');
      return;
    }
    path = path?.[0]?.from === from && path[0].to === to ? path.slice(1) : undefined;
    changed();
    ctx.did?.('pour');
  }

  function suggest() {
    if (blocked) return stuck(texts.lost);
    if (guide) return play(guide.from, guide.to);
    if (!path?.length) {
      pending ??= search(state);
      askedHint = true;
      say(shared.searching);
      return;
    }
    picked = -1;
    guide = path[0];
    say(texts.guide(guide.from + 1, guide.to + 1));
    ctx.did?.('hint');
  }

  function describe() {
    if (cursor >= state.jars.length) {
      say(shared.chosen(shared.buttons[BUTTONS[cursor - state.jars.length]]));
    } else {
      const jar = visible(state.jars[cursor]);
      const layers = [...jar].reverse().map(c => texts.patterns[kind(c)]).join(', ');
      const neck = cursor === state.neck ? texts.neck(state.lock && texts.patterns[kind(state.lock)]) : '';
      say(texts.aim(cursor + 1, jar.length, capacity(state, cursor), neck || layers));
    }
  }

  function activate(i: number) {
    const id = BUTTONS[i - state.jars.length];
    if (id === 'undo') return undo();
    if (id === 'again') return reset();
    if (won(state)) return;
    if (id === 'hint') return suggest();
    if (id === 'map') {
      if (!teaching) showLevels.value = true;
      return;
    }
    if (blocked && !moves(state).length) return stuck(texts.stuck);
    if (picked === i) {
      picked = -1;
      describe();
    } else if (picked >= 0) play(picked, i);
    else if (state.jars[i]) {
      picked = i;
      say(texts.choose(i + 1));
      ctx.sound?.('tap');
      ctx.did?.('pick');
    } else say(texts.empty);
  }

  const hit = (x: number, y: number) => {
    const index = BUTTONS.findIndex(id => inside(p.layout.buttons[id], x, y));
    return index < 0 ? p.hit(x, y) : state.jars.length + index;
  };

  function input(event: Parameters<GameInstance['input']>[0]) {
    if (outcome.value || event.type === 'swipe') return;
    const n = state.jars.length;
    if (event.type === 'pointer') {
      const at = hit(event.x, event.y);
      if (event.phase === 'down') {
        keys = false;
        held = hover = at;
      } else if (event.phase === 'move') {
        if (held >= 0) hover = at;
      } else {
        const from = held;
        held = hover = -1;
        if (event.phase === 'cancel' || from < 0 || at < 0) return;
        cursor = at;
        if (from === at) activate(at);
        else if (from < n && at < n) play(from, at);
        else say(texts.slide);
      }
      return;
    }
    if (event.phase !== 'down') return;
    held = hover = -1;
    keys = true;
    const a = event.action;
    if (a === 'primary') return activate(cursor);
    if (a === 'secondary') return undo();
    const dx = a === 'left' ? -1 : a === 'right' ? 1 : 0;
    const dy = a === 'up' ? -1 : a === 'down' ? 1 : 0;
    if (dx) cursor = (cursor + dx + n + 4) % (n + 4);
    else if (cursor >= n) cursor = dy < 0 ? n - 1 : 0;
    else if (dy < 0) cursor = Math.max(0, cursor - p.columns);
    else cursor = cursor + p.columns < n ? cursor + p.columns : n + 3;
    describe();
  }

  function update(dt: number) {
    if (outcome.value) return;
    const job = pending;
    if (job) {
      for (let i = 0; i < 6; i++) {
        const step = job.next();
        if (!step.done) continue;
        pending = undefined;
        if (step.value === undefined) {
          if (askedHint) say(texts.unknown);
        } else if (step.value === null) stuck(texts.lost);
        else {
          path = step.value;
          if (askedHint) suggest();
        }
        break;
      }
    }
    const f = queue[0];
    if (f) {
      f.time += dt * Math.min(2.5, 1 + (queue.length - 1) * 0.35);
      const t = f.time - 0.24;
      const envelope = Math.min(1, t / 0.055, (flowTime(f) + 0.11 - t) / 0.14);
      if (envelope > 0) ctx.hold?.('rain', envelope * (0.4 + f.amount * 0.11), 0.83 + 0.3 * t);
      if (f.time >= duration(f)) {
        queue.shift();
        ctx.sound?.('glass', 0, 3, 0.24);
      }
      return;
    }
    if (!won(state)) return;
    say(shared.solved[1]);
    ctx.sound?.('bell');
    if (!teaching) progress.value = markWon(progress.value, mode, level);
    outcome.value = { result: 'won', message: texts.done, ...(priorWins ? { priorWins } : {}) };
  }

  const picture = () => ({ state, plan: p, flight: queue[0] });
  return {
    score: signal(null), chapter, status, written, saves, progress, outcome, showLevels, input, update,
    fit(shape) {
      held = hover = -1;
      p = plan(layoutOf(shape), state.jars.length);
    },
    field: () => p.field,
    target3d(target) {
      const id = BUTTONS.find(key => upright.buttons[key].x === target.x && upright.buttons[key].y === target.y);
      if (id) return p.layout.buttons[id];
      const i = targets.findIndex(t => t.area.x === target.x && t.area.y === target.y);
      return p.spots[i]?.area ?? null;
    },
    render3d: ctx.options.vue === '3d' ? r => solid(r, picture()) : undefined,
    render(r) {
      if (ctx.options.vue !== '3d') flat(r, picture());
      const drag = held >= 0 && hover >= 0 && held !== hover && held < state.jars.length && hover < state.jars.length;
      const displayed = r.reducedMotion ? state : queue[0]?.before ?? state;
      hud(r, p, state, { picked, held, focus: keys ? cursor : drag ? hover : -1, guide, blocked, count: history.length, displayed });
    },
    dispose() { pending = undefined; },
  };
}

const game: GameModule = {
  meta: {
    id: 'bocaux-de-sable', title: texts.title, summary: texts.summary, learning: texts.learning, rules: texts.rules,
    players: 1, hands: 'one', energy: 'calm', categories: ['pousser'], educational: true, winsPerReward: 3,
    view: VIEW, wide: WIDE, around: true,
    parts: { option: 'chapitre', only: ['hauts', 'cols', 'secrets', 'dunes'] },
    levelPaths: { mode: 'chapitre', fixed: Object.fromEntries(modes.map((mode, i) => [mode, fixed[i]])) },
    options: [
      { id: 'niveau', label: shared.level, default: '1', rungs: true, beyond: true,
        choices: Array.from({ length: Math.max(...fixed) }, (_, i) => ({ value: String(i + 1), label: String(i + 1) })) },
      { id: 'chapitre', label: texts.part, default: modes[0], was: { cols: 'hauts', dunes: 'secrets' },
        choices: modes.map((value, i) => ({ value, label: texts.names[i] })) },
      { id: 'vue', label: shared.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
    ],
    tutorial: [
      { ...texts.tutorial[0], target: targets[0].area, action: 'pick', start: { prepared: 'teach' } },
      { ...texts.tutorial[1], target: targets[3].area, action: 'pour', start: { prepared: 'teachPour' } },
      { ...texts.tutorial[2], target: upright.buttons.undo, action: 'undo', start: { prepared: 'teachUndo' } },
      { ...texts.tutorial[3], target: upright.buttons.hint, action: 'hint', start: { prepared: 'teach' } },
    ],
  },
  scene: SceneRenderer, create,
  wonRungs,
  lastLevelMode: lastMode,
  restoreRound(options, position) {
    const previous = oldRound(position);
    return previous ? { ...options, chapitre: modes[previous.mode], niveau: String(previous.level) } : options;
  },
  kept(value) {
    const count = wonRungs(value).length;
    return count ? texts.kept(count) : '';
  },
  cover: { box, area: { x: 0, y: 90, size: 360 }, play: round => round.wait(0.1) },
};
registerSaveFormat(game.meta.id, {
  merge: mergeSandProgress,
  legacy: legacySandProgress,
  extended: round => round.position.startsWith('v1/'),
});

export default game;
