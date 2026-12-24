import { expect, it } from 'vitest';
import { eyeAt, TOP } from '../../../bench/bench';
import { linesOf } from '../../../bench/engraving';
import { darkTestTheme } from '../../../core/testing';
import { project } from '../../../gl3d/picking';
import { Scene } from '../../../gl3d/scene';
import { createStageCamera, fitPose, type Pose } from '../../../gl3d/stage';
import type { MutableVec3, Vec3 } from '../../../gl3d/types';
import type { Scenario } from '../../../narrative/format';
import data from '../scenario.json';
import { look } from './inventory';

const things = (data as unknown as Scenario).play!.benches!.etabli;
const all = things.flatMap(({ on }) => Object.keys(on));
const VIEW = { width: 360, height: 296 };

it('has each thing of the story, and a place for each of its steps', () => {
  expect(Object.keys(look.things)).toEqual(things.map(({ id }) => id));
  for (const { id, on } of things) expect(Object.keys(look.things[id].at).sort(), id).toEqual(Object.keys(on).sort());
});

it('moves a part for each step that changes a thing, and none for what is only read', () => {
  const nothing = look.places(() => false);
  expect(nothing.every((value) => value === 0)).toBe(true);
  for (const { on } of things) for (const [step, { until }] of Object.entries(on)) {
    if (until === step) expect(look.places((id) => id === step), step).not.toEqual(nothing);
  }
});

/** All that has to be done before this step. */
const waitsFor = (step: string): string[] => ((data.scenes[1].steps as { id: string; needs?: string[] }[]).find(({ id }) => id === step)?.needs ?? []).flatMap((id) => [id, ...waitsFor(id)]);

const cameraOn = (thing: string, face: number) => {
  const { size: [w, h, d] } = look.things[thing];
  const round = Math.hypot(w, d) * 0.9;
  const pose: Pose = { ...eyeAt(look.things[thing], face), lens: 0.085, scale: 1, x: 0, y: 0 };
  fitPose(pose, [-round, round].flatMap((x) => [0, h].flatMap((y) => [-1, 1].map((z): Vec3 => [x, y, z * round * 0.6]))), { x: 12, y: 56, width: 336, height: 224 });
  return createStageCamera(VIEW, pose);
};

it('keeps the places of one face in sight, and far enough from each other for a finger', () => {
  for (const { id, on } of things) for (let face = 0; face <= TOP; face++) {
    const camera = cameraOn(id, face);
    // Two steps that are never there together can have the same place.
    const seen = Object.entries(on).filter(([, one]) => one.face === face).map(([step]) => {
      const at: MutableVec3 = [0, 0, 0];
      expect(project(camera, ...look.things[id].at[step], at), step).toBe(true);
      expect(at[0] > 8 && at[0] < VIEW.width - 8 && at[1] > 8 && at[1] < VIEW.height - 8, `${step} at ${at}`).toBe(true);
      return [step, at] as const;
    });
    for (const [i, [a, p]] of seen.entries()) for (const [b, q] of seen.slice(i + 1)) {
      if (waitsFor(a).includes(b) || waitsFor(b).includes(a)) continue;
      expect(Math.hypot(p[0] - q[0], p[1] - q[1]), `${a} and ${b}`).toBeGreaterThan(24);
    }
  }
});

it('stays within the budget of a scene, closed, half open and open: 40 calls and 60,000 triangles', () => {
  for (const { id } of things) for (const share of [0, 0.5, 1]) {
    const scene = new Scene({ view: VIEW, theme: darkTestTheme, reducedMotion: false });
    scene.begin(cameraOn(id, 0));
    look.draw(scene, id, look.places(() => true).map(() => share));
    const { drawCalls, triangles } = scene.stats();
    expect(drawCalls, `${id}, calls`).toBeLessThanOrEqual(40);
    expect(triangles, `${id}, triangles`).toBeLessThanOrEqual(60_000);
    expect(scene.depth).toBe(0);
    expect(look.lamps(id, look.places(() => true).map(() => share)).length).toBeLessThanOrEqual(1);
  }
});

it('knows each letter that is engraved', () => {
  for (const letter of 'N04171961L4K2-E4L2K3-E11927SECOURS19381952CODE') expect(linesOf(letter, 1).length, letter).toBeGreaterThan(0);
  expect(all.length).toBe(new Set(all).size);
});
