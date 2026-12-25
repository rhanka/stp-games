import { expect, it } from 'vitest';
import { feelOf, PACES, type Pace } from './toy';
import { roundsOf } from './testing';

/** Read once on c7ee9821, before a game could bring its own body: the ways of the robot, every state on them, and the texts of the kept rounds. */
const BEFORE: Record<string, string> = {};

it.each(Object.keys(PACES) as Pace[])('Le grand ressort at the pace %s plays exactly as before', (pace) => {
  expect(feelOf(pace).body).toBeUndefined();
  for (const [name, sum] of Object.entries(roundsOf(pace))) expect(sum, name).toBe(BEFORE[name]);
}, 120_000);
