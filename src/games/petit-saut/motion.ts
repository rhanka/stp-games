/** How each hero hops, waits and gives up. The pose depends only on what happens now, so a still picture is always the same. */
import { type Pose, resetPose } from './art/twin';
import type { HeroId } from './heroes';

export interface Moment {
  /** From 0 to 1 in the air, -1 on the ground. */
  air: number;
  /** Seconds since the last landing. */
  landed: number;
  /** Seconds without a move. */
  waited: number;
  /** From 0 to 1 once the round is over, -1 before. */
  end: number;
  water: boolean;
  /** 1 when the cart comes from the left, -1 from the right. */
  push: 1 | -1;
}

/** Seconds of the squash after a landing. */
const SQUASH = 0.2;
/** Seconds before the first idle gesture, then between two of them. */
const PATIENCE = 1.6;
const EVERY = 3.4;
const GESTURE = 1.2;

interface Style {
  /** Metres at the top of a hop. */
  height: number;
  /** How much the body stretches in the air, then flattens on the ground. */
  spring: number;
}

const STYLES: Readonly<Record<HeroId, Style>> = {
  herisson: { height: 0.42, spring: 0.2 },
  lapin: { height: 0.62, spring: 0.24 },
  tortue: { height: 0.3, spring: 0.12 },
  girafe: { height: 0.4, spring: 0.14 },
  cactus: { height: 0.46, spring: 0.1 },
  flamant: { height: 0.5, spring: 0.18 },
  pieuvre: { height: 0.48, spring: 0.34 },
  bonhomme: { height: 0.4, spring: 0.16 },
};

const TURN = Math.PI * 2;
const wave = (t: number) => Math.sin(Math.PI * t);
/** Out and back several times, calm at both ends. */
const wiggle = (t: number, times: number) => Math.sin(TURN * times * t) * wave(t);
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
/** Goes a little too far, then settles on 1. */
const settle = (t: number) => 1 - Math.cos(t * TURN * 1.5) * (1 - t) ** 2;

export const heightOf = (hero: HeroId, air: number): number => (air < 0 ? 0 : wave(air) * STYLES[hero].height);

/** Writes the pose of a hero that looks along +x in its own space. */
export function poseHero(pose: Pose, hero: HeroId, moment: Moment): void {
  resetPose(pose);
  const { air, landed, waited, end } = moment;
  if (end >= 0) {
    giveUp(pose, hero, end, moment);
    return;
  }
  const { spring } = STYLES[hero];
  if (air >= 0) {
    pose.tall = 1 + spring * wave(air);
    pose.wide = 1 / Math.sqrt(pose.tall);
    fly(pose, hero, air);
  } else if (landed < SQUASH) {
    const t = landed / SQUASH;
    pose.tall = 1 - spring * 1.3 * Math.cos(t * Math.PI * 1.5) * (1 - t);
    pose.wide = 1 / Math.sqrt(pose.tall);
  } else if (waited > PATIENCE) {
    const t = ((waited - PATIENCE) % EVERY) / GESTURE;
    if (t < 1) wait(pose, hero, t);
  }
}

function fly(pose: Pose, hero: HeroId, air: number): void {
  const { body, head, limb, top } = pose;
  const up = wave(air);
  /** Nose up on the way up, down on the way down. */
  const lean = Math.cos(Math.PI * air);
  switch (hero) {
    case 'herisson':
      body.pitch = 0.28 * lean;
      break;
    case 'lapin':
      body.pitch = 0.2 * lean;
      limb.pitch = 0.25 + 0.75 * up; // the ears stay behind
      break;
    case 'tortue':
      body.roll = 0.35 * Math.sin(TURN * air);
      limb.pitch = 0.6 * lean;
      head.x = 0.07 * up;
      break;
    case 'girafe':
      body.pitch = 0.16 * lean;
      head.pitch = 0.42 * Math.sin(TURN * air);
      break;
    case 'cactus':
      body.yaw = TURN * smooth(air);
      break;
    case 'flamant':
      body.pitch = -0.4 * up;
      head.pitch = 0.3 * up;
      break;
    case 'pieuvre':
      limb.roll = -0.7 * up;
      limb.y = 0.05 * up;
      break;
    case 'bonhomme':
      head.y = 0.2 * up;
      top.y = 0.14 * up;
      limb.roll = -0.9 * up;
      break;
  }
}

function wait(pose: Pose, hero: HeroId, t: number): void {
  const { body, head, limb, top } = pose;
  switch (hero) {
    case 'herisson': // sniffs the air
      body.pitch = 0.16 * wave(t) + 0.05 * wiggle(t, 5);
      break;
    case 'lapin': // turns one ear, then the other
      limb.roll = 0.4 * wiggle(t, 2);
      limb.pitch = 0.5 * wave(t);
      head.pitch = 0.06 * wiggle(t, 6);
      break;
    case 'tortue': // looks around
      head.x = 0.1 * wave(t);
      head.yaw = 0.7 * wiggle(t, 1);
      break;
    case 'girafe': // draws a circle with its neck
      head.roll = 0.28 * wiggle(t, 1);
      head.pitch = -0.3 * wave(t);
      break;
    case 'cactus': // stretches its arms
      limb.y = 0.09 * Math.abs(wiggle(t, 2));
      body.roll = 0.1 * wiggle(t, 2);
      break;
    case 'flamant': // bows
      head.pitch = -0.9 * wave(t);
      break;
    case 'pieuvre': // breathes in
      pose.tall = 1 + 0.16 * wiggle(t, 2);
      pose.wide = 1 / Math.sqrt(pose.tall);
      limb.roll = -0.35 * wave(t);
      break;
    case 'bonhomme': // lifts its hat
      top.y = 0.22 * wave(t);
      top.pitch = 0.4 * wave(t);
      limb.roll = -0.5 * wave(t);
      break;
  }
}

/** Nobody is hurt: each hero has its own way of taking a break, and the last picture stays. */
function giveUp(pose: Pose, hero: HeroId, t: number, { push }: Moment): void {
  const { body, head, limb, top } = pose;
  const early = clamp01(t * 2.2);
  const settled = settle(clamp01(t * 1.4));
  switch (hero) {
    case 'herisson': // rolls up in a ball
      pose.ball = 1;
      pose.centre = 0.36;
      body.pitch = -TURN * smooth(t);
      break;
    case 'lapin': // lies on its back, the ears flat
      pose.centre = 0.3;
      body.roll = Math.PI * settled * push;
      body.y = 0.35 * wave(early);
      limb.pitch = 1.3 * settled;
      break;
    case 'tortue': // goes in and spins like a top
      head.size = 1 - 0.99 * early;
      limb.size = 1 - 0.99 * early;
      body.y = -0.08 * early;
      body.yaw = TURN * 3 * smooth(t) * push;
      break;
    case 'girafe': // sits down, and the neck makes a wave
      body.y = -0.3 * settled;
      head.pitch = -1.15 * settled + 0.6 * wiggle(t, 3);
      body.roll = 0.1 * wiggle(t, 2);
      break;
    case 'cactus': // falls asleep, and a big flower opens
      body.pitch = 0.32 * settled;
      top.size = 1 + 1.4 * settled;
      limb.roll = 0.5 * settled;
      break;
    case 'flamant': // hides its head in the ground
      body.pitch = -0.35 * settled;
      head.pitch = -2.35 * settled;
      body.yaw = 0.3 * wiggle(t, 3);
      break;
    case 'pieuvre': // flat like a pancake
      pose.tall = 1 - 0.62 * settled;
      pose.wide = 1 + 0.26 * settled;
      limb.roll = -0.3 * settled;
      break;
    case 'bonhomme': // the head goes for a walk without the body
      head.x = 0.5 * settled;
      head.y = -0.72 * smooth(early) + 0.25 * wave(early);
      head.yaw = TURN * smooth(t);
      limb.roll = -1.1 * settled;
      break;
  }
}
