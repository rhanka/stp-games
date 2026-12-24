import { describe, expect, it } from 'vitest';
import { darkTestTheme } from '../core/testing';
import { Scene } from '../gl3d/scene';
import { createStageCamera } from '../gl3d/stage';
import { faceAt, spotsOf, turned } from './bench';
import { groove, linesOf } from './engraving';
import { START, things, type Trial } from './trial';
import { trialLook } from './trialLook';

const [tester, signal] = things;
const touch = (state: Trial, id: string) => things.flatMap(({ spots }) => spots).find((spot) => spot.id === id)!.act(state).state;

describe('the bench', () => {
  it('goes around a thing by its four sides, and back to the front from above', () => {
    expect([0, 1, 2, 3].map((face) => turned(tester, face, 1))).toEqual([1, 2, 3, 0]);
    expect([0, 1, 2, 3].map((face) => turned(tester, face, -1))).toEqual([3, 0, 1, 2]);
    expect(turned(tester, 4, 1)).toBe(0);
    for (const thing of things) thing.faces.forEach(({ yaw, pitch }, i) => expect(faceAt(thing, yaw + Math.PI * 2, pitch)).toBe(i));
  });

  it('opens by its screws, then its cover, and gives its fuse to the lamp', () => {
    expect(touch(START, 'cover')).toBe(START);
    const open = ['screw-1', 'screw-0', 'cover', 'fuse'].reduce(touch, START);
    expect(open).toEqual({ screws: [true, true], cover: true, fuse: 'hand' });
    expect(touch(START, 'clips')).toBe(START);
    expect(touch(open, 'clips').fuse).toBe('lamp');
  });

  it('shows on a face only what can be touched there now', () => {
    const ids = (state: Trial, face: number) => spotsOf(tester, face, state).map(({ id }) => id);
    expect(ids(START, 0)).toEqual(['dial', 'plate']);
    expect(ids(START, 2)).toEqual(['serial', 'screw-0', 'screw-1', 'cover']);
    expect(ids({ screws: [true, true], cover: true, fuse: 'tester' }, 2)).toEqual(['fuse']);
    expect(spotsOf(signal, 0, { ...START, fuse: 'lamp' })).toEqual([]);
  });

  it('says every face in both languages, whatever the state', () => {
    const states: Trial[] = [START, { ...START, screws: [true, false] }, { ...START, screws: [true, true] }, { screws: [true, true], cover: true, fuse: 'tester' }, { screws: [true, true], cover: true, fuse: 'lamp' }];
    for (const { faces } of things) for (const face of faces) for (const state of states) for (const words of [face.name, face.tells(state)]) {
      expect(words.fr).toBeTruthy();
      expect(words.en).toBeTruthy();
      expect(words.fr).not.toBe(words.en);
    }
  });

  it('stays within the budget of a scene: 40 calls and 60,000 triangles', () => {
    for (const { id } of things) for (const places of [[0, 0, 0, 0, 0], [0.5, 0.5, 0.5, 0.5, 1]]) {
      const view = { width: 360, height: 360 };
      const scene = new Scene({ view, theme: darkTestTheme, reducedMotion: false });
      scene.begin(createStageCamera(view, { yaw: 0, pitch: 0.4, lens: 0.08, scale: 60, x: 180, y: 200 }));
      trialLook.draw(scene, id, places);
      const { drawCalls, triangles } = scene.stats();
      expect(drawCalls, `${id}, calls`).toBeLessThanOrEqual(40);
      expect(triangles, `${id}, triangles`).toBeLessThanOrEqual(60_000);
      expect(scene.depth).toBe(0);
    }
  });
});

describe('an engraving', () => {
  it('has a side that looks up and one that looks down on a level stroke', () => {
    const { vertices } = groove([[[0, 0], [1, 0]]], 0.1);
    const normals = Array.from({ length: vertices.length / 6 }, (_, i) => Math.sign(vertices[i * 6 + 4]));
    expect(new Set(normals)).toEqual(new Set([1, -1]));
  });

  it('knows each letter that the trial cuts', () => {
    for (const text of ['N 0417', '1961', 'L 4', 'K2-E4']) for (const letter of text.replaceAll(' ', '')) expect(linesOf(letter, 1).length, letter).toBeGreaterThan(0);
  });
});
