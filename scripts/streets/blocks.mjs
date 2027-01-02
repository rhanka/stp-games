// From the local OSM survey, never from imagery. Only elevations visible
// down side streets or above a nearer block are needed in the distant mesh.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { area, bounds, close, distance, edges, mix, overlaps, paved, project, side } from './geometry.mjs';
import { load } from './check.mjs';

async function survey(dir, route) {
  const { origin, projection = [73369, 111208] } = route;
  let raw;
  if (route.id === 'etoile') {
    raw = JSON.parse(readFileSync(join(dir, 'map.json'))).elements;
    const east = resolve(dir,'../detail/etoile/charron.osm.json');
    if (existsSync(east)) {
      const ids = new Set(raw.map(n=>n.type+n.id));
      raw.push(...JSON.parse(readFileSync(east)).elements.filter(n=>!ids.has(n.type+n.id)));
    }
  }
  else {
    const { loadMap } = await import(pathToFileURL(join(dir, 'osm/source.mjs')).href);
    const map = loadMap();
    raw = Object.entries(map).flatMap(([type, byId]) => [...byId.values()].map(n => ({ type, ...n })));
  }
  const clean = raw.filter(n => !/\bign\b/i.test(JSON.stringify(n.tags)));
  const nodes = new Map(), ways = new Map(), features = [];
  for (const item of clean) {
    if (item.type === 'way') ways.set(item.id, item);
    if (item.type !== 'node') continue;
    const [x, y] = item.lonlat ?? [item.lon, item.lat];
    nodes.set(item.id, [round((x - origin[0]) * projection[0]), round((origin[1] - y) * projection[1])]);
  }
  const used = new Set();
  for (const w of [...clean.filter(n => n.type === 'relation'), ...ways.values()]) {
    const t = w.tags ?? {};
    if (!t.building || /^(roof|no|construction|underground|ruins)$/.test(t.building) ||
        t.location === 'underground' || +t.layer < 0 || +t.min_height > 0 || used.has(w.id)) continue;
    for (const way of w.members ? w.members.filter(n => n.role === 'outer').map(n => ways.get(n.ref)) : [w]) {
      if (!way?.nodes || way.nodes.length < 4 || way.nodes[0] !== way.nodes.at(-1)) continue;
      const footprint = way.nodes.map(id => nodes.get(id));
      if (footprint.includes(undefined) || Math.abs(area(footprint)) < 32) continue;
      if (area(footprint) < 0) footprint.reverse();
      used.add(way.id);
      const height = parseFloat(t.height), levels = parseFloat(t['building:levels']);
      const date = parseInt(t.start_date, 10);
      features.push({ id: w.type[0] + w.id, version: w.version, footprint, height: height || (levels || 5) * 3.15 + 2.6,
        source: height ? 'mapped' : levels ? 'estimated from mapped levels' : 'estimated', plain: date >= 1945 || height > 38 });
    }
  }
  return features;
}

const round = n => Math.round(n * 10) / 10;
const box = b => ({ ...b, box: bounds(b.footprint) });

export async function blocks(dir, { route, buildings, monuments }, out, edits) {
  const existing = [...buildings, ...monuments].map(b => box({ ...b, placed: true,
    height: edits.buildings?.[b.id]?.grid?.height ?? b.height }));
  const known = new Set(existing.map(b => b.id));
  const pavedRoad = paved(route.points).map(footprint => box({ footprint }));
  const polys = existing.slice();
  for (const b of (await survey(dir, route)).map(box)) {
    if (known.has(b.id) || !pavedRoad.some(p => close(p.box, b.box, 330))) continue;
    if (pavedRoad.some(p => close(p.box, b.box) && overlaps(p, b))) continue;
    if (polys.some(p => close(p.box, b.box) && overlaps(p, b))) continue;
    polys.push(b);
  }

  const path = edges(route.points);
  const elevation = (a,b,t) => (a[3] ?? 0)*(1-t)+(b[3] ?? 0)*t;
  const floor = p => {
    let best = Infinity, y = 0;
    for (const [a,b] of path) {
      const t = project(p,a,b), d = distance(p,mix(a,b,t));
      if (d < best) { best = d; y = elevation(a,b,t) }
    }
    return round(y);
  };
  const walls = [];
  for (const b of polys) {
    const y = floor(b.footprint[0]);
    for (const [a,c] of edges(b.footprint)) {
      const span = distance(a,c);
      if (span > .01) walls.push({ b, a, c, y, span, hits: 0, visible: 0 });
    }
  }
  // Angular depth buffer in plan, at two heights. Ray tests are only on
  // the vector map. Existing blocks still occlude what stands behind them.
  const steps = 960, delta = 2*Math.PI / steps;
  const rays = Array.from({ length: steps }, (_,j) => [Math.cos(j*delta), Math.sin(j*delta)]);
  const circuit = Math.round(path.reduce((sum,[a,b]) => sum + distance(a,b),0));
  const start = path.slice(0, route.start).reduce((sum,[a,b]) => sum + distance(a,b),0);
  const sectors = Math.ceil(circuit / 245);
  let travelled = 0, next = 0;
  for (const [from,to] of path) {
    const length = distance(from,to);
    for (; next < travelled+length; next += 12) {
      const t = (next-travelled) / length, p = mix(from,to,t), eye = elevation(from,to,t) + 3;
      const near = new Float32Array(steps*2).fill(490), seen = [];
      for (const w of walls) {
        const {a,c,b,y} = w;
        const h = side(a,c,p);
        if (h >= 0) continue;
        const angle = q => Math.atan2(q[1]-p[1],q[0]-p[0]) / delta;
        const start = angle(c), end = start + (angle(a)-start+steps)%steps;
        const x = c[0]-a[0], z = c[1]-a[1];
        for (let j = Math.ceil(start); j < end; j++) {
          const k = (j+steps)%steps, [u,v] = rays[k], d = h / (u*z-v*x);
          if (d <= 0 || d >= 490) continue;
          for (let l = 0; l < 2; l++) {
            const at = k+l*steps;
            if (d < near[at] && y+b.height > eye+l*d*.116) {
              near[at] = d;
              seen[at] = w;
            }
          }
        }
      }
      // Leave a 35 m guard on both sides of each viewing interval.
      const mask = [-35,0,35].reduce((bits,d) =>
        bits | (1 << Math.floor((next-start+circuit+d)%circuit * sectors/circuit)),0);
      seen.forEach((wall,i) => {
        // Once a foreground district has gone, the same mapped street
        // wall behind it keeps a distant avenue from ending in the sky.
        // At the mouth of a square the opposite approach may own the
        // nearest facade. It can fall outside the six active districts.
        if (!wall.b.placed || near[i] > 36) {
          wall.hits++;
          wall.visible |= mask;
        }
      });
    }
    travelled += length;
  }
  const selected = walls.filter(w => w.hits && w.span >= .65 && !w.b.parts);
  const rows = selected.map(({b,a,c,y,hits,visible}) => {
    const grid = edits.buildings?.[b.id]?.grid;
    const simple = !grid && !!(edits.buildings?.[b.id]?.plain || b.recent || b.protected || b.plain === true ||
      /recent|postwar|reconstruct|raised/i.test(b.plain || ''));
    // Continue the dark shop base around surveyed corners in the distant
    // tier only. The exact storefronts replace it as the street loads.
    const shop = b.placed && !simple && b.height > 13 && edits.buildings?.[b.id]?.faces?.some(f=>f.shop?.length);
    const edge = [...a,...c,y,b.height].map(round);
    return { id:b.id, version:b.version, height:b.source?.height ?? b.source, hits,
      layer: b.placed ? 'continuation' : 'second', edge: [...edge, Number(simple)+2*Number(!!b.placed)+4*Number(!!shop)+8*(grid?.levels??0), visible] };
  });
  writeFileSync(join(out,'horizon.json'),JSON.stringify({ circuit, sectors, credit:'© les contributeurs d’OpenStreetMap · ODbL 1.0',
    method:'Visible OSM edges, in decimetre precision. Heights without a mapped value, roofs and openings estimated. Flags 1 plain volume, 2 continuation of a nearer street, 4 estimated shop base on a surveyed retail building. Higher bits store the floor count of a flat envelope.',rows },null,2)+'\n');
  console.log(route.id, 'distant walls', rows.length, 'extra buildings', new Set(rows.filter(r=>r.layer==='second').map(r=>r.id)).size);
  return rows.map(r => r.edge);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const folder of process.argv.slice(2)) {
    const dir = resolve(folder), data = load(dir);
    const out = resolve(dir, '../detail', data.route.id);
    await blocks(dir, data, out, JSON.parse(readFileSync(join(out, 'observations.json'))));
  }
}
