import { expect, it } from 'vitest';
import { createRecordingRenderer, darkTestTheme, testTheme } from '../../core/testing';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { breath, CYCLE, intake, RADIUS } from './breath';
import { ROOMS } from './deeper';
import { createDive, diverOf, enterRoom, jetWater, seaOf, stepDive } from './dive';
import { drawFlat } from './flat';
import { createFramer } from './framing';
import { follow } from './robot';
import { BACK, FRONT } from './ruin3d';
import { INK } from './theme';
import { spray } from './spray';
import { createScene3D } from './view3d';
import './later';

const room = ROOMS.find(({ id }) => id === 'souffle')!;

it('warns, blows and rests until the tide covers the mouth', () => {
  for (const jet of room.jets!) {
    expect(jet.y - intake(jet)).toBeCloseTo(1.16, 6);
    expect(intake(jet) + 1.75 - 0.8).toBeLessThan(jet.y - RADIUS);
  }
  expect(intake(room.jets![1])).toBeGreaterThan(12);
  const jet = room.jets![3];
  expect([0, 95, 96, 143, 144, 251, CYCLE].map((step) => breath(step, intake(jet) - 0.01, jet))).toEqual(['bubbles', 'bubbles', 'blow', 'blow', 'quiet', 'quiet', 'bubbles']);
  expect(breath(96, intake(jet), jet)).toBe('drowned');
  const dive = enterRoom(room, 'normal');
  expect(seaOf(dive, 504)).toBeGreaterThan(intake(jet));
  expect(seaOf(dive, 660)).toBeLessThan(intake(jet));
  expect(breath(660, jetWater(dive, 660), jet)).toBe('drowned');
  expect(breath(756, jetWater(dive, 756), jet)).toBe('bubbles');
});

it('leaves her safe at the entrance and never brings her back into a blow', () => {
  const dive = enterRoom(room, 'normal');
  const { state } = dive;
  const hits: string[] = [];
  for (let i = 0; i < 4 * CYCLE; i++) {
    // Walk into the first crossing during a calm and stop there.
    stepDive(dive, state, { x: i >= CYCLE + 144 && i < CYCLE + 242 ? 1 : 0 });
    for (const event of state.events) if (event.type === 'down') hits.push(event.name ?? '');
  }
  expect(hits).toEqual(['jet']);
  expect(state.hero.x).toBeLessThan(8.2);
  expect(diverOf(state).act).toBe('stand');
});

it('lets her crouch under the return jet and catches her when she stands', () => {
  const dive = createDive(room, 'vif');
  const { state } = dive;
  Object.assign(state.hero, { x: 8, y: 8, peak: 8 });
  for (let i = 0; i < 100; i++) stepDive(dive, state, { x: 0, down: true });
  expect(diverOf(state).act).toBe('low');
  stepDive(dive, state, { x: 0 });
  expect(diverOf(state).act).toBe('hurt');
});

it.each(['calme', 'normal', 'vif'] as const)('gets the tablet after a missed jump, climbs back to the run and finishes at %s', (pace) => {
  const dive = enterRoom(room, pace);
  expect(follow(dive, 'n1404 R215 n37 L220 n32 R84 n70 L50 Lj1 L70 Lj1 L100 n128 R48 Rj1 R118')).toBe(2579);
  expect(dive.state.taken[dive.level.marks.findIndex(({ name }) => name === 'piece')]).toBe(true);
});

it('fits the gallery window between the floors and left pillar, even below the well', () => {
  const gallery = createDive(room, 'vif');
  const well = createDive(ROOMS.find(r => r.id === 'puits')!, 'vif');
  const size = { width: 320, height: 640 };
  for (const dive of [gallery, well]) {
    const frame = createFramer(16, dive.level.height);
    frame.fit({ ...size, wide: false, over: { left: 0, right: 0 } });
    const scene = createScene3D(dive, dive === well ? { below: gallery.level } : {});
    const solid = new RecordingRenderer3D(size);
    solid.record({ render3d: r => scene.draw(r, dive.state, frame.now, null, { ...size, x: 0, y: 0 }, size) });
    const asleep = dive === well;
    const glass = solid.shapes('cylinder').find(s => Math.abs(s.size[0] - (asleep ? 3.3 : 3.1)) < 0.001 && (s.position[1] < 0) === asleep)!;
    const x = glass.position[0], y = glass.position[1] + (asleep ? gallery.level.height : 0);
    // Include the far corner of each rotated stone and the wider pillar band.
    const radius = Math.hypot(...glass.up) * (asleep ? 1.65 : Math.hypot(1.81, 0.35));
    expect(x - radius).toBeGreaterThan(1);
    expect(x + radius).toBeLessThan(5.2 - 0.46);
    expect(y - radius).toBeGreaterThan(8);
    expect(y + radius).toBeLessThan(11);
  }
});

it.each([[320, 568], [740, 360], [1280, 800]])('shows the same four jets at %i by %i in both views', (width, height) => {
  const size = { width, height };
  const dive = createDive(room, 'vif');
  const frame = createFramer(16, room.rows.length);
  frame.fit({ ...size, wide: width > height, over: { left: 0, right: 0 } });
  const scene = createScene3D(dive);
  for (const theme of [testTheme, darkTestTheme]) for (const reducedMotion of [false, true]) {
    const flat = { ...createRecordingRenderer({ ...size, reducedMotion }), theme };
    const solid = new RecordingRenderer3D({ ...size, reducedMotion, theme });
    for (const steps of [24, 116, 160]) {
      dive.state.steps = steps;
      flat.reset();
      drawFlat(flat, dive, dive.state, frame.now, size, null, reducedMotion);
      solid.record({ render3d: (r) => scene.draw(r, dive.state, frame.now, null, { ...size, x: 0, y: 0 }, size) });
      const count = steps === 116 ? 4 : steps === 24 ? 16 : 0;
      expect(flat.calls.filter((c) => (c.method === 'line' && c.args[5] === INK.jet) || (c.method === 'circle' && c.args[3] === INK.jet))).toHaveLength(count);
      const mouths = solid.shapes('box').filter(({ position, color }) => Math.abs(position[2] - BACK - 0.05) < 1e-5 && color.every((c, i) => Math.abs(c - INK.bronze[i]) < 1e-5));
      expect(mouths).toHaveLength(4);
      for (const mouth of mouths) expect(mouth.material).toBe('brass');
      const fans = solid.shapes('box').filter(({ position, color }) => Math.abs(position[2] - BACK - 0.09) < 1e-5 && color.every((c, i) => Math.abs(c - INK.ledgeWet[i]) < 1e-5));
      expect(fans).toHaveLength(12);
      for (const fan of fans) {
        expect(fan.material).toBe('stone');
        expect(fan.glow).toBe(0);
        expect(fan.size[2]).toBeCloseTo(0.02);
      }
      if (steps === 24) {
        for (const [i, call] of flat.calls.entries()) if (call.method === 'circle' && call.args[3] === INK.jet) {
          const outer = flat.calls[i - 1];
          if (outer.method !== 'circle') throw Error('Missing bubble contour');
          expect(outer.args[3]).toBe(INK.outline);
          expect(outer.args[2]).toBeGreaterThan(call.args[2]);
        }
        const discs = solid.shapes('mesh').filter(({ position, color }) => Math.abs(position[2] - FRONT - 0.05) < 0.005 && color.every((c, i) => Math.abs(c - INK.outline[i]) < 1e-5));
        expect(discs).toHaveLength(16);
        const rings = solid.shapes('mesh').filter(({ color }) => color.every((c, i) => Math.abs(c - INK.jet[i]) < 1e-5));
        expect(rings).toHaveLength(16);
        for (const ring of rings) {
          const disc = discs.find(d => d.position[0] === ring.position[0] && d.position[1] === ring.position[1])!;
          expect(ring.position[2]).toBeGreaterThan(disc.position[2]);
          expect(Math.hypot(...disc.up)).toBeGreaterThan(Math.hypot(...ring.up));
        }
      }
      const jets = solid.shapes().filter(({ color }) => color.every((c, i) => Math.abs(c - INK.jet[i]) < 1e-5));
      expect(jets).toHaveLength(count);
      for (const shape of jets) {
        expect(shape.position[2]).toBeGreaterThan(FRONT);
        if (steps === 116) expect(shape.size[1]).toBeCloseTo(RADIUS * 2);
      }
    }
  }
});

it('keeps the outer edge of every bubble below the vault', () => {
  for (let i = 0; i < 96; i++) spray(room.jets!, i, -Infinity, i / 60, () => {}, (_, y, radius) => {
    expect(y + radius + 0.07).toBeLessThan(16);
  });
});
