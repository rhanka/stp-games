import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameModule, Outcome, TutorialStep } from '../../core/contract';
import { createHands, waits } from './hands';
import { type Ball, compile, type LevelName } from './physics';
import { createRound } from './rules';
import { READY, type TableName, TABLES } from './tables';
import { COMMON, STORIES } from './texts';
import { createView2D } from './view2d';

const TEXTS = COMMON.fr;

const LEVEL: Readonly<Record<string, LevelName>> = { facile: 'calm', moyen: 'classic', difficile: 'quick' };

/** Seconds: what is said when a step is done, a ball that comes back or is lost, then the wait before the end. */
const DONE = 3.4;
const NEWS = 2;
const TOLD = 1.6;
const OVER = 0.6;

/**
 * Tutorial scenes with a ball that plays. The ball that rolls down a lane, or falls in the middle, comes back to the same place when it is
 * lost. That of `goal` stands still on the right flipper until a flipper rises: at that very place, any touch sends it to the first goal.
 */
const SCENES: Readonly<Record<string, Partial<Ball>>> = {
  left: { x: -3.7, z: 14.6, vz: 2 },
  right: { x: 2.9, z: 14.6, vz: 2 },
  goal: { x: 0.401, z: 18.594, vx: -7.35, vz: 4.45 },
  push: { x: -0.6, z: 9, vz: -6 },
};

const step = (index: number, prepared: string, target: TutorialStep['target'], action: string, options = {}): TutorialStep =>
  ({ ...TEXTS.tutorial[index], start: { prepared, options: { niveau: 'facile', ...options } }, target, action });

function create(ctx: GameContext): GameInstance {
  const { options, prepared, did } = ctx;
  const name = READY.find((ready) => TABLES[ready].id === options.table) ?? READY[0];
  const story = STORIES[name].fr;
  const table = TABLES[name];
  const world = compile(table, LEVEL[options.niveau] ?? 'classic');
  const round = createRound(world, Math.floor(ctx.random() * 2 ** 31));
  const { sim } = round;
  const view = createView2D(round);

  const hands = createHands({
    sim: { balls: sim.balls, hold: sim.hold, launch: sim.launch, nudge(dx, dz) {
      const pushed = sim.nudge(dx, dz);
      if (pushed) view.push(dx, dz);
      return pushed;
    } },
    together: options.doigts === 'ensemble',
    launched: () => did?.('launched'),
    pushed: () => did?.('pushed'),
  });

  const scene = prepared === undefined ? undefined : SCENES[prepared];
  /** The world waits for the first flipper. */
  let frozen = false;
  const setScene = () => {
    sim.balls.length = 0;
    sim.add(scene);
    round.save = Infinity; // a lost ball comes back, as often as it takes
    frozen = prepared === 'goal';
  };
  if (scene) setScene();

  const total = round.balls;
  /** A sentence that takes the place of the usual one for some seconds. */
  const news = { text: '', left: 0 };
  const praise = { text: '', left: 0 };
  let end: { outcome: Outcome; left: number } | null = null;
  const risen = [false, false];

  const stepText = () => story.steps[table.story[round.step].id];
  const statusNow = () => {
    if (news.left > 0) return news.text;
    if (!round.told && waits(sim)) return TEXTS.status.ready(total - round.balls + 1, total);
    return TEXTS.status.step(stepText().name, round.total - round.left.reduce((sum, { count }) => sum + count, 0), round.total);
  };
  const hintNow = () => {
    if (praise.left > 0) return praise.text;
    const { goal } = stepText();
    if (typeof goal === 'string') return goal;
    return goal[Math.max(0, round.left.findIndex(({ count }) => count > 0))];
  };
  const status = signal(statusNow());
  const hint = signal(hintNow());
  const score = signal<number | null>(0);
  const outcome = signal<Outcome | null>(null);

  const say = (what: typeof news, text: string, seconds: number) => {
    what.text = text;
    what.left = seconds;
  };
  function read() {
    for (const e of round.events) {
      if (e.type === 'saved') {
        if (scene) setScene();
        else say(news, TEXTS.status.saved, NEWS);
      } else if (e.type === 'lost' && round.balls > 0) say(news, TEXTS.status.lost(round.balls), NEWS);
      else if (e.type === 'goal') did?.('goal');
      else if (e.type === 'step') say(praise, story.steps[table.story[e.step].id].done ?? '', DONE);
      else if (e.type === 'told') {
        news.left = 0;
        say(praise, story.told, Infinity);
        end = { outcome: { result: 'won', message: `${TEXTS.won} ${story.told}` }, left: TOLD };
      } else if (e.type === 'over') {
        end = { outcome: { result: 'lost', message: TEXTS.ended(stepText().name) }, left: OVER };
      }
    }
  }

  return {
    status, score, hint, outcome,
    input(event) {
      if (outcome.peek()) return;
      if (event.type === 'action') hands.key(event.action, event.phase);
      else if (event.type === 'swipe') hands.swipe(event.direction);
      else {
        const { phase, x, y, finger = 0 } = event;
        if (phase === 'down') hands.down(finger, x, y);
        else if (phase === 'move') hands.move(finger, x, y);
        else hands.up(finger, x, y, phase === 'cancel');
      }
    },
    update(dt) {
      if (outcome.peek()) return;
      hands.update(dt);
      if (frozen && !sim.flippers.some(({ held }) => held)) return;
      frozen = false;
      round.update();
      view.see();
      view.update(dt);
      news.left = Math.max(0, news.left - dt);
      praise.left = Math.max(0, praise.left - dt);
      read();
      for (const n of [0, 1]) {
        const up = sim.flippers[n].a > 0;
        if (up && !risen[n]) did?.(n ? 'right' : 'left');
        risen[n] = up;
      }
      status.value = statusNow();
      hint.value = hintNow();
      score.value = round.score;
      if (!end || (end.left -= dt) > 0) return;
      if (end.outcome.result === 'won') hint.value = ''; // the end panel says it
      outcome.value = end.outcome;
    },
    render: (r) => view.render(r, hands.pull),
    dispose: () => {},
  };
}

const storyOption = {
  id: 'table', label: TEXTS.options.table, default: TABLES[READY[0]].id,
  choices: READY.map((name: TableName) => ({ value: TABLES[name].id, label: STORIES[name].fr.title })),
};

const module: GameModule = {
  meta: {
    id: 'flipper',
    title: TEXTS.title,
    summary: TEXTS.summary,
    learning: TEXTS.learning,
    rules: [...TEXTS.rules],
    players: 1,
    view: { width: 360, height: 640 },
    categories: ['adresse'],
    // Aim and reflexes, with a story as the reward.
    educational: false,
    // The ball never stops, and the hands follow it.
    energy: 'lively',
    fingers: 2,
    // Until the view in 3D of lot D: every game with a 3D view opens in 3D.
    draft: true,
    options: [
      ...(READY.length > 1 ? [storyOption] : []), // a single story is no choice
      {
        id: 'niveau', label: TEXTS.options.niveau, default: 'moyen',
        choices: (['facile', 'moyen', 'difficile'] as const).map((value) => ({ value, label: TEXTS.options[value] })),
      },
      {
        id: 'doigts', label: TEXTS.options.doigts, default: 'cotes',
        choices: (['cotes', 'ensemble'] as const).map((value) => ({ value, label: TEXTS.options[value] })),
      },
    ],
    tutorial: [
      step(0, 'launcher', { x: 276, y: 440, width: 48, height: 190 }, 'launched'),
      step(1, 'left', { x: 48, y: 420, width: 122, height: 200 }, 'left'),
      step(2, 'right', { x: 190, y: 420, width: 98, height: 200 }, 'right'),
      step(3, 'goal', { x: 48, y: 352, width: 70, height: 60 }, 'goal', { doigts: 'ensemble' }),
      step(4, 'push', { x: 60, y: 200, width: 230, height: 260 }, 'pushed'),
    ],
  },
  create,
  cover: {
    seed: 3,
    area: { x: 40, y: 40, size: 280 },
    play({ press, wait }) {
      press('primary');
      wait(2.2);
      press('primary');
      wait(0.05);
    },
  },
};

export default module;
