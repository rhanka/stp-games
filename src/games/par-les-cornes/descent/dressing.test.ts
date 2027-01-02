// Only dressed meshes may appear on the title or the mountain.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { half } from '../../../gl3d/bake';
import { MODEL_FLOATS } from '../../../gl3d/scene';
import type { Renderer3D } from '../../../gl3d/types';
import { LEVELS } from '../levels';
import { createRace, stand } from '../race';
import { RIDER_IDS } from '../riders';
import { createShow } from '../show';
import { track } from '../testHands';
import { createPlay } from './play';
import { JOINTS, parseCar, RIDER_PAGE } from './rig';
import type { Rigs } from './rigs';
import { createWardrobe } from './wardrobe';

const rig = (name: string) => { const bytes = gunzipSync(readFileSync(`${import.meta.dirname}/assets/rider-${name}.car`)); return parseCar(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer); };
const rigs: Rigs = { board: { near: rig('board-near'), far: rig('board-far') }, skis: { near: rig('ski-near'), far: rig('ski-far') } };
const centre = { angle: 0, place: 0, size: 1 };

it('keeps both the body and sewn gear on a vertex-colour page, with valid joint pairs at every distance', () => {
  // Textures use -1, -3 and -4 in atlasShaders, and -5 is the mountain strip.
  expect([-1, -3, -4, -5]).not.toContain(RIDER_PAGE);
  const valid = new Set(Array.from({ length: JOINTS }, (_, i) => half(i)));
  const clothes = createWardrobe(() => rigs);
  for (const id of RIDER_IDS) for (const detail of ['near', 'middle', 'far'] as const) {
    while (!clothes.prepare([[id, detail]])) { /* finish this outfit */ }
    const { vertices, indices } = clothes.copy(id, detail)!.rig.model;
    const words = new Uint16Array(vertices.buffer, vertices.byteOffset, vertices.length * 2);
    expect(indices.length).toBeGreaterThan(0);
    for (const index of indices) {
      const v = index * MODEL_FLOATS, at = 2 * v + 16;
      if (!Number.isFinite(vertices[v] + vertices[v + 1] + vertices[v + 2]) ||
        !valid.has(words[at]) || !valid.has(words[at + 2]) || words[at + 1] > half(1) || words[at + 3] !== half(RIDER_PAGE)) {
        throw Error(`Bad ${id} ${detail} vertex ${index}`);
      }
    }
  }
});

it.each([false, true])('draws only dressed riders, even with late files (reduced motion: %s)', (reducedMotion) => {
  let available = false;
  const clothes = createWardrobe(() => available ? rigs : undefined), show = createShow(clothes);
  let drawn: string[] = [];
  let root: Float32Array | undefined;
  const spy = {
    width: 412, height: 915, level: 'high', reducedMotion,
    sphere() { throw new Error('An undressed rider was drawn'); },
    box(_x: number, _y: number, _z: number, width: number) {
      // Only the small flakes use a primitive box in the race or on the title.
      expect(width).toBeLessThan(.03);
    },
    still(name: string, bake: () => { joints?: Float32Array }) {
      if (/^(rider|show)-/.test(name)) drawn.push(name);
      if (name === 'rider-0-0') root = bake().joints?.slice(0, 12);
    },
  };
  const r3 = new Proxy(spy, { get: (target, key) => target[key as keyof typeof spy] ?? (() => {}) }) as unknown as Renderer3D;
  function start(hero = RIDER_IDS[0]) {
    const race = createRace(track(), [hero, ...RIDER_IDS.filter((id) => id !== hero)], 3, LEVELS.tranquille);
    const play = createPlay(race, 0, clothes);
    const draw = (stamp: number, dt = 1 / 60) => { drawn = []; play.draw(r3, dt, stamp, undefined); };
    return { race, play, draw };
  }

  show.draw3d(r3, { qui: 'sacha' }, centre);
  expect(drawn).toEqual([]);
  const first = start();
  for (let i = 0; i < 10; i++) first.draw(i * 17);
  expect(first.play.dressed).toBe(false);
  expect(drawn).toEqual([]);

  available = true;
  for (let i = 0; i < 2000 && !first.play.dressed; i++) first.draw(i * 17, 0);
  expect(first.play.dressed).toBe(true);
  expect(drawn).toHaveLength(5);
  const initial = root;
  expect(initial).toBeDefined();
  first.draw(1000);
  expect(root).toEqual(initial);
  expect(r3.busy).toBe(false);
  const me = first.race.riders[0];
  me.air = true;
  first.draw(1017);
  expect(r3.busy).toBe(true);
  me.air = false;
  const { ways, length } = first.race.track;
  stand(first.race, 0, { way: ways.length - 1, s: length - 90, vs: 20 });
  first.draw(1034);
  expect(r3.busy).toBe(true);

  for (const hero of [RIDER_IDS[0], RIDER_IDS[4]]) {
    const next = start(hero);
    for (let i = 0; i < 2000 && !next.play.dressed; i++) next.draw(i * 17);
    expect(next.play.dressed).toBe(true);
    for (const [i, rider] of next.race.riders.entries()) if (i) stand(next.race, i, { s: rider.s + 30 });
    next.draw(1000);
    expect(drawn).toEqual(['rider-0-0', 'rider-1-1', 'rider-2-1', 'rider-3-1', 'rider-4-1']);
    drawn = [];
    show.draw3d(r3, { qui: hero }, centre);
    expect(drawn).toEqual([`show-${hero}`]);
  }
  show.dispose?.();
});
