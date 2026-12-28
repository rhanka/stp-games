import { describe, expect, it } from 'vitest';
import { facadeStoreys } from './buildings';
import { parkingFits } from './streetLife';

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
});
