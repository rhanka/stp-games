// A finger that stays down while keys are pressed, then leaves, in every game: no exception, up to the end of the round. A game that throws
// closes the round of the player. Whether the finger still plays after the key is a matter for the tests of each game.
import { afterEach, expect, test, vi } from 'vitest';
import type { Action, GameModule } from '../src/core/contract';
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

/** Faults that this test has found and that are not corrected yet: the correction takes the game out of this list. */
const KNOWN: Readonly<Record<string, string>> = {
  mahjong: 'Cannot read properties of undefined', // the finger leaves a tile that the keys have taken away
};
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

/** The options by default, then each other choice alone. */
const waysOf = ({ meta: { options = [] } }: GameModule): Record<string, string>[] => [
  {},
  ...options.flatMap(({ id, choices, default: usual, when }) =>
    choices.filter(({ value }) => value !== usual).map(({ value }) => ({ [id]: value, ...(when && { [when.option]: when.value }) }))),
];

/** Plays one round at random. Returns how it ended. */
function play(module: GameModule, seed: number, options: Record<string, string>) {
  const random = createRandom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const { view } = module.meta;
  const place = () => ({ x: random() * view.width, y: random() * view.height });
  const waits = WAITS[seed % 2];
  const session = createSession(module, { seed: () => seed });
  const wait = () => {
    for (let left = pick(waits); left > 0; left -= STEP) session.tick(STEP);
  };
  const r = createRecordingRenderer(view);
  session.start(options);
  for (let i = 0; i < GESTURES && session.state.peek().phase === 'playing'; i++) {
    let at = place();
    session.input({ type: 'pointer', phase: 'down', ...at });
    for (let keys = random() < 0.3 ? 0 : 1 + Math.floor(random() * 8); keys > 0; keys--) {
      const action = pick(KEYS);
      session.input({ type: 'action', action, phase: 'down' });
      session.input({ type: 'action', action, phase: 'up' });
      wait();
    }
    if (random() < 0.2) {
      at = place();
      session.input({ type: 'pointer', phase: 'move', ...at });
    }
    wait();
    session.input({ type: 'pointer', phase: 'up', ...at });
    if (i % 10 > 0) continue;
    r.reset();
    session.render(r);
  }
  const { phase } = session.state.peek();
  session.stop();
  return phase;
}

afterEach(() => void vi.restoreAllMocks());

test.each(ids)('%s goes on when a finger leaves after a key', async (id) => {
  const module = await load(id);
  // The session tells the console about an exception, and closes the round.
  const errors: string[] = [];
  vi.spyOn(console, 'error').mockImplementation((error) => void errors.push(String(error)));
  const ways = waysOf(module);
  const ends = Array.from({ length: Math.max(ROUNDS, ways.length) }, (_, seed) => play(module, seed + 1, ways[seed % ways.length]));
  if (KNOWN[id]) {
    expect(errors.length, 'corrected: take it out of the list').toBeGreaterThan(0);
    for (const error of errors) expect(error).toContain(KNOWN[id]);
    return;
  }
  expect(errors).toEqual([]);
  expect(ends).not.toContain('failed');
  if (!NO_END_BY_CHANCE.includes(id)) expect(ends, 'no round came to its end').toContain('ended');
});
