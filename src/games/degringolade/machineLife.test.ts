import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addCircuit, trackOf } from './circuits';
import { grillPose, type Motion } from './kartMachines';
import { machineEffects } from './machineEffects';
import plage from './parts/plage';
import { createRace } from './rules';
import { createShow, stepShow, tellShow } from './show';
import type { KartId } from './state';
import { LATER } from './ways';

addCircuit(plage.circuit);
const effects = LATER.machineEffects;
beforeAll(() => { LATER.machineEffects = machineEffects; });
afterAll(() => { LATER.machineEffects = effects; });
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
    calm: show.calm, charge: mine.charge, stage: 0, steer: mine.slide, life: pose.life });
  return { race, show, mine, rival, pose, step, bump, motion };
}

const active = (pose: ReturnType<typeof machine>['pose']) => pose.particles?.filter(p => p.age < p.life) ?? [];

describe('Flambée', () => {
  it('smokes within a tenth of a second, inside its rear envelope, and clears at steady speed', () => {
    const { mine, pose, step } = machine();
    for (let i = 0; i < 9; i++) { mine.vs += 17 * dt; step(); }
    expect(active(pose).some(p => p.kind === 'smoke' && p.z > 1.4 && p.y <= 0.90)).toBe(true);
    expect(pose.life.throttle).toBeGreaterThan(0.5);
    step(240);
    expect(active(pose)).toHaveLength(0);
    expect(pose.life.throttle).toBeLessThan(0.01);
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
    expect(food.every(p => p.vz > mine.vs && p.vy > 0)).toBe(true);
    const speed = food[0].vz;
    step(90);
    expect(food[0].vz).toBeLessThan(speed);
    expect(grillPose(motion()).away).toBe(true);
    step(151);
    expect(grillPose(motion()).away).toBe(false);
    expect(active(pose)).toHaveLength(0);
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
    expect(pose.particles).toHaveLength(24);
    expect(other.particles).toHaveLength(6);
    show.light = true;
    step();
    expect(pose.particles!.slice(12).every(p => p.age >= p.life)).toBe(true);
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
