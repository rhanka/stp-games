import { MODEL_FLOATS, soup } from '../../../../cities/engine';
import { cap, dim, hex, Mason, type V } from '../../../../cities/mason';
import { frame, limestone, row, shade, trim } from './architecture';
import data from './data/ilesSites.json';
import type { Axis, Point } from './layout';
import type { Sites } from './part';

const distance = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function nearest(p: number[], road: Axis[]) {
  let gap = Infinity, y = 0, edge = 0, centre: Point = [0, 0];
  for (let i = 1; i < road.length; i++) {
    const a = road[i - 1], b = road[i], u = b[0] - a[0], v = b[1] - a[1];
    const x = p[0] - a[0], z = p[1] - a[1];
    const t = Math.max(0, Math.min(1, (x * u + z * v) / (u * u + v * v)));
    const d = Math.hypot(x - t * u, z - t * v);
    if (d < gap) {
      gap = d;
      edge = u * z > v * x ? a[2] - a[4] : a[4];
      y = a[3] + t * (b[3] - a[3]);
      centre = [a[0] + t * u, a[1] + t * v];
    }
  }
  return { gap: gap - edge, y, centre };
}
const mix = (a: number[], b: number[], t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export const banks: Sites['banks'] = (add, road) => {
  // Split the two long edges of each mapped deck into local lengths.
  // End faces running across the street must remain open.
  for (const [index, { outline, openings, height }] of data.decks.entries()) {
    const t = [-56.8, -67.66, 119.13, 120.46][index] * Math.PI / 180;
    const along = ([x, z]: number[]) => x * Math.cos(t) + z * Math.sin(t);
    const lo = Math.min(...outline.map(along)), span = Math.max(...outline.map(along)) - lo;
    for (let i = 1; i < outline.length; i++) {
      const a = outline[i - 1], b = outline[i];
      const l = distance(a, b), n = Math.ceil(l / 7);
      if (Math.abs(along(a) - along(b)) < l * .83 && Math.min(along(a), along(b)) < lo + .1 * span) continue;
      if (Math.abs(along(a) - along(b)) < l * .83 && Math.max(along(a), along(b)) > lo + .9 * span) continue;
      for (let j = 0; j < n; j++) {
        const p = mix(a, b, j / n), q = mix(a, b, (j + 1) / n);
        const left = nearest(p, road), right = nearest(q, road);
        if (Math.min(left.gap, right.gap) < .51) continue;
        add(mix(p, q, .5), site => {
          const { m, detail } = site;
          const y = (left.y + right.y) / 2, w = l / n;
          const f = frame(site, p[0], y, p[1], Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI);
          const pavement = ([x, z]: Point, h: number): V => [x, h - .14, z];
          m.face(dim(limestone, .76), [0, 1, 0], pavement(p, left.y), pavement(q, right.y),
            pavement(right.centre, right.y), pavement(left.centre, left.y));
          const u = (along(mix(p, q, .5)) - lo) / span;
          let bottom = -.16;
          for (const [start, width, spring, crown] of openings) {
            const v = (u - start) / width * 2 - 1;
            if (Math.abs(v) < 1) bottom = Math.min(y - .72, spring + (crown - spring) * Math.sqrt(1 - v * v));
          }
          f.box(limestone, w / 2, (bottom - y) / 2, 0, w + .02, y - bottom + .47, .58);
          f.box(trim, w / 2, height - .08, 0, w + .03, .2, .59);
          if (index < 2 && detail) {
            row(Math.ceil(w / .53), w, x => {
              f.box(limestone, x + w / 2, .53, 0, .18, .59, .22);
              if (detail > 1) f.box(trim, x + w / 2, .39, 0, .29, .21, .28);
            });
          } else {
            f.box(limestone, w / 2, .46, 0, w, .72, .38);
            if (index === 3) row(Math.ceil(w / 1.86), w, x => f.box(trim, x + w / 2, .46, 0, .21, .7, .46));
          }
        });
      }
    }
  }
  add([333.02, 395.75], site => {
    const f = frame(site, 333.02, 0, 395.75, 30.46);
    f.box(limestone, 0, 4.5, 0, 3.41, 9, 3.45);
    f.roof(trim, 0, 9, 0, 3.41, 3.45, 4.14, .46, .46);
    f.box(trim, 0, 13.54, 0, 1.52, .92, 1.52);
  });
  for (const record of data.quays) {
    const [top, bottom, ...line] = record;
    const h = Number(top), low = Number(bottom);
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1] as Point, b = line[i] as Point;
      const n = Math.ceil(distance(a, b) / 14);
      for (let j = 0; j < n; j++) {
        const p = mix(a, b, j / n), q = mix(a, b, (j + 1) / n), mid = mix(p, q, .5);
        if (Math.min(nearest(p, road).gap, nearest(mid, road).gap, nearest(q, road).gap) < .39) continue;
        add(mid, site => {
          const f = frame(site, mid[0], 0, mid[1], Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI);
          const w = distance(p, q);
          f.box(shade, 0, low / 2 - .15, 0, w + .02, low + .31, .64);
          f.box(limestone, 0, (h + low + .78) / 2, 0, w + .02, h - low + .79, .57);
          if (site.detail) f.box(trim, 0, h + .79, 0, w + .07, .18, .7);
        });
      }
    }
  }
};

// Cut the actual water polygons out of the ground. Below the translucent
// surface, inverted riverside silhouettes give parallax across each bridge.
export const river: Sites['river'] = (water, houses) => {
  const m = new Mason(), sky = hex(0x91b2ba);
  for (const ring of water) cap(m, [ring], 0, sky);
  const { vertices, indices } = m.model();
  const points: number[] = [], normals: number[] = [];
  for (let i = 0; i < vertices.length; i += MODEL_FLOATS) {
    points.push(vertices[i], 0, vertices[i + 2]);
    normals.push(.033 * Math.sin(vertices[i] * .78), 1, .054 * Math.cos(vertices[i + 2] * .91));
  }
  const surface = soup(points, normals, Array.from(indices));
  return {
    surface(r) {
      r.push();
      r.material('water');
      r.mesh(surface, 0, 0, 0, [.087, .265, .253, .68]);
      r.pop();
    },
    far({ m }) {
      m.use('felt');
      cap(m, [[[-728, -728], [728, -728], [728, 728], [-728, 728]], ...water], 2.1, hex(0xaaa499));
      // The water export is split into vertical strips. Leave the shared
      // seams open. Only the outside edges form the lower masonry bank.
      for (const ring of water) ring.slice(1).forEach(([u, v], i) => {
        const [x, z] = ring[i];
        if (x === u) return;
        m.face(shade, [z - v, 0, u - x], [x, 0, z], [x, 2.1, z], [u, 2.1, v], [u, 0, v]);
      });
      m.use('water', .34);
      m.box(sky, [0, -92, 0], [1700, .5, 1700], 0, 'u');
      for (const h of houses) {
        const ring = h.rings[0];
        ring.forEach(([x, z], i) => {
          const [u, v] = ring[(i + 1) % ring.length];
          if (Math.hypot(u - x, v - z) < 10) return;
          const normal: V = [v - z, 0, x - u];
          const height = -6.8 - h.height;
          m.face(dim(hex(h.wall), .68), normal, [x, -6.8, z], [u, -6.8, v], [u, height, v], [x, height, z]);
        });
      }
      for (const record of data.quays) {
        const [top, , ...line] = record;
        for (let i = 1; i < line.length; i++) {
          const [x, z] = line[i - 1] as Point, [u, v] = line[i] as Point;
          for (const k of [-1, 1]) m.face(dim(shade, .62), [k * (v - z), 0, k * (x - u)],
            [x, 0, z], [u, 0, v], [u, -Number(top), v], [x, -Number(top), z]);
        }
      }
      for (const [x, z, h, w] of [[-122.64, 76.67, 69, 14], [-110.16, 51.59, 69, 12], [-68.6, 85.82, 38, 91]])
        m.box(shade, [x, -h / 2 - 6.5, z], [w, h, 15], -.426);
      m.turn(hex(0x3a505e), [-62.18, 0, 89.83], [[0, -102], [4, -47]], 6);
    },
  };
};
