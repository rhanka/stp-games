/** Draw and audit candidate racing lines using the saved, normalized IGN pilot. */
import { readFile, writeFile } from 'node:fs/promises';
import { runnerImport } from 'vite';

const load = async (name) => (await runnerImport('src/cities/tiles/' + name + '.ts', { configFile: false })).module;
const { PILOT, PILOT_ORIGIN, contains, geographic, metresAt, worldPoint } = await load('grid');
const { boundsOf, distance, expand, inRing, offset, segmentDistance, toward } = await load('plan');
const { positionOn, loopPosition } = await load('grandLoop');

const work = 'tmp/city-tiles';
const snapshot = JSON.parse(await readFile(work + '/working.json', 'utf8'));
const surface = snapshot.roads.filter((road) => !road.fictitious && road.kind === 0 && road.level === 0 && road.points.length > 1);
const roadById = new Map(surface.map((road) => [road.id, road]));
const originScale = metresAt(PILOT_ORIGIN);
const lonLat = (p) => geographic(p.map((value, i) => PILOT_ORIGIN[i] + value / originScale[i])).map((n) => +n.toFixed(7));
const pilot = [...worldPoint(PILOT.slice(0, 2)), ...worldPoint(PILOT.slice(2))];
const round = (n) => Math.round(n * 1000) / 1000;
const step = 0.25;
const epsilon = 1e-6;
const targetWidth = 12, pinchWidth = 8.55, targetRadius = 22, minimumRadius = 17;
const pinchMaxLength = 35, straightLead = 15;
const facadeReserve = 3.29 / 2 + 0.6;
const widthTolerance = 0.0001;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const diff = (a, b) => [a[0] - b[0], a[1] - b[1]];
const left = ([x, z]) => [-z, x];
const key = (point) => point.join(',');
const nameOf = (road) => road.name ?? 'Unnamed IGN carriageway';

const avenueToScribe = [
  '0000000000186531', '0000000000186537', '0000000000186532', '0000000000186526',
  '0000000000186535', '0000000000185654', '0000000000184811', '0000002330196074', '0000000000184809',
  '0000002496153366', '0000000000184804', '0000000000184800', '0000002496153437', '0000000000184801',
  '0000002496153404', '0000000000184780', '0000000000185623', '0000000000185630',
];
const italiensToAvenue = [
  '0000000000185628', '0000000000185633', '0000000000185626', '0000000000185627', '0000000000185629',
  '0000000000185648', '0000000000185644', '0000000000185643', '0000000000185657', '0000000000186539',
  '0000000000186530', '0000000000186510',
];
const routes = [
  {
    id: 'paris-grand-loop', label: 'Grands Boulevards',
    landmarks: ['Palais Garnier', 'Galeries Lafayette', 'Opéra-Comique approaches'],
    roads: [...avenueToScribe, '0000000000185624', '0000002496153406', ...italiensToAvenue],
    // In the audit's metric frame. These controls shape the racing line at the junctions.
    // Asphalt, pavements and façades still come from the original IGN features.
    controls: [
      { near: [34, -255], points: [[30, -250]] }, // Place de l'Opéra
      { near: [17, -251], points: [[17, -260]] },
      { near: [-149, -252], points: [[-161, -249]] }, // Capucines into Scribe
      { near: [-153, -269], points: [] },
      { near: [-34, -552], points: [[-36, -552]] }, // Place Diaghilev and Gluck
      { near: [-41, -577], points: [[-36, -576]] },
      { near: [127, -235], points: [[130, -238], [111, -208]] }, // Quatre Septembre into Louis Le Grand
      { near: [67, -138], points: [[69, -138]] }, // Return to Avenue de l'Opéra
    ],
  },
  {
    id: 'paris-grand-loop-haussmann-east', label: 'Haussmann east',
    landmarks: ['Palais Garnier', 'Galeries Lafayette', 'Opéra-Comique approaches', 'Richelieu–Drouot'],
    roads: [...avenueToScribe, '0000000000185613', '0000002007665059', '0000002007665060',
      '0000002496153407', '0000002007665058', '0000000000185615', '0000000000185625', ...italiensToAvenue],
  },
  {
    id: 'paris-grand-loop-vendome', label: 'Vendôme and Échelle',
    landmarks: ['Palais Garnier', 'Place Vendôme', 'Comédie-Française approaches'],
    roads: [
      '0000000000189327', '0000000000189326', '0000000000188304', '0000000000188301', '0000000357028943',
      '0000000000187326', '0000000000187320', '0000000000187322', '0000000000187323', '0000000000186515',
      '0000000000186531', '0000000000186538', '0000000000186539', '0000000000185658', '0000000000185656',
      '0000000000185651', '0000000000186535', '0000000000186526', '0000000000186532', '0000000000186527',
      '0000000000187336', '0000000000187335', '0000000000187352', '0000000000187350', '0000000000187354',
      '0000000000188322', '0000000000188319', '0000000000188314', '0000000000189352', '0000000000189350',
      '0000000000189351', '0000000000189345', '0000000000189322', '0000000000189324', '0000000000189320',
    ],
  },
];

function stitched(ids) {
  const roads = ids.map((id) => {
    const road = roadById.get('TRONROUT' + id);
    if (!road?.width) throw new Error('Expected a recorded surface carriageway for ' + id);
    return road;
  });
  const joins = roads.map((road, i) => {
    const next = new Set(roads[(i + 1) % roads.length].points.map(key));
    const shared = road.points.filter((point) => next.has(key(point)));
    if (shared.length !== 1) throw new Error('Ambiguous or disconnected join at ' + road.id);
    return key(shared[0]);
  });
  return roads.flatMap((road, i) => {
    const from = road.points.findIndex((p) => key(p) === joins.at(i - 1));
    const to = road.points.findIndex((p) => key(p) === joins[i]);
    if (from === to) throw new Error('Empty traverse at ' + road.id);
    const points = road.points.slice(Math.min(from, to), Math.max(from, to) + 1).map(worldPoint);
    if (from > to) points.reverse();
    return points.slice(1).map((b, j) => ({ a: points[j], b, road }));
  });
}

const roadSegments = surface.filter(({ width }) => width > 0).flatMap((road) => {
  const points = road.points.map(worldPoint);
  return points.slice(1).map((b, i) => {
    const a = points[i], half = road.width / 2;
    return { a, b, half, bounds: expand(boundsOf([a, b]), half + 16), along: toward(a, b), length: distance(a, b) };
  });
});
const buildings = snapshot.buildings.map(({ id, rings }) => {
  const metric = rings.map((ring) => ring.map(worldPoint));
  return {
    id, rings: metric, bounds: boundsOf(metric[0]),
    edges: metric.flatMap((ring) => ring.map((a, i) => [a, ring[(i + 1) % ring.length]])),
  };
});

function nearbyRoads(point) {
  return roadSegments.filter((segment) => contains(point, segment.bounds));
}

function outside(point, nearby) {
  return Math.max(0, Math.min(...nearby.map(({ a, b, half }) => segmentDistance(point, a, b) - half)));
}

function nearestFacade(point) {
  let gap = Infinity, id = null, inside = false;
  for (const building of buildings) {
    const [w, n, e, s] = building.bounds;
    const [x, z] = point;
    if (Math.hypot(Math.max(w - x, x - e, 0), Math.max(n - z, z - s, 0)) > gap) continue;
    if (contains(point, building.bounds) && inRing(point, building.rings[0]) && !building.rings.slice(1).some((ring) => inRing(point, ring))) {
      inside = true;
    }
    for (const [a, b] of building.edges) {
      const d = segmentDistance(point, a, b);
      if (d < gap) { gap = d; id = building.id; }
    }
  }
  return { gap, id, inside };
}

// Intersect the cross-section with a rectangular strip and its round end caps.
function clipInterval(value, slope, low, high) {
  if (Math.abs(slope) < epsilon) return value < low - epsilon || value > high + epsilon ? [Infinity, -Infinity] : [-Infinity, Infinity];
  const a = (low - value) / slope, b = (high - value) / slope;
  return [Math.min(a, b), Math.max(a, b)];
}

function carriagewayIntervals(point, normal, nearby) {
  const intervals = [];
  for (const { a, b, half, length, along } of nearby) {
    const rel = diff(point, a);
    const [a0, a1] = clipInterval(dot(rel, along), dot(normal, along), 0, length);
    const [b0, b1] = clipInterval(cross(along, rel), cross(along, normal), -half, half);
    const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
    if (lo <= hi) intervals.push([lo, hi]);
    for (const cap of [a, b]) {
      const radial = diff(cap, point);
      const h2 = half ** 2 - cross(normal, radial) ** 2;
      if (h2 >= 0) {
        const projection = dot(normal, radial), h = Math.sqrt(h2);
        intervals.push([projection - h, projection + h]);
      }
    }
  }
  const merged = [];
  for (const [lo, hi] of intervals.sort(([a], [b]) => a - b)) {
    const last = merged.at(-1);
    if (last && last[1] + epsilon >= lo) last[1] = Math.max(last[1], hi);
    else merged.push([lo, hi]);
  }
  return merged.find(([lo, hi]) => lo <= epsilon && hi >= -epsilon);
}

function clearWidth(point, way, nearby, width, inside) {
  if (inside) return { clear: 0, centred: 0 };
  const normal = left(way);
  const asphalt = carriagewayIntervals(point, normal, nearby);
  if (!asphalt) return { clear: 0, centred: 0 };
  let lo = Math.max(-width, asphalt[0]), hi = Math.min(width, asphalt[1]);
  for (const { edges, bounds } of buildings) {
    if (!contains(point, expand(bounds, width + epsilon))) continue;
    for (const [a, b] of edges) {
      const edge = diff(b, a);
      const divisor = cross(normal, edge);
      if (Math.abs(divisor) < epsilon) continue;
      const rel = diff(a, point);
      const onWall = cross(rel, normal) / divisor;
      if (onWall < 0 || onWall > 1) continue;
      const onNormal = cross(rel, edge) / divisor;
      if (onNormal >= 0) hi = Math.min(hi, onNormal);
      else lo = Math.max(lo, onNormal);
    }
  }
  return { clear: Math.min(width, hi - lo), centred: Math.min(width, Math.max(0, 2 * Math.min(-lo, hi))) };
}

function simplify(points, tolerance) {
  let worst = tolerance, split = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = segmentDistance(points[i], points[0], points.at(-1));
    if (d > worst) { worst = d; split = i; }
  }
  return split ? [...simplify(points.slice(0, split + 1), tolerance).slice(0, -1), ...simplify(points.slice(split), tolerance)] :
    [points[0], points.at(-1)];
}

function fillet(corner, radius) {
  const { point, inWay, outWay, angle, tangent } = corner;
  const run = radius * tangent;
  const a = offset(point, inWay, -run), b = offset(point, outWay, run);
  return { from: 0, a, b, length: radius * Math.abs(angle),
    arc: { centre: offset(a, left(inWay), Math.sign(angle) * radius), radius, sweep: angle } };
}

function alignmentFor(source, controls) {
  const raw = source.map(({ a }) => a);
  const midway = Math.floor(raw.length / 2);
  const simplification = 1.15;
  const simplified = [...simplify(raw.slice(0, midway + 1), simplification).slice(0, -1),
    ...simplify([...raw.slice(midway), raw[0]], simplification).slice(0, -1)];
  for (const { near } of controls) {
    if (simplified.filter((point) => distance(point, near) < 2).length !== 1) throw new Error('Source junction moved at ' + near);
  }
  const vertices = simplified.flatMap((p) => controls.find(({ near }) => distance(p, near) < 2)?.points ?? [p]);
  const corners = vertices.map((point, i) => {
    const before = vertices.at(i - 1), after = vertices[(i + 1) % vertices.length];
    const inWay = toward(before, point), outWay = toward(point, after);
    const angle = Math.atan2(cross(inWay, outWay), dot(inWay, outWay));
    return { point, inWay, outWay, angle, tangent: Math.tan(Math.abs(angle) / 2), span: distance(point, after), trim: 0 };
  });
  for (const corner of corners) {
    // Keep shallow bends close to the axis. Sweep sharper junctions on larger arcs where the source permits.
    const radius = Math.min(110, Math.max(targetRadius, 1.1 / (1 - Math.cos(corner.angle / 2))));
    corner.trim = radius * corner.tangent;
  }
  for (const [i, corner] of corners.entries()) {
    const next = corners[(i + 1) % corners.length];
    const share = (corner.span - 0.001) / (corner.trim + next.trim);
    if (share < 1) { corner.trim *= share; next.trim *= share; }
  }
  const arcs = corners.map((corner) => {
    if (Math.abs(corner.angle) < epsilon) return { from: 0, a: corner.point, b: corner.point, length: 0 };
    const preferred = corner.trim / corner.tangent;
    const ranks = [preferred, ...Array.from({ length: Math.floor(Math.min(30, preferred) * 2) }, (_, i) => (i + 1) / 2)];
    let best = Infinity, selected;
    for (const radius of ranks) {
      const arc = fillet(corner, radius);
      const checks = Math.ceil(arc.length / 0.75);
      let pavement = 0, facade = Infinity;
      for (let i = 0; i <= checks; i++) {
        const { point } = positionOn(arc, arc.length * i / checks);
        pavement = Math.max(pavement, outside(point, nearbyRoads(point)));
        const wall = nearestFacade(point);
        facade = Math.min(facade, wall.inside ? -wall.gap : wall.gap);
      }
      const cost = Math.max(0, targetRadius - radius) + Math.max(0, minimumRadius - radius) +
        5 * pavement + 50 * Math.max(0, facadeReserve - facade);
      if (cost < best) { best = cost; selected = arc; }
      if (best < epsilon) break;
    }
    return selected;
  });
  const alignment = [];
  let length = 0;
  const append = (piece) => {
    if (piece.length < epsilon) return;
    alignment.push({ ...piece, from: length });
    length += piece.length;
  };
  for (const [i, arc] of arcs.entries()) {
    const next = arcs[(i + 1) % arcs.length];
    // Start on the first named avenue with the first tangent, and put the last arc across the seam.
    append({ a: arc.b, b: next.a, length: distance(arc.b, next.a) });
    append(next);
  }
  if (distance(alignment[0].a, alignment.at(-1).b) > epsilon) throw new Error('Open alignment');
  return { length, alignment };
}

function checkAlignment({ id, length, alignment }) {
  const points = [];
  let previous = alignment.at(-1);
  for (const piece of alignment) {
    const end = positionOn(previous, previous.from + previous.length);
    const start = positionOn(piece, piece.from);
    if (distance(end.point, start.point) > 0.00001 || dot(end.way, start.way) < 1 - epsilon) {
      throw new Error('Disconnected alignment or non-tangent join on ' + id);
    }
    const count = Math.ceil(piece.length / 1.5);
    for (let i = 0; i < count; i++) points.push(positionOn(piece, piece.from + i * piece.length / count).point);
    previous = piece;
  }
  const segments = points.map((a, i) => ({ a, vector: diff(points[(i + 1) % points.length], a) }));
  for (const [i, first] of segments.entries()) for (let j = i + 2; j < segments.length; j++) {
    if (i === 0 && j === segments.length - 1) continue;
    const second = segments[j];
    const between = diff(second.a, first.a);
    const divisor = cross(first.vector, second.vector);
    if (Math.abs(divisor) < epsilon) continue;
    const alongFirst = cross(between, second.vector) / divisor;
    const alongSecond = cross(between, first.vector) / divisor;
    if (alongFirst > epsilon && alongFirst < 1 - epsilon && alongSecond > epsilon && alongSecond < 1 - epsilon) {
      throw new Error('Alignment crosses itself on ' + id);
    }
  }
  if (length < 1500 || length > 2600) throw new Error('Unexpected lap length for ' + id);
}

function readAt(pose, source) {
  const { point, way, radius } = pose;
  let nearest, deviation = Infinity;
  for (const { a, b, road } of source) {
    const d = segmentDistance(point, a, b);
    if (d < deviation) { deviation = d; nearest = road; }
  }
  const roads = nearbyRoads(point);
  const pavement = outside(point, roads);
  const facade = nearestFacade(point);
  const { clear, centred } = clearWidth(point, way, roads, nearest.width, facade.inside);
  return { point, radius, deviation, clear, centred, pavement, facade, road: nearest };
}

function runs(rows, condition, summarize) {
  if (!rows.some(condition)) return [];
  // Join a run split by station zero. Its end is represented beyond lap length.
  const start = (rows.findIndex((row) => !condition(row)) + 1) % rows.length;
  const lap = rows.at(-1).to;
  const found = [];
  let run = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[(start + i) % rows.length];
    const shift = start + i >= rows.length ? lap : 0;
    if (condition(row)) run.push({ ...row, from: row.from + shift, to: row.to + shift });
    else if (run.length) { found.push(summarize(run)); run = []; }
  }
  if (run.length) found.push(summarize(run));
  return found.sort((a, b) => a.from - b.from);
}

const minOf = (rows, read) => Math.min(...rows.map(read));
const maxOf = (rows, read) => Math.max(...rows.map(read));
const limits = (rows) => ({
  from: round(rows[0].from), to: round(rows.at(-1).to),
  streets: [...new Set(rows.map(({ road }) => nameOf(road)))],
  cleabs: [...new Set(rows.map(({ road }) => road.id))],
  minClear: round(minOf(rows, (r) => r.clear)),
  minCentred: round(minOf(rows, (r) => r.centred)),
  minRadius: Number.isFinite(minOf(rows, (r) => r.radius ?? Infinity)) ? round(minOf(rows, (r) => r.radius ?? Infinity)) : null,
  maxPavementDepth: round(maxOf(rows, (r) => r.pavement)),
  minFacade: round(minOf(rows, (r) => r.facade.gap)),
});
const narrow = (r) => r.clear < targetWidth - widthTolerance;
const undersized = (r) => r.clear < pinchWidth - widthTolerance;

function assess(route, source) {
  const { length, alignment } = route;
  const rows = alignment.flatMap((piece) => {
    const count = Math.ceil(piece.length / step);
    return Array.from({ length: count }, (_, i) => {
      const from = piece.from + i * piece.length / count, to = piece.from + (i + 1) * piece.length / count;
      const row = readAt(positionOn(piece, (from + to) * 0.5), source);
      if (!contains(row.point, pilot) || !Number.isFinite(row.pavement)) throw new Error('Alignment leaves the saved IGN coverage');
      return { ...row, from, to };
    });
  });
  const straightAt = (at) => loopPosition(route, at).radius === null;
  const widths = runs(rows, narrow, (run) => {
    const info = limits(run);
    const testFrom = info.from - straightLead, testTo = info.to + straightLead;
    const straightApproaches = Array.from({ length: Math.ceil((testTo - testFrom) / step) + 1 }, (_, i) =>
      straightAt(Math.min(testTo, testFrom + i * step))).every(Boolean);
    return { ...info, qualifiesAsShortStraightPinch: !run.some(undersized) &&
      info.to - info.from <= pinchMaxLength && straightApproaches };
  });
  const straightRuns = alignment.filter((p) => !p.arc && p.length >= 36).sort((a, b) => b.length - a.length)
    .map((p) => ({ from: round(p.from), length: round(p.length), street: nameOf(readAt(positionOn(p, p.from + 0.5 * p.length), source).road) }));
  return {
    widthShare: round(100 * rows.reduce((sum, r) => sum + (narrow(r) ? 0 : r.to - r.from), 0) / length),
    minRadius: round(Math.min(...alignment.flatMap((p) => p.arc ? [p.arc.radius] : []))),
    minClear: round(minOf(rows, (r) => r.clear)),
    minFacade: round(minOf(rows, (r) => r.facade.gap)),
    straightRuns,
    misses: {
      width12: widths,
      width8_55: runs(rows, undersized, limits),
      radius22: runs(rows, (r) => r.radius !== null && r.radius < targetRadius - epsilon, limits),
      radius17: runs(rows, (r) => r.radius !== null && r.radius < minimumRadius - epsilon, limits),
      pavement: runs(rows, (r) => r.pavement > epsilon, (run) => {
        const deepest = run.reduce((a, b) => a.pavement >= b.pavement ? a : b);
        return { ...limits(run), peakAt: round((deepest.from + deepest.to) / 2), peakLonLat: lonLat(deepest.point) };
      }),
      facadeReserve: runs(rows, (r) => r.facade.gap < facadeReserve || r.facade.inside, limits),
      footprint: runs(rows, (r) => r.facade.inside, limits),
    },
  };
}

function sampleAt(route, source, metres) {
  const r = readAt(loopPosition(route, metres), source);
  return {
    at: metres, lonLat: lonLat(r.point), street: nameOf(r.road), cleabs: r.road.id, recordedWidth: r.road.width,
    clearWidth: round(r.clear), centredWidth: round(r.centred), radius: r.radius === null ? null : round(r.radius),
    facadeGap: round(r.facade.gap), facadeCleabs: r.facade.id, pavementDepth: round(r.pavement),
  };
}

const out = routes.map(({ roads, controls = [], ...route }) => {
  const source = stitched(roads);
  const design = { ...route, ...alignmentFor(source, controls) };
  checkAlignment(design);
  const analysis = assess(design, source);
  if (analysis.misses.footprint.length) throw new Error('Alignment enters an IGN building footprint on ' + route.id);
  const samples = Array.from({ length: Math.ceil(design.length / 10) }, (_, i) => sampleAt(design, source, i * 10));
  const sourceRoads = [...new Set(source.map(({ road }) => road))].map((r) => ({
    cleabs: r.id, street: nameOf(r), recordedWidth: r.width, modified: r.modified,
  }));
  return { ...design, ...analysis, samples, sourceRoads };
});

const rivoli = surface.filter((r) => r.name === 'Rue de Rivoli').map((r) => ({ cleabs: r.id, recordedWidth: r.width }));
const audit = {
  version: 1, source: 'IGN BD TOPO® · Licence Ouverte 2.0 · saved pilot, 27 December 2026',
  frame: { origin: [2.332, 48.868], axes: 'east, south', units: 'metres' },
  definitions: {
    recordedWidth: 'IGN width of the nearest traversed axis segment. Widths retain their individual carriageway records.',
    clearWidth: 'Contiguous known-width carriageway at the racing line normal, clipped by IGN footprints and capped at recorded width. Zero if the centre is outside.',
    centredWidth: 'Symmetric share of that clear cross-section about the proposed centreline.',
    facadeGap: 'Shortest horizontal distance to an IGN footprint boundary, including courtyard walls.',
    radius: 'Centreline circular-arc radius, or null on a tangent.',
    pavementDepth: 'Distance of the racing centreline past the nearest modelled carriageway edge.',
    rangeEnd: 'Intervals use lap metres. An end greater than lap length wraps through station zero.',
  },
  thresholds: { targetWidth, pinchWidth, targetRadius, minimumRadius, pinchMaxLength, straightLead, facadeReserve, scanStepMax: step },
  tiles: { existing: 35, added: 0 }, sampleStep: 10, recommended: 'paris-grand-loop', rivoli,
  routes: out,
};
// Keep each row on one line to make consecutive stations easy to inspect in a text editor.
const compactRows = (json) => json.replace(/^( {8})\{\n(.*?)^ {8}\}(,?)$/gms, (_, indent, body, comma) =>
  indent + JSON.stringify(JSON.parse('{' + body + '}')) + comma);
await writeFile('debug/city-data/paris-grand-loop.json', compactRows(JSON.stringify(audit, null, 2)) + '\n');
for (const { label, length, widthShare, minRadius, minClear, minFacade, misses, straightRuns } of out) {
  console.log(label, round(length), widthShare, minRadius, minClear, minFacade,
    Object.fromEntries(Object.entries(misses).map(([kind, entries]) => [kind, entries.length])), straightRuns.slice(0, 3));
}
