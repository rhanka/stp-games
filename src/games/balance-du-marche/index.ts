/**
 * La balance du marché: the number of each fruit is hidden. The player lays fruits and weights on two pans, reads which side is heavier, and
 * writes the numbers. A wrong one is laid on the scales against its fruit: nothing is lost, and the mistake shows why.
 */
import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome, Rect } from '../../core/contract';
import { SceneRenderer } from '../../gl3d/renderer';
import { box } from './box';
import { layoutOf, type Target, targetAt, UPRIGHT, VIEW, wayFrom, WIDE } from './layout';
import { check, clear, help, isDone, leans, leftOf, type Level, load, makeRound, put, save, type Side, startRound, type State, tag, take, type Thing } from './rules';
import { texts } from './texts';
import { fruitOf, render2d, renderOver, type Shown, stallOf } from './view';
import { createView3D } from './view3d';

/** Seconds: a finished stall stays in sight, and the least time before a touch goes on to the next one. */
export const THANKS = 2.4;
const HASTE = 0.5;
/** Farther than this, in logical units, the finger carries the thing. */
const SLIDE = 12;

// Two stalls of the lesson, after nothing, with the apple in the hand, on the scales, and with its tag open.
const LESSON = '7.3:1.2.5.10|0|0.0|0|0|';
const [FIRST, HELD, LEVEL, ASKED] = [`${LESSON}=w2.w1|`, `${LESSON}=w2.w1|*`, `${LESSON}f0=w2.w1|`, `${LESSON}f0=w2.w1|?`];
const upright = layoutOf(UPRIGHT, 2, 4);
const lessonTarget = (name: Target): Rect => (upright.targets.get(name) ?? upright.pad.get(name))!;

const meta: GameMeta = {
  id: 'balance-du-marche',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  hands: 'one',
  view: VIEW,
  wide: { height: WIDE },
  categories: ['calcul', 'reflexion'],
  // The numbers are found by balancing both sides: no other way tells them.
  educational: true,
  energy: 'calm',
  options: [
    { id: 'niveau', label: texts.level, choices: (['facile', 'moyen', 'difficile'] as const).map((value) => ({ value, label: texts.levels[value] })), default: 'facile' },
    { id: 'vue', label: texts.view, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
  tutorial: [
    { ...texts.tutorial[0], start: { prepared: FIRST }, target: lessonTarget('f0'), action: 'take' },
    { ...texts.tutorial[1], start: { prepared: HELD }, target: lessonTarget('left'), action: 'balance' },
    { ...texts.tutorial[2], start: { prepared: LEVEL }, target: lessonTarget('t0'), action: 'ask' },
    { ...texts.tutorial[3], start: { prepared: ASKED }, target: lessonTarget('n7'), action: 'write' },
  ],
};

const levelOf = (value: string | undefined): Level => (value === 'moyen' || value === 'difficile' ? value : 'facile');

function create(ctx: GameContext): GameInstance {
  const kept = ctx.prepared?.replace(/[*?]$/, '');
  const resumed = kept ? load(kept) : null;
  const state = resumed ?? startRound(makeRound(ctx.random, levelOf(ctx.options.niveau)));
  let shape = UPRIGHT;
  const laidOut = (now: State) => layoutOf(shape, stallOf(now).fruits.length, stallOf(now).weights.length);
  const shown: Shown = {
    state, layout: laidOut(state), selected: null, drag: null, pad: null, trial: null, leans: leans(stallOf(state), state.pans), tilt: 0, dropped: 9, side: 'left', joy: -1, star: false, focus: null, pressed: null,
  };
  if (ctx.prepared?.endsWith('*')) shown.selected = { kind: 'fruit', index: 0 };
  if (ctx.prepared?.endsWith('?')) shown.pad = 0;
  shown.tilt = shown.leans === null ? 0 : shown.leans === 'left' ? 1 : -1;
  const ask = (now: State) => (now.stalls.length === 1 || now.at === 0 ? texts.start : texts.stall(now.at + 1, now.stalls.length));
  const status = signal(ctx.prepared && !resumed ? texts.damaged : ask(state));
  const hint = signal('');
  const outcome = signal<Outcome | null>(null);
  const score = signal(state.stars);
  const saves = signal(resumed ? kept! : '');

  /** The round after the stall that is finished, while it is still in sight. */
  let after: State | null = null;
  let speed = 0;
  let finger: { x: number; y: number; slid: boolean; target: Target | null } | null = null;

  const nameOf = ({ kind, index }: Thing) => {
    const stall = stallOf(shown.state);
    return kind === 'fruit' ? texts.fruits[fruitOf(stall, index)] : texts.weight(stall.weights[index]);
  };
  const refresh = () => {
    const { state: now, trial, pad, selected } = shown;
    const stall = stallOf(now);
    if (trial) shown.leans = stall.fruits[trial.fruit] === trial.value ? null : stall.fruits[trial.fruit] > trial.value ? 'left' : 'right';
    else shown.leans = leans(stall, now.pans);
    const { left, right } = now.pans;
    const isLevel = left.length > 0 && right.length > 0 && shown.leans === null;
    const finds = isLevel && [...left, ...right].some(({ kind, index }) => kind === 'fruit' && !now.known[index]);
    hint.value = after || trial || pad !== null || selected ? '' : finds ? texts.write : left.length + right.length === 0 ? texts.choosePan : '';
  };
  const weighed = () => {
    const { left, right } = shown.state.pans;
    refresh();
    if (left.length + right.length === 0) status.value = texts.empty;
    else status.value = shown.leans === null ? texts.balanced : texts[shown.leans];
  };
  const change = (next: State) => {
    shown.state = next;
    saves.value = save(next);
  };

  const pick = (thing: Thing) => {
    const { selected, state: now } = shown;
    if (selected && selected.kind === thing.kind && selected.index === thing.index) {
      shown.selected = null;
      weighed();
      return;
    }
    if (leftOf(now, thing) === 0) {
      status.value = texts.none;
      ctx.sound?.('tap');
      return;
    }
    shown.selected = thing;
    status.value = texts.chosen(nameOf(thing));
    ctx.sound?.('card');
    refresh();
    ctx.did?.('take');
  };
  const drop = (side: Side) => {
    const { selected, state: now } = shown;
    if (!selected) {
      const next = take(now, side, now.pans[side].length - 1);
      if (!next) {
        status.value = texts.nothing;
        ctx.sound?.('tap');
        return;
      }
      change(next);
      weighed();
      ctx.sound?.('card');
      return;
    }
    const next = put(now, selected, side);
    if (!next) {
      status.value = leftOf(now, selected) === 0 ? texts.none : texts.full;
      ctx.sound?.('tap');
      return;
    }
    shown.selected = null;
    shown.side = side;
    shown.dropped = 0;
    change(next);
    weighed();
    const isLevel = shown.leans === null;
    ctx.sound?.(isLevel ? 'step' : 'move');
    if (isLevel) ctx.did?.('balance');
  };
  const write = (value: number) => {
    const fruit = shown.pad!;
    const { state: now } = shown;
    const result = check(tag(now, fruit, value)!, fruit)!;
    const name = texts.fruits[fruitOf(stallOf(now), fruit)];
    shown.pad = null;
    shown.trial = { fruit, value };
    if (result.leans) {
      status.value = (result.leans === 'left' ? texts.less : texts.more)(name, value);
      ctx.sound?.('tap');
      change(result.state);
    } else if (result.opens) {
      after = result.state;
      shown.star = after.stars > now.stars;
      shown.joy = 0;
      shown.state = { ...now, tags: now.tags.map((old, i) => (i === fruit ? value : old)), known: now.known.map(() => true) };
      status.value = texts.stallDone(shown.star);
      score.value = after.stars;
      saves.value = isDone(after) ? '' : save(after);
      ctx.sound?.('bell');
    } else {
      status.value = texts.exact(name, value);
      ctx.sound?.('step');
      change(result.state);
    }
    refresh();
    if (!result.leans) ctx.did?.('write');
    shown.focus &&= `t${fruit}`;
  };

  /** Goes on to the next stall, or ends the round. */
  const proceed = () => {
    const next = after!;
    after = shown.trial = null;
    if (isDone(next)) {
      outcome.value = { result: 'won', message: texts.won(next.stars, next.stalls.length) };
      return;
    }
    shown.joy = -1;
    shown.state = next;
    shown.layout = laidOut(next);
    shown.focus &&= 'f0';
    status.value = ask(next);
    refresh();
  };
  /** A finished stall goes on under the finger, which then does nothing else. A number on the scales leaves with any touch. */
  const settle = (): boolean => {
    if (after) {
      if (shown.joy >= HASTE) proceed();
      return true;
    }
    if (shown.trial) {
      shown.trial = null;
      refresh();
    }
    return false;
  };

  const act = (target: Target) => {
    const index = Number(target.slice(1));
    if (target === 'left' || target === 'right') drop(target);
    else if (target === 'close') {
      shown.focus &&= `t${shown.pad!}`;
      shown.pad = null;
      weighed();
    } else if (target === 'clear') {
      shown.selected = null;
      change(clear(shown.state));
      weighed();
      ctx.sound?.('card');
    } else if (target === 'hint') {
      const next = help(shown.state);
      if (!next) return;
      shown.selected = null;
      change(next);
      shown.dropped = 9;
      refresh();
      status.value = texts.shown;
      ctx.sound?.('move');
    } else if (target[0] === 'n') write(index);
    else if (target[0] === 't') {
      const { known, tags } = shown.state;
      const name = nameOf({ kind: 'fruit', index });
      shown.selected = null;
      ctx.sound?.('tap');
      if (known[index]) {
        status.value = texts.known(name, tags[index]!);
        return;
      }
      shown.pad = index;
      shown.focus &&= 'n1';
      status.value = texts.ask(name);
      refresh();
      ctx.did?.('ask');
    } else pick({ kind: target[0] === 'f' ? 'fruit' : 'weight', index });
  };

  /** Says what the arrows point at. Only the keyboard comes here: a finger sees what it touches. */
  const tellFocus = (target: Target) => {
    const index = Number(target.slice(1));
    if (target === 'left' || target === 'right') status.value = `${texts.pans[target]} ${shown.leans ? texts[shown.leans] : ''}`.trim();
    else if (target === 'clear' || target === 'hint' || target === 'close') status.value = texts.atButton(texts[target]);
    else if (target[0] === 'n') status.value = String(index);
    else if (target[0] === 't') status.value = texts.tag(texts.fruits[fruitOf(stallOf(shown.state), index)]);
    else status.value = texts.thing(nameOf({ kind: target[0] === 'f' ? 'fruit' : 'weight', index }));
  };

  const rects = () => (shown.pad === null ? shown.layout.targets : shown.layout.pad);
  const input = (event: InputEvent) => {
    if (outcome.value || event.type === 'swipe') return;
    if (event.type === 'action') {
      if (event.phase === 'up') return;
      finger = shown.drag = shown.pressed = null;
      if (settle()) return;
      if (event.action === 'primary') {
        shown.focus ??= 'f0';
        const holds = shown.selected;
        act(shown.focus);
        // What is taken goes to a pan, then the arrows are back at the stall.
        if (shown.selected && shown.selected !== holds) shown.focus = shown.side;
      } else if (event.action === 'secondary') {
        if (shown.pad !== null) act('close');
        else if (shown.selected) pick(shown.selected);
        else {
          const { left, right } = shown.state.pans;
          drop(shown.state.pans[shown.side].length > 0 || left.length + right.length === 0 ? shown.side : shown.side === 'left' ? 'right' : 'left');
        }
      } else {
        shown.focus = shown.focus ? wayFrom(rects(), shown.focus, event.action) : shown.pad === null ? 'f0' : 'n1';
        tellFocus(shown.focus);
      }
      return;
    }
    const { x, y } = event;
    const hit = () => targetAt(shown.layout, shown.pad !== null, x, y);
    if (event.phase === 'down') {
      shown.focus = null;
      finger = settle() ? null : { x, y, slid: false, target: hit() };
      shown.pressed = finger?.target ?? null;
    } else if (event.phase === 'cancel') {
      if (shown.drag) shown.selected = null;
      finger = shown.drag = shown.pressed = null;
    } else if (finger) {
      if (!finger.slid && Math.hypot(x - finger.x, y - finger.y) >= SLIDE) {
        finger.slid = true;
        const name = finger.target;
        if (shown.pad === null && (name?.[0] === 'f' || name?.[0] === 'w')) {
          const thing: Thing = { kind: name[0] === 'f' ? 'fruit' : 'weight', index: Number(name.slice(1)) };
          if (leftOf(shown.state, thing) > 0) {
            shown.selected = thing;
            shown.drag = { x, y };
          }
        }
      }
      if (shown.drag) [shown.drag.x, shown.drag.y] = [x, y];
      const target = finger.slid ? hit() : finger.target;
      shown.pressed = shown.drag && target !== 'left' && target !== 'right' ? null : target;
      if (event.phase === 'up') {
        const carried = shown.drag !== null;
        finger = shown.drag = shown.pressed = null;
        if (carried && target !== 'left' && target !== 'right') {
          shown.selected = null;
          weighed();
        } else if (target) act(target);
      }
    }
  };

  const update = (dt: number) => {
    if (outcome.value) return;
    shown.dropped += dt;
    // A beam that swings a little before it rests.
    const goal = shown.leans === null ? 0 : shown.leans === 'left' ? 1 : -1;
    speed += ((goal - shown.tilt) * 90 - speed * 11) * dt;
    shown.tilt += speed * dt;
    if (!after) return;
    shown.joy += dt;
    if (shown.joy >= THANKS) proceed();
  };

  refresh();
  const view3d = ctx.options.vue === '3d' ? createView3D(shown) : null;
  return {
    status, hint, score, outcome, saves, input, update,
    fit(next) {
      shape = next;
      shown.layout = laidOut(shown.state);
    },
    field: () => shown.layout.field,
    target3d(target) {
      for (const now of [upright.targets, upright.pad]) {
        for (const [name, rect] of now) if (rect.x === target.x && rect.y === target.y) return shown.layout.targets.get(name) ?? shown.layout.pad.get(name) ?? null;
      }
      return null;
    },
    render: view3d ? (r) => renderOver(r, shown) : (r) => render2d(r, shown),
    render3d: view3d ? (r3) => view3d.draw(r3) : undefined,
    dispose: () => {
      finger = shown.drag = null;
    },
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  cover: { prepared: LEVEL, box },
};
export default module;
