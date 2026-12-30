import { LANES } from '../../games/degringolade/things';
import { PAD, placeAt, wrap, type Track } from '../../games/degringolade/track';
import type { Race } from '../../games/degringolade/state';
import { hex, Mason, type V } from '../mason';
import { drawGrandMarkings } from './grandMarkings';
import { GRAND_START } from './grandRace';
import { boxAcross, edgeAt } from './grandKerbs';
import type { RoadMetre } from './grandRoad';
import type { Scene } from '../../gl3d/scene';
import { ASPHALT } from './streets';

const UP = [0, 1, 0] as const;
const CRATE = [...hex(0x682d79), 1] as const;
const FRAME = [...hex(0xff8561), 1] as const;
const NUT = [...hex(0xffce55), 1] as const;
const RECESS = [...hex(0x5c3419), 1] as const;
const PLATE = hex(0x536070);
const LIP = hex(0xffc35c);
const BOOST = hex(0x48e9ff);
const point = () => ({ x: 0, y: 0, z: 0, wayX: 0, wayZ: 0 });

/** Render the race furniture with the same height and kerb tables that the wheels use. */
export function grandRoadFeatures(track: Track, metres: readonly RoadMetre[]) {
  const mesh = new Mason();
  const position = point();
  const at = (s: number, d: number, above = 0): V => {
    placeAt(position, track, s, d, above);
    return [position.x, position.y, position.z];
  };
  const onRoad = (s: number, side: number) => at(s, side * (edgeAt(track, s, side) - 0.12), 0.02);
  const atAsphalt = ([x, , z]: V): V => [x, ASPHALT, z];
  for (const { at: share, long } of track.circuit.ramps) {
    const start = Math.round(share * track.length);
    const end = start + long;
    for (let s = start; s < end; s++) {
      const next = Math.min(s + 1, end - 0.001);
      const left = onRoad(s, -1), right = onRoad(s, 1);
      const nextLeft = onRoad(next, -1), nextRight = onRoad(next, 1);
      mesh.use('matte');
      mesh.face(s === end - 1 ? LIP : PLATE, UP, left, right, nextRight, nextLeft);
      for (const [a, b, side] of [[left, nextLeft, -1], [right, nextRight, 1]] as const) {
        placeAt(position, track, s, 0);
        mesh.face(PLATE, [-position.wayZ * side, 0, position.wayX * side], a, b, atAsphalt(b), atAsphalt(a));
      }
      if (s === end - 1) {
        placeAt(position, track, next, 0);
        mesh.face(PLATE, [position.wayX, 0, position.wayZ], nextLeft, atAsphalt(nextLeft), atAsphalt(nextRight), nextRight);
      }
    }
  }
  mesh.use('enamel', 0.6);
  for (const { s, d } of track.pads) {
    for (let offset = 0; offset < PAD.long - 2; offset += 2.2) {
      const base = s + offset;
      for (const side of [-1, 1]) {
        const edge = d + side * PAD.half;
        mesh.face(BOOST, UP, at(base, edge, 0.025), at(base + 0.65, edge, 0.025),
          at(base + 1.95, d, 0.025), at(base + 1.3, d, 0.025));
      }
    }
  }
  drawGrandMarkings(mesh, track, metres, GRAND_START);
  return mesh.model();
}

export function drawGrandPickups(scene: Scene, track: Track, race: Race, eye: number, reach = 145) {
  const position = point();
  const near = (s: number) => {
    const ahead = wrap(track, s - eye);
    return ahead < reach || track.length - ahead < 24;
  };
  const time = Math.max(0, race.time);
  track.boxes.forEach((s, row) => {
    if (!near(s)) return;
    for (const [lane, across] of LANES.entries()) {
      if (race.boxes[row * LANES.length + lane] > race.time) continue;
      placeAt(position, track, s, boxAcross(track, s, across), 0.94);
      scene.push();
      scene.translate(position.x, position.y + 0.11 * Math.sin(time * 3 + lane), position.z);
      scene.rotateY(time * 1.6 + lane);
      scene.box(0, 0, 0, 1.05, 1.05, 1.05, CRATE, 0.08);
      scene.box(0, 0, 0, 1.11, 0.14, 1.11, FRAME, 0.03);
      scene.box(0, 0, 0, 0.14, 1.11, 1.11, FRAME, 0.03);
      scene.pop();
    }
  });
  for (const [index, { s, d }] of track.nuts.entries()) {
    if (race.nuts[index] > race.time || !near(s)) continue;
    placeAt(position, track, s, d, 0.64);
    scene.push();
    scene.translate(position.x, position.y, position.z);
    scene.rotateY(time * 2.6 + index);
    scene.rotateX(Math.PI / 2);
    scene.cylinder(0, 0, 0, 0.38, 0.16, NUT);
    scene.cylinder(0, 0, 0, 0.15, 0.18, RECESS);
    scene.pop();
  }
}
