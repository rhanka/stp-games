import { expect, it } from 'vitest';
import { readLevel } from '../../platform';
import { replay } from '../../platform/robot';
import { LEVELS } from './levels';
import { music } from './music';
import { createToy, feelOf, stepToy } from './toy';
import { placesOf, reaches, readWay, searchAll, STRETCHES, walksBack, wayOf, written } from './testWays';
import ways from './ways.json';

const ALL = LEVELS.map((data) => ({ id: data.id, data }));
it.each(ALL)('$id has a lamp every 32 tiles at most: a fall costs less than ten seconds', ({ data }) => {
  const { start, marks } = readLevel(data);
  const lamps = [start.x, ...marks.filter(({ name }) => name === 'lamp' || name === 'exit').map(({ x }) => x)];
  for (let i = 1; i < lamps.length; i++) expect(lamps[i] - lamps[i - 1], `lamp ${i}`).toBeLessThanOrEqual(32);
});

// The third level is searched whole in whole.test.ts, which takes minutes.
it.each(ALL.filter(({ id }) => id !== 'train'))('$id can be finished from its start with an empty spring, and locks nobody', ({ data }) => {
  const { report, wins } = searchAll(readLevel(data), 0);
  expect(report).toMatchObject({ won: true, cut: false, locked: [] });
  expect(wins).toBe(true);
}, 60_000);

it.each(STRETCHES.filter(({ id }) => id === 'train'))('$id, piece $part, leads to the next lamp with an empty spring, from every place where one stands at its start', (piece) => {
  for (const place of placesOf(piece)) expect(walksBack(piece, place), `from ${place}`).toBe(true);
  // One moment after the other: the trains come every six seconds.
  expect(reaches(piece, (piece.part % 3) * 120)).toBe(true);
}, 60_000);

const WAYS: Record<string, Record<string, string>> = ways;
const NAMES = [...LEVELS, music].flatMap((data) => (['calme', 'normal', 'vif'] as const).map((pace) => ({ id: data.id, pace, data })));

/**
 * The whole ways that the robot has found. To search takes minutes, to play again nothing: they are written in ways.json, each level with the engine on which its ways were
 * found. Those of the first level were found on the engine of 0.2.97, before a mover left on the floor what it carried into it, and win on both.
 * After a change of a level: `WAYS=train ENGINE=<version> npx vitest run src/games/grand-ressort/levels.test.ts -t writes`.
 */
it.runIf(process.env.WAYS)('writes the ways of a level', async () => {
  const { writeFile } = await import('node:fs/promises');
  const found: typeof WAYS = { ...WAYS };
  for (const { id, pace, data } of NAMES) if (id === process.env.WAYS) {
    const level = readLevel(data);
    found[id] = { ...found[id], engine: process.env.ENGINE ?? 'unknown', [pace]: written(wayOf(level, pace, createToy(level, pace, 1))) };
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
  const end = replay(level, readWay(WAYS[id][pace]), { from: createToy(level, pace, 1), step: (state, input) => { stepToy(level, state, input, pace, own); springs.push(state.own[0]); if (state.events.some(({ type, name }) => type === 'won' || (type === 'mark' && name === 'lamp'))) lit.push(state.steps); } });
  expect(end.won).toBe(true);
  // A fall never costs ten seconds of play to who knows the way.
  const between = lit.map((step, i) => (step - (lit[i - 1] ?? 0)) / 60);
  if (pace === 'normal') expect(Math.max(...between)).toBeLessThan(10);
  // It did run down, and it was wound up again.
  expect(Math.min(...springs)).toBeLessThan(0.95);
  expect(springs.some((wound, i) => i > 0 && wound > springs[i - 1] + 0.05)).toBe(true);
});
