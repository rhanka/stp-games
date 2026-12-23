import { describe, expect, it } from 'vitest';
import { createHands, type HandsInit, TAP_PULL } from './hands';
import type { Ball } from './physics';

/** The launcher and the two flippers, without any physics. */
function setup({ waiting = false, together = false } = {}) {
  const said: string[] = [];
  const up = { left: false, right: false };
  const balls = [{ x: 0, z: 10, vz: 0, live: true, rail: null }] as Ball[];
  const serve = () => balls.push({ x: 4.63, z: 20.2, vz: 0, live: true, rail: null } as Ball);
  if (waiting) serve();
  const sim: HandsInit['sim'] = {
    balls,
    hold(side, down) {
      if (side <= 0) up.left = down;
      if (side >= 0) up.right = down;
    },
    launch(pull) {
      said.push(`launch ${Math.round(pull * 100) / 100}`);
      if (balls.length > 1) balls.pop();
      return true;
    },
    nudge(dx, dz) {
      said.push(`push ${dx} ${dz}`);
      return true;
    },
  };
  const hands = createHands({ sim, together });
  const wait = (updates: number) => {
    for (let i = 0; i < updates; i++) hands.update(1 / 60);
  };
  const flippers = () => `${up.left ? 'L' : '-'}${up.right ? 'R' : '-'}`;
  return { hands, said, flippers, wait, serve };
}

describe('the flippers', () => {
  it('rise at once under a finger, and fall when it leaves', () => {
    const { hands, flippers, wait } = setup();
    hands.down(0, 100, 500);
    expect(flippers()).toBe('L-');
    wait(30);
    expect(flippers()).toBe('L-');
    hands.up(0, 100, 500);
    expect(flippers()).toBe('--');
  });

  it('follow two fingers, each with its own', () => {
    const { hands, flippers, wait } = setup();
    hands.down(0, 100, 500);
    hands.down(1, 300, 500);
    expect(flippers()).toBe('LR');
    wait(10);
    hands.up(0, 100, 500);
    expect(flippers()).toBe('-R');
    hands.down(0, 320, 300); // the two fingers on the same side
    wait(10);
    hands.up(1, 300, 500);
    expect(flippers()).toBe('-R');
    hands.up(0, 320, 300);
    expect(flippers()).toBe('--');
  });

  it('change sides under one finger that slides 12 px beyond the middle', () => {
    const { hands, flippers } = setup();
    hands.down(0, 170, 500);
    for (const [x, state] of [[185, 'L-'], [191, 'L-'], [193, '-R'], [170, '-R'], [167, 'L-']] as const) {
      hands.move(0, x, 500);
      expect(flippers(), `at ${x}`).toBe(state);
    }
  });

  it('answer to a tap that begins and ends between two updates', () => {
    const { hands, flippers, wait } = setup();
    hands.down(0, 100, 500);
    hands.up(0, 100, 500);
    wait(3);
    expect(flippers()).toBe('L-');
    wait(1);
    expect(flippers()).toBe('--');
  });

  it('leave nothing up after a cancelled gesture', () => {
    const { hands, flippers, said } = setup();
    hands.down(0, 100, 500);
    hands.down(1, 300, 500);
    hands.up(0, 100, 500, true);
    hands.up(1, 300, 500, true);
    expect([flippers(), said]).toEqual(['--', []]);
  });

  it('rise together when the player has chosen so', () => {
    const { hands, flippers, wait } = setup({ together: true });
    hands.down(0, 100, 500);
    hands.move(0, 300, 500);
    expect(flippers()).toBe('LR');
    wait(10);
    hands.up(0, 300, 500);
    expect(flippers()).toBe('--');
    hands.key('left', 'down');
    expect(flippers()).toBe('LR');
  });

  it('answer to the keys, and to two keys for the same side', () => {
    const { hands, flippers, wait } = setup();
    hands.key('left', 'down');
    hands.key('left', 'down');
    wait(10);
    hands.key('left', 'up');
    expect(flippers()).toBe('L-');
    hands.key('left', 'up');
    hands.key('primary', 'down');
    expect(flippers()).toBe('LR');
    wait(10);
    hands.key('primary', 'up');
    expect(flippers()).toBe('--');
  });
});

describe('the launcher', () => {
  it('follows the finger, 150 px for a full pull, and raises no flipper', () => {
    const { hands, said, flippers } = setup({ waiting: true });
    hands.down(0, 60, 300);
    expect([hands.pull, flippers()]).toEqual([0, '--']);
    hands.move(0, 60, 375);
    expect(hands.pull).toBe(0.5);
    hands.move(0, 60, 600);
    expect(hands.pull).toBe(1);
    hands.up(0, 60, 360);
    expect([hands.pull, said]).toEqual([null, ['launch 0.4']]);
  });

  it('takes a tap for a good pull, and a cancelled gesture for nothing', () => {
    const { hands, said } = setup({ waiting: true });
    hands.down(0, 60, 300);
    hands.up(0, 60, 350, true);
    expect([hands.pull, said]).toEqual([null, []]);
    hands.down(0, 60, 300);
    hands.up(0, 64, 309);
    expect(said).toEqual([`launch ${TAP_PULL}`]);
  });

  it('gives the other finger its flipper', () => {
    const { hands, flippers, said } = setup({ waiting: true });
    hands.down(0, 60, 300);
    hands.down(1, 300, 300);
    expect(flippers()).toBe('-R');
    hands.up(0, 60, 450);
    expect([flippers(), said]).toEqual(['-R', ['launch 1']]);
  });

  it('is pulled by the key in one second, or fired by the other one', () => {
    const { hands, said, wait, serve, flippers } = setup({ waiting: true });
    hands.key('down', 'down');
    wait(30);
    expect(hands.pull).toBeCloseTo(0.5, 9);
    hands.key('down', 'up');
    serve();
    hands.key('primary', 'down');
    hands.key('primary', 'up');
    expect([said, flippers()]).toEqual([['launch 0.5', `launch ${TAP_PULL}`], '--']);
    hands.key('down', 'down'); // the ball plays
    expect(hands.pull).toBeNull();
  });
});

it('pushes the table with a swipe or the key up, but not with the swipe of a finger that pulled', () => {
  const { hands, said, serve } = setup();
  const swipe = (direction: 'up' | 'down' | 'left' | 'right') => {
    hands.down(0, 100, 300);
    hands.up(0, 100, 300);
    hands.swipe(direction);
  };
  for (const direction of ['left', 'right', 'up', 'down'] as const) swipe(direction);
  hands.key('up', 'down');
  expect(said).toEqual(['push -1 0', 'push 1 0', 'push 0 -1', 'push 0 -1']);
  serve();
  said.length = 0;
  swipe('up');
  expect(said).toEqual([`launch ${TAP_PULL}`]);
});
