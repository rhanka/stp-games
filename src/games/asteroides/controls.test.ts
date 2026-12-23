import { describe, expect, it } from 'vitest';
import type { Action } from '../../core/contract';
import { createRandom } from '../../core/random';
import { STEP } from '../../core/testing';
import { project } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
import { createControls, steerBar, type Way } from './controls';
import { createEye, locate2D, locate3D, sceneX, sceneZ } from './eye';
import { BUTTON, inside } from './layout';
import { createGame, DEPTH, type Point, stepGame, WIDTH } from './rules';
import { flatX, flatY } from './view';

function stage(way: Way = 'doigt', lesson?: string) {
  const game = createGame({ random: createRandom(3), level: 'facile', trip: 'proche', lesson });
  const controls = createControls({ game, way, locate: locate2D, onButton: (x, y) => inside(BUTTON, x, y) });
  const finger = (phase: 'down' | 'move' | 'up' | 'cancel', x: number, y: number) => controls.input({ type: 'pointer', phase, x: flatX(x), y: flatY(y) });
  const key = (action: Action, phase: 'down' | 'up') => controls.input({ type: 'action', action, phase });
  const run = (seconds: number) => {
    for (let i = 0; i < seconds / STEP; i++) stepGame(game, controls.helm, STEP);
  };
  return { game, controls, finger, key, run };
}

describe('one finger that shows where to go', () => {
  it('chooses the launch while it is down, and launches when it is lifted', () => {
    const { game, finger, controls } = stage();
    finger('down', 5, 9);
    finger('move', 9, 13.2);
    expect(game.phase).toBe('ready');
    expect(game.ship.angle).toBeCloseTo(Math.PI / 2, 6);
    finger('up', 9, 13.2);
    expect(game.phase).toBe('play');
    expect(game.ship.vx).toBeGreaterThan(1);
    expect(controls.helm.goal).toBeNull();
  });

  it('does not launch when the system takes the finger away', () => {
    const { game, finger } = stage();
    finger('down', 5, 9);
    finger('cancel', 5, 9);
    expect(game.phase).toBe('ready');
  });

  it('leads the tug to the finger, and a single tap is enough', () => {
    const { game, controls, finger, run } = stage('doigt', 'bord');
    finger('down', 4, 6);
    finger('up', 4, 6);
    let nearest = Infinity;
    for (let i = 0; i < 30; i++) {
      run(0.1);
      nearest = Math.min(nearest, Math.hypot(game.ship.x - 4, game.ship.y - 6));
    }
    expect(nearest).toBeLessThan(0.5);
    // Then it slides on, free.
    expect(controls.helm.goal).toBeNull();
  });

  it('follows a finger that moves', () => {
    const { controls, finger } = stage('doigt', 'bord');
    finger('down', 4, 6);
    finger('move', 2, 3);
    expect(controls.helm).toMatchObject({ goal: { x: 2, y: 3 }, held: true, hammer: 'around' });
  });
});

describe('one finger that holds and slides', () => {
  it('turns with the slide, pushes while it is down, and drifts once lifted', () => {
    const { controls, finger } = stage('barre', 'bord');
    finger('down', 5, 9);
    expect(controls.helm).toMatchObject({ turn: 0, thrust: true, hammer: 'around' });
    finger('move', 6, 9);
    const half = controls.helm.turn;
    expect(half).toBeGreaterThan(0.2);
    finger('move', 9, 9);
    expect(controls.helm.turn).toBe(1);
    finger('move', 1, 9);
    expect(controls.helm.turn).toBe(-1);
    finger('up', 1, 9);
    expect(controls.helm).toMatchObject({ turn: 0, thrust: false, hammer: 'ahead' });
  });

  it('ignores the shaking of a finger', () => {
    expect(steerBar(4)).toBe(0);
    expect(steerBar(-4)).toBe(0);
    expect(steerBar(30)).toBeCloseTo(-steerBar(-30), 9);
  });
});

describe.each<Way>(['doigt', 'barre'])('the button of the line, steering with “%s”', (way) => {
  it('throws without steering', () => {
    const { game, controls } = stage(way, 'lancer');
    const at = { x: BUTTON.x + 4, y: BUTTON.y + BUTTON.height - 4 };
    controls.input({ type: 'pointer', phase: 'down', ...at });
    expect(controls.pressed).toBe(true);
    expect(controls.touch).toBeNull();
    expect(game.events.map(({ type }) => type)).toContain('thrown');
    controls.input({ type: 'pointer', phase: 'up', ...at });
    expect(controls.pressed).toBe(false);
    expect(controls.helm).toMatchObject({ goal: null, thrust: false });
  });
});

describe('keyboard', () => {
  it('launches, turns, pushes, strikes and uses the line', () => {
    const { game, controls, key, run } = stage();
    key('primary', 'down');
    expect(game.phase).toBe('play');
    expect(controls.helm.fire).toBe(false);
    key('primary', 'up');
    key('right', 'down');
    key('up', 'down');
    expect(controls.helm).toMatchObject({ turn: 1, thrust: true, fire: false, hammer: 'hand' });
    key('primary', 'down');
    expect(controls.helm.fire).toBe(true);
    game.events.length = 0;
    run(0.3);
    expect(game.events.map(({ type }) => type)).toContain('shot');
    for (const action of ['right', 'up', 'primary'] as const) key(action, 'up');
    expect(controls.helm).toMatchObject({ turn: 0, thrust: false, fire: false });
    game.events.length = 0;
    key('secondary', 'down');
    expect(game.events).toHaveLength(1);
  });

  it('takes over from the finger, and gives the hand back', () => {
    const { controls, finger, key } = stage('doigt', 'bord');
    finger('down', 4, 6);
    finger('up', 4, 6);
    key('left', 'down');
    expect(controls.helm).toMatchObject({ goal: null, turn: -1 });
    key('left', 'up');
    finger('down', 4, 6);
    expect(controls.helm).toMatchObject({ goal: { x: 4, y: 6 }, turn: 0, hammer: 'around' });
  });
});

describe('a finger and a key together', () => {
  it.each<Way>(['doigt', 'barre'])('a key still down works on after the finger has left, steering with “%s”', (way) => {
    for (const end of ['up', 'cancel'] as const) {
      const { controls, finger, key } = stage(way, 'bord');
      key('up', 'down');
      key('right', 'down');
      finger('down', 4, 6);
      expect(controls.helm.hammer).toBe('around');
      finger(end, 4, 6);
      expect(controls.helm).toMatchObject({ goal: null, held: false, turn: 1, thrust: true, fire: false, hammer: 'hand' });
      key('right', 'up');
      key('up', 'up');
      expect(controls.helm).toMatchObject({ turn: 0, thrust: false });
    }
  });

  it('a key released under the finger is over, and the finger still down after the last key works on', () => {
    const { controls, finger, key } = stage('doigt', 'bord');
    key('up', 'down');
    finger('down', 4, 6);
    key('up', 'up');
    finger('up', 4, 6);
    expect(controls.helm).toMatchObject({ goal: { x: 4, y: 6 }, thrust: false, hammer: 'around' });
    finger('down', 4, 6);
    key('left', 'down');
    expect(controls.helm).toMatchObject({ goal: null, turn: -1 });
    key('left', 'up');
    expect(controls.helm).toMatchObject({ goal: { x: 4, y: 6 }, held: true, turn: 0, hammer: 'around' });
  });

  it('a key that was held during the launch by the finger works at once', () => {
    const { game, controls, finger, key } = stage();
    key('right', 'down');
    finger('down', 5, 9);
    finger('up', 5, 9);
    expect(game.phase).toBe('play');
    expect(controls.helm).toMatchObject({ turn: 1, thrust: false });
  });
});

it.each(['up', 'move'] as const)('a finger at rest beyond an edge does not send the tug on one more turn: %s', (phase) => {
  const { game, controls, finger, run } = stage('doigt', 'bord');
  finger('down', 11.5, 9);
  while (game.ship.x > 5) run(0.1);
  expect(controls.helm.goal!.x).toBeCloseTo(1.5, 5);
  // A finger is never quite still.
  finger(phase, 11.4, 9.1);
  expect(controls.helm.goal!.x).toBeCloseTo(1.5, 5);
  // One that goes elsewhere is followed.
  if (phase === 'move') finger('move', 8, 9);
  if (phase === 'move') expect(controls.helm.goal).toMatchObject({ x: 8, y: 9 });
});

it('finds under the finger the place that each view shows there', () => {
  const eye = createEye();
  const point: MutableVec3 = [0, 0, 0];
  for (let x = 0; x <= WIDTH; x += 1) for (let y = 0; y <= DEPTH; y += 1) {
    project(eye, sceneX(x), 0, sceneZ(y), point);
    const seen: Point[] = [locate3D(eye, point[0], point[1]), locate2D(flatX(x), flatY(y))];
    for (const place of seen) expect(Math.hypot(place.x - x, place.y - y)).toBeLessThan(0.02);
  }
});

describe.each<Way>(['doigt', 'barre'])('a finger that was down before another sector opens, steering with “%s”', (way) => {
  /** The sector is done: the tug waits in the next one. */
  const goOn = ({ game, run }: ReturnType<typeof stage>) => {
    const { index } = game;
    Object.assign(game, { phase: 'clear', phaseTime: 60 });
    run(STEP);
    expect(game).toMatchObject({ phase: 'ready', index: index + 1 });
  };
  const REST = { goal: null, held: false, turn: 0, thrust: false };

  it('neither turns the tug, nor launches it, nor leads it, until it is down again', () => {
    const played = stage(way);
    const { game, controls, finger, key, run } = played;
    key('primary', 'down');
    key('primary', 'up');
    finger('down', 5, 9);
    finger('move', 9, 9);
    expect(controls.helm.held).toBe(true);
    goOn(played);
    run(0.5);
    finger('move', 9, 13.2);
    run(0.5);
    expect(game.ship.angle).toBe(0);
    expect(controls.touch).toBeNull();
    expect(controls.helm).toMatchObject(REST);
    // The keys launch: the finger that is still there does not come back.
    key('primary', 'down');
    key('primary', 'up');
    finger('move', 2, 3);
    expect(game.phase).toBe('play');
    expect(controls.helm).toMatchObject(REST);
    finger('up', 2, 3);
    expect(controls.helm).toMatchObject(REST);
    finger('down', 9, 9);
    expect(controls.helm.held).toBe(true);
  });

  it('does not launch when it was choosing the way of the sector before', () => {
    const played = stage(way);
    const { game, finger, key } = played;
    finger('down', 5, 9);
    key('primary', 'down');
    key('primary', 'up');
    goOn(played);
    finger('move', 9, 13.2);
    expect(game.ship.angle).toBe(0);
    finger('up', 9, 13.2);
    expect(game.phase).toBe('ready');
    finger('down', 5, 9);
    finger('up', 5, 9);
    expect(game.phase).toBe('play');
  });

  it('leaves the helm to a key that is still down', () => {
    const played = stage(way);
    const { controls, finger, key } = played;
    key('primary', 'down');
    key('primary', 'up');
    key('right', 'down');
    finger('down', 5, 9);
    goOn(played);
    expect(controls.helm).toMatchObject({ ...REST, turn: 1 });
  });
});
