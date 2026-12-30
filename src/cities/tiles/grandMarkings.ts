import { placeAt, type Track } from '../../games/degringolade/track';
import { hex, type Mason, type V } from '../mason';
import { widthOf, write } from '../letters';
import { edgeAt } from './grandKerbs';
import type { RoadMetre } from './grandRoad';

const UP: V = [0, 1, 0];
const RED = hex(0xcb3b39);
const WHITE = hex(0xeee7d8);
const IRON = hex(0x23433e);
// Survey stations at the entries of the three smallest fitted radii.
const BENDS = [560, 722, 1561] as const;

export function drawGrandMarkings(mesh: Mason, track: Track, metres: readonly RoadMetre[], start: number) {
  const pose = { x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 };
  const at = (s: number, d: number, y: number): V => {
    placeAt(pose, track, s, d, y);
    return [pose.x, pose.y, pose.z];
  };
  const roadEdge = (s: number, side: number, inset: number) => side * (edgeAt(track, s, side) - inset);
  mesh.use('enamel', 0.12);
  for (const station of BENDS) {
    const index = metres.findIndex((row) => row[5] >= station);
    if (index < 0) continue;
    const entry = index - start;
    for (let s = entry - 5; s < entry + 29; s++) {
      for (const side of [-1, 1]) {
        mesh.face(Math.floor((s - entry) / 2) % 2 ? RED : WHITE, UP,
          at(s, roadEdge(s, side, 0.39), 0.025), at(s + 1, roadEdge(s + 1, side, 0.39), 0.025),
          at(s + 1, roadEdge(s + 1, side, 0.04), 0.025), at(s, roadEdge(s, side, 0.04), 0.025));
      }
    }
    at(entry - 3, 0, 0);
    const { wayX, wayZ } = pose;
    at(entry + 16, 0, 0);
    const turn = Math.sign(wayX * pose.wayZ - wayZ * pose.wayX);
    if (!turn) continue;
    for (const s of [entry - 26, entry - 15, entry - 6]) {
      const d = roadEdge(s, -turn, 1.1);
      const road = (u: number, v: number) => at(s + u, d + turn * v, 0.038);
      mesh.face(WHITE, UP, road(-1.05, -0.55), road(0, 0.52), road(0, 0.9), road(-1.05, -0.17));
      mesh.face(WHITE, UP, road(0, 0.52), road(1.05, -0.55), road(1.05, -0.17), road(0, 0.9));
    }
  }

  const left = roadEdge(0, -1, -0.43), right = roadEdge(0, 1, -0.43);
  const middle = (left + right) / 2, width = right - left;
  at(0, 0, 0);
  const angle = Math.atan2(-pose.wayX, -pose.wayZ);
  mesh.use('matte');
  for (const d of [left, right]) {
    mesh.box(IRON, at(0, d, 2.49), [0.31, 4.98, 0.34], angle);
    mesh.box(IRON, at(0, d, 0.28), [0.52, 0.56, 0.55], angle);
  }
  mesh.box(IRON, at(0, middle, 5.19), [width + 0.31, 0.88, 0.45], angle);
  const title = 'GRANDS BOULEVARDS';
  const size = 0.51;
  for (const side of [-1, 1]) {
    at(0, 0, 0);
    const normal: V = [pose.wayX * side, 0, pose.wayZ * side];
    mesh.use('enamel', 0.34);
    write(mesh, title, size, 0.06, WHITE, normal,
      (x, y) => at(side * 0.23, middle + side * (widthOf(title, size) / 2 - x), 4.94 + y));
    for (const edge of [left, right]) {
      const d = edge === left ? edge + 0.35 : edge - 1.25;
      for (let i = 0; i < 6; i++) {
        const l = d + (i % 3) * 0.28, y = 4.91 + Math.floor(i / 3) * 0.28;
        mesh.face(i % 2 ? WHITE : RED, normal, at(side * 0.23, l, y), at(side * 0.23, l + 0.28, y),
          at(side * 0.23, l + 0.28, y + 0.28), at(side * 0.23, l, y + 0.28));
      }
    }
  }
}
