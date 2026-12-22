import { describe, expect, it } from 'vitest';
import { ahead, buildTrack, nearest, VERGE, wrap } from './track';
import { TRACK_IDS, TRACKS } from './tracks';

it('has at least three tracks', () => expect(TRACK_IDS.length).toBeGreaterThanOrEqual(3));

describe.each(TRACK_IDS)('track %s', (id) => {
  const track = buildTrack(TRACKS[id]);
  const edge = track.half + VERGE;

  it('is a loop of a reasonable length, sampled at equal distances', () => {
    expect(track.length).toBeGreaterThan(350);
    expect(track.length).toBeLessThan(560);
    expect(track.count % 4).toBe(0);
    for (let i = 0; i < track.count; i++) {
      const j = (i + 1) % track.count;
      const gap = Math.hypot(track.x[j] - track.x[i], track.z[j] - track.z[i]);
      expect(Math.abs(gap - track.spacing)).toBeLessThan(0.06);
    }
  });

  it('has no bend too tight for its width, and no part too close to another', () => {
    for (let i = 0; i < track.count; i++) {
      expect(Math.abs(track.bend[i])).toBeLessThan(1 / (edge + 4));
      for (let j = i + 20; j < track.count - Math.max(0, 20 - i); j++) {
        expect(Math.hypot(track.x[i] - track.x[j], track.z[i] - track.z[j])).toBeGreaterThan(edge * 2 + 3);
      }
    }
  });

  it('turns once around: headings follow each other without a jump', () => {
    let turn = 0;
    for (let i = 0; i < track.count; i++) turn += wrap(track.heading[ahead(track, i, track.spacing)] - track.heading[i]);
    expect(Math.abs(turn)).toBeCloseTo(2 * Math.PI, 6);
  });

  it('has its lanterns on the road and its scenery out of it', () => {
    expect(track.lanterns.length).toBeGreaterThanOrEqual(8);
    for (const lantern of track.lanterns) expect(Math.abs(lantern.side)).toBeLessThan(track.half - 1);
    expect(track.decor.length).toBeGreaterThan(60);
    for (const { x, z } of track.decor) {
      for (let i = 0; i < track.count; i++) expect(Math.hypot(track.x[i] - x, track.z[i] - z)).toBeGreaterThan(edge + 1);
    }
  });

  it('finds the nearest sample from the last one', () => {
    let from = 0;
    for (let i = 0; i < track.count; i++) {
      const side = Math.sin(i) * edge;
      from = nearest(track, from, track.x[i] + Math.cos(track.heading[i]) * side, track.z[i] - Math.sin(track.heading[i]) * side);
      const gap = Math.abs(wrap(((from - i) * 2 * Math.PI) / track.count)) * (track.count / (2 * Math.PI));
      expect(gap).toBeLessThanOrEqual(1.5);
    }
  });
});
