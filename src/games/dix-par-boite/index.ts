/**
 * Dix par boîte: customers ask for marbles. A box always holds ten, the tray at most 19 loose ones, so tens are made and opened by
 * hand. A wrong number stays on the counter to be corrected: nothing is lost, and every day comes to its end.
 */
import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome, SoundEffect } from '../../core/contract';
import { shuffled } from '../../core/random';
import { createTouch } from '../../core/touch';
import { SceneRenderer } from '../../gl3d/renderer';
import { CUSTOMERS } from './art';
import { AREAS, BUTTONS, type Target, targetAt, VIEW, WAYS } from './layout';
import {
  BOX, COUNTED, give, isDone, type Level, LEVELS, makeDay, nextOrders, open, orderOf, pack, put, receive, startDay, type State, takeBack, total, TRAY, undoExchange,
} from './rules';
import { createScene, FLIGHT, flights, PACKING, settleScene, updateScene } from './scene';
import { texts } from './texts';
import { render2d, renderOver, type Shown } from './view';
import { createView3D } from './view3d';

/** Seconds: the thanks of a customer, the look at a delivery, the way of a customer to the stall. */
export const THANKS = 1.7;
const GHOST = 1.1;
export const DELIVERY = 1.3;
const ARRIVAL = 0.5;
/** Seconds without a touch after which a player is thought to be stuck. */
export const STUCK = 10;

const meta: GameMeta = {
  id: 'dix-par-boite',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: [...texts.rules],
  players: 1,
  hands: 'one',
  view: VIEW,
  categories: ['calcul'],
  // Tens and ones are the only way to serve: boxes must be made and opened for the marbles to match.
  educational: true,
  // Customers wait at the stall for as long as it takes.
  energy: 'calm',
  options: [
    {
      id: 'niveau',
      label: texts.optionLevel,
      choices: (['20', '50', '100'] as const).map((value) => ({ value, label: texts.levels[value] })),
      default: '20',
    },
    { id: 'vue', label: texts.optionView, choices: [{ value: '2d', label: '2D' }, { value: '3d', label: '3D' }], default: '3d' },
  ],
  tutorial: [
    { ...texts.tutorial[0], start: { prepared: '35,12,0,0' }, target: AREAS.pile, action: 'box' },
    { ...texts.tutorial[1], start: { prepared: '35,12,1,1' }, target: BUTTONS.one, action: 'count' },
    { ...texts.tutorial[2], start: { prepared: '35,12,1,2' }, target: BUTTONS.give, action: 'give' },
    { ...texts.tutorial[3], start: { prepared: '23,5,0,0' }, target: BUTTONS.open, action: 'open' },
  ],
};

const parseLevel = (value: string | undefined): Level => (value === '50' || value === '100' ? value : '20');

/** A position of the tutorial: "marbles in the stall,order,boxes on the counter,loose marbles on the counter". */
function prepare(text: string): State {
  const [start, n, boxes, loose] = text.split(',').map(Number);
  let state = startDay({ start, events: [{ kind: 'order', n }, { kind: 'delivery', n: 9 }, { kind: 'order', n: 7 }] }, 2);
  for (let i = 0; i < boxes; i++) state = put(state, BOX)!;
  for (let i = 0; i < loose; i++) state = put(state, 1)!;
  return state;
}

function create(ctx: GameContext): GameInstance {
  const level = parseLevel(ctx.options.niveau);
  const day = makeDay(ctx.random, level);
  const customers = shuffled(ctx.random, CUSTOMERS.map((_, i) => i));
  const first = ctx.prepared ? prepare(ctx.prepared) : startDay(day, LEVELS[level].form, LEVELS[level].hardest);
  const shown: Shown = {
    star: false, state: first, scene: createScene(), order: orderOf(first), form: first.form, said: '', next: '', mistake: null, ghost: false, undoable: false, customer: customers[0], arrival: 1, joy: -1, doubt: -1,
    called: false, focus: null, pressed: null, time: 0,
  };
  const status = signal('');
  const outcome = signal<Outcome | null>(null);
  const hint = signal('');
  const score = signal(0);

  let phase: 'order' | 'thanks' | 'delivery' | 'waiting' = 'order';
  let timer = 0;
  /** Seconds since the last touch, and whether the player looks for marbles that are not there: only then is the box that can be opened named. */
  let idle = 0;
  let stuck = false;
  let toTake: State['counter'] | null = null;
  /** What was done for this customer, for "Annuler": a box, a marble or five of them put on the counter, a box packed or opened. */
  const history: ('box' | 'loose' | 'five' | 'pack' | 'open')[] = [];

  /** The order of now, as the status says it. */
  let asked = '';
  /** Writes the order again, in the bubble and in the status to come, and the orders after it. */
  const tell = () => {
    if (shown.order !== null) asked = texts.order(shown.order, shown.form);
    shown.said = shown.order === null ? '' : texts.orderSaid(shown.order, shown.form);
    shown.next = texts.next(nextOrders(shown.state));
  };

  /** The help of the moment, and whether something can be taken back. */
  const refresh = () => {
    shown.undoable = history.length > 0;
    const { state } = shown;
    const { order } = shown;
    const { stock, counter } = state;
    const asks = phase === 'order' && order !== null;
    // Fewer ones than asked for, on the tray and the counter together, and a box that can be opened.
    const short = asks && order % BOX > stock.loose + counter.loose && stock.boxes > 0 && stock.loose < BOX;
    const given = total(counter);
    hint.value = asks && state.misses >= COUNTED && given > 0 ? texts.counted(given, short) : short && (stuck || state.misses > 0) ? texts.hintOpen : '';
  };

  /** Goes on with the day: a customer, a delivery, or the end. */
  const proceed = () => {
    const { state } = shown;
    shown.ghost = false;
    toTake = null;
    if (isDone(state)) {
      outcome.value = { result: 'won', message: texts.won(state.stars, state.served, state.stock) };
      return;
    }
    const order = orderOf(state);
    if (order !== null) {
      phase = 'order';
      idle = 0;
      stuck = shown.star = false;
      if (shown.order === null) shown.arrival = 0;
      shown.order = order;
      shown.form = state.form;
      tell();
      shown.customer = customers[state.served % customers.length];
      shown.joy = shown.doubt = -1;
      history.length = 0;
      status.value = asked;
    } else {
      shown.order = null;
      shown.arrival = 0;
      const after = receive(state);
      if (after) {
        flights.receive(shown.scene, state.stock, after.stock);
        status.value = texts.delivery(state.events[state.at].n);
        shown.state = after;
        shown.called = false;
        phase = 'delivery';
        timer = DELIVERY;
      } else {
        phase = 'waiting';
        shown.called = true;
        status.value = texts.waiting;
      }
    }
    refresh();
  };

  const changed = (state: State) => {
    shown.state = state;
    shown.mistake = null;
  };

  /** The sound of what is on its way: heard when it arrives, or when the next touch puts it there. */
  let landing: { effect: SoundEffect; left: number } | null = null;
  const land = () => {
    if (landing) ctx.sound?.(landing.effect);
    landing = null;
  };

  /** The touch changes nothing. It is heard when a message says why. */
  const refuse = (why: string) => {
    status.value = why;
    if (why !== asked) ctx.sound?.('tap');
  };

  const act = (target: Target) => {
    const { state, scene } = shown;
    const { stock, counter } = state;
    const waits = phase === 'waiting';
    if (target === 'pile' || target === 'one' || target === 'five') {
      const count = target === 'pile' ? BOX : target === 'five' ? 5 : 1;
      const after = put(state, count);
      if (!after) {
        refuse(waits ? texts.waiting : count === BOX ? texts.noBox : stock.loose < count ? texts.fewMarbles : texts.counterFull);
        stuck ||= stock.loose < count && count < BOX;
        refresh();
        return;
      }
      flights.put(scene, state, count);
      changed(after);
      history.push(count === BOX ? 'box' : count === 5 ? 'five' : 'loose');
      status.value = asked;
      landing = { effect: 'move', left: FLIGHT }; // five marbles are one sound, when the first one is there
      if (count === BOX) ctx.did?.('box');
      else if (total(after.counter) === shown.order) ctx.did?.('count');
    } else if (target === 'boxes' || target === 'loose') {
      const what = target === 'boxes' ? 'box' : 'loose';
      const after = takeBack(state, what);
      if (!after) {
        refuse(waits ? texts.waiting : what === 'loose' && counter.loose > 0 && stock.loose >= TRAY ? texts.trayFull : asked);
        return;
      }
      flights.takeBack(scene, state, what);
      changed(after);
      const last = history.findLastIndex((done) => done === what || (done === 'five' && what === 'loose'));
      // One marble of the five: four are left to take back, one by one.
      if (last >= 0) history.splice(last, 1, ...(history[last] === 'five' ? Array.from({ length: 4 }, () => 'loose' as const) : []));
      status.value = texts.takenBack;
      ctx.sound?.('card');
    } else if (target === 'pack') {
      const after = pack(state);
      if (!after) {
        refuse(texts.cannotPack);
        return;
      }
      flights.pack(scene, stock);
      changed(after);
      status.value = texts.packed;
      landing = { effect: 'pickup', left: PACKING };
      if (waits) {
        phase = 'thanks';
        timer = 0.8;
        shown.called = false;
      } else history.push('pack');
    } else if (target === 'open') {
      const after = open(state);
      if (!after) {
        refuse(waits ? texts.waiting : stock.boxes === 0 ? texts.noBox : texts.cannotOpen);
        return;
      }
      flights.open(scene, stock);
      changed(after);
      status.value = texts.opened;
      ctx.sound?.('card');
      history.push('open');
      ctx.did?.('open');
    } else if (target === 'undo') undo();
    else if (waits || total(counter) === 0) refuse(waits ? texts.waiting : asked);
    else answer();
    refresh();
  };

  /** Takes the last thing back. */
  const undo = () => {
    const last = history.at(-1);
    if (last === 'box' || last === 'loose') act(last === 'box' ? 'boxes' : 'loose');
    else if (last) {
      const { state, scene } = shown;
      const steps = [state];
      for (let i = 0; i < (last === 'five' ? 5 : 1); i++) {
        const after = last === 'five' ? takeBack(steps[i], 'loose') : undoExchange(steps[i], last);
        // Marbles touched on the counter came back to the tray in the meantime.
        if (!after) {
          refuse(texts.trayFull);
          return;
        }
        steps.push(after);
      }
      if (last === 'pack') flights.open(scene, state.stock);
      else if (last === 'open') flights.pack(scene, state.stock);
      else for (const step of steps.slice(0, -1)) flights.takeBack(scene, step, 'loose');
      changed(steps.at(-1)!);
      history.pop();
      status.value = texts.takenBack;
      ctx.sound?.('card'); // one sound, also for five marbles
    } else refuse(phase === 'waiting' ? texts.waiting : asked);
  };

  const answer = () => {
    const { state } = shown;
    const { counter } = state;
    const order = orderOf(state)!;
    const { state: after, result } = give(state);
    shown.state = after;
    if (result === 'exact') {
      history.length = 0;
      score.value = after.stars;
      shown.star = after.stars > state.stars;
      shown.mistake = null;
      shown.joy = 0;
      shown.doubt = -1;
      phase = 'thanks';
      ctx.sound?.('step');
      const other = counter.loose >= BOX;
      status.value = other ? texts.otherWay(counter, order) : texts.exact(counter, order);
      timer = other ? THANKS + GHOST : THANKS;
      // Ten loose marbles are framed for a moment, still on the counter: they would make a box.
      if (other) {
        shown.ghost = true;
        toTake = counter;
        shown.state = { ...after, counter };
      } else flights.give(shown.scene, counter);
      ctx.did?.('give');
      return;
    }
    ctx.sound?.('tap'); // neutral, and no more than a touch that changes nothing
    shown.mistake = result;
    shown.form = after.form;
    tell();
    shown.doubt = 0;
    const given = total(counter);
    // With more than nine loose marbles, tens and ones cannot be read on the counter: the number says it better.
    const plain = counter.loose < BOX;
    status.value = plain && result === 'reversed' ? texts.reversed(given, order)
      : plain && result === 'tens' ? texts.tens
      : plain && result === 'ones' ? texts.ones
      : texts.other(given, order);
    refresh();
  };

  /** Takes the marbles off the counter after the frame around ten of them. */
  const takeAway = () => {
    if (!toTake) return;
    flights.give(shown.scene, toTake);
    shown.state = { ...shown.state, counter: { boxes: 0, loose: 0 } };
    shown.ghost = false;
    toTake = null;
  };

  /** Ends what moves. True when the day has gone on under the finger, which then only ends the wait. */
  const settle = (): boolean => {
    if (phase !== 'thanks' && phase !== 'delivery') {
      settleScene(shown.scene);
      land();
      shown.arrival = 1;
      return false;
    }
    if (phase === 'thanks' && shown.joy >= 0 && shown.joy < 0.6) return true;
    const thanks = phase === 'thanks';
    takeAway();
    proceed();
    settleScene(shown.scene);
    land();
    return thanks;
  };

  const touch = createTouch<Target>(targetAt);

  const moveFocus = (action: 'up' | 'down' | 'left' | 'right') => {
    shown.focus = shown.focus ? WAYS[shown.focus][action] : 'pile';
  };

  /** Says what the arrows point at. Only the keyboard comes here: a finger sees what it touches. */
  const tellFocus = () => {
    const { focus } = shown;
    if (!focus) return;
    status.value = focus === 'pile' || focus === 'boxes' || focus === 'loose' ? texts.at[focus] : texts.atButton(texts[focus]);
  };

  const input = (event: InputEvent) => {
    if (outcome.value || event.type === 'swipe') return;
    idle = 0;
    if (event.type === 'action') {
      if (event.phase === 'up') return;
      if (settle() || outcome.value) return;
      if (event.action === 'primary') act((shown.focus ??= 'pile'));
      else if (event.action === 'secondary') act('undo');
      else {
        moveFocus(event.action);
        tellFocus();
      }
      return;
    }
    if (event.phase === 'down') {
      shown.focus = null;
      if (!settle() && !outcome.value) touch.down(event.x, event.y);
    } else if (event.phase === 'move') touch.move(event.x, event.y);
    else if (event.phase === 'cancel') touch.cancel();
    else {
      const target = touch.up(event.x, event.y);
      if (target) act(target);
    }
    shown.pressed = touch.target;
  };

  const update = (dt: number) => {
    if (outcome.value) return;
    shown.time += dt;
    updateScene(shown.scene, dt);
    if (landing && (landing.left -= dt) <= 0) land();
    if (shown.order !== null && shown.arrival < 1) shown.arrival = Math.min(1, shown.arrival + dt / ARRIVAL);
    if (shown.joy >= 0) shown.joy += dt;
    if (shown.doubt >= 0) shown.doubt += dt;
    if (phase === 'order' && !stuck && (idle += dt) >= STUCK) {
      stuck = true;
      refresh();
    }
    if (phase !== 'thanks' && phase !== 'delivery') return;
    timer -= dt;
    if (toTake && timer < THANKS - 0.4) takeAway();
    if (timer <= 0) proceed();
  };

  tell();
  status.value = asked;
  refresh();
  const view3d = ctx.options.vue === '3d' ? createView3D(shown) : null;
  return {
    status,
    score,
    outcome,
    hint,
    input,
    update,
    render: view3d ? (r) => renderOver(r, shown) : (r) => render2d(r, shown),
    render3d: view3d ? (r3) => view3d.draw(r3) : undefined,
    dispose: () => touch.cancel(),
  };
}

const module: GameModule = {
  meta,
  create,
  scene: SceneRenderer,
  cover: {
    options: { niveau: '50' },
    seed: 2,
    area: { x: 0, y: 106, size: 330 },
    play({ tap, wait }) {
      tap(80, 300);
      wait(0.5);
      for (let i = 0; i < 3; i++) tap(200, 404);
      wait(0.5);
    },
  },
};
export default module;
