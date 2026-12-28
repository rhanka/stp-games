import { describe, expect, it, vi } from 'vitest';
import type { Action, Rect } from '../../core/contract';
import { createSession } from '../../core/session';
import { advance, createTestContext } from '../../core/testing';
import gameModule from './index';
import { type ControlId, makeLayout } from './layout';
import {
  type Checkpoint,
  type Contact,
  createCarState,
  decodeProgress,
  decodeSave,
  DT,
  encodeProgress,
  encodeSave,
  HALF_STEER,
  isParked,
  MAX_STEER,
  PARK_HOLD,
  pickRoundStages,
  PULSE_SPEED,
  PULSE_TICKS,
  restoreCheckpoint,
  checkpointOf,
  STAGES,
  stepCar,
  tapDrive,
  tapSteer,
  testVehicleCollision,
  VEHICLES,
  wrapAngle,
} from './rules';
import { en, fr, texts } from './texts';

describe('Ackermann kinematics & SAT collisions', () => {
  it('never changes heading when stationary, even with full front-wheel lock', () => {
    const stage = STAGES[0];
    const car = createCarState(stage.start);
    tapSteer(car, 1);
    tapSteer(car, 1);
    for (let i = 0; i < 30; i++) stepCar(car, stage, DT);
    expect(car.delta).toBeCloseTo(MAX_STEER, 2);
    expect(car.x).toBe(stage.start.x);
    expect(car.z).toBe(stage.start.z);
    expect(car.theta).toBe(stage.start.theta);
  });

  it('moves exact 0.600 m on one forward pulse with straight wheels', () => {
    const stage = STAGES[0];
    const car = createCarState({ x: -4, z: 0, theta: 0 });
    tapDrive(car, 1);
    for (let i = 0; i < 20; i++) stepCar(car, stage, DT);
    expect(car.v).toBe(0);
    expect(car.x - -4).toBeCloseTo(0.6, 3);
    expect(car.z).toBeCloseTo(0, 4);
    expect(car.theta).toBeCloseTo(0, 4);
    expect(PULSE_TICKS).toBe(12);
  });

  it.each([1, -1] as const)('moves 1.20 m for two taps in direction %s at any rhythm', (direction) => {
    for (const gap of [36, 6, 0, 1, 12, 16, 17]) {
      const stage = { ...STAGES[0], obstacles: [] };
      const car = createCarState({ x: -4, z: 0, theta: 0 });
      const step = () => {
        stepCar(car, stage, DT);
        expect(Math.abs(car.v)).toBeLessThanOrEqual(PULSE_SPEED);
      };
      tapDrive(car, direction);
      for (let tick = 0; tick < gap; tick++) step();
      tapDrive(car, direction);
      for (let tick = 0; tick < 40; tick++) step();
      expect(car.v).toBe(0);
      expect((car.x + 4) * direction, `gap of ${gap} ticks`).toBeCloseTo(1.2, 3);
    }
  });

  it('steers on the next tick with two extensions remaining', () => {
    const stage = { ...STAGES[0], obstacles: [] };
    const car = createCarState({ x: -5.2, z: 0.5, theta: 0 });
    for (let i = 0; i < 10; i++) tapDrive(car, 1);
    for (let i = 0; i < 12; i++) stepCar(car, stage, DT);
    expect(car.x).toBeCloseTo(-4.725, 6);
    expect(car.pulseDistance).toBeCloseTo(1.325, 6);
    tapSteer(car, 1);
    stepCar(car, stage, DT);
    expect(car.delta).toBeCloseTo(3 * DT, 6);
    expect(car.theta).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) stepCar(car, stage, DT);
    expect(car.wheelSpin * 0.34).toBeCloseTo(1.8, 6);
  });

  it('detects bollard and parked-car collisions with SAT', () => {
    const stage = STAGES[1];
    const spec = VEHICLES[stage.vehicle];
    const out: Contact = { hit: false, kind: 'wall', nx: 0, nz: 0, cx: 0, cz: 0, depth: 0, normalSpeed: 0 };
    expect(testVehicleCollision(stage.start.x, stage.start.z, stage.start.theta, 0, spec, stage.obstacles, out)).toBe(false);
    // Directly on top of bollard (-0.9, 2.85)
    expect(testVehicleCollision(-2.0, 2.85, 0, 1, spec, stage.obstacles, out)).toBe(true);
    expect(out.kind).toBe('bollard');
    // Directly on top of parked car (4.55, 0.96)
    expect(testVehicleCollision(3.2, 0.96, 0, 1, spec, stage.obstacles, out)).toBe(true);
    expect(out.kind).toBe('car');
  });

  it('counts gear reversal only after moving at least 0.25 m', () => {
    const stage = STAGES[0];
    const car = createCarState({ x: -4, z: 0, theta: 0 });
    tapDrive(car, 1);
    for (let i = 0; i < 20; i++) stepCar(car, stage, DT);
    expect(car.manoeuvres).toBe(0);
    tapDrive(car, -1);
    for (let i = 0; i < 20; i++) stepCar(car, stage, DT);
    expect(car.manoeuvres).toBe(1);
  });

  it('round-trips saves and progress cleanly and rejects tampered or prototype keys', () => {
    const encoded = encodeSave({
      level: 'facile',
      roundStages: pickRoundStages('facile', 1),
      stagePos: 1,
      x: -1.234,
      z: 0.955,
      theta: 0.123,
      v: 0,
      delta: HALF_STEER,
      targetDelta: HALF_STEER,
      manoeuvres: 2,
      scrapes: 1,
      hints: 1,
      helped: true,
      gearDir: -1,
      gearDist: 0.6,
      totalMoves: 3,
      totalScrapes: 1,
      totalStars: 2,
      undo: [{ x: 3.1, z: -1.45, theta: 0, manoeuvres: 0, scrapes: 0 }],
    });
    const decoded = decodeSave(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded!.undo).toHaveLength(1);
    expect(decoded!.level).toBe('facile');

    expect(decodeSave('p1|__proto__|0,1,2|0|0|0|0|0|0|0|0|0|0|0|0|0|0|0|0|-')).toBeNull();
    expect(decodeSave('p1|constructor|0,1,2|0|0|0|0|0|0|0|0|0|0|0|0|0|0|0|0|-')).toBeNull();
    expect(decodeSave('p1|facile|0,0,1|0|0|0|0|0|0|0|0|0|0|0|0|0|0|0|0|-')).toBeNull();
    expect(decodeSave('p1|facile|0,1,2|0|99|0|0|0|0|0|0|0|0|0|0|0|0|0|0|-')).toBeNull();

    const p = encodeProgress({ stars: [3, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
    expect(decodeProgress(p).stars.slice(0, 4)).toEqual([3, 2, 1, 0]);
    expect(decodeProgress('bad').stars.every((s) => s === 0)).toBe(true);
  });

  it('restores gear-leg checkpoint cleanly', () => {
    const car = createCarState({ x: 1, z: 2, theta: 0.4 });
    const cp = checkpointOf(car);
    car.x = 3;
    car.z = -1;
    car.theta = -1;
    car.manoeuvres = 4;
    restoreCheckpoint(car, cp);
    expect(car.x).toBe(1);
    expect(car.z).toBe(2);
    expect(car.manoeuvres).toBe(0);
    expect(car.v).toBe(0);
  });
});

interface Node {
  x: number;
  z: number;
  theta: number;
  gear: -1 | 1;
  g: number;
  f: number;
}

/** Hybrid-A* kinematic prover using exact 0.60 m pulses and 5 steering stops. */
function solveStage(stageIndex: number): boolean {
  const stage = STAGES[stageIndex];
  const spec = VEHICLES[stage.vehicle];
  const contact: Contact = { hit: false, kind: 'wall', nx: 0, nz: 0, cx: 0, cz: 0, depth: 0, normalSpeed: 0 };
  const steers = [-MAX_STEER, -HALF_STEER, 0, HALF_STEER, MAX_STEER];
  const gears: readonly (-1 | 1)[] = [1, -1];
  const stepLen = 0.6;
  const sub = 6;
  const ds = stepLen / sub;

  const h = (x: number, z: number, th: number) => {
    const cx = x + spec.centerOffset * Math.cos(th);
    const cz = z + spec.centerOffset * Math.sin(th);
    const d = Math.hypot(cx - stage.berth.cx, cz - stage.berth.cz);
    const raw = Math.abs(wrapAngle(th - stage.berth.theta));
    const ang = stage.berth.orientation === 'exact' ? raw : Math.min(raw, Math.abs(wrapAngle(raw + Math.PI)));
    return d + ang * 1.4;
  };

  const open: Node[] = [{ x: stage.start.x, z: stage.start.z, theta: stage.start.theta, gear: 1, g: 0, f: h(stage.start.x, stage.start.z, stage.start.theta) }];
  const best = new Map<string, number>();
  const keyOf = (n: Node) => `${Math.round(n.x / 0.45)},${Math.round(n.z / 0.45)},${Math.round(wrapAngle(n.theta) / (Math.PI / 18))},${n.gear}`;

  let expanded = 0;
  const probe = createCarState(stage.start);

  while (open.length > 0 && expanded < 14000) {
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bestIdx].f) bestIdx = i;
    const cur = open.splice(bestIdx, 1)[0];
    expanded++;

    probe.x = cur.x;
    probe.z = cur.z;
    probe.theta = cur.theta;
    probe.v = 0;
    if (isParked(probe, stage)) return true;

    for (const gear of gears) {
      for (const delta of steers) {
        let nx = cur.x, nz = cur.z, nt = cur.theta;
        let blocked = false;
        const k = Math.tan(delta) / spec.wheelbase;
        for (let s = 0; s < sub; s++) {
          const mv = gear * ds;
          nx += mv * Math.cos(nt);
          nz += mv * Math.sin(nt);
          nt = wrapAngle(nt + mv * k);
          if (testVehicleCollision(nx, nz, nt, gear, spec, stage.obstacles, contact)) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;
        const shiftCost = cur.gear !== gear && cur.g > 0 ? 1.8 : 0;
        const ng = cur.g + 0.45 + shiftCost;
        const node: Node = { x: nx, z: nz, theta: nt, gear, g: ng, f: ng + h(nx, nz, nt) };
        const key = keyOf(node);
        const prev = best.get(key);
        if (prev !== undefined && prev <= ng) continue;
        best.set(key, ng);
        open.push(node);
      }
    }
  }
  return false;
}

describe('All 12 stages are solvable with zero scrapes', () => {
  for (let i = 0; i < STAGES.length; i++) {
    it(`solves stage ${i} (${STAGES[i].level}) with Hybrid-A*`, () => {
      expect(solveStage(i)).toBe(true);
    });
  }

  it('naive straight-forward driving fails most stages', () => {
    let wins = 0;
    for (const stage of STAGES) {
      const car = createCarState(stage.start);
      for (let i = 0; i < 12; i++) {
        tapDrive(car, 1);
        for (let t = 0; t < 20; t++) stepCar(car, stage, DT);
        if (isParked(car, stage)) {
          wins++;
          break;
        }
      }
    }
    expect(wins).toBeLessThanOrEqual(4);
  });
});

describe('Regression checks', () => {
  const formerSave = 'p1|facile|0,1,2|0|-5.2|0.5|0|0|0|0|0|0|0|0|0|0|0|0|0|-';

  function controls(game: ReturnType<typeof gameModule.create>, input: 'keyboard' | 'touch') {
    const buttons = makeLayout().buttons;
    const actions: Partial<Record<ControlId, Action>> = { forward: 'up', reverse: 'down', left: 'left', right: 'right', undo: 'secondary' };
    const press = (id: ControlId, phase: 'down' | 'up', finger: 0 | 1 = 0) => {
      const action = actions[id];
      if (input === 'keyboard' && action) {
        game.input({ type: 'action', action, phase });
      } else {
        const button = buttons[id];
        game.input({ type: 'pointer', phase, finger, x: button.x + button.width / 2, y: button.y + button.height / 2 });
      }
    };
    return {
      press,
      tap(id: ControlId) {
        press(id, 'down');
        press(id, 'up');
      },
    };
  }

  describe.each(['keyboard', 'touch'] as const)('%s pedals', (input) => {
    const start = () => gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, prepared: formerSave }));

    it('accepts three rapid taps and ignores the rest', () => {
      const game = start();
      const { tap } = controls(game, input);
      for (let i = 0; i < 10; i++) tap('forward');
      advance(game, 1);
      expect(decodeSave(game.saves!.value)).toMatchObject({ x: -3.4, z: 0.5, v: 0, scrapes: 0 });
      game.dispose();
    });

    it.each(['tap', 'hold'])('brakes immediately on an opposite %s and discards the remaining distance', (pressType) => {
      const game = start();
      const { tap, press } = controls(game, input);
      for (let i = 0; i < 10; i++) tap('forward');
      advance(game, 9 * DT);
      const before = decodeSave(game.saves!.value)!;
      press('reverse', 'down');
      if (pressType === 'tap') press('reverse', 'up');
      advance(game, DT);
      expect(decodeSave(game.saves!.value)).toMatchObject({ x: before.x - 0.008, v: -0.5, gearDir: -1, manoeuvres: 1 });
      if (pressType === 'hold') {
        advance(game, 0.4);
        press('reverse', 'up');
      }
      advance(game, 1);
      const stopped = decodeSave(game.saves!.value)!;
      expect(stopped.v).toBe(0);
      if (pressType === 'tap') expect(stopped.x).toBeCloseTo(before.x - 0.6, 3);
      else expect(stopped.x).toBeLessThan(before.x - 0.6);
      game.dispose();
    });

    it.each(['hint', 'undo'] as const)('discards drive and held input on %s', (button) => {
      const game = start();
      const { tap, press } = controls(game, input);
      tap('forward');
      tap('forward');
      press('forward', 'down');
      advance(game, 9 * DT);
      const moving = decodeSave(game.saves!.value)!;
      press(button, 'down', 1);
      press(button, 'up', 1);
      advance(game, 1);
      expect(decodeSave(game.saves!.value)).toMatchObject({ x: button === 'undo' ? -5.2 : moving.x, v: 0 });
      game.dispose();
    });
  });

  it.each(['up', 'right'] as const)('uses Enter as a brake after %s', (arrow) => {
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { vue: '2d' }, prepared: formerSave }));
    for (let i = 0; i < 3; i++) {
      game.input({ type: 'action', action: 'up', phase: 'down' });
      game.input({ type: 'action', action: 'up', phase: 'up' });
    }
    advance(game, 6 * DT);
    game.input({ type: 'action', action: arrow, phase: 'down' });
    game.input({ type: 'action', action: arrow, phase: 'up' });
    game.input({ type: 'action', action: 'primary', phase: 'down' });
    advance(game, 1);
    expect(decodeSave(game.saves!.value)).toMatchObject({ x: -5.025, v: 0, targetDelta: arrow === 'right' ? 0.314 : 0 });
    game.dispose();
  });

  it('does not restart a burst after a bump clears it', () => {
    const car = createCarState({ x: 3.7, z: 0.5, theta: 0 });
    for (let i = 0; i < 3; i++) tapDrive(car, 1);
    const stage = STAGES[0];
    for (let i = 0; !car.scrapes && i < 40; i++) stepCar(car, stage, DT);
    expect(car.scrapes).toBe(1);
    expect(car.pulseDistance).toBe(0);
    const x = car.x;
    stepCar(car, { ...stage, obstacles: [] }, DT);
    expect(car.x).toBe(x);
  });

  it('saves when a drive stops and does not write again when disposed mid-drive', () => {
    const prepared = encodeSave({
      level: 'facile',
      roundStages: [0, 1, 2],
      stagePos: 0,
      x: -5.2,
      z: 0.5,
      theta: 0,
      v: 0,
      delta: 0,
      targetDelta: 0,
      manoeuvres: 0,
      scrapes: 0,
      hints: 0,
      helped: false,
      gearDir: 0,
      gearDist: 0,
      totalMoves: 0,
      totalScrapes: 0,
      totalStars: 0,
      undo: [],
    });
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { niveau: 'facile', vue: '2d' }, prepared }));
    game.input({ type: 'action', action: 'up', phase: 'down' });
    game.input({ type: 'action', action: 'up', phase: 'up' });
    advance(game, DT);
    const afterFirstTick = decodeSave(game.saves!.value)!;
    advance(game, 0.5);
    const afterStopRaw = game.saves!.value;
    const afterStop = decodeSave(afterStopRaw)!;
    expect(afterStop.x).toBeCloseTo(-4.6, 3);
    expect(afterStop.x).toBeGreaterThan(afterFirstTick.x + 0.5);

    game.input({ type: 'action', action: 'up', phase: 'down' });
    game.input({ type: 'action', action: 'up', phase: 'up' });
    advance(game, DT * 3);
    const moving = game.saves!.value;
    game.dispose();
    expect(game.saves!.value).toBe(moving);
  });

  it('saves the next stage before entering the stage-clear pause', () => {
    const stage0 = STAGES[0];
    const spec0 = VEHICLES[stage0.vehicle];
    const prepared = encodeSave({
      level: 'facile',
      roundStages: [0, 1, 2],
      stagePos: 0,
      x: stage0.berth.cx - spec0.centerOffset,
      z: stage0.berth.cz,
      theta: stage0.berth.theta,
      v: 0,
      delta: 0,
      targetDelta: 0,
      manoeuvres: 0,
      scrapes: 0,
      hints: 0,
      helped: false,
      gearDir: 0,
      gearDist: 0,
      totalMoves: 0,
      totalScrapes: 0,
      totalStars: 0,
      undo: [],
    });
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { niveau: 'facile', vue: '2d' }, prepared }));
    advance(game, PARK_HOLD + 0.05);
    game.dispose();
    const saved = decodeSave(game.saves!.value)!;
    expect(saved.stagePos).toBe(1);
    expect(saved.x).toBeCloseTo(STAGES[1].start.x, 3);
    expect(saved.z).toBeCloseTo(STAGES[1].start.z, 3);
    expect(saved.manoeuvres).toBe(0);
    expect(saved.scrapes).toBe(0);
    expect(saved.totalStars).toBe(3);
    expect(saved.undo).toEqual([]);
  });

  it('restores bumpedStrict when reopening a Hard stage with saved scrapes', () => {
    const start = STAGES[8].start;
    const prepared = encodeSave({
      level: 'difficile',
      roundStages: [8, 9, 10],
      stagePos: 0,
      x: start.x,
      z: start.z,
      theta: start.theta,
      v: 0,
      delta: 0,
      targetDelta: 0,
      manoeuvres: 0,
      scrapes: 1,
      hints: 0,
      helped: false,
      gearDir: 0,
      gearDist: 0,
      totalMoves: 0,
      totalScrapes: 0,
      totalStars: 0,
      undo: [],
    });
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { niveau: 'difficile', vue: '2d' }, prepared }));
    game.input({ type: 'action', action: 'up', phase: 'down' });
    game.input({ type: 'action', action: 'up', phase: 'up' });
    advance(game, 0.5);
    expect(game.saves!.value).toBe('');
    game.dispose();
  });

  it('shows the strict bump status when resuming a Hard stage with saved scrapes', () => {
    const start = STAGES[8].start;
    const base = {
      level: 'difficile' as const,
      roundStages: [8, 9, 10],
      stagePos: 0,
      x: start.x,
      z: start.z,
      theta: start.theta,
      v: 0,
      delta: 0,
      targetDelta: 0,
      manoeuvres: 0,
      hints: 0,
      helped: false,
      gearDir: 0 as const,
      gearDist: 0,
      totalMoves: 0,
      totalScrapes: 0,
      totalStars: 0,
      undo: [],
    };
    const bumped = gameModule.create(createTestContext({ meta: gameModule.meta, options: { niveau: 'difficile', vue: '2d' }, prepared: encodeSave({ ...base, scrapes: 1 }) }));
    expect(bumped.status.value).toBe(texts.status.bumpStrict);
    bumped.dispose();
    const clean = gameModule.create(createTestContext({ meta: gameModule.meta, options: { niveau: 'difficile', vue: '2d' }, prepared: encodeSave({ ...base, scrapes: 0 }) }));
    expect(clean.status.value).toBe(texts.status.resumed);
    clean.dispose();
  });

  it('rejects parking while bumpedStrict is set', () => {
    const stage = STAGES[8];
    const spec = VEHICLES[stage.vehicle];
    const car = createCarState({ x: stage.berth.cx - spec.centerOffset, z: stage.berth.cz, theta: stage.berth.theta });
    expect(isParked(car, stage)).toBe(true);
    car.bumpedStrict = true;
    expect(isParked(car, stage)).toBe(false);
    for (let i = 0; i < 40; i++) stepCar(car, stage, DT);
    expect(car.parkTimer).toBe(0);
    expect(car.lastEvent).not.toBe('parked');
  });

  it('counts one bump per continuous contact when holding throttle against a wall', () => {
    const stage = STAGES[0];
    const car = createCarState({ x: 3.7, z: 0.5, theta: 0 });
    car.heldDrive = 1;
    for (let i = 0; i < 600; i++) stepCar(car, stage, DT);
    expect(car.scrapes).toBe(1);
    car.heldDrive = -1;
    for (let i = 0; i < 40; i++) stepCar(car, stage, DT);
    car.heldDrive = 1;
    for (let i = 0; i < 180; i++) stepCar(car, stage, DT);
    expect(car.scrapes).toBe(2);
  });

  it('captures undo checkpoints for the initial leg and counted reversals before moving', () => {
    const stage = STAGES[0];
    const car = createCarState({ x: -4, z: 0, theta: 0 });
    const checkpoints: Checkpoint[] = [];
    const onCp = () => checkpoints.push(checkpointOf(car));

    tapDrive(car, 1);
    for (let i = 0; i < 20; i++) stepCar(car, stage, DT, onCp);
    expect(checkpoints).toHaveLength(1);
    expect(checkpoints[0]).toEqual({ x: -4, z: 0, theta: 0, manoeuvres: 0, scrapes: 0 });

    const beforeReverse = checkpointOf(car);
    tapDrive(car, -1);
    for (let i = 0; i < 20; i++) stepCar(car, stage, DT, onCp);
    expect(checkpoints).toHaveLength(2);
    expect(checkpoints[1]).toEqual(beforeReverse);
  });

  it('fits wide utility buttons between thumb controls on 4:3 layouts', () => {
    const overlaps = (a: Rect, b: Rect) =>
      a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
    for (const [width, height] of [[640, 480], [720, 540]] as const) {
      const { buttons } = makeLayout({ width, height, wide: true, over: { left: 50, right: 50 } });
      const utils = [buttons.undo, buttons.hint, buttons.reset];
      const thumbs = [buttons.left, buttons.right, buttons.reverse, buttons.forward];
      for (const u of utils) {
        expect(u.width).toBeGreaterThan(0);
        for (const t of thumbs) expect(overlaps(u, t)).toBe(false);
      }
      expect(overlaps(buttons.undo, buttons.hint)).toBe(false);
      expect(overlaps(buttons.hint, buttons.reset)).toBe(false);
      expect(buttons.undo.x).toBeGreaterThanOrEqual(buttons.right.x + buttons.right.width);
      expect(buttons.reset.x + buttons.reset.width).toBeLessThanOrEqual(buttons.reverse.x);
    }
  });

  it('falls back to held Up after pressing and releasing Down', () => {
    const prepared = encodeSave({
      level: 'facile',
      roundStages: [0, 1, 2],
      stagePos: 0,
      x: -5.2,
      z: 0.5,
      theta: 0,
      v: 0,
      delta: 0,
      targetDelta: 0,
      manoeuvres: 0,
      scrapes: 0,
      hints: 0,
      helped: false,
      gearDir: 0,
      gearDist: 0,
      totalMoves: 0,
      totalScrapes: 0,
      totalStars: 0,
      undo: [],
    });
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { niveau: 'facile', vue: '2d' }, prepared }));
    game.input({ type: 'action', action: 'up', phase: 'down' });
    advance(game, 0.3);
    game.input({ type: 'action', action: 'down', phase: 'down' });
    advance(game, 0.05);
    game.input({ type: 'action', action: 'down', phase: 'up' });
    advance(game, 0.6);
    game.input({ type: 'action', action: 'up', phase: 'up' });
    advance(game, 1.0);
    const stopped = decodeSave(game.saves!.value)!;
    expect(stopped.gearDir).toBe(1);
    expect(stopped.manoeuvres).toBe(2);
    expect(stopped.x).toBe(-4.542);
    game.dispose();
  });

  it('keeps the Master Berth hint ghost collision-free', () => {
    const stage = STAGES[11];
    const spec = VEHICLES[stage.vehicle];
    const out: Contact = { hit: false, kind: 'wall', nx: 0, nz: 0, cx: 0, cz: 0, depth: 0, normalSpeed: 0 };
    expect(testVehicleCollision(stage.hint.x, stage.hint.z, stage.hint.theta, 0, spec, stage.obstacles, out)).toBe(false);
  });

  it('directs exact-berth hints to face the front toward the chevron in both languages', () => {
    expect(fr.hintMsg.guide(true)).toMatch(/avant/i);
    expect(fr.hintMsg.guide(true)).not.toMatch(/arrière/i);
    expect(en.hintMsg.guide(true)).toMatch(/front/i);
    expect(en.hintMsg.guide(true)).not.toMatch(/rear/i);
  });

  it('saves the live position when held controls are released or cancelled mid-drive', () => {
    const prepared = encodeSave({
      level: 'facile',
      roundStages: [0, 1, 2],
      stagePos: 0,
      x: -5.2,
      z: 0.5,
      theta: 0,
      v: 0,
      delta: 0,
      targetDelta: 0,
      manoeuvres: 0,
      scrapes: 0,
      hints: 0,
      helped: false,
      gearDir: 0,
      gearDist: 0,
      totalMoves: 0,
      totalScrapes: 0,
      totalStars: 0,
      undo: [],
    });

    const kbGame = gameModule.create(createTestContext({ meta: gameModule.meta, options: { niveau: 'facile', vue: '2d' }, prepared }));
    kbGame.input({ type: 'action', action: 'up', phase: 'down' });
    advance(kbGame, DT);
    const kbFirst = decodeSave(kbGame.saves!.value)!;
    advance(kbGame, 0.4);
    expect(decodeSave(kbGame.saves!.value)!.x).toBeGreaterThan(kbFirst.x + 0.4);
    kbGame.input({ type: 'action', action: 'up', phase: 'up' });
    const kbPausedRaw = kbGame.saves!.value;
    const kbPaused = decodeSave(kbPausedRaw)!;
    expect(kbPaused.x).toBeGreaterThan(kbFirst.x + 0.5);
    expect(kbPaused.gearDist).toBeGreaterThan(kbFirst.gearDist + 0.5);
    kbGame.dispose();
    expect(kbGame.saves!.value).toBe(kbPausedRaw);

    const fwd = makeLayout().buttons.forward;
    const fx = fwd.x + fwd.width / 2;
    const fy = fwd.y + fwd.height / 2;
    const ptrGame = gameModule.create(createTestContext({ meta: gameModule.meta, options: { niveau: 'facile', vue: '2d' }, prepared }));
    ptrGame.input({ type: 'pointer', phase: 'down', x: fx, y: fy });
    advance(ptrGame, DT);
    const ptrFirst = decodeSave(ptrGame.saves!.value)!;
    advance(ptrGame, 0.4);
    expect(decodeSave(ptrGame.saves!.value)!.x).toBeGreaterThan(ptrFirst.x + 0.4);
    ptrGame.input({ type: 'pointer', phase: 'cancel', x: fx, y: fy });
    const ptrPaused = decodeSave(ptrGame.saves!.value)!;
    expect(ptrPaused.x).toBeGreaterThan(ptrFirst.x + 0.5);
    ptrGame.dispose();
  });

  it.each(['visibilitychange', 'pagehide'])('stops and saves a rolling burst on %s', (event) => {
    const doc = Object.assign(new EventTarget(), { hidden: false });
    const win = new EventTarget();
    vi.stubGlobal('document', doc);
    vi.stubGlobal('window', win);
    const prepared = encodeSave({
      level: 'facile',
      roundStages: [0, 1, 2],
      stagePos: 0,
      x: -5.2,
      z: 0.5,
      theta: 0,
      v: 0,
      delta: 0,
      targetDelta: 0,
      manoeuvres: 0,
      scrapes: 0,
      hints: 0,
      helped: false,
      gearDir: 0,
      gearDist: 0,
      totalMoves: 0,
      totalScrapes: 0,
      totalStars: 0,
      undo: [],
    });
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { niveau: 'facile', vue: '2d' }, prepared }));
    try {
      for (let i = 0; i < 3; i++) controls(game, 'touch').tap('forward');
      advance(game, DT);
      const first = decodeSave(game.saves!.value)!;
      advance(game, DT * 5);
      expect(decodeSave(game.saves!.value)!.x).toBeGreaterThan(first.x + 0.05);

      if (event === 'visibilitychange') doc.hidden = true;
      (event === 'visibilitychange' ? doc : win).dispatchEvent(new Event(event));
      const stopped = game.saves!.value;
      expect(decodeSave(stopped)).toMatchObject({ x: -5.025, v: 0 });
      doc.hidden = false;
      doc.dispatchEvent(new Event('visibilitychange'));
      advance(game, 1);
      expect(game.saves!.value).toBe(stopped);
    } finally {
      game.dispose();
      vi.unstubAllGlobals();
    }
  });

  it('preserves the next-stage save if controls release during stage-clear pause', () => {
    const stage0 = STAGES[0];
    const spec0 = VEHICLES[stage0.vehicle];
    const prepared = encodeSave({
      level: 'facile',
      roundStages: [0, 1, 2],
      stagePos: 0,
      x: stage0.berth.cx - spec0.centerOffset,
      z: stage0.berth.cz,
      theta: stage0.berth.theta,
      v: 0,
      delta: 0,
      targetDelta: 0,
      manoeuvres: 0,
      scrapes: 0,
      hints: 0,
      helped: false,
      gearDir: 0,
      gearDist: 0,
      totalMoves: 0,
      totalScrapes: 0,
      totalStars: 0,
      undo: [],
    });
    const game = gameModule.create(createTestContext({ meta: gameModule.meta, options: { niveau: 'facile', vue: '2d' }, prepared }));
    advance(game, PARK_HOLD + 0.05);
    const nextStageRaw = game.saves!.value;
    game.input({ type: 'action', action: 'up', phase: 'up' });
    game.input({ type: 'pointer', phase: 'cancel', x: 0, y: 0 });
    expect(game.saves!.value).toBe(nextStageRaw);
    const saved = decodeSave(game.saves!.value)!;
    expect(saved.stagePos).toBe(1);
    expect(saved.x).toBeCloseTo(STAGES[1].start.x, 3);
    game.dispose();
  });

  it('saves and clears the drive on session pause and stays stopped on resume', () => {
    const prepared = encodeSave({
      level: 'facile',
      roundStages: [0, 1, 2],
      stagePos: 0,
      x: -5.2,
      z: 0.5,
      theta: 0,
      v: 0,
      delta: 0,
      targetDelta: 0,
      manoeuvres: 0,
      scrapes: 0,
      hints: 0,
      helped: false,
      gearDir: 0,
      gearDist: 0,
      totalMoves: 0,
      totalScrapes: 0,
      totalStars: 0,
      undo: [],
    });
    const session = createSession(gameModule, { seed: () => 1 });
    try {
      session.start({ niveau: 'facile', vue: '2d' }, prepared);
      const state = session.state.peek();
      expect(state.phase).toBe('playing');
      if (state.phase !== 'playing') return;
      const { game } = state;

      // Tap forward and release so no key or pointer is held while the car coasts.
      for (let i = 0; i < 3; i++) {
        session.input({ type: 'action', action: 'up', phase: 'down' });
        session.input({ type: 'action', action: 'up', phase: 'up' });
      }
      session.tick(DT * 2);
      const beforeCoast = decodeSave(game.saves!.value)!;

      // Simulate the car coasting between Pause mouse-down and the click that pauses the session.
      session.tick(DT * 6);
      const beforePauseRaw = game.saves!.value;
      session.pause();
      expect(session.state.peek().phase).toBe('paused');
      const afterPauseRaw = game.saves!.value;
      const afterPause = decodeSave(afterPauseRaw)!;
      expect(afterPause.x).toBe(decodeSave(beforePauseRaw)!.x);
      expect(afterPause.x).toBeGreaterThan(beforeCoast.x + 0.1);
      expect(afterPause.v).toBe(0);
      session.resume();
      for (let i = 0; i < 60; i++) session.tick(DT);
      expect(game.saves!.value).toBe(afterPauseRaw);

      // Disposing (e.g. Quit or Restart) must not write again.
      session.stop();
      expect(game.saves!.value).toBe(afterPauseRaw);
    } finally {
      session.stop();
    }
  });
});
