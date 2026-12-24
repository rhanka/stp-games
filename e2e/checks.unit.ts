import { expect, test } from 'vitest';
import { parseChecks } from './checks';

const parse = (value: unknown) => parseChecks(JSON.stringify(value), 'checks.json');

test('a game says how long its round is and what is known of its defects', () => {
  const checks = { round: { seconds: 35, from: 'estimate: the rules' }, kept: { seconds: 60, from: 'estimate: six openings' }, known: { shrink: 'the board keeps 40 % at the end' } };
  expect(parse(checks)).toEqual(checks);
  expect(parse({})).toEqual({});
});

test.each([
  [[], 'not an object'],
  [{ rounds: 35 }, 'unknown entry rounds'],
  [{ round: 35 }, 'needs seconds and from'],
  [{ round: { seconds: 35 } }, 'needs seconds and from'],
  [{ round: { seconds: '35', from: 'estimate: the rules' } }, 'leave it out'],
  [{ round: { seconds: 20, from: 'estimate: the rules' } }, 'leave it out'],
  [{ round: { seconds: 35, from: '' } }, 'where the seconds'],
  [{ kept: 60 }, 'kept needs seconds and from'],
  [{ kept: { seconds: 0, from: 'estimate: six openings' } }, 'a whole number'],
  [{ kept: { seconds: 60, from: '' } }, 'where the seconds of kept'],
  [{ known: { shrinks: 'the board keeps 40 % at the end' } }, 'unknown check shrinks'],
  [{ known: { toString: 'the board keeps 40 % at the end' } }, 'unknown check toString'],
  [{ known: { shrink: 'yes' } }, 'say what the known defect shrink is'],
])('refuses %j', (value, message) => {
  expect(() => parse(value)).toThrow(`checks.json: `);
  expect(() => parse(value)).toThrow(message);
});
