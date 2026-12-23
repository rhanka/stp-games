/**
 * Draws a table from above, from its data alone: `node plan.mjs [table…]` writes `plans/<table>.svg`.
 * A number in a circle is the step of the story in which the part is a goal. Paler flippers: pushed.
 */
import { writeFileSync } from 'node:fs';
import { compile, FLIPPER, LANE, radians, sincos } from './physics.mjs';
import { load, TABLES } from './check.mjs';

const INK = '#2b2118';
const COLOR = {
  ground: '#f6ecd6', frame: '#6b4a30', wall: '#7a5638', ramp: '#3f86bd', ride: '#c46a9e', bumper: '#d4552f', target: '#e29a2b', drop: '#b8770f',
  door: '#8c49a3', lane: '#5c9a4a', spinner: '#1f9a8c', hole: '#1f2c3d', spot: '#f0cf62', zone: '#8fcfda', flipper: '#2f63b8', sling: '#d4552f', other: '#8a7f73',
};
const n = (v) => String(Math.round(v * 100) / 100);
const P = ([x, z]) => `${n(x)} ${n(z)}`;
const line = (points, color, width, more = '') =>
  `<path d="M${points.map(P).join('L')}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${more}/>`;
const circle = ([x, z], r, fill, more = '') => `<circle cx="${n(x)}" cy="${n(z)}" r="${n(r)}" fill="${fill}"${more}/>`;
const arcOf = (c, r, a, step = 6) => {
  const count = Math.max(2, Math.ceil(Math.abs(a[1] - a[0]) / step));
  return Array.from({ length: count + 1 }, (_, i) => {
    const [s, k] = sincos(radians(a[0] + ((a[1] - a[0]) * i) / count));
    return [c[0] + k * r, c[1] - s * r];
  });
};

export function plan(table) {
  const world = compile(table);
  const out = [];
  const labels = [];
  const label = (x, z, text, size = 0.34, light = false) => labels.push(
    `<text x="${n(x)}" y="${n(z + size * 0.35)}" font-size="${size}" text-anchor="middle" stroke="${light ? COLOR.hole : COLOR.ground}" stroke-width=".12" paint-order="stroke"${light ? ' fill="#fff"' : ''}>${text}</text>`);
  const steps = {};
  table.story.forEach((s, i) => s.goals.forEach((g) => (steps[g.by ?? g.id] ??= new Set()).add(i + 1)));
  const badges = (x, z, id) => [...(steps[id] ?? [])].forEach((step, i) => labels.push(
    circle([x + i * 0.52, z], 0.23, INK) + `<text x="${n(x + i * 0.52)}" y="${n(z + 0.12)}" font-size=".34" text-anchor="middle" fill="#fff">${step}</text>`));

  // Ground, then what lies flat.
  const outline = [[-5, 21.4], ...arcOf([0, 5], 5, [180, 0], 5), [5, 21.4]];
  out.push(`<path d="M${outline.map(P).join('L')}Z" fill="${COLOR.ground}" stroke="${COLOR.frame}" stroke-width=".22"/>`);
  const parts = Object.entries(table.parts);
  const second = (d) => d.floor === 1;
  for (const [, d] of parts) if (d.kind === 'zone') out.push(circle(d.at, d.r, COLOR.zone, ' opacity=".35"'));
  for (const [id, d] of parts) {
    if (d.kind !== 'spot') continue;
    out.push(circle(d.at, d.r, COLOR.spot));
    label(d.at[0], d.at[1] + 0.12, id);
    badges(d.at[0], d.at[1] - 0.28, id);
  }
  for (const [id, d] of parts) {
    if (d.kind !== 'lane' && d.kind !== 'spinner') continue;
    out.push(line(d.p, COLOR[d.kind], 0.1, d.kind === 'lane' ? ' stroke-dasharray=".18 .16"' : ''));
    const x = (d.p[0][0] + d.p[1][0]) / 2;
    const z = (d.p[0][1] + d.p[1][1]) / 2;
    label(x, z + 0.33, id, 0.3);
    badges(x - ((steps[id]?.size ?? 1) - 1) * 0.26, z - 0.35, id);
  }

  // Walls.
  const wall = (points, floor) => out.push(line(points, floor ? COLOR.other : COLOR.wall, 0.12, floor ? ' stroke-dasharray=".3 .2"' : ''));
  for (const w of table.walls ?? []) wall(w.p, w.floor);
  for (const a of table.arcs ?? []) wall(arcOf(a.c, a.r, a.a), a.floor);
  const solids = (name) => world.solids.filter((s) => s.part?.kind === name);
  const own = new Set([...(table.walls ?? []), ...(table.arcs ?? [])]);
  if (own.size) for (const s of world.solids) if (s.k === 0 && !s.part && s.ax > -5 && s.ax < 5 && s.az > 12) out.push(line([[s.ax, s.az], [s.bx, s.bz]], COLOR.wall, 0.12));
  for (const { c, r, a } of [{ c: [0, 8.65], r: 5, a: [table.sides.from ?? 180, 220.5] }, { c: [-0.8, 8.65], r: 5, a: [319.5, 360] }]) wall(arcOf(c, r, a));
  out.push(line([[LANE, 4.7], [LANE, 21.4]], COLOR.wall, 0.12));
  for (const s of solids('sling')) out.push(line([[s.ax, s.az], [s.bx, s.bz]], COLOR.sling, 0.18));

  // What the ball meets.
  for (const p of world.parts) {
    const { id, kind, def: d } = p;
    if (kind === 'hole') {
      out.push(circle(d.at, d.r, COLOR.hole), circle(d.at, d.r * 0.62, '#0c131c'));
      label(d.at[0], d.at[1] + 0.12, id, 0.28, true);
      badges(d.at[0] - ((steps[id]?.size ?? 1) - 1) * 0.26, d.at[1] - 0.26, id);
    }
    if (kind === 'bumper') {
      out.push(circle(d.at, d.r ?? 0.62, second(d) ? COLOR.other : COLOR.bumper), circle(d.at, (d.r ?? 0.62) * 0.6, '#f7d9a8'));
      label(d.at[0], d.at[1], id, 0.28);
      badges(d.at[0], d.at[1] - 0.45, id);
    }
    if (['target', 'drop', 'door'].includes(kind)) {
      out.push(line(d.p, COLOR[kind], 0.2));
      const x = (d.p[0][0] + d.p[1][0]) / 2;
      const z = (d.p[0][1] + d.p[1][1]) / 2;
      label(x, z + (kind === 'drop' && /[24]$|cat/.test(id) ? 0.56 : 0.32), id, kind === 'drop' ? 0.24 : 0.28);
      badges(x, z - 0.32, id);
    }
  }

  // What passes over: a ribbon as wide as the ramp, thin where the ball flies or rides.
  for (const r of world.rails) {
    const points = r.pts.filter((_, i) => i % 2 === 0 || i === r.pts.length - 1).map(([x, , z]) => [x, z]);
    const color = r.ride ? COLOR.ride : COLOR.ramp;
    if (r.sides.length) {
      const [left, right] = r.sides;
      out.push(`<path d="M${[...left, ...right.slice().reverse()].map(P).join('L')}Z" fill="${color}" opacity=".28"/>`);
      out.push(line(left, COLOR.wall, 0.1), line(right, COLOR.wall, 0.1));
    }
    out.push(line(points, color, 0.13, r.ride ? ' stroke-dasharray=".02 .28"' : r.part.def.off ? ' stroke-dasharray=".3 .25" opacity=".75"' : ' opacity=".85"'));
    const m = r.part.def.mouth;
    const [x, z] = m ? [(m[0][0] + m[1][0]) / 2, (m[0][1] + m[1][1]) / 2] : points[Math.floor(points.length / 2)];
    if (r.part.def.mouth && !second(r.part.def)) out.push(`<path d="M${n(x - 0.3)} ${n(z + 0.25)}L${n(x)} ${n(z - 0.15)}L${n(x + 0.3)} ${n(z + 0.25)}" fill="none" stroke="${color}" stroke-width=".14"/>`);
    label(x, m ? z + 0.52 : z - 0.28, r.part.id, 0.3);
    badges(x - ((steps[r.part.id]?.size ?? 1) - 1) * 0.26, z - 0.5, r.part.id);
  }

  // Flippers at rest, and pushed.
  for (const f of world.flippers) {
    for (const [angle, opacity] of [[f.rest, 1], [f.rest - FLIPPER.rest - FLIPPER.up, 0.22]]) {
      const [s, c] = sincos(radians(angle));
      const [x, z] = [f.x - f.side * c * f.len, f.z + s * f.len];
      const q = ([f.base, f.tip]).map((r) => [s * r, f.side * c * r]);
      out.push(`<g fill="${f.floor ? COLOR.other : COLOR.flipper}" opacity="${opacity}">${circle([f.x, f.z], f.base, 'inherit')}${circle([x, z], f.tip, 'inherit')}`
        + `<path d="M${P([f.x - q[0][0], f.z - q[0][1]])}L${P([f.x + q[0][0], f.z + q[0][1]])}L${P([x + q[1][0], z + q[1][1]])}L${P([x - q[1][0], z - q[1][1]])}Z"/></g>`.replaceAll(' fill="inherit"', ''));
    }
  }
  out.push(circle([4.63, 20.1], 0.36, '#c9ced6', ` stroke="${INK}" stroke-width=".05"`));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-5.6 -2.4 11.2 24.2" width="448" height="968" font-family="system-ui, sans-serif" font-weight="600" fill="${INK}">\n`
    + `<rect x="-5.6" y="-2.4" width="11.2" height="24.2" rx=".4" fill="#fffaf0"/>\n${out.join('\n')}\n${labels.join('\n')}\n</svg>\n`;
}

if (process.argv[1]?.endsWith('plan.mjs')) {
  const names = process.argv.slice(2);
  for (const name of names.length ? names : TABLES) writeFileSync(new URL(`./plans/${name}.svg`, import.meta.url), plan(await load(name)));
}
