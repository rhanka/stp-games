// Two hands on every game, at random: a finger that stays down while keys are pressed, then leaves, and one that is still there when the turn
// has changed. No exception, up to the end of the round: a game that throws closes the round of the player. And no action of a touch that is
// over: a second round, the twin, hears the same without the rest of that touch, and stays the same.
import { afterEach, expect, test, vi } from 'vitest';
import type { Action, GameModule, InputEvent } from '../src/core/contract';
import { withParts } from '../src/core/parts';
import { createRandom } from '../src/core/random';
import { createSession } from '../src/core/session';
import { createRecordingRenderer, STEP } from '../src/core/testing';
import { ids } from './catalogue';

const ROUNDS = 12;
/** Gestures of a round that has no end before. */
const GESTURES = 400;
const KEYS: readonly Action[] = ['up', 'down', 'left', 'right', 'primary', 'primary', 'primary', 'primary', 'secondary'];
/** Seconds between two events: a quick hand, then one that waits for what the key has begun. */
const WAITS = [[0, 0, 0, 0, 0.1], [0, 0, 0, 0.05, 0.3, 1, 3]] as const;

/** Chance alone does not bring these rounds to their end. Their end was read in the code; Dix par boîte plays it in its own tests. */
const NO_END_BY_CHANCE = ['bond-par-bond', 'dames', 'dix-par-boite', 'echecs', 'jardin-des-nombres', 'mahjong', 'solitaire', 'sudoku'];

/** A game, with the parts that its rounds need. */
async function load(id: string): Promise<GameModule> {
  const { default: module } = (await import(`../src/games/${id}/index.ts`)) as { default: GameModule };
  const { parts, options = [] } = module.meta;
  if (!parts) return module;
  const values = options.find((option) => option.id === parts.option)?.choices.map(({ value }) => value) ?? [parts.first];
  const loaded = new Map<string, unknown>();
  for (const value of values) loaded.set(value, ((await import(`../src/games/${id}/parts/${value}.ts`)) as { default: unknown }).default);
  return withParts(module, (value) => loaded.get(value));
}
const modules = new Map<string, GameModule>();
for (const id of ids) modules.set(id, await load(id));

/** The options by default, then each other choice alone. */
const waysOf = ({ meta: { options = [] } }: GameModule): Record<string, string>[] => [
  {},
  ...options.flatMap(({ id, choices, default: usual, when }) =>
    choices.filter(({ value }) => value !== usual).map(({ value }) => ({ [id]: value, ...(when && { [when.option]: when.value }) }))),
];

function open(module: GameModule, seed: number, options: Record<string, string>) {
  const session = createSession(module, { seed: () => seed });
  const r = createRecordingRenderer(module.meta.view);
  session.start(options);
  const game = () => {
    const state = session.state.peek();
    return 'game' in state ? state.game : null;
  };
  return {
    hear: session.input,
    wait(seconds: number) {
      for (let left = seconds; left > 0; left -= STEP) session.tick(STEP);
    },
    get phase() { return session.state.peek().phase; },
    get turn() { return game()?.turn?.peek(); },
    /** All that is told of the round. */
    words() {
      const now = game();
      return JSON.stringify([session.state.peek().phase, now && [now.status.peek(), now.hint?.peek(), now.score.peek(), now.turn?.peek(), now.outcome.peek()]]);
    },
    /** What has been played, whatever is said of it. */
    played() {
      const now = game();
      return JSON.stringify([now?.score.peek(), now?.turn?.peek(), now?.outcome.peek()]);
    },
    drawing() {
      r.reset();
      session.render(r);
      return JSON.stringify(r.calls);
    },
    stop: session.stop,
  };
}

function chance(module: GameModule, seed: number) {
  const random = createRandom(seed);
  const { view } = module.meta;
  return {
    random,
    pick: <T>(list: readonly T[]) => list[Math.floor(random() * list.length)],
    place: () => ({ x: random() * view.width, y: random() * view.height }),
    waits: WAITS[seed % 2],
  };
}

/**
 * Plays one round at random. Returns how it ended and, in a game of one hand, the first gesture where the finger has done something after
 * the key: the finger of the twin is taken away before the key.
 */
function play(module: GameModule, seed: number, options: Record<string, string>) {
  const { random, pick, place, waits } = chance(module, seed);
  const round = open(module, seed, options);
  const twin = module.meta.hands === 'one' ? open(module, seed, options) : null;
  let acted: string | null = null;
  for (let i = 0; i < GESTURES && round.phase === 'playing' && !acted; i++) {
    let at = place();
    let alone = true;
    const finger = (event: InputEvent) => {
      round.hear(event);
      if (alone) twin?.hear(event);
    };
    const wait = () => {
      const seconds = pick(waits);
      round.wait(seconds);
      twin?.wait(seconds);
    };
    finger({ type: 'pointer', phase: 'down', ...at });
    for (let keys = random() < 0.3 ? 0 : 1 + Math.floor(random() * 8); keys > 0; keys--) {
      if (alone && twin) {
        const played = twin.played();
        twin.hear({ type: 'pointer', phase: 'cancel', ...at });
        if (twin.played() !== played) acted = `seed ${seed}, gesture ${i}: the end of the touch has played, ${played} is now ${twin.played()}`;
      }
      alone = false;
      const action = pick(KEYS);
      for (const phase of ['down', 'up'] as const) for (const one of [round, twin]) one?.hear({ type: 'action', action, phase });
      wait();
    }
    const slides = random() < 0.2;
    if (slides) {
      at = place();
      finger({ type: 'pointer', phase: 'move', ...at });
    }
    wait();
    finger({ type: 'pointer', phase: 'up', ...at });
    if (slides) finger({ type: 'swipe', direction: pick(['up', 'down', 'left', 'right']) });
    const looks = i % 10 === 0;
    const drawing = looks ? round.drawing() : '';
    if (!acted && twin && (round.words() !== twin.words() || (looks && drawing !== twin.drawing()))) acted = `seed ${seed}, gesture ${i}: ${round.words()} and not ${twin.words()}`;
  }
  const { phase } = round;
  round.stop();
  twin?.stop();
  return { phase, acted };
}

/**
 * The same with a finger only, in a game for two: the twin loses the one that was down before the turn has changed. Returns the number of
 * these late fingers, and what the first one that has done something has done.
 */
function takeTurns(module: GameModule, seed: number, options: Record<string, string>) {
  const { random, pick, place, waits } = chance(module, seed);
  const [round, twin] = [open(module, seed, options), open(module, seed, options)];
  let late = 0;
  let acted: string | null = null;
  for (let i = 0; i < GESTURES && round.phase === 'playing' && !acted; i++) {
    let at = place();
    for (const one of [round, twin]) one.hear({ type: 'pointer', phase: 'down', ...at });
    const { turn } = round;
    const seconds = pick(waits);
    for (const one of [round, twin]) one.wait(seconds);
    const isLate = round.turn !== turn;
    if (isLate) twin.hear({ type: 'pointer', phase: 'cancel', ...at });
    const heard = isLate ? [round] : [round, twin];
    // In 3D, a finger that slides may turn the view, whoever plays.
    if (options.vue === '2d' && random() < 0.5) {
      at = place();
      for (const one of heard) one.hear({ type: 'pointer', phase: 'move', ...at });
    }
    for (const one of heard) one.hear({ type: 'pointer', phase: 'up', ...at });
    if (isLate) late++;
    if (round.words() !== twin.words()) acted = `${JSON.stringify(options)}, seed ${seed}, gesture ${i}: ${round.words()} and not ${twin.words()}`;
  }
  for (const one of [round, twin]) one.stop();
  return { late, acted };
}

/** The session tells the console about an exception, and closes the round. */
function listenToErrors() {
  const errors: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((error) => void errors.push(String(error)));
  return errors;
}
afterEach(() => void vi.restoreAllMocks());

test.each(ids)('%s goes on when a finger leaves after a key', (id) => {
  const module = modules.get(id)!;
  const errors = listenToErrors();
  const ways = waysOf(module);
  const rounds = Array.from({ length: Math.max(ROUNDS, ways.length) }, (_, seed) => play(module, seed + 1, ways[seed % ways.length]));
  expect(errors).toEqual([]);
  expect(rounds.flatMap(({ acted }) => acted ?? []), 'the finger has played after the key').toEqual([]);
  const ends = rounds.map(({ phase }) => phase);
  expect(ends).not.toContain('failed');
  if (!NO_END_BY_CHANCE.includes(id)) expect(ends, 'no round came to its end').toContain('ended');
});

test.each(ids.filter((id) => modules.get(id)!.meta.players !== 1))('%s forgets a finger that was down before the turn has changed', (id) => {
  const module = modules.get(id)!;
  const errors = listenToErrors();
  const ways = waysOf(module).flatMap((way) => ('vue' in way ? [] : [{ ...way, vue: '2d' }, { ...way, vue: '3d' }]));
  const rounds = Array.from({ length: Math.max(ROUNDS, ways.length) }, (_, seed) => takeTurns(module, seed + 1, ways[seed % ways.length]));
  expect(errors).toEqual([]);
  expect(rounds.flatMap(({ acted }) => acted ?? [])).toEqual([]);
  expect(rounds.reduce((sum, { late }) => sum + late, 0), 'no finger was late').toBeGreaterThan(0);
});
