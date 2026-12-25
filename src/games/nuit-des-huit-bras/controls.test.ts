import { expect, it } from 'vitest';
import type { InputEvent } from '../../core/contract';
import { createHands } from './controls';
import { stepWorld } from './rules';
import { ROWS } from './screens';
import { createWorld } from './world';

const touch = (phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number, finger: 0 | 1 = 0): InputEvent => ({ type: 'pointer', phase, x, y, finger });
/** The first screen without its arms, and the thumb on the left. The keeper stands at the foot of a ladder, or where he starts. */
function fresh(foot: boolean) {
  const [world, hands] = [createWorld(0, 'brise'), createHands()];
  const ladder = world.place.ladders.find((one, i) => !world.state.shut[i] && one.bottom - one.top > 3)!;
  if (foot) Object.assign(world.state.hero, { x: ladder.x, y: ROWS - ladder.bottom, vx: 0, vy: 0 });
  /** The game plays up to six steps in one frame, whatever its length, and the touches come between two frames. */
  const play = (frame: number) => {
    let ask = { x: 0, up: false, down: false, jump: false } as ReturnType<typeof hands.ask>;
    for (let i = 0; i < Math.min(6, Math.round(frame * 0.06)); i++) {
      world.arms.left = 9;
      ask = hands.ask(world);
      stepWorld(world, ask, () => 0.5);
    }
    return ask;
  };
  const swipe = (dx: number, dy: number, last: 'up' | 'cancel' = 'up') => {
    for (const part of [0.25, 0.5, 0.75, 1]) hands.input(touch('move', 80 + dx * part, 400 + dy * part), 360);
    hands.input(touch(last, 80 + dx, 400 + dy), 360);
  };
  return { world, hands, play, swipe };
}
const FRAMES = [80, 100, 160, 250].flatMap((frame) => [true, false].map((rested) => ({ frame, rested })));

it.each(FRAMES)('loses no quick swipe between two frames of $frame ms, a thumb that had rested: $rested', ({ frame, rested }) => {
  for (const [far, way] of [[70, 1], [-70, -1], [24, 1], [-24, -1], [12, 0], [-12, 0]]) {
    const { hands, play, swipe } = fresh(false);
    hands.input(touch('down', 80, 400), 360);
    if (rested) for (let i = 0; i < 3; i++) play(frame);
    swipe(far, 0);
    const { x, jump } = play(frame);
    expect([Math.sign(x), jump], `${far} units`).toEqual([way, false]);
    for (let i = 0; i < 6; i++) play(frame);
    expect(play(frame).x).toBe(0);
  }
});

it.each(FRAMES)('climbs a ladder by a quick swipe between two frames of $frame ms, a thumb that had rested: $rested', ({ frame, rested }) => {
  for (const [far, climbs] of [[-70, true], [-24, true], [-12, false]] as const) {
    const { world, hands, play, swipe } = fresh(true);
    hands.input(touch('down', 80, 400), 360);
    if (rested) for (let i = 0; i < 3; i++) play(frame);
    const from = world.state.hero.y;
    swipe(0, far);
    for (let i = 0; i < 7; i++) play(frame);
    const up = world.state.hero.y - from;
    if (climbs) expect(up, `${far} units`).toBeGreaterThan(0.3);
    else expect(Math.abs(up), `${far} units`).toBeLessThan(0.05);
    // And down again.
    if (!climbs) continue;
    hands.input(touch('down', 80, 400), 360);
    swipe(0, -far);
    for (let i = 0; i < 7; i++) play(frame);
    expect(world.state.hero.y - from).toBeLessThan(up - 0.2);
  }
});

it('runs the way of the thumb, not of its pad: not for one that goes out and back, stops or only rolls', () => {
  // Where the thumb is at each step, then its places between the last step and the moment when it leaves, to one side; and where the keeper runs.
  const cases = [
    { name: 'a swipe after a rest', read: [0], unread: [22, 45, 68, 90], way: 1 },
    { name: 'the same in one stretch', read: [0], unread: [90], way: 1 },
    { name: 'at once in one stretch', read: [], unread: [90], way: 1 },
    { name: 'out and a little back at once', read: [], unread: [90, 80], way: 1 },
    { name: 'a roll after a rest', read: [0], unread: [12], way: 0 },
    { name: 'far out and back after a rest', read: [0], unread: [60, 110, 60, 4], way: 0 },
    { name: 'far out and back at once', read: [], unread: [60, 110, 60, 4], way: 0 },
    { name: 'a pull to one side, then a swipe to the other', read: [-22], unread: [0, 45, 90], way: 1 },
    { name: 'a whole pull to one side, then a swipe to the other', read: [-40], unread: [-10, 20, 50], way: 1 },
    { name: 'a whole pull that comes back to rest', read: [30], unread: [20, 0], way: 0 },
    { name: 'a longer one, which its pad had followed', read: [60], unread: [30, 0], way: 0 },
    { name: 'a slow pull up to the end', read: [10, 20, 30, 40, 50], unread: [54], way: 0 },
  ];
  for (const frame of [17, 80, 100, 160, 250]) for (const side of [1, -1]) for (const moved of [true, false]) for (const { name, read, unread, way } of cases) for (const upright of [false, true]) {
    const { hands, play } = fresh(upright);
    const go = (phase: 'down' | 'move' | 'up', far: number) => hands.input(touch(phase, 110 + (upright ? 0 : side * far), 400 + (upright ? side * far : 0)), 360);
    go('down', 0);
    for (const far of read) { go('move', far); for (let time = 0; time < 160; time += frame) play(frame); }
    // A slow browser can tell the last place with the release alone.
    for (const far of moved ? unread : unread.slice(0, -1)) go('move', far);
    go('up', unread[unread.length - 1]);
    const ask = play(frame);
    const got = upright ? Number(ask.down) - Number(ask.up || ask.jump) : Math.sign(ask.x);
    expect(got * side + 0, `${name}, frames of ${frame} ms, side ${side}, upright ${upright}, last move told ${moved}`).toBe(way);
  }
});

it('does nothing after a touch that is taken away, a pause, a pull that was read, or once a thumb is there again', () => {
  for (const after of ['cancel', 'release', 'settle', 'read', 'again'] as const) {
    const { hands, play, swipe } = fresh(false);
    hands.input(touch('down', 80, 400), 360);
    play(100);
    if (after === 'read') { hands.input(touch('move', 130, 400), 360); play(100); }
    swipe(70, 0, after === 'cancel' ? 'cancel' : 'up');
    if (after === 'release' || after === 'settle') hands[after]();
    if (after === 'again') hands.input(touch('down', 80, 400), 360);
    expect(play(100).x, after).toBe(0);
  }
});

it('forgets a swipe that is not read yet when another finger is taken away', () => {
  for (const taken of [false, true]) {
    const { hands, play, swipe } = fresh(false);
    hands.input(touch('down', 80, 400), 360);
    hands.input(touch('down', 290, 400, 1), 360);
    play(100);
    swipe(70, 0);
    if (taken) hands.input(touch('cancel', 290, 400, 1), 360);
    expect(Math.sign(play(100).x), `taken away: ${taken}`).toBe(taken ? 0 : 1);
  }
});
