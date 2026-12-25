import { expect, it } from 'vitest';
import type { Input, State } from '../../platform';
import { BODIES, type BodyName, createDive, type Dive, diverOf, stepDive } from './dive';
import type { Room } from './rooms';

const FLOOR = 24;
/** A floor 20 tiles long, then nothing under its level: only the numbers of a movement count here. */
const field = (body: BodyName): Dive => {
  const row = (text: string, rest: string) => text.padEnd(60, rest);
  const room: Room = { id: 'seuil', waters: { pools: [], wheels: [] }, movers: [], signs: { '.': {} }, rows: [...Array.from({ length: 4 }, () => row('', '.')), row('.A', '.'), ...Array.from({ length: FLOOR - 2 }, () => row('#'.repeat(20), '.')), row('.Z', '.'), row('', '#')] };
  return createDive(room, body);
};
const until = (dive: Dive, input: Input, done: (state: State) => boolean, most = 900) => { let steps = 0; while (steps < most && !done(dive.state)) { stepDive(dive, dive.state, input); steps++; } return steps; };
const actOf = (state: State) => diverOf(state).act;

it.each(Object.keys(BODIES) as BodyName[])('the feel of the body "%s" is the one of the table', (body) => {
  const time = (steps: number) => (steps / 60).toFixed(2);
  const running = field(body);
  const start = until(running, { x: 1 }, ({ hero }) => hero.vx >= 5.19);
  const from = running.state.hero.x;
  const stop = until(running, { x: 0 }, ({ hero }) => hero.vx === 0);
  const slide = running.state.hero.x - from;
  until(running, { x: 1 }, ({ hero }) => hero.vx >= 5.19);
  const turn = until(running, { x: -1 }, ({ hero }) => hero.vx <= -5.19);
  // On the flat, far from an edge.
  const jump = (x: number) => {
    const dive = field(body);
    until(dive, { x }, ({ hero }) => hero.x > (x === 1 ? 9 : 5));
    const wait = until(dive, { x, jump: true }, (state) => actOf(state) === 'air');
    const left = dive.state.hero.x;
    let high = 0;
    const air = until(dive, { x }, (state) => { high = Math.max(high, state.hero.y - FLOOR); return actOf(state) !== 'air'; });
    const length = dive.state.hero.x - left;
    return { wait, air, length, high, land: until(dive, { x }, (state) => actOf(state) === 'stand') };
  };
  const [stands, runs] = [jump(0.4), jump(1)];
  const line = ({ wait, air, land, length, high }: ReturnType<typeof jump>) => `bend ${time(wait)} air ${time(air)} landing ${time(land)} length ${length.toFixed(2)} high ${high.toFixed(2)}`;
  console.log(`FEEL ${body}: full speed ${time(start)}, stop ${time(stop)} in ${slide.toFixed(2)}, turn at full speed ${time(turn)}; standing: ${line(stands)}; running: ${line(runs)}`);
  // The two bodies jump alike: only the time before and after is not the same.
  for (const [value, wanted] of [[stands.length, 2], [stands.high, 0.55], [runs.length, 3.85], [runs.high, 0.9]]) expect(Math.abs(value - wanted)).toBeLessThan(0.1);
  // Nothing keeps a hand waiting for more than a quarter of a second.
  expect(Math.max(stands.wait, runs.wait, stands.land, runs.land) / 60).toBeLessThan(0.25);
});
