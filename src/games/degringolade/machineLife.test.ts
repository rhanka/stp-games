import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addCircuit, trackOf } from './circuits';
import { grillPose, machineDrawing, type Motion } from './kartMachines';
import { armPose, barbellPose, grillRestock, machineEffects, washerPose } from './machineEffects';
import plage from './parts/plage';
import { stepPodium } from './podium';
import { createRace } from './rules';
import { createShow, stepShow, tellShow } from './show';
import type { KartId } from './state';
import { LATER } from './ways';

addCircuit(plage.circuit);
const effects = LATER.machineEffects;
const drawing = machineDrawing.effects;
beforeAll(() => { LATER.machineEffects = machineDrawing.effects = machineEffects; });
afterAll(() => { LATER.machineEffects = effects; machineDrawing.effects = drawing; });
const dt = 1 / 120;

function machine(kart: KartId = 'comete') {
  const race = createRace({ circuit: 'plage', level: 'normal', seed: 1, karts: [
    { kart, pilot: 'remi' }, { kart: 'comete', pilot: 'remi' },
  ] });
  const show = createShow(race, plage);
  const track = trackOf('plage');
  const [mine, rival] = race.karts;
  const [pose] = show.poses;
  const step = (count = 1) => { for (let i = 0; i < count; i++) stepShow(show, race, track, 0, 0, dt); };
  const bump = () => tellShow(show, race, track, [{ type: 'bump', kart: 0, amount: 6 }]);
  const motion = (): Motion => ({ action: pose.action, clock: show.clock, age: pose.age, speed: mine.vs / 39,
    calm: show.calm, charge: mine.charge, stage: 0, steer: mine.slide, life: pose.life, drum: pose.drum });
  return { race, show, mine, rival, pose, step, bump, motion };
}

const active = (pose: ReturnType<typeof machine>['pose']) => pose.particles?.filter(p => p.age < p.life) ?? [];

describe('Flambée', () => {
  it('bursts at launch and boost, then leaves a thin trail at steady speed', () => {
    const { mine, pose, step, race, show } = machine();
    for (let i = 0; i < 9; i++) { mine.vs += 17 * dt; step(); }
    expect(active(pose).filter(p => p.kind === 'smoke' && p.turn === 1).length).toBeGreaterThanOrEqual(5);
    expect(active(pose).every(p => p.z > 1.4 && p.y < 1.05)).toBe(true);
    expect(pose.life.throttle).toBeGreaterThan(0.5);
    mine.vs = 9;
    step();
    step(240);
    expect(active(pose).some(p => p.kind === 'smoke')).toBe(true);
    expect(active(pose).every(p => p.kind === 'smoke' && p.turn < 0.01)).toBe(true);
    expect(pose.life.throttle).toBeLessThan(0.01);
    tellShow(show, race, trackOf('plage'), [{ type: 'boost', kart: 0, what: 'one' }]);
    step();
    expect(active(pose).filter(p => p.kind === 'smoke' && p.turn === 1)).toHaveLength(5);
  });

  it('throws three sausages on a hard stop, bounces them, then restocks after two seconds', () => {
    const { mine, pose, step, motion } = machine();
    mine.vs = 26;
    step(120);
    mine.vs -= 40 * dt;
    step();
    const food = active(pose).filter(p => p.kind === 'food');
    expect(food).toHaveLength(3);
    expect(grillPose(motion()).away).toBe(true);
    expect(food.every(p => p.vz < mine.vs && p.vy > 0)).toBe(true);
    step(24);
    expect(food.every(p => p.bounces === 0)).toBe(true);
    step(42);
    expect(food.every(p => p.bounces === 1)).toBe(true);
    step(45);
    expect(food.every(p => p.bounces === 2)).toBe(true);
    expect(grillPose(motion()).away).toBe(true);
    step(29);
    expect(grillRestock(pose.life.refill, 0, false)).toBeGreaterThan(0);
    expect(grillRestock(pose.life.refill, 1, false)).toBe(-1);
    step(101);
    expect(grillPose(motion()).away).toBe(false);
    expect(active(pose).some(p => p.kind === 'food')).toBe(false);
  });

  it('claps and sparks on a bump, slides the food outwards, then settles', () => {
    const { mine, pose, step, bump, motion } = machine();
    const rest = grillPose(motion()).lid;
    bump();
    step(8);
    expect(grillPose(motion()).lid).toBeGreaterThan(rest + 0.2);
    expect(active(pose).some(p => p.kind === 'spark')).toBe(true);
    mine.slide = 1;
    mine.charge = 2;
    step();
    expect(grillPose(motion()).roll).toBeGreaterThan(0);
    expect(active(pose).some(p => p.kind === 'smoke' && p.vx < 0)).toBe(true);
    mine.slide = mine.charge = 0;
    step(180);
    expect(Math.abs(grillPose(motion()).lid - rest)).toBeLessThan(0.075);
    expect(active(pose)).toHaveLength(0);
  });

  it('honours particle caps across quality, distance and reduced motion', () => {
    const { mine, rival, show, pose, step, bump, motion } = machine();
    const other = show.poses[1];
    rival.s = mine.s + 9;
    mine.slide = rival.slide = 1;
    step(180);
    expect(active(pose).length).toBeGreaterThan(0);
    expect(pose.particles).toHaveLength(40);
    expect(other.particles).toHaveLength(6);
    show.light = true;
    step();
    expect(pose.particles!.slice(20).every(p => p.age >= p.life)).toBe(true);
    expect(other.particles!.slice(3).every(p => p.age >= p.life)).toBe(true);
    rival.s = mine.s + 70;
    step();
    expect(active(other)).toHaveLength(0);
    show.calm = true;
    bump();
    step(8);
    const calm = grillPose(motion());
    step(12);
    expect(grillPose(motion())).toEqual(calm);
    expect(active(pose)).toHaveLength(0);
  });
});

describe('Bras-en-l’Air', () => {
  it('fills, stretches back into the wind, then folds forward and recovers after braking', () => {
    const { mine, pose, step, motion } = machine('frelon');
    const rest = armPose(motion(), 1, 1);
    for (let i = 0; i < 12; i++) { mine.vs += 22 * dt; step(); }
    const full = armPose(motion(), 1, 1);
    expect(full.y).toBeGreaterThan(rest.y + 0.30);
    expect(full.z).toBeGreaterThan(rest.z + 0.60);
    expect(full.cuff).toBeCloseTo(1.35, 1);
    for (let i = 0; i < 8; i++) { mine.vs -= 30 * dt; step(); }
    const folded = armPose(motion(), 1, 1);
    expect(folded.y).toBeLessThan(-0.50);
    expect(folded.z).toBeLessThan(-0.9);
    expect(folded.cuff).toBeLessThan(0.64);
    step(30);
    const refill = armPose(motion(), 1, 1);
    expect(refill.cuff).toBeGreaterThan(1.22);
    expect(refill.y).toBeGreaterThan(full.y);
    mine.vs = 0;
    step(150);
    expect(pose.life.brake).toBeLessThan(0.01);
    expect(armPose(motion(), 1, 1).y).toBeCloseTo(rest.y);
  });

  it('passes the impact from shoulder to hand and leans both arms outside the slide', () => {
    const { bump, mine, motion, show, step } = machine('frelon');
    show.calm = false;
    const idle = armPose({ ...motion(), calm: true }, 1, 1);
    bump();
    step(8);
    const pulse = motion();
    expect(armPose(pulse, 0.25, 1).y).toBeGreaterThan(0.006);
    expect(armPose(pulse, 1, 1).y).toBeCloseTo(idle.y);
    step(18);
    expect(armPose(motion(), 1, 1).y).toBeGreaterThan(0.01);
    step(60);
    mine.slide = 1;
    step();
    expect(armPose(motion(), 1, -1).x).toBeLessThan(-0.8);
    expect(armPose(motion(), 1, 1).x).toBeLessThan(-0.8);
    const slide = { ...motion(), calm: true };
    expect(armPose(slide, 1, -1).x).toBeLessThan(-0.3);
    expect(armPose(slide, 1, 1).x).toBeLessThan(-0.3);
    expect(armPose({ ...slide, clock: 99 }, 1, 1)).toEqual(armPose(slide, 1, 1));
    mine.slide = 0;
    step(90);
    expect(armPose({ ...motion(), calm: true }, 1, 1)).toEqual(idle);
  });
});

describe('Essorage', () => {
  it('winds up the drum and holds laundry out, then slows and lets it settle', () => {
    const { mine, pose, step, motion } = machine('lame');
    for (let i = 0; i < 100; i++) { mine.vs += 22 * dt; step(); }
    const spinning = washerPose(motion());
    expect(pose.life.drumRate).toBeGreaterThan(40);
    expect(spinning.cling).toBeGreaterThan(0.8);
    for (let i = 0; i < 60; i++) { mine.vs -= 32 * dt; step(); }
    const braking = washerPose(motion());
    expect(braking.surge).toBeGreaterThan(0.5);
    expect(braking.cling).toBeLessThan(0.1);
    mine.vs = 0;
    step(190);
    expect(pose.life.drumRate).toBeLessThan(0.02);
    expect(washerPose(motion()).surge).toBeLessThan(0.01);
    expect(washerPose(motion()).laundry).toBeCloseTo(0, 0);
  });

  it('opens on a bump, drains, closes and refills and tilts the water on a slide', () => {
    const { mine, pose, bump, step, motion, show } = machine('lame');
    expect(washerPose(motion()).door).toBe(0);
    step(4);
    bump();
    step(15);
    expect(washerPose(motion()).door).toBeGreaterThan(2.4);
    expect(active(pose).some(p => p.kind === 'water')).toBe(true);
    expect(active(pose).filter(p => p.kind === 'sock')).toHaveLength(1);
    expect(active(pose).filter(p => p.kind === 'puddle')).toHaveLength(1);
    step(45);
    expect(washerPose(motion()).dry).toBeGreaterThan(0.9);
    step(155);
    expect(washerPose(motion()).dry).toBe(0);
    expect(washerPose(motion()).door).toBe(0);
    expect(active(pose)).toHaveLength(0);
    mine.slide = -1;
    step();
    expect(washerPose(motion()).tilt).toBeGreaterThan(0.3);
    show.calm = true;
    bump();
    step(10);
    const calm = washerPose(motion());
    step(12);
    expect(washerPose(motion())).toEqual(calm);
    expect(active(pose)).toHaveLength(0);
  });
});

it.each(['comete', 'frelon', 'lame', 'bulldog'] as const)('%s follows jump, landing, boost and hit before returning to rest', (kart) => {
  const { mine, pose, motion, step } = machine(kart);
  mine.air = true;
  step();
  expect(pose.action).toBe('jump');
  mine.air = false;
  step();
  expect(pose.action).toBe('landing');
  expect(pose.life.impact).toBeLessThan(0.1);
  step(80);
  mine.boost = 0.8;
  step(7);
  expect(pose.action).toBe('boost');
  if (kart === 'comete') expect(grillPose(motion()).lid).toBeGreaterThan(0.1);
  if (kart === 'bulldog') expect(barbellPose(motion()).bend).toBeGreaterThan(0.1);
  mine.stun = 0.5;
  step(18);
  expect(pose.action).toBe('hit');
  if (kart === 'frelon') expect(armPose(motion(), 1, 1).z).toBeLessThan(-0.3);
  if (kart === 'lame') expect(washerPose(motion()).door).toBeGreaterThan(0.8);
  mine.stun = mine.boost = 0;
  step(180);
  expect(pose.action).toBe('rest');
  expect(active(pose)).toHaveLength(0);
});

describe('Haltère', () => {
  it('flexes the bar and puffs from both stacks under acceleration, then slides the weights in under braking', () => {
    const { mine, pose, step, motion } = machine('bulldog');
    for (let i = 0; i < 100; i++) { mine.vs += 20 * dt; step(); }
    const loaded = barbellPose(motion());
    expect(Math.atan(2 * loaded.bend * 1.073)).toBeGreaterThan(Math.PI / 12);
    expect(loaded.inward).toBeLessThan(-0.25);
    const exhaust = active(pose).filter(p => p.kind === 'exhaust');
    expect(exhaust.some(p => p.x < -0.43)).toBe(true);
    expect(exhaust.some(p => p.x > 0.43)).toBe(true);
    for (let i = 0; i < 30; i++) { mine.vs -= 31 * dt; step(); }
    expect(barbellPose(motion()).inward).toBeGreaterThan(0.17);
    expect(active(pose).filter(p => p.kind === 'clank').length).toBeGreaterThanOrEqual(2);
    mine.vs = 0;
    step(170);
    expect(barbellPose(motion()).inward).toBeLessThan(0.01);
    expect(barbellPose(motion()).bend).toBeLessThan(0.01);
    expect(active(pose)).toHaveLength(0);
  });

  it('squats and rebounds on impact, leans in the slide, and steadies for reduced motion', () => {
    const { mine, motion, show, pose, step, bump } = machine('bulldog');
    bump();
    step(9);
    const compress = barbellPose(motion());
    expect(compress.squat).toBeGreaterThan(0.09);
    expect(compress.lift).toBeLessThan(-0.15);
    expect(active(pose).filter(p => p.kind === 'clank')).toHaveLength(2);
    step(16);
    expect(barbellPose(motion()).lift).toBeGreaterThan(0.04);
    expect(active(pose).filter(p => p.kind === 'clank')).toHaveLength(4);
    mine.slide = 1;
    step(80);
    expect(barbellPose(motion()).slide).toBeLessThan(-0.2);
    expect(barbellPose(motion()).squat).toBe(0);
    show.calm = true;
    bump();
    step(5);
    const calm = barbellPose(motion());
    step(18);
    expect(barbellPose(motion())).toEqual(calm);
    mine.slide = 0;
    step(90);
    expect(barbellPose(motion()).lift).toBe(0);
  });
});

it('keeps the sausages on Flambée under reduced motion', () => {
  const { mine, show, pose, step, motion } = machine();
  show.calm = true;
  mine.vs = 24;
  step(10);
  mine.vs = 20;
  step();
  expect(pose.hardBrake).toBe(true);
  expect(grillPose(motion()).away).toBe(false);
  expect(active(pose).some(p => p.kind === 'food')).toBe(false);
});

it('lets the laundry fall out of its spin pose as the podium starts', () => {
  const { race, show, pose, motion } = machine('lame');
  pose.life.drumRate = 27;
  expect(washerPose(motion()).cling).toBe(1);
  stepPodium(show, race, trackOf('plage'), 0, dt);
  expect(washerPose(motion()).cling).toBe(0);
});
