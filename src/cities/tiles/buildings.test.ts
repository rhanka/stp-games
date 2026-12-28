import { describe, expect, it } from 'vitest';
import { MODEL_FLOATS } from '../engine';
import { chance, Mason } from '../mason';
import { TODAY } from '../themes/today';
import { drawBuildings, facadeStoreys, FACADE_STYLE_STEP, identity, STOREFRONT_SEED } from './buildings';
import { parkingFits } from './streetLife';
import { streetsOf } from './streets';
import { readTile, tileHeader } from './tile';

describe('street frontages', () => {
  it('fits whole window rows under the eaves, with a varied ground floor', () => {
    const tall = facadeStoreys(19.8, 0);
    const narrow = facadeStoreys(19.8, 3);
    expect(tall.ground).not.toBe(narrow.ground);
    for (const { ground, storey, floors } of [tall, narrow]) {
      expect(ground + storey * floors).toBeCloseTo(19.8);
      expect(storey).toBeGreaterThan(2.5);
    }
  });

  it('excludes lap streets from kerb parking, even on wide boulevards', () => {
    expect(parkingFits({ lap: true, width: 20 }, 1)).toBe(false);
    expect(parkingFits({ lap: false, width: 20 }, 1)).toBe(true);
  });

  it('keeps every window centred on its bay even after packing its shopfront seed', () => {
    const address = [17, 66385, 45085] as const;
    const tile = readTile({
      ...tileHeader(address), crossings: [], cover: [],
      buildings: [{ id: 'long-front', height: 20.7, rings: [[[16, 16], [151.942, 16], [151.942, 29], [16, 29]]] }],
      roads: [{ id: 'boulevard', name: 'Boulevard', width: 14, level: 0, kind: 0, points: [[7, 5], [198, 5]] }],
    }, address);
    const mason = new Mason();
    drawBuildings(mason, new Mason(), tile, streetsOf(tile, new Set(['Boulevard'])), TODAY, 0);
    const { vertices } = mason.model();
    const halves = new Uint16Array(vertices.buffer);
    const unpack = (h: number) => (h & 32768 ? -1 : 1) * (1 + (h & 1023) / 1024) * 2 ** ((h >> 10 & 31) - 15);
    const front = [];
    for (let i = 0; i < vertices.length / MODEL_FLOATS; i++) {
      const at = i * MODEL_FLOATS;
      const seed = -unpack(halves[at * 2 + 13]);
      if (seed < STOREFRONT_SEED || seed >= STOREFRONT_SEED + 4 * FACADE_STYLE_STEP) continue;
      const bits = halves[at * 2 + 15];
      front.push({ x: vertices[at], phase: bits ? unpack(bits) : 0, bay: seed % FACADE_STYLE_STEP });
    }
    front.sort((a, b) => a.x - b.x);
    const left = front[0], right = front.at(-1)!;
    const length = right.x - left.x;
    const id = identity('long-front');
    const style = Math.floor(chance(id, 33) * 4);
    const count = Math.round(length / (2.18 + style * 0.29 + chance(id, 29) * 0.28));
    expect(count).toBeGreaterThan(40);
    expect(left.phase).toBe(0);
    expect(right.phase).toBe(count);
    expect(Math.abs(length - count * right.bay)).toBeGreaterThan(0.1);
    for (let i = 0; i < count; i++) {
      const phase = i + 0.5;
      const position = length * (phase - left.phase) / (right.phase - left.phase);
      expect(position).toBeCloseTo(phase * (length / count), 6);
    }
  });
});
