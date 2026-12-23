import { describe, expect, it } from 'vitest';
import { createRecordingRenderer3D } from '../../../gl3d/testing';
import { createIsometricCamera } from '../../../gl3d/camera';
import { HERO_IDS, type HeroId } from '../heroes';
import { heightOf, type Moment, poseHero } from '../motion';
import { HERO_ART } from './heroes';
import { readPaint } from './model';
import { buildRig, createPose, drawRig, type Look, paintRig } from './twin';
import { readVoxels, type Sprite, spriteOf } from './voxels';

const camera = createIsometricCamera({ width: 100, height: 100 }, { show: { width: 2, height: 2, depth: 2 } });
const REST: Moment = { air: -1, landed: 9, waited: 0, end: -1, water: false, push: 1 };

function draw(id: HeroId, look: Look, moment: Moment) {
  const { rig, paint } = HERO_ART[id];
  const built = buildRig(rig, look);
  paintRig(built, (letter) => readPaint([paint], letter));
  const pose = createPose();
  poseHero(pose, id, moment);
  const r3 = createRecordingRenderer3D();
  r3.record({
    render3d(r) {
      r.begin(camera);
      drawRig(r, built, pose);
    },
  });
  return r3;
}

describe.each(HERO_IDS)('hero %s', (id) => {
  it.each(['doux', 'pixels'] as const)('stands on the ground, inside its cell, within its budget: %s', (look) => {
    const r3 = draw(id, look, REST);
    const shapes = r3.shapes();
    expect(r3.stats().triangles).toBeLessThan(look === 'doux' ? 5000 : 800);
    for (const { position, size } of shapes) {
      // The sizes are those before a scale, so a shape can only be a little larger than this.
      expect(position[1] + 0.02).toBeGreaterThan(0);
      expect(Math.abs(position[0])).toBeLessThan(0.62);
      expect(Math.abs(position[2])).toBeLessThan(0.62);
      if (look === 'pixels') expect(position[1] - size[1] / 2).toBeGreaterThan(-0.001);
    }
    expect(Math.max(...shapes.map(({ position }) => position[1]))).toBeLessThan(1.6);
  });

  it('has its own hop, gesture and rest, which calm down at both ends', () => {
    const picture = (moment: Partial<Moment>) => JSON.stringify(draw(id, 'doux', { ...REST, ...moment }).shapes());
    const still = picture({});
    expect(picture({ air: 0.4 })).not.toBe(still);
    expect(picture({ waited: 1 })).toBe(still);
    expect(picture({ waited: 2 })).not.toBe(still);
    expect(picture({ waited: 4 })).toBe(still);
    expect(picture({ landed: 0.05 })).not.toBe(still);
    expect(picture({ end: 1 })).not.toBe(still);
    expect(picture({ end: 1 })).not.toBe(picture({ end: 0.4 }));
    expect(heightOf(id, 0)).toBeCloseTo(0);
    expect(heightOf(id, 1)).toBeCloseTo(0);
    expect(heightOf(id, 0.5)).toBeGreaterThan(0.25);
  });
});

it('has eight outlines that differ from the back, where the player sees them', () => {
  const outline = (id: HeroId) => {
    const { body, head, limb, top } = HERO_ART[id].rig;
    const sprite: Sprite = spriteOf(readVoxels([body, head, limb, top].flatMap((part) => part?.cubes ?? [])), 'up');
    const cells = new Set<string>();
    for (let i = 0; i < sprite.runs.length; i += 4) {
      const [x, y, width, height] = sprite.runs.subarray(i, i + 4);
      for (let cx = x; cx < x + width; cx++) for (let cy = Math.round(y / 0.42); cy < Math.round((y + height) / 0.42); cy++) cells.add(`${cx} ${cy}`);
    }
    return cells;
  };
  const all = HERO_IDS.map((id) => [id, outline(id)] as const);
  for (const [a, one] of all) {
    for (const [b, other] of all) {
      if (a >= b) continue;
      const common = [...one].filter((cell) => other.has(cell)).length;
      expect(common / (one.size + other.size - common), `${a} and ${b}`).toBeLessThan(0.8);
    }
  }
});
