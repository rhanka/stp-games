/** Draw and audit candidate racing lines using the saved, normalized IGN pilot. */
import { readFile, writeFile } from 'node:fs/promises';
import { runnerImport } from 'vite';

const load = async (name) => (await runnerImport('src/cities/tiles/' + name + '.ts', { configFile: false })).module;
const { DROUOT_NEIGHBOURS, PILOT, PILOT_ORIGIN, contains, geographic, metresAt, worldPoint } = await load('grid');
const { boundsOf, distance, expand, inRing, offset, segmentDistance, toward } = await load('plan');
const { positionOn, loopPosition, sectionWidths, selectRadius } = await load('grandLoop');
const { circle, rectangle } = await load('surface');
const { surveyedRoad } = await load('grandRoad');
const { pilotAddresses } = await load('stream');
const { readTile, tileKey } = await load('tile');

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
const sweptKartWidth = 3.29;
const neutralKart = { halfWidth: 1.07, front: 1.64, rear: 1.42 };
const facadeReserve = sweptKartWidth / 2 + 0.6;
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
  { near: [-149, -252], points: [[-162.19, -247.28]], radius: 17.25 }, // Capucines into Scribe
  { near: [-153, -269], points: [[-137.769, -315.781], [-119.094, -374.6603]], radius: 180 },
  { near: [-104, -421], points: [[-110.114, -433.463]], radius: 19.416 }, // Scribe into Auber
  { near: [-21, -351], points: [[-42.0054, -368.9351]], radius: 180 },
  { near: [-10, -344], points: [[-12.06, -344.0096058]], radius: 31 },
  { near: [23, -353], points: [[27.9050192, -353.87]], radius: 24 },
  { near: [30, -363], points: [] },
  { near: [60, -469], points: [[59.8959696, -469.1961398]], radius: 180 },
  { near: [81, -535], points: [] },
  { near: [91, -550], points: [[86.17, -551.49]], radius: 21.5 }, // Halévy into Haussmann
];
const landmarks = ['Palais Garnier', 'Galeries Lafayette', 'Opéra-Comique approaches', 'Richelieu–Drouot'];
const routes = [
  {
    id: 'paris-grand-loop', label: 'Grands Boulevards', landmarks,
    roads: [...capucinesToHaussmann, ...haussmann, '0000002007665060', ...italiensToCapucines],
    controls: [...operaControls,
      { near: [529, -459], points: [[462.35, -473.48], [504,-462.7953]], radius: 110 },
      { near: [565, -451], points: [[672.2981,-448.0711]], radius: 17 },
      { near: [562, -440], points: [] },
      { near: [536, -428], points: [[511,-419.6299]], radius: 110 },
      { near: [443, -406], points: [[413.38, -397.34]], radius: 180 },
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
    const ribbon = [rectangle(a, b, half), ...[a, b].map((p) => circle(p, half, half > 5 ? 12 : 8))];
    return { a, b, half, ribbon, bounds: expand(boundsOf([a, b]), half + 16), along: toward(a, b), length: distance(a, b) };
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
  if (inside) return sectionWidths(undefined);
  const normal = left(way);
  const asphalt = carriagewayIntervals(point, normal, nearby);
  if (!asphalt) return sectionWidths(undefined);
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
  const widths = sectionWidths([lo, hi]);
  return { fullStreetWidth: Math.min(width, widths.fullStreetWidth),
    symmetricCorridorWidth: Math.min(width, widths.symmetricCorridorWidth) };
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

function alignmentFor(source, controls, recommended) {
  const raw = source.map(({ a }) => a);
  const midway = Math.floor(raw.length / 2);
  const simplification = 1.15;
  const simplified = [...simplify(raw.slice(0, midway + 1), simplification).slice(0, -1),
    ...simplify([...raw.slice(midway), raw[0]], simplification).slice(0, -1)];
  for (const { near } of controls) {
    if (simplified.filter((point) => distance(point, near) < 2).length !== 1) throw new Error('Source junction moved at ' + near);
  }
  const vertices = simplified.flatMap((p) => {
    const control = controls.find(({ near }) => distance(p, near) < 2);
    return (control?.points ?? [p]).map((point) => ({ point, radius: control?.radius }));
  });
  const corners = vertices.map(({ point, radius }, i) => {
    const before = vertices.at(i - 1).point, after = vertices[(i + 1) % vertices.length].point;
    const inWay = toward(before, point), outWay = toward(point, after);
    const angle = Math.atan2(cross(inWay, outWay), dot(inWay, outWay));
    const tangent = Math.tan(Math.abs(angle) / 2);
    return { point, inWay, outWay, angle, tangent, span: distance(point, after),
      preferred: radius ?? Math.min(110, Math.max(targetRadius, 1.1 / (1 - Math.cos(angle / 2)))) };
  });
  const trims = corners.map(({ tangent, preferred }) => tangent * (recommended ? minimumRadius : preferred));
  if (!recommended) {
    // The east option is a comparison. Record its geometric misses on the shorter chords.
    for (const [i, corner] of corners.entries()) {
      const next = (i + 1) % corners.length;
      const share = (corner.span - 0.001) / (trims[i] + trims[next]);
      if (share < 1) { trims[i] *= share; trims[next] *= share; }
    }
  }
  const arcs = corners.map((corner, i) => {
    if (Math.abs(corner.angle) < epsilon) return { from: 0, a: corner.point, b: corner.point, length: 0 };
    const prev = corners.at(i - 1);
    const floor = recommended ? minimumRadius : Math.min(minimumRadius, trims[i] / corner.tangent);
    const limit = Math.min(180, (Math.min(prev.span - trims.at(i - 1), corner.span - trims[(i + 1) % corners.length]) - 0.001) / corner.tangent);
    const preferred = recommended ? corner.preferred : trims[i] / corner.tangent;
    const penalty = (radius) => {
      const arc = fillet(corner, radius);
      const checks = Math.ceil(arc.length / 0.5);
      let pavement = 0, halfClear = Infinity;
      for (let i = 0; i <= checks; i++) {
        const { point, way } = positionOn(arc, arc.length * i / checks);
        const nearby = nearbyRoads(point);
        pavement = Math.max(pavement, outside(point, nearby));
        const section = carriagewayIntervals(point, left(way), nearby);
        halfClear = Math.min(halfClear, section ? Math.min(-section[0], section[1]) : 0);
      }
      return 45 * pavement + 12 * Math.max(0, facadeReserve - halfClear);
    };
    if (recommended && limit < minimumRadius) throw new Error('Tangents too short for a 17 m turn near ' + corner.point);
    const radius = selectRadius(recommended ? Math.max(targetRadius, preferred) : preferred,
      Math.min(floor, limit), limit, penalty, preferred);
    trims[i] = radius * corner.tangent;
    return fillet(corner, radius);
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

function neutralKartCut(point, way, roads) {
  const normal = left(way);
  let depth = 0;
  for (let i = 0; i <= 12; i++) {
    const along = offset(point, way, -neutralKart.rear + (neutralKart.front + neutralKart.rear) * i / 12);
    for (let j = -4; j <= 4; j++) {
      const probe = offset(along, normal, neutralKart.halfWidth * j / 4);
      let gap = Infinity;
      for (const { a, b, half, ribbon } of roads) {
        if (segmentDistance(probe, a, b) - half > gap) continue;
        for (const ring of ribbon) {
          if (inRing(probe, ring)) gap = 0;
          else for (const [k, edge] of ring.entries()) gap = Math.min(gap, segmentDistance(probe, edge, ring[(k + 1) % ring.length]));
          if (gap === 0) break;
        }
        if (gap === 0) break;
      }
      depth = Math.max(depth, gap);
    }
  }
  return depth;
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
  const widths = clearWidth(point, way, roads, nearest.width, facade.inside);
  return { point, radius, ...widths, pavement, facade, road: nearest };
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
  minFullStreetWidth: round(minOf(rows, (r) => r.fullStreetWidth)),
  minSymmetricCorridorWidth: round(minOf(rows, (r) => r.symmetricCorridorWidth)),
  minRadius: Number.isFinite(minOf(rows, (r) => r.radius ?? Infinity)) ? round(minOf(rows, (r) => r.radius ?? Infinity)) : null,
  maxPavementDepth: round(maxOf(rows, (r) => r.pavement)),
  minFacade: round(minOf(rows, (r) => r.facade.gap)),
});
const below = (width, threshold) => (r) => r[width] < threshold - widthTolerance;

function scan(route, source) {
  return route.alignment.flatMap((piece) => {
    const count = Math.ceil(piece.length / step);
    return Array.from({ length: count }, (_, i) => {
      const from = piece.from + i * piece.length / count, to = piece.from + (i + 1) * piece.length / count;
      const pose = positionOn(piece, (from + to) * 0.5);
      const row = readAt(pose, source);
      if (!contains(row.point, pilot) || !Number.isFinite(row.pavement)) throw new Error('Alignment leaves the saved IGN coverage');
      return { ...row, from, to, way: pose.way };
    });
  });
}

function startOnWideStraight(route, source) {
  const rows = scan(route, source);
  // The grid sits on the proposed centreline, so use the symmetric width here.
  const wide = runs(rows, (r) => r.radius === null && r.symmetricCorridorWidth >= targetWidth - widthTolerance,
    (run) => ({ from: run[0].from, length: run.at(-1).to - run[0].from }))
    .sort((a, b) => b.length - a.length)[0];
  if (!wide || wide.length < 36) throw new Error('No 36 m starting straight on ' + route.id);
  const { alignment } = route;
  // Step just inside the tangent so rounding cannot select the preceding arc.
  const edge = wide.from + 2 * epsilon;
  const gridAt = readAt(loopPosition(route, edge), source).symmetricCorridorWidth >= targetWidth - widthTolerance ? edge : wide.from + step;
  const i = alignment.findIndex((p) => p.from + p.length > gridAt);
  const first = alignment[i];
  const length = wide.from + wide.length - gridAt;
  const grid = positionOn(first, gridAt);
  for (let s = 0; s <= 36; s += step) {
    const start = readAt(loopPosition(route, gridAt + s), source);
    if (start.radius !== null || start.symmetricCorridorWidth < targetWidth - widthTolerance) {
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
  const rows = scan(route, source).map((row) => ({
    ...row, neutralKartCut: neutralKartCut(row.point, row.way, nearbyRoads(row.point)),
  }));
  const straightAt = (at) => loopPosition(route, at).radius === null;
  const widthRuns = (width, atLeast) => runs(rows, below(width, atLeast), (run) => {
    const info = limits(run);
    const testFrom = info.from - straightLead, testTo = info.to + straightLead;
    const straightApproaches = Array.from({ length: Math.ceil((testTo - testFrom) / step) + 1 }, (_, i) =>
      straightAt(Math.min(testTo, testFrom + i * step))).every(Boolean);
    if (atLeast !== targetWidth) return info;
    return { ...info, qualifiesAsShortStraightPinch: !run.some(below(width, pinchWidth)) &&
      info.to - info.from <= pinchMaxLength && straightApproaches };
  });
  const straightRuns = alignment.filter((p) => !p.arc && p.length >= 36).sort((a, b) => b.length - a.length)
    .map(({ from, length }) => ({
      from: round(from), length: round(length),
      streets: [...new Set(rows.filter((r) => r.from >= from && r.from < from + length).map(({ road }) => nameOf(road)))],
    }));
  const widths = (name) => {
    const narrow = below(name, targetWidth), pinched = below(name, pinchWidth);
    const total = (condition) => rows.reduce((sum, row) => sum + (condition(row) ? row.to - row.from : 0), 0);
    return { shareAtLeast12m: round(100 * total((row) => !narrow(row)) / length), metresBelow8_55m: round(total(pinched)),
      minimum: round(minOf(rows, (row) => row[name])),
      below12m: widthRuns(name, targetWidth), below8_55m: widthRuns(name, pinchWidth) };
  };
  return {
    fullStreetWidth: widths('fullStreetWidth'),
    symmetricCorridorWidth: widths('symmetricCorridorWidth'),
    minRadius: round(Math.min(...alignment.flatMap((p) => p.arc ? [p.arc.radius] : []))),
    minFacade: round(minOf(rows, (r) => r.facade.gap)),
    straightRuns,
    misses: {
      radius22: runs(rows, (r) => r.radius !== null && r.radius < targetRadius - epsilon, limits),
      radius17: runs(rows, (r) => r.radius !== null && r.radius < minimumRadius - epsilon, limits),
      pavement: runs(rows, (r) => r.pavement > epsilon, (run) => {
        const deepest = run.reduce((a, b) => a.pavement >= b.pavement ? a : b);
        return { ...limits(run), peakAt: round((deepest.from + deepest.to) / 2), peakLonLat: lonLat(deepest.point) };
      }),
      neutralKart: runs(rows, (r) => r.neutralKartCut > epsilon, (run) => ({
        ...limits(run), maxKartCut: round(maxOf(run, (r) => r.neutralKartCut)),
      })),
      sweptKart: runs(rows, below('symmetricCorridorWidth', sweptKartWidth), limits),
      sweptEdgeReserve: runs(rows, below('symmetricCorridorWidth', 2 * facadeReserve), limits),
      facadeReserve: runs(rows, (r) => r.facade.gap < facadeReserve || r.facade.inside, limits),
      footprint: runs(rows, (r) => r.facade.inside, limits),
    },
  };
}

function sampleAt(route, source, metres) {
  const r = readAt(loopPosition(route, metres), source);
  return {
    at: metres, lonLat: lonLat(r.point), street: nameOf(r.road), cleabs: r.road.id, recordedWidth: r.road.width,
    fullStreetWidth: round(r.fullStreetWidth), symmetricCorridorWidth: round(r.symmetricCorridorWidth), radius: r.radius === null ? null : round(r.radius),
    facadeGap: round(r.facade.gap), facadeCleabs: r.facade.id, pavementDepth: round(r.pavement),
  };
}

const out = routes.map(({ roads, controls = [], ...route }) => {
  const source = stitched(roads);
  const design = startOnWideStraight({ ...route, ...alignmentFor(source, controls, route.id === routes[0].id) }, source);
  checkAlignment(design);
  const analysis = assess(design, source);
  if (design.length < 1500 && analysis.symmetricCorridorWidth.below12m.length) throw new Error('Short lap has a width miss on ' + route.id);
  if (analysis.misses.footprint.length) throw new Error('Alignment enters an IGN building footprint on ' + route.id);
  const samples = Array.from({ length: Math.ceil(design.length / 10) }, (_, i) => sampleAt(design, source, i * 10));
  const sourceRoads = [...new Set(source.map(({ road }) => road))].map((r) => ({
    cleabs: r.id, street: nameOf(r), recordedWidth: r.width, modified: r.modified,
  }));
  return { ...design, ...analysis, samples, sourceRoads };
});

const rivoli = surface.filter((r) => r.name === 'Rue de Rivoli').map((r) => ({ cleabs: r.id, recordedWidth: r.width }));
const tiles = await Promise.all(pilotAddresses.map(async (address) =>
  readTile(JSON.parse(await readFile('debug/city-data/' + tileKey(address) + '.json', 'utf8')), address)));
const driving = surveyedRoad(tiles, out[0]);
const audit = {
  version: 4, source: 'IGN BD TOPO® · Licence Ouverte 2.0 · saved pilot, 27 December 2026',
  frame: { origin: [2.332, 48.868], axes: 'east, south', units: 'metres' },
  definitions: {
    recordedWidth: 'IGN width of the nearest traversed axis segment. Widths retain their individual carriageway records.',
    fullStreetWidth: 'Contiguous known-width carriageway at the racing line normal, clipped by IGN footprints and capped at recorded width. Zero if the centre is outside.',
    symmetricCorridorWidth: 'Twice the smaller of the distances to each edge on that normal, clipped by IGN footprints and capped at recorded width.',
    neutralKart: 'The straight-steer 2.14 × 3.06 m kart envelope. Probes at most 0.27 m apart check the polygonal carriageway used for rendering.',
    sweptKart: 'Symmetric corridor below the 3.29 m swept kart width.',
    islands: 'The saved IGN data carries no traffic islands.',
    sweptEdgeReserve: 'Centred width below 4.49 m, the 3.29 m swept kart plus 0.60 m on each side.',
    facadeGap: 'Shortest horizontal distance to an IGN footprint boundary, including courtyard walls.',
    radius: 'Centreline circular-arc radius, or null on a tangent.',
    pavementDepth: 'Distance of the racing centreline past the nearest modelled carriageway edge.',
    rangeEnd: 'Intervals use lap metres. An end greater than lap length wraps through station zero.',
  },
  thresholds: { targetWidth, pinchWidth, targetRadius, minimumRadius, pinchMaxLength, straightLead, neutralKart, sweptKartWidth, facadeReserve, scanStepMax: step },
  tiles: { existing: 35, added: 0, raceViewNeighbours: DROUOT_NEIGHBOURS },
  sampleStep: 10, recommended: 'paris-grand-loop', rivoli,
  routes: out,
  driving: {
    road: out[0].id,
    columns: ['centreX', 'centreZ', 'leftRaceEdge', 'rightRaceEdge', 'racingLineOffset', 'racingLineStation', 'sourceRoadIndex'],
    closureColumns: ['firstMetre', 'lastMetre', 'side', 'firstKerbOffset', 'lastKerbOffset'],
    metres: driving.metres.map((row) => row.map(round)),
    closures: driving.closures.map((row) => row.map(round)),
  },
};
// Keep each row on one line to make consecutive stations easy to inspect in a text editor.
const compactRows = (json) => json.replace(/^( {8})\{\n(.*?)^ {8}\}(,?)$/gms, (_, indent, body, comma) =>
  indent + JSON.stringify(JSON.parse('{' + body + '}')) + comma);
const formatted = compactRows(JSON.stringify(audit, null, 2)).replace(/^      \[\n((?:        -?[\d.]+,?\n)+)      \](,?)$/gm,
  (_, body, comma) => '      [' + body.trim().replace(/\s+/g, '') + ']' + comma);
await writeFile('debug/city-data/paris-grand-loop.json', formatted + '\n');
for (const { label, length, fullStreetWidth, symmetricCorridorWidth, minRadius, minFacade, misses, straightRuns } of out) {
  const summary = ({ shareAtLeast12m, minimum, metresBelow8_55m }) => ({ shareAtLeast12m, minimum, metresBelow8_55m });
  console.log(label, round(length), minRadius, minFacade, {
    fullStreetWidth: summary(fullStreetWidth), symmetricCorridorWidth: summary(symmetricCorridorWidth),
  },
    Object.fromEntries(Object.entries(misses).map(([kind, entries]) => [kind, entries.length])), straightRuns.slice(0, 3));
}
