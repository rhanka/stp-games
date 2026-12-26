import { signal } from '@preact/signals';
import type { GameContext, GameInstance, Outcome } from '../../core/contract';
import { tied } from '../../core/words';
import { faceOf } from '../../gl/ivory';
import { roundOf } from '../../gl/options';
import { flatEye, solidEye } from '../../tiles/eye';
import { layoutOf, upright, type Layout } from '../../tiles/layout';
import { texts as common } from '../../tiles/texts';
import { drawKeys } from '../../tiles/ui';
import { buttons, Hand, neighbour, touch, tray } from './hand';
import first from './levels';
import { cycle, empty, isolated, link, read, total, valid, won, type Counts } from './rules';
import { generateLevel } from './generate';
import { solve } from './solver';
import { texts } from './texts';
import { drawFlat, duration, ink, overlay, tour, type Picture } from './view';
import { drawSea } from './view3d';

export const lesson = '23./.1./...';
export const regions = ['start', 'doubles', 'straits', 'bay'];
const progressPrefix = 'v1:';
const progressRe = /^v1:([01]{60})(?:\+([1-9]\d*))?$/;
const formatProgress = (bits: string, endless: number) => progressPrefix + bits + (endless > 0 ? '+' + endless : '');
const sentence = (line: string) => line ? line[0].toUpperCase() + line.slice(1) + (/[.!?]$/.test(line) ? '' : '.') : '';

/** Returns true when a stored progress string comes from a newer version. */
export const isNewerProgress = (raw: string) => Number(/^v(\d+):/.exec(raw)?.[1] ?? 0) > 1;

/** Returns the 60 completion marks for the current version (with or without endless count), or an empty string. */
export const readProgress = (raw: string) => progressRe.exec(raw)?.[1] ?? '';

/** Returns how many endless levels past 60 have been completed in the current version. */
export const readEndless = (raw: string) => Number(progressRe.exec(raw)?.[2] ?? 0);

function controls(layout: Layout): Layout {
  const { map, again } = layout.buttons;
  const box = layout.wide ? map : { ...map, width: again.x + again.width - map.x };
  return { ...layout, buttons: { ...layout.buttons, again: box } };
}

export function create(ctx: GameContext): GameInstance {
  const charts = (ctx.part as string[] | undefined) ?? first;
  const region = regions.indexOf(ctx.options.region);
  const rawLevel = Number(ctx.options.niveau ?? 1);
  const level = Number.isInteger(rawLevel) && rawLevel >= 1 ? rawLevel - 1 : 0;
  const endless = region === regions.length - 1 && level >= 15;
  const lessonStep = ctx.did && ctx.prepared?.startsWith('lesson') ? Number(ctx.prepared.slice(6)) : -1;
  const text = lessonStep >= 0 ? lesson : endless ? generateLevel(60 + level - 14) : charts[level] ?? charts[0];
  const map = read(text);
  const solid = ctx.options.vue !== '2d';
  const place = (i: number) => texts.place(map.islands[i].x + 1, map.islands[i].y + 1);
  const hand = new Hand();
  const history: Counts[] = [];
  const status = signal(texts.start), saves = signal(''), outcome = signal<Outcome | null>(null);
  const progress = signal(ctx.progress ?? '');
  const chapter = lessonStep >= 0 ? undefined : signal({
    name: texts.level, count: String(Math.max(region, 0) * 15 + level + 1),
  });
  const s: Picture = {
    map, values: empty(map), hand, time: 0, finish: -1, walk: [], closed: [],
    laid: map.edges.map(() => -1), from: [], refused: -1,
  };
  let layout = controls(upright);
  const camera = () => (solid ? solidEye : flatEye)(layout, map.width, map.height, tray);
  let eye = camera(), plan = touch(map, eye, layout);
  let note = texts.start;
  let base: ReturnType<typeof solve> | undefined;
  let calm = false;

  function describe(message = '') {
    const i = hand.cursor, island = map.islands[i];
    const links = (['up', 'right', 'down', 'left'] as const).flatMap((dir, k) => {
      const j = neighbour(map, i, dir);
      return j < 0 ? [] : [sentence(texts.directions[k] + ', ' + texts.bridges(s.values[link(map, i, j)]))];
    });
    const here = sentence(texts.here(place(i), texts.count(total(island, s.values), island.need)));
    const start = hand.start >= 0 ? texts.selected + ' ' + sentence(place(hand.start)) : '';
    const shown = sentence(message || (hand.focus >= 0 ? common.buttons[buttons[hand.focus]] : here));
    note = shown;
    status.value = [message && shown, start, hand.focus >= 0 && !message ? shown : here, ...links].filter(Boolean).join(' ');
  }

  function save() {
    saves.value = !history.length && !s.values.some(Boolean) ? '' :
      [text, ...history.slice(-200).map(v => v.join('')), s.values.join('')].join('|');
  }

  function changed(message = '') {
    hand.start = -1;
    s.hint = undefined;
    s.refused = -1;
    s.closed = isolated(map, s.values);
    if (won(map, s.values)) {
      s.walk = tour(map, s.values);
      s.finish = 0;
      saves.value = '';
      ctx.sound?.('bell', 0, 4);
      ctx.sound?.('bell', 0.22, 8);
      ctx.did?.('won');
      describe(texts.done);
      return;
    }
    save();
    const over = map.islands.some(i => total(i, s.values) > i.need);
    describe(over ? texts.excess : s.closed.length ? texts.closed : !solve(map, s.values).done ? texts.stuck : message);
  }

  if (lessonStep >= 0) {
    s.values = [Math.min(2, lessonStep), 0];
    hand.keys = true;
    if (lessonStep >= 3) hand.cursor = 1;
    if (lessonStep === 4) hand.start = 1;
    describe();
  } else if (ctx.prepared) {
    const [name, ...rows] = ctx.prepared.split('|');
    const states = rows.map(row => [...row].map(Number));
    if (name === text && states.length && states.length <= 201 && rows.every(row => /^[012]+$/.test(row)) &&
      states.every(v => valid(map, v) && !won(map, v))) {
      s.values = states.pop()!;
      history.push(...states);
      changed(common.saved);
    }
  }

  function hint() {
    const proof = solve(map, s.values);
    const solved = proof.done ? proof : (base ??= solve(map));
    const step = solved.steps.find(d => proof.done ? d.low > s.values[d.edge] : d.high < s.values[d.edge]);
    const wrong = proof.done || step || !solved.done ? -1 : s.values.findIndex((v, e) => v > solved.low[e]);
    const edge = step ? step.edge : wrong;
    if (edge < 0) return describe(texts.stuck);
    const { a, b } = map.edges[edge];
    hand.start = -1;
    hand.focus = -1;
    hand.cursor = a;
    note = sentence(proof.done ? texts.why[step!.rule] : step ? texts.remove + ' ' + texts.why[step.rule] : texts.remove);
    s.hint = { edge, why: step ? step.why : [a, b], note };
    status.value = [note, ...[a, b, ...(step ? step.why : [])].map(i => sentence(place(i)))].join(' ');
    ctx.sound?.('tap');
    ctx.did?.('hint');
  }

  function play(move: ReturnType<Hand['pointer']> | ReturnType<Hand['key']>) {
    if (!move) return;
    s.refused = -1;
    if (move === 'hint') return hint();
    if (move === 'aim' || move === 'select') {
      if (hand.start === 1) ctx.did?.('select');
      describe();
      if (s.hint && hand.focus < 0) note = s.hint.note;
      return;
    }
    if (move === 'again' || move === 'undo') {
      if (move === 'again') {
        if (s.values.some(Boolean)) history.push(s.values);
        s.values = empty(map);
      } else {
        const last = history.pop();
        if (!last) return describe(common.nothing);
        s.values = last;
      }
      s.laid.fill(-1);
      ctx.sound?.('move');
      return changed(move === 'again' ? texts.start : common.buttons.undo);
    }
    const { a, b } = move, e = link(map, a, b);
    hand.start = -1;
    s.hint = undefined;
    const next = cycle(map, s.values, a, b);
    if (typeof next === 'string') {
      s.refused = e;
      ctx.sound?.('thud');
      return describe(texts[next]);
    }
    if ('erase' in move) {
      if (!s.values[e]) return describe();
      next[e] = 0;
    }
    history.push(s.values);
    s.values = next;
    s.laid[e] = s.time;
    s.from[e] = a;
    hand.cursor = b;
    ctx.sound?.(next[e] ? 'wood' : 'tap');
    if ([a, b].some(i => total(map.islands[i], next) === map.islands[i].need)) ctx.sound?.('bell', 0.12, 3);
    if (e === 0 && next[e]) ctx.did?.(next[e] === 1 ? 'single' : 'double');
    changed(texts.bridges(next[e]));
  }
  return {
    chapter, status, written: signal(true), saves, progress, score: signal(null), outcome,
    input(event) {
      if (s.finish >= 0 || event.type === 'swipe') return;
      if (event.type === 'action') {
        if (event.phase === 'down') play(hand.key(map, event.action));
      } else if (!event.finger) play(hand.pointer(map, plan, event.phase, event));
    },
    update(dt) {
      if (outcome.value) return;
      s.time += dt;
      if (s.finish < 0) return;
      s.finish += dt;
      if (calm || s.finish >= duration(s)) {
        if (!isNewerProgress(progress.value) && region >= 0 && level >= 0) {
          const marks = [...(readProgress(progress.value) || '0'.repeat(60))];
          const done = readEndless(progress.value);
          if (level < 15) {
            marks[region * 15 + level] = '1';
            progress.value = formatProgress(marks.join(''), done);
          } else if (endless) {
            progress.value = formatProgress(marks.join(''), Math.max(done, level - 14));
          }
        }
        outcome.value = { result: 'won', message: texts.win };
      }
    },
    fit(shape) {
      hand.cancel();
      layout = controls(layoutOf(shape));
      eye = camera();
      plan = touch(map, eye, layout);
    },
    field: () => eye.outlineOf(),
    target3d(target) {
      const hint = upright.buttons.hint;
      if (Math.abs(target.x - hint.x) < 1 && Math.abs(target.y - hint.y) < 1) return layout.buttons.hint;
      const cell = flatEye(upright, map.width, map.height, tray).pick(target.x + target.width / 2, target.y + target.height / 2);
      return cell < 0 ? null : eye.around(cell);
    },
    render3d: solid ? r => drawSea(r, s, eye.camera!) : undefined,
    render(r) {
      calm = r.reducedMotion;
      if (!solid) drawFlat(r, s, plan);
      overlay(r, s, plan, layout.low ? layout.size : 17);
      const { wide, low, buttons: boxes } = layout;
      const size = low ? layout.size : wide ? 15 : 16;
      const width = wide ? boxes.again.width : layout.width - 12;
      const lines: string[] = [];
      let line = '';
      const text = note;
      for (const word of tied(text).split(' ')) {
        const more = line ? line + ' ' + word : word;
        if (line && r.measureText(more, size) > width - 12) {
          lines.push(line);
          line = word;
        } else line = more;
      }
      lines.push(line);
      const pitch = size * 1.2, height = pitch * lines.length + 14;
      const x = wide ? boxes.again.x : 6, y = wide ? boxes.again.y - height - 10 : 4;
      const paper = faceOf(r.theme, 'ready');
      r.rect(x, y, width, height, paper.face, roundOf(10));
      r.rect(x, y, width, height, paper.ring, roundOf(10, 2));
      lines.forEach((line, k) => r.text(line, x + width / 2, y + 5 + (k + 0.5) * pitch, size, ink));
      drawKeys(r, layout, buttons, {
        focus: hand.keys ? buttons[hand.focus] ?? null : null,
        pressed: hand.down ? buttons[hand.down.button] ?? null : null,
        flat: id => id === 'undo' && !history.length,
        strong: id => id === 'hint',
      });
    },
    dispose() { hand.cancel(); },
  };
}
