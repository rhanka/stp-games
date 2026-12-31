import { expect, it } from 'vitest';
import { apart, eyeAt, LEAST, TOP } from '../../../bench/bench';
import { linesOf } from '../../../bench/engraving';
import { darkTestTheme } from '../../../core/testing';
import { project } from '../../../gl3d/picking';
import { Scene } from '../../../gl3d/scene';
import { createStageCamera, fitPose, type Pose } from '../../../gl3d/stage';
import type { MutableVec3, Vec3 } from '../../../gl3d/types';
import type { Scenario } from '../../../narrative/format';
import { offersOn } from '../../../narrative/gestures/Bench';
import { fromPosition, offers, toPosition, truths } from '../../../narrative/rules';
import data from '../scenario.json';
import { look } from './inventory';
import { sceneStats } from '../../../gl3d/testing';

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

/** The free part of the view, from bench.css: what the bar, the words and the foot leave to the thing. */
const SIZES = [[320, 568], [360, 640], [412, 915], [568, 320], [740, 360], [1024, 768], [1280, 800]] as const;
const freeOf = (width: number, height: number) => {
  if (width <= height) {
    const view = { width, height: height * (height <= 640 ? 0.32 : 0.4) };
    return { view, free: { x: 12, y: 56, width: width - 24, height: view.height - 72 } };
  }
  const words = height <= 480 ? Math.min(320, width * 0.42) + 80 : Math.min(368, width * 0.4) + 32;
  return { view: { width, height }, free: { x: 24, y: 52, width: width - 24 - words, height: height - 52 - 84 } };
};

/** What is done in the other room brings the crank back to the bench. */
const HALL = ['mettre-ampoule', 'brancher'];
/** Every set of steps that a round can have on one face, from rounds played at random, always the same ones. */
const together = () => {
  const scenario = data as unknown as Scenario;
  const sets = new Map<string, { thing: string; face: number; steps: string[] }>();
  let seed = 7;
  const chance = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let round = 0; round < 60; round++) {
    let play = fromPosition(scenario, JSON.stringify({ version: scenario.version, log: ['entrer', 'hall'], at: 'etabli' }));
    expect([play.at, truths(play).has('hall')]).toEqual(['etabli', true]);
    for (;;) {
      const has = (id: string) => truths(play).has(id);
      for (const thing of things) for (let face = 0; face <= TOP; face++) {
        const steps = offersOn(offers(play), thing, face, has).map(({ step }) => step.id);
        if (steps.length) sets.set(`${face} ${steps}`, { thing: thing.id, face, steps });
      }
      const { log, ...rest } = JSON.parse(toPosition(play)) as { log: string[] };
      const next = [...all, ...HALL].filter((id) => !has(id)).map((id) => ({ id, order: chance() })).sort((a, b) => a.order - b.order)
        .map(({ id }) => fromPosition(scenario, JSON.stringify({ ...rest, log: [...log, id] }))).find((one) => one.log.length > play.log.length && one.at === 'etabli');
      if (!next) break;
      play = next;
    }
  }
  return [...sets.values()];
};

const cameraOn = (thing: string, face: number, { view, free } = { view: VIEW, free: { x: 12, y: 56, width: 336, height: 224 } }) => {
  const { size: [w, h, d] } = look.things[thing];
  const round = Math.hypot(w, d) * 0.9;
  const pose: Pose = { ...eyeAt(look.things[thing], face), lens: 0.085, scale: 1, x: 0, y: 0 };
  fitPose(pose, [-round, round].flatMap((x) => [0, h].flatMap((y) => [-1, 1].map((z): Vec3 => [x, y, z * round * 0.6]))), free);
  return createStageCamera(view, pose);
};

it('keeps the places of one face in sight, and far enough from each other for a finger, on every screen', () => {
  const sets = together();
  expect(new Set(sets.flatMap(({ steps }) => steps))).toEqual(new Set(all)); // the rounds meet every step
  for (const [width, height] of SIZES) for (const { thing, face, steps } of sets) {
    const { view, free } = freeOf(width, height);
    const camera = cameraOn(thing, face, { view, free });
    const parts = steps.map((step) => {
      const at: MutableVec3 = [0, 0, 0];
      expect(project(camera, ...look.things[thing].at[step], at), step).toBe(true);
      return at;
    });
    const points = apart(parts, free);
    for (const [i, [x, y]] of points.entries()) {
      const name = `${steps[i]} at ${width} x ${height}`;
      expect(x >= free.x - 1 && x <= free.x + free.width + 1 && y >= free.y - 1 && y <= free.y + free.height + 1, `${name}: ${x}, ${y}`).toBe(true);
      expect(Math.hypot(x - parts[i][0], y - parts[i][1]), `${name}, to its part`).toBeLessThan(LEAST * 1.5);
      for (const [j, q] of points.slice(i + 1).entries()) expect(Math.hypot(x - q[0], y - q[1]), `${name} and ${steps[i + 1 + j]}`).toBeGreaterThanOrEqual(LEAST);
    }
  }
});

it('stays within the budget of a scene, closed, half open and open: 40 calls and 60,000 triangles', () => {
  for (const { id } of things) for (const share of [0, 0.5, 1]) {
    const scene = new Scene({ view: VIEW, theme: darkTestTheme, reducedMotion: false });
    scene.begin(cameraOn(id, 0));
    look.draw(scene, id, look.places(() => true).map(() => share));
    const { drawCalls, triangles } = sceneStats(scene);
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
