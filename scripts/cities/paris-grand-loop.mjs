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

const capucinesToHaussmann = [
  '0000000000186526', '0000000000186535', '0000000000185651', '0000000000185656',
  '0000000000185653', '0000000000185646', '0000002496153447',
];
const haussmann = [
  '0000000000184800', '0000002496153437', '0000000000184801', '0000002496153404',
  '0000000000184780', '0000000000185623', '0000000000185630', '0000000000185613', '0000002007665059',
];
const italiensToCapucines = [
  '0000002496153407', '0000002007665058', '0000000000185615', '0000000000185625', '0000000000185628',
  '0000000000185633', '0000000000185626', '0000000000185627', '0000000000185629', '0000000000185648',
  '0000000000185644', '0000000000185643', '0000000000185657', '0000000000186536',
];
// These controls shape the racing line in the audit's east/south metric frame.
const operaControls = [
  { near: [6, -292], points: [] }, // Stay on one tangent across the square.
  { near: [190, -338], points: [] },
  { near: [-149, -252], points: [[-164, -247]] }, // Capucines into Scribe
  { near: [-153, -269], points: [[-132.7, -338]] },
  { near: [-104, -421], points: [[-107, -428]] }, // Scribe into Auber
  { near: [-21, -351], points: [] },
  { near: [23, -353], points: [[26, -353]] },
  { near: [30, -363], points: [] },
  { near: [81, -535], points: [] },
  { near: [91, -550], points: [[88, -554]] }, // Halévy into Haussmann
];
const landmarks = ['Palais Garnier', 'Galeries Lafayette', 'Opéra-Comique approaches', 'Richelieu–Drouot'];
const routes = [
  {
    id: 'paris-grand-loop', label: 'Grands Boulevards', landmarks,
    roads: [...capucinesToHaussmann, ...haussmann, '0000002007665060', ...italiensToCapucines],
    controls: [...operaControls,
      { near: [529, -459], points: [[462.3, -473.5], [528.68, -462]] },
      { near: [565, -451], points: [[614, -441]] },
      { near: [562, -440], points: [] },
      { near: [536, -428], points: [] },
      { near: [443, -406], points: [[443.112, -402.5], [405, -395]] },
    ],
  },
  {
    id: 'paris-grand-loop-richelieu', label: 'Richelieu–Drouot east', landmarks,
    roads: [...capucinesToHaussmann, ...haussmann, '0000000000185614', '0000000000185612', ...italiensToCapucines],
    controls: operaControls,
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
      let pavement = 0, facade = Infinity, halfClear = Infinity;
      for (let i = 0; i <= checks; i++) {
        const { point, way } = positionOn(arc, arc.length * i / checks);
        const nearby = nearbyRoads(point);
        pavement = Math.max(pavement, outside(point, nearby));
        const section = carriagewayIntervals(point, left(way), nearby);
        halfClear = Math.min(halfClear, section ? Math.min(-section[0], section[1]) : 0);
        const wall = nearestFacade(point);
        facade = Math.min(facade, wall.inside ? -wall.gap : wall.gap);
      }
      const cost = Math.max(0, targetRadius - radius) + Math.max(0, minimumRadius - radius) +
        45 * pavement + 12 * Math.max(0, facadeReserve - Math.min(facade, halfClear));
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
  if (length > 2600) throw new Error('Unexpected lap length for ' + id);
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

function scan(route, source) {
  return route.alignment.flatMap((piece) => {
    const count = Math.ceil(piece.length / step);
    return Array.from({ length: count }, (_, i) => {
      const from = piece.from + i * piece.length / count, to = piece.from + (i + 1) * piece.length / count;
      const row = readAt(positionOn(piece, (from + to) * 0.5), source);
      if (!contains(row.point, pilot) || !Number.isFinite(row.pavement)) throw new Error('Alignment leaves the saved IGN coverage');
      return { ...row, from, to };
    });
  });
}

function startOnWideStraight(route, source) {
  const rows = scan(route, source);
  // The grid sits on the proposed centreline, so use the symmetric width here.
  const wide = runs(rows, (r) => r.radius === null && r.centred >= targetWidth - widthTolerance,
    (run) => ({ from: run[0].from, length: run.at(-1).to - run[0].from }))
    .sort((a, b) => b.length - a.length)[0];
  if (!wide || wide.length < 36) throw new Error('No 36 m starting straight on ' + route.id);
  const { alignment } = route;
  // Step just inside the tangent so rounding cannot select the preceding arc.
  const edge = wide.from + 2 * epsilon;
  const gridAt = readAt(loopPosition(route, edge), source).centred >= targetWidth - widthTolerance ? edge : wide.from + step;
  const i = alignment.findIndex((p) => p.from + p.length > gridAt);
  const first = alignment[i];
  const length = wide.from + wide.length - gridAt;
  const grid = positionOn(first, gridAt);
  for (let s = 0; s <= 36; s += step) {
    const start = readAt(loopPosition(route, gridAt + s), source);
    if (start.radius !== null || start.centred < targetWidth - widthTolerance) {
      throw new Error('Starting grid leaves the 12 m straight on ' + route.id);
    }
  }
  let from = 0;
  const reordered = [
    { ...first, a: grid.point, length: first.from + first.length - gridAt },
    ...alignment.slice(i + 1), ...alignment.slice(0, i),
    { ...first, b: grid.point, length: gridAt - first.from },
  ].filter((p) => p.length >= epsilon).map((piece) => {
    const next = { ...piece, from };
    from += piece.length;
    return next;
  });
  return { ...route, alignment: reordered, grid: { length: round(length), street: nameOf(readAt(grid, source).road), lonLat: lonLat(grid.point) } };
}

function assess(route, source) {
  const { length, alignment } = route;
  const rows = scan(route, source);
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
    .map(({ from, length }) => ({
      from: round(from), length: round(length),
      streets: [...new Set(rows.filter((r) => r.from >= from && r.from < from + length).map(({ road }) => nameOf(road)))],
    }));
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
      sweptEdgeReserve: runs(rows, (r) => r.centred < 2 * facadeReserve - widthTolerance, limits),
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
  const design = startOnWideStraight({ ...route, ...alignmentFor(source, controls) }, source);
  checkAlignment(design);
  const analysis = assess(design, source);
  if (design.length < 1500 && analysis.misses.width12.length) throw new Error('Short lap has a width miss on ' + route.id);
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
    sweptEdgeReserve: 'Centred width below 4.49 m, the 3.29 m swept kart plus 0.60 m on each side.',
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
