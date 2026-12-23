import { describe, expect, it } from 'vitest';
import { createRecordingRenderer, darkTestTheme, freshObjects, testTheme } from '../../core/testing';
import type { Color } from '../../gl/types';
import { project } from '../picking';
import sheet from '../../shell/theme/games.css?raw';
import { moodOf, shade } from '../moods';
import { createRecordingRenderer3D } from '../testing';
import type { MutableVec3, Renderer3D } from '../types';
import { createRoom, createRoomOf, FOCUS, MARK, MATTER, PIECES } from './paints';
import { createTableCamera, drawButton, drawFlatPlanks, drawHand, drawTable, layOn, settingOf } from './table';
import { ball, block, cone, createToy, drawFlatToy, drawToy, eye, rod, wheel } from './toy';

const VIEW = { width: 336, height: 494 };
const camera = createTableCamera(VIEW, { pitch: 45, fov: 30, x: 168, y: 240, unit: 46 });
const setting = settingOf(camera, VIEW.width, -0.4, 1.8);
const room = createRoom(testTheme, setting);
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
  it('keeps the lacquer of the toys, and changes the light: ink stays readable on what is written on, in both', () => {
    for (const theme of [testTheme, darkTestTheme]) {
      const { ink, quietInk, paper, paints, look, pieces } = createRoom(theme, setting);
      expect(paints).toEqual(room.paints);
      expect(contrast(ink, paper)).toBeGreaterThan(7);
      expect(contrast(quietInk, paper)).toBeGreaterThan(4.5);
      for (const { ready, flat } of Object.values(pieces)) {
        expect(contrast(ready.ink, ready.face)).toBeGreaterThan(7);
        expect(contrast(flat.ink, flat.face)).toBeGreaterThan(4.5);
      }
      // The figures over a thing that lies on the table: the ergonomics checker does not see what is behind them.
      for (const lit of [1, 0]) {
        for (const paint of ['cream', 'white'] as const) {
          const seen = shade(moodOf(look), [0, 1, 0], paints[paint].face, { lit, air: lit ? 1 : 0.8, material: MATTER[paint] });
          expect(contrast(ink, seen), `${paint} ${lit}`).toBeGreaterThan(4.5);
        }
      }
    }
  });

  it('has the pieces of the page', () => {
    const [day, evening] = ['light', 'dark'].map((word) => (name: string) => {
      const found = [...sheet.matchAll(new RegExp(`--st-semantic-game-${name}: (#[0-9a-f]{6})`, 'g'))].map(([, value]) => value);
      return word === 'light' ? found[0] : found.at(-1);
    });
    const hex = (color: Color) => `#${color.slice(0, 3).map((value) => Math.round(value * 255).toString(16).padStart(2, '0')).join('')}`;
    for (const [set, value] of [[PIECES.day, day], [PIECES.evening, evening]] as const) {
      for (const piece of ['ivory', 'brass'] as const) {
        for (const part of ['light', 'dark', 'edge'] as const) expect(hex(set[piece][part])).toBe(value(`${piece}-${part}`));
      }
      expect(hex(set.ivory.ring)).toBe(value('ivory-ring'));
    }
    expect([hex(FOCUS.line), hex(FOCUS.halo), hex(MARK.fill), hex(MARK.rim)]).toEqual([day('focus-line'), day('focus-halo'), day('mark-fill'), day('mark-rim')]);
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

  it('goes on to the sides and to the foot of any screen, within the budget', () => {
    for (const [width, height] of [[336, 494], [360, 780], [900, 500]]) {
      const r3 = Object.assign(createRecordingRenderer3D(VIEW), { free: { x: (336 - width) / 2, y: (494 - height) / 2, width, height } });
      r3.record({ render3d(r) { r.begin(camera, room.look); drawTable(r, camera, setting); } });
      const at: MutableVec3 = [0, 0, 0];
      const planks = r3.shapes('box').filter(({ size, position }) => Math.abs(size[1] - 0.1) < 1e-6 && Math.abs(position[1] + 0.45) < 1e-6);
      expect(planks.length).toBeGreaterThan(4);
      const near = Math.max(...planks.map(({ position, size }) => position[2] + size[2] / 2));
      project(camera, 0, -0.4, near, at);
      expect(at[1]).toBeGreaterThan(247 + height / 2);
      for (const { position, size } of planks) {
        for (const side of [-1, 1]) {
          project(camera, (side * size[0]) / 2, -0.4, position[2], at);
          expect(side * (at[0] - 168)).toBeGreaterThan(width / 2);
        }
      }
      expect(r3.stats().triangles).toBeLessThan(15_000);
    }
  });

  it('knows the ground behind each line of the screen', () => {
    for (const z of [-3, 0, 2]) expect(camera.groundAt(camera.heightOf(z, -0.4), -0.4)).toBeCloseTo(z, 6);
    expect(camera.groundAt(-4000, 0)).toBe(-Infinity);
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
