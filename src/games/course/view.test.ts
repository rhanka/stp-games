import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { createRecordingRenderer, type DrawCall, testTheme } from '../../core/testing';
import { createEye } from './eye';
import { FIELD_HEIGHT, VIEW } from './layout';
import { createPalette, paletteOf } from './palette';
import { createRace, type Kart } from './rules';
import { fr } from './texts';
import { POSTS } from './track';
import { TRACK_IDS, type TrackId } from './tracks';
import { createView } from './view';

type Point = readonly [x: number, y: number];

/** The player on the middle of the road at a sample, looking along it. The others are far away. */
function stage(id: TrackId, at: number) {
  const race = createRace(createRandom(1), id, 'moyen', 'loir');
  const { track, karts } = race;
  race.phase = 'race';
  race.clock = 5;
  for (const kart of karts) Object.assign(kart, { x: 1e4, z: 1e4 });
  const heading = track.heading[at];
  Object.assign(karts[0], { x: track.x[at], z: track.z[at], heading, at });
  const eye = createEye(karts[0]);
  const palette = createPalette(testTheme, track.scenery);
  // From the documentation of the track: forward is (-sin, -cos), the right-hand side is (cos, -sin).
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  return {
    race, palette,
    /** Position in the world, given to the right of the player and in front. */
    place: (right: number, front: number) => ({ x: eye.x + cos * right - sin * front, z: eye.z - sin * right - cos * front }),
    /** Metres to the right of the player and in front, as units from the kart on the screen. */
    onScreen(x: number, z: number): Point {
      const [dx, dz] = [x - eye.x, z - eye.z];
      return [180 + (dx * cos - dz * sin) * 9.5, 330 + (dx * sin + dz * cos) * 9.5];
    },
    draw() {
      const r = createRecordingRenderer(VIEW);
      createView(race, fr).draw(r, eye, 0);
      return r.calls;
    },
  };
}

const circles = (calls: DrawCall[], color: readonly number[], radius: number): Point[] =>
  calls.flatMap((call) => (call.method === 'circle' && call.args[3] && String(call.args[3]) === String(color) && call.args[2] === radius
    ? [[call.args[0], call.args[1]] as const] : []));
const inField = ([x, y]: Point) => x > 0 && x < VIEW.width && y > 0 && y < FIELD_HEIGHT;
const has = (points: Point[], [x, y]: Point) => points.some((point) => Math.hypot(point[0] - x, point[1] - y) < 0.01);

describe.each(TRACK_IDS)('2D view on %s', (id) => {
  const samples = [0, 20, 60, 110, 150];

  it('puts what is on the right on the right, and what is ahead above', () => {
    for (const at of samples) {
      const { race, palette, place, draw } = stage(id, at);
      const goose = race.karts.find(({ pilot }) => pilot === 'oie')! as Kart;
      for (const [right, front] of [[4, 6], [-4, 6], [3, -5]]) {
        Object.assign(goose, place(right, front), { heading: race.karts[0].heading });
        const skins = circles(draw(), palette.pilots.oie.body, 0.33 * 12.5);
        expect(skins.length).toBe(1);
        expect(skins[0][0]).toBeCloseTo(180 + right * 9.5, 4);
        expect(skins[0][1]).toBeCloseTo(330 - front * 9.5, 4);
      }
    }
  });

  it('turns the front of a kart to the side where it goes', () => {
    const { race, palette, place, draw } = stage(id, 20);
    const goose = race.karts.find(({ pilot }) => pilot === 'oie')!;
    for (const turn of [-0.8, 0.8]) {
      Object.assign(goose, place(0, 8), { heading: race.karts[0].heading + turn });
      const nose = draw().find((call) => call.method === 'line' && String(call.args[5]) === String(palette.pilots.oie.body))!;
      const [x1, y1, x2, y2] = nose.args as number[];
      // A heading grows to the left.
      expect(Math.sign(x2 - x1)).toBe(-Math.sign(turn));
      expect(y2).toBeLessThan(y1);
    }
  });

  it('draws every lantern and every post of the field, and nothing far from it', () => {
    let seen = 0;
    for (const at of samples) {
      const { race, palette, onScreen, draw } = stage(id, at);
      const { track } = race;
      const calls = draw();
      const lanterns = circles(calls, palette.sun, 9);
      const expected = race.lanterns.map(({ x, z }) => onScreen(x, z)).filter(inField);
      seen += expected.length;
      for (const point of expected) expect(has(lanterns, point)).toBe(true);
      for (const [x, y] of lanterns) expect(Math.max(-x, x - VIEW.width, -y, y - FIELD_HEIGHT)).toBeLessThan(20);
      const posts = circles(calls, palette.post, 4);
      // The road on both sides of the player; another part of the lap can stay out of the picture.
      for (let i = at - 8; i <= at + 14; i++) {
        const j = (i + track.count) % track.count;
        if (j % 4 !== 0) continue;
        for (const hand of [-1, 1]) {
          const side = hand * (track.half + POSTS);
          const point = onScreen(track.x[j] + Math.cos(track.heading[j]) * side, track.z[j] - Math.sin(track.heading[j]) * side);
          if (inField(point)) expect(has(posts, point)).toBe(true);
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

it('shows the player with a mark, and the podium in the order of the arrival', () => {
  const { race, draw } = stage('potager', 20);
  const mark = (calls: DrawCall[]) => calls.filter((call) => call.method === 'poly' && call.args[1] === testTheme.accent);
  expect(mark(draw()).map((call) => (call.args[0] as number[])[0])).toEqual([180]);
  race.phase = 'podium';
  race.order.splice(0, 5, 1, 2, 0, 3, 4);
  const calls = draw();
  // Third place: on the right.
  expect((mark(calls)[0].args[0] as number[])[0]).toBeGreaterThan(180);
  expect(calls.flatMap((call) => (call.method === 'text' ? [call.args[0]] : []))).toEqual([fr.podium, '1', '2', '3']);
});

it('mixes its palette once for each theme, not at each frame', () => {
  const paletteFor = paletteOf('garden');
  expect(paletteFor(testTheme)).toBe(paletteFor(testTheme));
  expect(paletteFor({ ...testTheme })).not.toBe(paletteFor(testTheme));
});

it('steers both front wheels even with the square bonus', () => {
  const { race, draw } = stage(TRACK_IDS[0], 20);
  Object.assign(race.karts[0], { square: 1, steer: 1 });
  const wheels = draw().flatMap(c => c.method === 'rect' && Math.abs(c.args[2] - 7) < .001 && c.args[3] === c.args[2] ? [c.args[5]?.rotation ?? 0] : []);
  expect(wheels.length).toBe(4);
  for (const i of [0, 2]) expect(wheels[i + 1] - wheels[i]).toBeCloseTo(.4);
});

it('keeps the garden and mountain decorations red with a blue sprint', () => {
  for (const scenery of ['garden', 'mountain'] as const) {
    const p = createPalette(testTheme, scenery, 'loir', 'bleu');
    expect(p.red).toEqual(testTheme.vivid[2]);
    expect(p.red).not.toBe(p.pilots.loir.body);
  }
});
