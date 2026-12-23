import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, freshObjects, testTheme } from '../../core/testing';
import type { Color } from '../../gl/types';
import { project } from '../picking';
import { createRecordingRenderer3D } from '../testing';
import type { MutableVec3, Renderer3D } from '../types';
import { createRoom, createRoomOf } from './paints';
import { createTableCamera, drawButton, drawFlatPlanks, drawHand, drawPlanks, layOn } from './table';
import { ball, block, cone, createToy, drawFlatToy, drawToy, eye, rod, wheel } from './toy';

const VIEW = { width: 336, height: 494 };
const camera = createTableCamera(VIEW, { pitch: 45, fov: 30, x: 168, y: 240, unit: 46 });
const room = createRoom(testTheme);
const toy = createToy(
  block('red', 0, 0.5, 0, 1, 1, 1),
  [rod('wood', 0, 1.5, 0, 0.2, 1), rod('wood', 0, 1.5, 0, 0.2, 1, 0.4)],
  wheel('ink', 0.4, 0.2, 0.6, 0.4, 0.1),
  wheel('ink', 0.4, 0.2, -0.6, 0.4, 0.1, 0.2),
  cone('green', 0, 2, 0, 0.5, 0.5),
  ball('blue', 0, 2.5, 0, 0.5),
  eye(0, 2.5, 0.3, 0.2),
);
const scene = (draw: (r3: Renderer3D) => void) => createRecordingRenderer3D(VIEW).record({
  render3d(r3) {
    r3.begin(camera, room.look);
    draw(r3);
  },
});
const luminance = ([r, g, b]: Color) => {
  const line = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * line(r) + 0.7152 * line(g) + 0.0722 * line(b);
};
const contrast = (a: Color, b: Color) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

describe('toys', () => {
  it('draws every part in both views, the nearest ones last in the flat one', () => {
    const r3 = scene((r) => drawToy(r, toy, room.paints));
    expect(r3.shapes()).toHaveLength(toy.parts.length);
    // A wheel faces the player: its axis goes along z.
    const wheels = r3.shapes('cylinder').filter(({ up }) => Math.abs(up[2]) > 0.9);
    expect(wheels).toHaveLength(2);

    const r = createRecordingRenderer(VIEW);
    drawFlatToy(r, toy, room.paints, 100, 200, { scale: 40 });
    expect(r.calls.filter(({ method }) => method === 'poly')).toHaveLength(1);
    expect(r.calls.filter(({ method }) => method === 'rect')).toHaveLength(2 * (toy.parts.length - 1));
    const front = toy.layers.map(({ z, depth }) => z + depth / 2);
    expect(front).toEqual([...front].sort((a, b) => a - b));
  });

  it('paints a whole toy with one colour, and mirrors it', () => {
    const one: Color = [0.5, 0.5, 0.5, 1];
    const colors = scene((r) => drawToy(r, toy, room.paints, one)).shapes().map(({ color }) => color);
    expect(colors.every((color) => color.every((value, i) => value === one[i]))).toBe(true);
    const left = (mirror: boolean) => {
      const r = createRecordingRenderer(VIEW);
      drawFlatToy(r, createToy(ball('red', 1, 0, 0, 1)), room.paints, 100, 100, { scale: 10, one, mirror });
      return r.calls[0].args[0];
    };
    expect([left(false), left(true)]).toEqual([105, 85]);
  });
});

describe('room', () => {
  it('keeps ink readable on paper in both themes, and the toys lively in the dark', () => {
    for (const dark of [false, true]) {
      const { ink, quietInk, paper, paints } = createRoom({ ...testTheme, dark });
      expect(contrast(ink, paper)).toBeGreaterThan(7);
      expect(contrast(quietInk, paper)).toBeGreaterThan(4.5);
      expect(contrast(ink, paints.yellow.face)).toBeGreaterThan(7);
    }
    expect(createRoom({ ...testTheme, dark: true }).paints).toEqual(room.paints);
  });

  it('is made again only for another theme', () => {
    const roomOf = createRoomOf();
    const first = roomOf(testTheme);
    expect(roomOf(testTheme)).toBe(first);
    expect(roomOf({ ...testTheme })).not.toBe(first);
  });
});

describe('table', () => {
  it('puts the origin and one metre where the game asked', () => {
    const at: MutableVec3 = [0, 0, 0];
    project(camera, 0, 0, 0, at);
    expect(at[0]).toBeCloseTo(168, 3);
    expect(at[1]).toBeCloseTo(240, 3);
    project(camera, 1, 0, 0, at);
    expect(at[0]).toBeCloseTo(214, 3);
  });

  it('lays a rectangle of the screen on the table, at any height', () => {
    const rect = { x: 40, y: 320, width: 60, height: 80 };
    const at: MutableVec3 = [0, 0, 0];
    for (const height of [0, 0.5]) {
      const { x, z, width, depth } = layOn(camera, rect, height);
      project(camera, x, height, z + depth / 2, at);
      expect(at[1]).toBeCloseTo(400, 1);
      project(camera, x, height, z - depth / 2, at);
      expect(at[1]).toBeCloseTo(320, 1);
      expect(width).toBeGreaterThan(0);
    }
    expect(() => layOn(camera, { x: 0, y: -4000, width: 10, height: 10 })).toThrow('not on the table');
  });

  it('covers the width with planks wherever the pond has slid, within the budget', () => {
    for (const slide of [0, 7.3, 30, -5]) {
      const r3 = scene((r) => drawPlanks(r, room, -9, 6, 0, slide));
      const rows = new Map<number, { from: number; to: number }[]>();
      for (const { position, size } of r3.shapes('box').slice(1)) {
        const row = rows.get(position[2]) ?? [];
        row.push({ from: position[0] - size[0] / 2, to: position[0] + size[0] / 2 });
        rows.set(position[2], row);
      }
      expect(rows.size).toBe(10);
      for (const row of rows.values()) {
        row.sort((a, b) => a.from - b.from);
        expect(row[0].from).toBeLessThan(-10.9);
        expect(row.at(-1)!.to).toBeGreaterThan(10.9);
        row.slice(1).forEach((plank, i) => expect(plank.from - row[i].to).toBeLessThan(0.05));
      }
      expect(r3.stats().triangles).toBeLessThan(1000);
    }
  });

  it('shrinks a long label, never below 12 units, and shows the state of a button by a shape', () => {
    const calls = (label: string, look = {}) => {
      const r = createRecordingRenderer(VIEW);
      drawButton(r, room, { x: 10, y: 10, width: 104, height: 50 }, label, look);
      return r.calls;
    };
    const size = (label: string) => calls(label).flatMap((call) => (call.method === 'text' ? [call.args[3]] : []))[0];
    expect(size('Oui')).toBe(16);
    expect(size('Recommencer tout de suite')).toBe(12);
    const plain = calls('Oui').length;
    for (const look of [{ focused: true }, { called: true }, { icon: 'go' }, { icon: 'again' }]) expect(calls('Oui', look).length).toBeGreaterThan(plain);
    expect(calls('Oui', { pressed: true })).not.toEqual(calls('Oui'));
  });

  it('draws the flat table and the hand', () => {
    const r = createRecordingRenderer(VIEW);
    drawFlatPlanks(r, room);
    const planks = r.calls.length;
    expect(planks).toBeGreaterThan(20);
    drawHand(r, room, 100, 100, 1);
    expect(r.calls.length).toBeGreaterThan(planks);
    drawHand(r, room, 100, 100, 1, 0);
  });
});

it('makes no object at each frame', () => {
  const r = createRecordingRenderer(VIEW);
  const look = { focused: true, called: true, dim: true } as const;
  const pose = { scale: 40 };
  const rect = { x: 10, y: 10, width: 104, height: 50 };
  expect(freshObjects(r, (one) => {
    drawFlatPlanks(one, room);
    drawButton(one, room, rect, 'Oui', look);
    drawButton(one, room, rect, 'Oui');
    drawHand(one, room, 100, 100, 1);
    drawFlatToy(one, toy, room.paints, 100, 200, pose);
  })).toEqual([]);
});
