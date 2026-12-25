import { expect, it } from 'vitest';
import { readLevel } from '../../platform';
import { replay } from '../../platform/robot';
import { LEVELS } from './levels';
import { createToy, feelOf, stepToy } from './toy';
import { readWay, search, STRETCHES, wayOf, written } from './testWays';
import ways from './ways.json';

it.each(STRETCHES)('$id, piece $part, can be passed with an empty spring, and locks nobody', (one) => {
  const { far, report } = search(one, 0);
  expect(far).toBe(true);
  expect(report).toMatchObject({ cut: false, locked: [] });
}, 60_000);

const NAMES = LEVELS.flatMap((data) => (['calme', 'normal', 'vif'] as const).map((pace) => ({ id: data.id, pace, data })));

/**
 * The whole ways that the robot has found, from each lamp to the next, the toy going on with the spring and the speed that it has. To search takes minutes, to play again
 * nothing: they are written in ways.json. After a change of a level: `WAYS=train npx vitest run src/games/grand-ressort/levels.test.ts -t writes`.
 */
it.runIf(process.env.WAYS)('writes the ways of a level', async () => {
  const { writeFile } = await import('node:fs/promises');
  const found: Record<string, string> = { ...ways };
  for (const { id, pace, data } of NAMES) if (`${id}/${pace}`.startsWith(process.env.WAYS!)) {
    const level = readLevel(data);
    found[`${id}/${pace}`] = written(wayOf(level, pace, createToy(level, pace, 1)));
    await writeFile(new URL('ways.json', import.meta.url), `${JSON.stringify(found, null, 1)}\n`);
  }
}, 900_000);

it.each(NAMES)('$id is finished at the pace $pace with a spring that runs down and is wound on the way', ({ id, data, pace }) => {
  const level = readLevel(data);
  const own = feelOf(pace);
  const springs: number[] = [];
  /** When it comes to each lamp, then to the end. */
  const lit: number[] = [];
  // The true rules of the game, with nothing held.
  const end = replay(level, readWay((ways as Record<string, string>)[`${id}/${pace}`]), { from: createToy(level, pace, 1), step: (state, input) => { stepToy(level, state, input, pace, own); springs.push(state.own[0]); if (state.events.some(({ type, name }) => type === 'won' || (type === 'mark' && name === 'lamp'))) lit.push(state.steps); } });
  expect(end.won).toBe(true);
  // A fall never costs ten seconds of play to who knows the way.
  const between = lit.map((step, i) => (step - (lit[i - 1] ?? 0)) / 60);
  if (pace === 'normal') expect(Math.max(...between)).toBeLessThan(10);
  // It did run down, and it was wound up again.
  expect(Math.min(...springs)).toBeLessThan(0.95);
  expect(springs.some((wound, i) => i > 0 && wound > springs[i - 1] + 0.05)).toBe(true);
});
