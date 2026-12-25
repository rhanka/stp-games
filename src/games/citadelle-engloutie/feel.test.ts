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

it('stops before it falls: with care, a foot does not leave the floor, from a walk and from the end of a run', () => {
  const walks = field('vif');
  until(walks, { x: 0.5 }, () => false, 900);
  expect([actOf(walks.state), walks.state.hero.y, walks.state.hero.x > 19.9, walks.state.hero.x < 20.05]).toEqual(['stand', FLOOR, true, true]);
  let stops = 0;
  for (let from = 17; from < 20.3; from += 0.05) {
    const dive = field('vif');
    until(dive, { x: 1 }, ({ hero }) => hero.x > from);
    // A run that is let go too late still slides off: from the step where it is no faster than a walk, she stays.
    until(dive, { x: 0.5 }, ({ hero }) => hero.vx <= dive.weight.walk || actOf(dive.state) !== 'stand', 60);
    if (actOf(dive.state) !== 'stand') continue;
    stops++;
    until(dive, { x: 0.5 }, () => false, 240);
    expect([actOf(dive.state), dive.state.hero.y, dive.state.hero.x < 20.35], `from ${from.toFixed(2)}`).toEqual(['stand', FLOOR, true]);
  }
  expect(stops).toBeGreaterThan(20);
});
it('keeps the whole speed of a run in a jump at the edge, asked before it, on it or just after it', () => {
  for (let from = 18.8; from < 20.25; from += 0.05) {
    const dive = field('vif');
    until(dive, { x: 1 }, ({ hero }) => hero.x > from);
    until(dive, { x: 1, jump: true }, () => false, 1);
    let left = 0;
    until(dive, { x: 1 }, (state) => { if (state.events.some(({ type }) => type === 'jump')) left = state.hero.vx; return left > 0 && state.hero.vy < 0 && state.hero.y < FLOOR; }, 200);
    // Over 3.85 tiles, from where the feet leave the floor.
    expect([left > dive.weight.run * 0.9, left < dive.weight.run * 1.01], `speed, asked at ${from.toFixed(2)}`).toEqual([true, true]);
    expect(Math.abs(dive.state.hero.x - 23.95), `end, asked at ${from.toFixed(2)}`).toBeLessThan(0.2);
  }
});
/** Off a floor of 10 tiles, down 4 to another one that ends there. */
const stairs = (end: number): Dive => {
  const row = (text: string, rest: string) => text.padEnd(60, rest);
  const rows = [...Array.from({ length: 4 }, () => row('', '.')), row('.A', '.'), ...Array.from({ length: FLOOR - 2 }, (_, i) => row('#'.repeat(i < 4 ? 10 : end), '.')), row('.Z', '.'), row('', '#')];
  return createDive({ id: 'seuil', waters: { pools: [], wheels: [] }, movers: [], signs: { '.': {} }, rows }, 'vif');
};
const lateJump = (dive: Dive) => {
  expect([actOf(dive.state), dive.state.hero.y]).toEqual(['roll', FLOOR - 4]);
  until(dive, { x: 1 }, (state) => actOf(state) === 'air', 60);
  until(dive, { x: 1, jump: true }, () => false, 1);
  expect(dive.state.events.map(({ type }) => type)).toContain('jump');
  until(dive, { x: 1 }, ({ hero }) => { expect([hero.vx > dive.weight.run * 0.8, hero.vx < dive.weight.run * 1.01]).toEqual([true, true]); return false; }, 30);
};
it.each([15, 16])('goes forwards in a late jump at the end of a roll over an edge (%i)', (end) => {
  const dive = stairs(end);
  until(dive, { x: 1 }, (state) => actOf(state) === 'roll');
  lateJump(dive);
});
it('goes forwards in a late jump too when she has landed with her middle already over the edge', () => {
  let over = 0;
  // The thumb the other way for a moment in the fall: she lands a little sooner each time.
  for (let back = 0; back <= 40; back++) {
    const dive = stairs(14);
    until(dive, { x: 1 }, (state) => actOf(state) === 'air');
    until(dive, { x: -1 }, () => false, back);
    until(dive, { x: 1 }, ({ hero }) => actOf(dive.state) !== 'air' || hero.y < FLOOR - 4.2, 120);
    if (actOf(dive.state) !== 'roll' || dive.state.hero.x <= 14) continue;
    over++;
    lateJump(dive);
  }
  expect(over).toBeGreaterThan(0);
});
it('goes forwards in a late jump when the water has laid her past an edge, far from the last one that she ran over', () => {
  for (const past of [0.02, 0.1, 0.2]) {
    const dive = field('vif');
    until(dive, { x: 1 }, ({ hero }) => hero.x > 10);
    // As the sea leaves her when it goes down: standing, her middle over nothing, at the speed of a swimmer or more.
    Object.assign(dive.state.hero, { x: 20 + past, vx: 4.2, lip: 3 });
    expect(actOf(dive.state)).toBe('stand');
    until(dive, { x: 1 }, (state) => actOf(state) === 'air', 60);
    until(dive, { x: 1, jump: true }, () => false, 1);
    expect(dive.state.events.map(({ type }) => type)).toContain('jump');
    expect([dive.state.hero.vx > dive.weight.run * 0.8, dive.state.hero.vx < dive.weight.run * 1.01], `past the edge by ${past}: ${dive.state.hero.vx}`).toEqual([true, true]);
  }
});
