import type { Color } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { lathe } from '../../gl3d/shapes';
import { placeAt, type Track } from '../../games/degringolade/track';
import { chance, hex, Mason, pick, type V } from '../mason';
import type { Theme } from '../theme';
import { closureSpan, type Closure, type RoadMetre } from './grandRoad';
import { barrierPanels, drawGrandBarriers } from './grandBarriers';
import { GRAND_START } from './grandRace';
import { edgeAt } from './grandKerbs';
import type { Point } from './grid';
import { Scene, type SceneInit } from '../../gl3d/scene';
import { wholeCell } from './model';
import { PAVEMENT } from './streets';

const leg = lathe([[0.073, 0], [0.085, 0.72]], 4);
const coat = lathe([[0.18, 0.66], [0.25, 1.25], [0.15, 1.38]], 5);
const head = lathe([[0.092, 1.35], [0.133, 1.51], [0.10, 1.63], [0, 1.69]], 5);
const arm = lathe([[0.057, 0], [0.068, 0.58]], 4);
const skin = [hex(0x80553d), hex(0xb57d5a), hex(0xe4b88e), hex(0x966447)];
const trousers = hex(0x444752);
const pennants = [hex(0x477196), hex(0xf2dfae), hex(0xb94347), hex(0x32746c)];

export function grandSpectators(track: Track, metres: readonly RoadMetre[], closures: readonly Closure[], theme: Theme, init: SceneInit) {
  const pose = { x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 };
  const point = (s: number, side: number, setback: number, height: number): V => {
    const at = s - GRAND_START;
    placeAt(pose, track, at, side * (edgeAt(track, at, side) + setback));
    return [pose.x, height, pose.z];
  };
  const start: Closure[] = [];
  for (const [from, to] of [[16, 26], [64, 96], [101, 118]]) for (const side of [-1, 1] as const) {
    if (to >= metres.length) continue;
    const column = side < 0 ? 2 : 3;
    start.push([from, to, side, metres[from][column], metres[to][column]]);
  }
  const bend = (s: number) => s >= 556 && s <= 590 || s >= 725 && s <= 760 || s >= 1560 && s <= 1628;
  const bends = closures.filter(([a]) => bend(metres[a][5]));
  const grid = closures.filter(([a]) => metres[a][5] >= 27 && metres[a][5] < 64);
  const groups = [...start, ...grid, ...bends].map(([from, to, side]) => {
    const people = [];
    const end = from + closureSpan(from, to, metres.length);
    for (let s = from + 0.9; s < end - 0.5; s += 1.20) {
      const seed = Math.trunc(s * 17 + side * 273);
      if (chance(seed) < 0.12) continue;
      people.push({ point: point(s, side, 1.28 + chance(seed, 3) * 0.55, PAVEMENT), seed,
        face: Math.atan2(-pose.wayZ * side, pose.wayX * side) });
      if (chance(seed, 7) < 0.49) people.push({
        point: point(s - 0.46, side, 2.09 + 0.36 * chance(seed, 5), PAVEMENT),
        seed: seed + 319, face: Math.atan2(-pose.wayZ * side, pose.wayX * side),
      });
    }
    return people;
  }).flat();

  const mesh = new Mason();
  drawGrandBarriers(mesh, theme, [-Infinity, -Infinity, Infinity, Infinity], barrierPanels(metres, start));
  {
    const iron = hex(0x40504b);
    for (const s of [65, 83, 102]) {
      const left = point(s, -1, 1.48, 5.55), right = point(s, 1, 1.48, 5.55);
      mesh.use('satin');
      for (const p of [left, right]) mesh.box(iron, [p[0], 2.85, p[2]], [0.09, 5.45, 0.09]);
      const string = (t: number, drop = 0): V => [
        left[0] + (right[0] - left[0]) * t, 5.55 - 2.4 * t * (1 - t) - drop,
        left[2] + (right[2] - left[2]) * t,
      ];
      const normal: V = [pose.wayX, 0, pose.wayZ];
      for (let i = 0; i < 16; i++) {
        const t = i / 16, end = (i + 1) / 16;
        mesh.use('satin');
        mesh.bar(iron, string(t), string(end), 0.025);
        mesh.use('cloth', theme.night ? 0.25 : 0);
        for (const sign of [-1, 1]) {
          mesh.face(pennants[(i + s) % pennants.length], [normal[0] * sign, 0, normal[2] * sign],
            string(t + 0.008, 0.025), string(end - 0.006, 0.025), string(end - 0.026, 0.54));
        }
      }
    }
  }
  const [x, z] = metres[(GRAND_START + 28) % metres.length];
  const chunks = new Map<string, typeof groups>();
  for (const spectator of groups) {
    const [x, , z] = spectator.point;
    const key = `crowd-${Math.floor(x / 24)}-${Math.floor(z / 24)}`;
    let group = chunks.get(key);
    if (!group) chunks.set(key, group = []);
    group.push(spectator);
  }
  const scenery = new Scene(init);
  const camera = { views: [] };
  const pieces = [...chunks].map(([key, people]) => {
    scenery.begin(camera);
    for (const person of people) drawSpectator(scenery, person, theme);
    const cell = wholeCell(bake(scenery.batches))!;
    return { ...cell, key };
  });
  return { grid: mesh.model(), x, z, pieces };

}

type Crowd = ReturnType<typeof grandSpectators>;
const solid = (paint: readonly [number, number, number]): Color => [...paint, 1];
const pants = solid(trousers);

function drawSpectator(scene: Scene, { point: [x, y, z], seed, face }: { point: V; seed: number; face: number }, theme: Theme) {
  const paint = solid(pick(theme.crowd.paints, chance(seed, 14)));
  const height = 0.86 + 0.24 * chance(seed, 15);
  scene.push();
  scene.translate(x, y, z);
  scene.rotateY(face + chance(seed, 19) * 0.8 - 0.4);
  scene.scale(1, height, 1);
  scene.material('matte');
  scene.mesh(leg, -0.084, 0, 0, pants);
  scene.mesh(leg, 0.084, 0, 0, pants);
  scene.mesh(coat, 0, 0, 0, paint);
  scene.mesh(head, 0, 0, 0, solid(pick(skin, chance(seed, 32))));
  if (chance(seed, 22) < 0.36) {
    scene.translate(0.18, 1.20, 0);
    scene.rotateZ(-0.61);
    scene.mesh(arm, 0, 0, 0, paint);
  }
  scene.pop();
}

export function drawGrandSpectators(scene: Scene, crowd: Crowd, eye: Point, forward: Point, reach: number) {
  for (const { bounds: [w, n, e, s], key, model } of crowd.pieces) {
    const dx = Math.max(w - eye[0], eye[0] - e, 0), dz = Math.max(n - eye[1], eye[1] - s, 0);
    const front = ((forward[0] > 0 ? e : w) - eye[0]) * forward[0] +
      ((forward[1] > 0 ? s : n) - eye[1]) * forward[1];
    if (dx * dx + dz * dz <= reach * reach && front >= -5) scene.stillModel(key, model);
  }
}
