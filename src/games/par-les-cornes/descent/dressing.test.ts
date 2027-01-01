// When the files of the riders come late, in the middle of the race.
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import type { Renderer3D } from '../../../gl3d/types';
import { LEVELS } from '../levels';
import { createRace, idle, step } from '../race';
import { RIDER_IDS } from '../riders';
import { track } from '../testHands';
import { createPlay } from './play';
import { parseCar } from './rig';
import type { Rigs } from './rigs';

const rig = (name: string) => { const bytes = gunzipSync(readFileSync(`${import.meta.dirname}/assets/rider-${name}.car`)); return parseCar(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer); };
const rigs: Rigs = { board: { near: rig('board-near'), far: rig('board-far') }, skis: { near: rig('ski-near'), far: rig('ski-far') } };

it('changes no rider near by while the person is in the air, then under a cloud of snow, whatever moves are reduced', () => {
  for (const reducedMotion of [false, true]) {
    const race = createRace(track(), RIDER_IDS, 3, LEVELS.tranquille), [me] = race.riders, play = createPlay(race, 0);
    let plain = 0, mist = 0, cores = 0, dressed = 0;
    const marks: Partial<Renderer3D> = {
      width: 390, height: 700, level: 'high', reducedMotion, sphere: () => void plain++,
      still(name) { if (name.startsWith('rider-')) dressed++; },
      halo(_x, _y, _z, size, color, kind) {
        if (kind === 'mist') mist++;
        if (kind === undefined && size >= 2.8 && color[3] === 1) cores++;
      },
    };
    const r3 = new Proxy(marks, { get: (target, key) => target[key as keyof Renderer3D] ?? (() => {}) }) as unknown as Renderer3D;
    const draw = (files?: Rigs) => { plain = mist = cores = dressed = 0; play.draw(r3, 1 / 60, 0, files, undefined); return { plain, mist, cores, dressed }; };
    const ride = () => { step(race, [idle(), ...race.riders.slice(1).map(() => null)]); play.step(reducedMotion); };
    for (let i = 0; i < 60 * 60 && !(me.air && me.hang > 0.6); i++) ride();
    expect(me.air).toBe(true);
    // The others come near, to be seen by the eye.
    for (const [i, r] of race.riders.entries()) if (i) Object.assign(r, { x: me.x + (i - 2.5) * 1.2, y: me.y, z: me.z, way: me.way, s: me.s });
    const before = draw().plain;
    expect(before).toBe(race.riders.length);
    // The clothes are cut while the flight lasts, a little in each frame: nobody puts them on.
    for (let i = 0; i < 400; i++) expect(draw(rigs).plain).toBe(before);
    for (let i = 0; i < 600 && me.air; i++) ride();
    expect(me.air).toBe(false);
    const quiet = draw(rigs);
    expect(quiet.plain).toBe(0);
    expect(quiet.mist).toBeGreaterThanOrEqual(20);
    expect(quiet.cores).toBeGreaterThanOrEqual(2);
    expect(quiet.dressed).toBe(0);
    for (let i = 0; i < 8; i++) { ride(); draw(rigs); }
    expect(dressed).toBeGreaterThan(0);
  }
});
