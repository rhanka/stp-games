/** The rewards as things to look at: a model in the scene, a picture in the flat view. Each one is made when it is first shown. */
import type { Color, Renderer } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';
import { HAT_PAINT, HATS, wearing } from './art/hats';
import { furniture } from './art/furniture';
import { drawModel, type Model, paint, type Paint } from './art/model';
import { build, buildRig, type BuiltRig, createPose, drawRig, type Look, paintRig, type Twin } from './art/twin';
import { PATH, type Reward, type TrailId } from './path';
import type { Tones } from './tones';
import { drawTrail, drawTrail3D } from './trails';
import { drawSprite, type Painted, pictureOf } from './view';
import { worldOf } from './worlds';

/** Specks that stand for a trail. */
const SPECKS = 7;
const STANDING = createPose();

/** A trail shown on the spot: its specks rise and turn around the middle, one after the other. `clock` 0 is the still picture. */
export function drawWake(r3: Renderer3D, id: TrailId, size: number, clock: number, dark: Color | null): void {
  for (let i = 0; i < SPECKS; i++) {
    const age = (clock / 2.2 + i / SPECKS) % 1;
    const angle = i * 2.4 + clock * 0.5;
    const reach = size * (0.3 + 0.35 * age);
    const wide = size * 0.24 * Math.min(1, age * 6, (1 - age) * 3);
    if (wide > 0.01) drawTrail3D(r3, id, i % 2 === 1, Math.cos(angle) * reach, size * (0.15 + 0.85 * age), Math.sin(angle) * reach, wide, i + clock * 1.5, dark);
  }
}

/** The same in the flat view, around the middle `x`, `y` of the feet. */
export function drawFlatWake(r: Renderer, id: TrailId, x: number, y: number, size: number, clock: number, dark: Color | null): void {
  for (let i = 0; i < SPECKS; i++) {
    const age = (clock / 2.2 + i / SPECKS) % 1;
    const wide = size * 0.24 * Math.min(1, age * 6, (1 - age) * 3);
    if (wide > 0.5) drawTrail(r, id, i % 2 === 1, x + Math.cos(i * 2.4) * size * (0.3 + 0.35 * age), y - size * (0.15 + 0.85 * age), wide, i + clock, dark);
  }
}

const paintOf = (reward: Reward): Paint =>
  reward.type === 'hat' ? HAT_PAINT : reward.type === 'thing' ? furniture.art!.paint : reward.type === 'world' ? worldOf(reward.id).paint : {};
const twinOf = (reward: Reward): Twin | null =>
  reward.type === 'hat' ? HATS[reward.id] : reward.type === 'thing' ? furniture.art!.things[reward.id] : reward.type === 'world' ? worldOf(reward.id).blocks[3] : null;

/** Size that fits a thing on a stone of the path. */
function sizeOf(reward: Reward): number {
  if (reward.type === 'hat') return 1;
  if (reward.type === 'hero') return 0.62;
  if (reward.type !== 'thing') return 0.6;
  let most = 0.5;
  for (const [, , x, , z, a] of furniture.art!.things[reward.id].soft) most = Math.max(most, Math.abs(x) + a / 2, Math.abs(z) + a / 2);
  return Math.min(0.9, 0.42 / most);
}
/** What hangs on a wall has its middle at the height of the hook. */
const liftOf = (reward: Reward): number => (reward.type === 'thing' && furniture.art!.things[reward.id].at[1] > 0.6 ? 0.3 : 0);

interface Gift {
  model: Model | null;
  rig: BuiltRig | null;
  picture: Painted | null;
  size: number;
  lift: number;
}

export interface Gifts {
  /** Call it when the theme changes: everything is painted again. */
  retone(tones: Tones): void;
  /** The reward of a step of the path, on the origin of the group. Dark until the step is reached. */
  draw3d(r3: Renderer3D, step: number, open: boolean, turn: number, clock: number): void;
  draw(r: Renderer, step: number, open: boolean, x: number, y: number, cube: number, clock: number): void;
}

export function createGifts(look: Look): Gifts {
  const gifts: (Gift | undefined)[] = [];
  let tones: Tones;
  const dark = () => tones.shade;
  /** Only to make a gift: a frame that shows one again allocates nothing. */
  const colorsOf = (reward: Reward, open: boolean) =>
    open ? tones.heroColor(reward.type === 'hero' ? wearing(reward.id, null).paint : paintOf(reward)) : dark;
  const find = (step: number, open: boolean, flat: boolean): Gift => {
    const key = step * 2 + (open ? 1 : 0);
    const { reward } = PATH[step];
    const gift = (gifts[key] ??= { model: null, rig: null, picture: null, size: sizeOf(reward), lift: liftOf(reward) });
    if (reward.type === 'trail') return gift;
    if (flat) {
      gift.picture ??= pictureOf(reward.type === 'hero' ? wearing(reward.id, null).rig : twinOf(reward)!, 'down', colorsOf(reward, open), tones.shade);
    } else if (reward.type === 'hero') {
      if (!gift.rig) paintRig((gift.rig = buildRig(wearing(reward.id, null).rig, look)), colorsOf(reward, open));
    } else if (!gift.model) {
      paint((gift.model = build(twinOf(reward)!, look)), colorsOf(reward, open));
    }
    return gift;
  };
  return {
    retone(next) {
      tones = next;
      gifts.length = 0;
    },
    draw3d(r3, step, open, turn, clock) {
      const { reward } = PATH[step];
      if (reward.type === 'trail') {
        drawWake(r3, reward.id, 0.55, clock, open ? null : tones.shade);
        return;
      }
      if (reward.type === 'thing' && !furniture.art) return;
      const { model, rig, size, lift } = find(step, open, false);
      r3.push();
      r3.translate(0, lift, 0);
      r3.rotateY(turn);
      r3.scale(size);
      if (rig) drawRig(r3, rig, STANDING);
      else drawModel(r3, model!);
      r3.pop();
    },
    draw(r, step, open, x, y, cube, clock) {
      const { reward } = PATH[step];
      if (reward.type === 'trail') drawFlatWake(r, reward.id, x, y, cube * 7, clock, open ? null : tones.shade);
      else if (reward.type !== 'thing' || furniture.art) drawSprite(r, find(step, open, true).picture!, x, y, cube);
    },
  };
}
