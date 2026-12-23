/** One car in three boxes, on wheels that turn, and what flies off it. The drawing has its own state: nothing here writes in the race. */
import type { Color } from '../../gl/types';
import { approach } from '../../gl3d/camera';
import type { Renderer3D } from '../../gl3d/types';
import { PAINT, WHEEL, wheelMesh } from './kit';
import { clamp, createDice, type Dice, roll } from './maths';
import { type Car, CHARGE, type RaceEvent } from './rules';
import { type Place, placeAt } from './street';
import { rampAt } from './street3d';

export type ChargeStage = 'none' | 'low' | 'small' | 'gold' | 'tired';
/** What letting go now would give: the ring, the wheels and the sparks say the same thing. */
export function stageOf({ slide, charge }: Pick<Car, 'slide' | 'charge'>): ChargeStage {
  if (slide === 0) return 'none';
  return charge < CHARGE.small ? 'low' : charge < CHARGE.gold ? 'small' : charge < CHARGE.late ? 'gold' : 'tired';
}

const SPARKS: Readonly<Record<ChargeStage, Color>> = {
  none: PAINT.cream, low: PAINT.cream, small: PAINT.lemon, gold: PAINT.gold, tired: PAINT.pale,
};
const WHEELS: Readonly<Record<ChargeStage, Color>> = { none: PAINT.ink, low: PAINT.ink, small: PAINT.ink, gold: PAINT.gold, tired: PAINT.pale };

interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number; color: Color }
const MOST_BITS = 28;

export interface Pose {
  lean: number;
  leaning: number;
  /** Below 1: flat, above 1: tall. */
  tall: number;
  growing: number;
  steer: number;
  wheel: number;
  /** Seconds since the last kick, and its strength. */
  kick: number;
  strength: number;
  clock: number;
  bits: Bit[];
  dice: Dice;
}

export const createPose = (): Pose => ({
  lean: 0, leaning: 0, tall: 1, growing: 0, steer: 0, wheel: 0, kick: 9, strength: 0, clock: 0, bits: [], dice: createDice(7),
});

const place: Place = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };
const CORNERS = [[-0.7, -0.86], [0.7, -0.86], [-0.7, 0.86], [0.7, 0.86]] as const;

/** `across` and `behind` are in metres from the middle of the car. */
function throwBits(pose: Pose, car: Car, count: number, color: Color, across: number, behind: number, force: number, size: number): void {
  const { x, y, z, heading } = placeAt(place, car.s, car.d, car.y + 0.12);
  const nose = heading + car.nose;
  const [side, ahead] = [Math.cos(nose), Math.sin(nose)];
  const chance = () => roll(pose.dice) * 2 - 1;
  for (let i = 0; i < count; i++) {
    if (pose.bits.length === MOST_BITS) pose.bits.shift();
    const speed = car.vs * 0.45;
    pose.bits.push({
      x: x + side * across - ahead * behind, y, z: z + ahead * across + side * behind,
      vx: Math.sin(heading) * speed + chance() * force, vy: (1.2 + roll(pose.dice)) * force, vz: -Math.cos(heading) * speed + chance() * force,
      life: 0.3 + 0.25 * roll(pose.dice), size: size * (0.7 + 0.6 * roll(pose.dice)), color,
    });
  }
}

/** Once per step, after the rules. */
export function stepPose(pose: Pose, car: Car, events: readonly RaceEvent[], pull: number, dt: number): void {
  pose.clock += dt;
  pose.kick += dt;
  pose.wheel = (pose.wheel + (car.vs / WHEEL) * dt) % (Math.PI * 2);
  pose.steer = approach(pose.steer, car.slide !== 0 ? -car.slide * 0.35 : (pull / 100) * 0.5, 16, dt);
  for (const { type, what, amount = 0 } of events) {
    if (type === 'slide') {
      pose.leaning += car.slide * 3.2;
      pose.growing += 1.6;
      throwBits(pose, car, 5, PAINT.sand, -car.slide * 0.7, 1, 2, 0.16);
    } else if (type === 'release' && what !== 'none') {
      pose.kick = 0;
      pose.strength = what === 'gold' ? 1 : 0.4;
      pose.growing -= what === 'gold' ? 3.4 : 1.4;
      if (what === 'gold') throwBits(pose, car, 14, PAINT.gold, 0, 1.2, 3.2, 0.15);
    } else if (type === 'land') {
      pose.growing -= Math.min(6, amount * 0.7);
      throwBits(pose, car, 6, PAINT.sand, 0, 0, 2.4, 0.17);
    } else if (type === 'ramp') pose.growing += 3;
    else if (type === 'wall') {
      pose.leaning -= Math.sign(car.d) * 4;
      throwBits(pose, car, 10, PAINT.hay, Math.sign(car.d) * 0.9, -0.4, 2.8, 0.2);
    }
  }
  // Two springs: the body leans out of the bend, and squashes.
  const goal = clamp(car.turning * car.vs * 0.0042, -0.14, 0.14) + car.slide * 0.05;
  pose.leaning += ((goal - pose.lean) * 210 - pose.leaning * 15) * dt;
  pose.lean = clamp(pose.lean + pose.leaning * dt, -0.26, 0.26);
  pose.growing += ((1 - pose.tall) * 330 - pose.growing * 17) * dt;
  pose.tall = clamp(pose.tall + pose.growing * dt, 0.62, 1.3);

  const stage = stageOf(car);
  if (stage !== 'none' && Math.floor(pose.clock * 60) % (stage === 'gold' ? 1 : 3) === 0) {
    throwBits(pose, car, 1, SPARKS[stage], -car.slide * 0.7, 1, stage === 'gold' ? 2 : 1.3, stage === 'gold' ? 0.14 : 0.1);
  }
  for (const bit of pose.bits) {
    bit.life -= dt;
    bit.vy -= 13 * dt;
    bit.x += bit.vx * dt;
    bit.y += bit.vy * dt;
    bit.z += bit.vz * dt;
  }
  pose.bits = pose.bits.filter(({ life }) => life > 0);
}

export function drawCar(r3: Renderer3D, car: Car, pose: Pose): void {
  const calm = r3.reducedMotion;
  const lift = car.y + rampAt(car.s);
  const stage = stageOf(car);
  const { x, y, z, heading, pitch } = placeAt(place, car.s, car.d);

  r3.push();
  r3.translate(x, y, z);
  r3.rotateY(-heading);
  r3.rotateX(pitch);
  r3.shadow(0, 0.03, 0, 1.9, 2.8);
  r3.translate(0, lift, 0);
  r3.rotateY(-car.nose - (calm ? 0 : car.spin * car.spun * Math.PI * 2));
  if (!calm && car.y > 0) r3.rotateX(clamp(car.vy * 0.03, -0.2, 0.2));

  const wheel = WHEELS[stage];
  CORNERS.forEach(([side, back], i) => {
    r3.push();
    r3.translate(side, WHEEL, back);
    if (i < 2) r3.rotateY(-pose.steer);
    r3.rotateX(-pose.wheel);
    r3.rotateZ(Math.PI / 2);
    if (stage === 'gold') {
      r3.glow(0.2);
      r3.scale(1.2);
    }
    r3.mesh(wheelMesh(), 0, 0, 0, wheel);
    r3.box(0, 0, 0, 0.12, 0.28, 0.46, stage === 'gold' ? PAINT.red : PAINT.cream, 0); // a spoke shows that it turns
    r3.pop();
  });

  r3.translate(0, 0.42, 0);
  if (!calm) {
    r3.rotateZ(pose.lean);
    const wide = 1 / Math.sqrt(pose.tall);
    r3.scale(wide, pose.tall, wide);
  }
  // The bathtub: its belly, its rim, its water.
  r3.material('enamel');
  r3.box(0, 0.3, 0, 1.42, 0.66, 2.36, PAINT.mint, 0.26);
  r3.box(0, 0.64, 0, 1.64, 0.15, 2.6, PAINT.cream, 0.07);
  r3.box(0, 0.69, 0, 1.26, 0.09, 2.2, PAINT.azure, 0);
  // Its tap, at the front: the nose of the car.
  r3.material('satin');
  r3.box(0, 0.92, -1.12, 0.16, 0.5, 0.16, PAINT.gold, 0);
  r3.box(0, 1.12, -0.96, 0.16, 0.14, 0.42, PAINT.gold, 0);

  if (car.boost > 0 && !calm) {
    const gold = pose.strength === 1;
    const long = (gold ? 0.7 + 0.35 * car.flame : 0.55) * (0.75 + 0.25 * Math.sin(pose.clock * 70)) * Math.min(1, car.boost * 3);
    r3.glow(0.25);
    for (const side of [-0.42, 0.42]) {
      r3.push();
      r3.translate(side, 0.2, 1.18 + long / 2);
      r3.rotateZ(Math.PI / 4);
      r3.box(0, 0, 0, 0.26, 0.26, long, gold ? PAINT.gold : PAINT.cream, 0);
      r3.box(0, 0, long * 0.35, 0.16, 0.16, long, gold ? PAINT.red : PAINT.sand, 0);
      r3.pop();
    }
  }
  r3.pop();

  if (calm) return;
  r3.push();
  r3.glow(0.2);
  for (const { x: bx, y: by, z: bz, size, life, color } of pose.bits) {
    const now = size * Math.min(1, life * 6);
    r3.box(bx, by, bz, now, now, now, color, 0);
  }
  r3.pop();
}
