/**
 * Reference model of the race "Dégringolade !": pure, seeded, fixed step, no drawing. Place in the street = s (metres down the
 * middle line), d (metres to the right of it), y (metres above the road). A command is { pull: -1..1, use: boolean }; null = thumb up.
 */
export const DT = 1 / 60;
export const G = 20;
export const HALF = 5.5, VERGE = 1;
const PI = Math.PI;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const sign = (v) => (v > 0 ? 1 : v < 0 ? -1 : 0);
export const hyp = (a, b) => Math.sqrt(a * a + b * b);
/** Our own sine: the engines of two browsers give the last bit differently. */
export function sin(x) {
  x -= 2 * PI * Math.round(x / (2 * PI));
  if (x > PI / 2) x = PI - x; else if (x < -PI / 2) x = -PI - x;
  const q = x * x;
  return x * (1 + q * (-1 / 6 + q * (1 / 120 + q * (-1 / 5040 + q * (1 / 362880 - q / 39916800)))));
}
export const cos = (x) => sin(x + PI / 2);
export const rng = (seed) => ({ s: seed >>> 0 });
export function rnd(r) {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------------------------------------------------------------------------------------------------- the street
const RAD = PI / 180;
/** Bends: degrees (+ to the right) and radius of the middle line. Slope in %. */
export const STREET = [
  { n: 'Place du Haut', len: 64, slope: -5 },
  { n: 'Virage du puits', turn: 42, r: 42, slope: -8 },
  { n: 'Rue des Escabeaux', len: 34, slope: -10 },
  { n: 'Coude du tailleur', turn: -96, r: 20, slope: -8 },
  { n: 'Marches', len: 58, slope: -10 },
  { n: 'Première épingle', turn: 158, r: 18, slope: -7 },
  { n: 'Entre-deux', len: 46, slope: -10 },
  { n: 'Deuxième épingle', turn: -158, r: 18, slope: -7 },
  { n: 'Rue du Marché', len: 170, slope: -11 },
  { n: 'Tournant des melons', turn: 60, r: 32, slope: -9 },
  { n: 'Halle', len: 70, slope: -10 },
  { n: 'Four', turn: -84, r: 19, slope: -8 },
  { n: 'Pétrin', turn: 88, r: 18, slope: -8 },
  { n: 'Vitrine', turn: -84, r: 19, slope: -8 },
  { n: 'Palier du piano', len: 60, slope: -8 },
  { n: 'Grande Pente', len: 210, slope: -15 },
  { n: 'Virage des draps', turn: 118, r: 23, slope: -9 },
  { n: 'Rue des Draps', len: 80, slope: -10 },
  { n: 'Coude du linge', turn: 92, r: 20, slope: -8 },
  { n: 'Ruelle', len: 50, slope: -10 },
  { n: 'Dernière épingle', turn: -150, r: 18, slope: -7 },
  { n: 'Descente du port', len: 84, slope: -9 },
  { n: 'Virage des filets', turn: 70, r: 26, slope: -6 },
  { n: 'Jetée', len: 96, slope: -3 },
];
export function buildStreet(parts = STREET, step = 0.5) {
  const cells = [], from = {};
  let s = 0, x = 0, z = 0, a = 0, h = 0;
  for (const p of parts) {
    const len = p.len ?? Math.abs(p.turn) * RAD * p.r, n = Math.round(len / step), k = p.turn ? sign(p.turn) / p.r : 0;
    from[p.n] = s;
    for (let i = 0; i < n; i++) { cells.push({ k, slope: p.slope / 100, n: p.n, x, z, a, h, s }); x += Math.sin(a + k * step / 2) * step; z += Math.cos(a + k * step / 2) * step; a += k * step; h += p.slope / 100 * step; s += step; }
  }
  // Bends and slopes come in over seven metres.
  const W = 7, soft = (key) => cells.map((_, i) => { let t = 0; for (let q = -W; q <= W; q++) t += cells[clamp(i + q, 0, cells.length - 1)][key]; return t / (2 * W + 1); });
  const k = soft('k'), slope = soft('slope');
  cells.forEach((c, i) => { c.k = k[i]; c.slope = slope[i]; });
  const at = (v) => cells[clamp(Math.floor(v / step), 0, cells.length - 1)];
  const lanes = [-3.4, 0, 3.4], row = (where, shows) => ({ s: from[where[0]] + where[1], lanes, shows });
  const crate = (where, d) => ({ s: from[where[0]] + where[1], d });
  return {
    length: s, cells, at, from,
    ramps: [{ s: from['Rue du Marché'] + 66, tan: 0.2, up: 2.4 }, { s: from['Grande Pente'] + 96, tan: 0.24, up: 3.2 }, { s: from['Descente du port'] + 34, tan: 0.2, up: 2.6 }],
    rows: [row(['Virage du puits', 6], ['matelas', 'meule', 'gant']), row(['Marches', 16], ['meule', 'parapluie', 'mousse']), row(['Rue du Marché', 14], ['gant', 'matelas', 'meule']), row(['Halle', 10], ['mousse', 'meule', 'parapluie']), row(['Palier du piano', 14], ['parapluie', 'gant', 'matelas']), row(['Rue des Draps', 10], ['meule', 'mousse', 'gant']), row(['Descente du port', 8], ['gant', 'meule', 'matelas'])],
    crates: [crate(['Rue du Marché', 40], -3.6), crate(['Rue du Marché', 42], 3.4), crate(['Rue du Marché', 104], 0.4), crate(['Rue du Marché', 124], -3.4), crate(['Halle', 40], 3.2), crate(['Halle', 46], -1), crate(['Grande Pente', 40], 3.2), crate(['Grande Pente', 150], -2.8), crate(['Rue des Draps', 48], 0), crate(['Jetée', 20], 3), crate(['Jetée', 44], -3)],
    piano: { rest: from['Palier du piano'] + 34, wakes: from['Palier du piano'] + 58 },
  };
}

// ---------------------------------------------------------------------------------------------------- the cars
/** kg, top speed m/s, push m/s2, side hold in grip and in a slide m/s2, speed of the charge. */
export const CARS = {
  cageot: { mass: 120, top: 21.9, push: 21, grip: 17.5, slide: 42, charge: 1.05 },
  cocotte: { mass: 180, top: 22.5, push: 17, grip: 16.6, slide: 39, charge: 1.2 },
  fauteuil: { mass: 200, top: 22.4, push: 16, grip: 17.4, slide: 42, charge: 1.0 },
  baignoire: { mass: 330, top: 23.4, push: 12, grip: 16.4, slide: 38, charge: 1.0 },
};
/** Speed of everybody, and share of a bend that the wheels take by themselves. */
export const LEVELS = { tranquille: { pace: 0.84, hold: 0.65 }, normal: { pace: 1, hold: 0.45 }, fou: { pace: 1.14, hold: 0.3 } };
/** The thumb shows a direction across the street, not an angle of the wheel: 30 degrees at full steering, reached in 0.3 s. */
export const AIM = { most: 0.52, speed: 3.6 };

/** Pull of the thumb: full steering, then a gap, then the notch of the slide; the slide ends under `leave`. */
export const THUMB = { px: 64, full: 42 / 64, notch: 56 / 64, leave: 20 / 64, hold: 0.05 };
/** Share of the speed lost at the end of the grip: who does not slide goes round, slower. */
export const SCRUB = 0.27, SLIDE_COST = 0.86;
/** Seconds of slide: a small boost, then the golden moment, then a tired one. */
export const CHARGE = { small: 0.35, gold: 0.78, late: 1.04 };
export const BOOST = { small: { t: 0.35, kick: 0.8 }, gold: { t: 1.9, kick: 5.5 }, late: { t: 0.4, kick: 1 }, draft: { t: 0.5, kick: 0.8 }, spin: { t: 0.9, kick: 2.4 } };
/** Top speed in a boost, then what each golden slide in a row adds, three at most. A wall or a hit puts the flame out. */
export const BOOST_TOP = 1.2, FLAME = 0.07;
/** The wheels hold better in a boost: a prize must never throw the winner into the hay. */
export const BITE = 1.4;
/** Seconds of one turn in the air: one push, one turn. */
export const SPIN = 0.46;
export const RACK = 2;

/** Things: kg, radius, bounce, share of the slope that pulls, loss m/s2, drag 1/m, life s. */
export const THINGS = {
  meule: { mass: 45, r: 0.8, e: 0.5, roll: 0.67, loss: 0.25, drag: 0.0011, life: 14 },
  matelas: { mass: 20, r: 1.3, e: 0.2, roll: 0.6, loss: 0.5, drag: 0.03, life: 12 },
  melon: { mass: 9, r: 0.42, e: 0.45, roll: 0.7, loss: 0.3, drag: 0.0065, life: 11 },
  piano: { mass: 260, r: 1.15, e: 0.4, roll: 0.85, loss: 0.3, drag: 0.0031, life: 40 },
  meuble: { mass: 14, r: 0.7, e: 0.25, roll: 0.55, loss: 3.2, drag: 0.01, life: 14 },
  caisse: { mass: 30, r: 0.8, e: 0, roll: 0, loss: 99, drag: 0, life: 1e9 },
};
export const MOST_BODIES = 28;
/** Removal: things at the start, the most on a roof, and how long the boat waits for the others once the first is in. */
export const PILE = { start: 6, most: 9, boat: 12, lean: 0.0088, calm: 0.7, pace: 0.9 };

export const createCar = (kind, s, d) => ({
  kind, s, d, y: 0, vs: 0, vd: 0, vy: 0, e: 0, r: 0, air: false, spin: 0, spun: 0,
  slide: 0, hold: 0, charge: 0, boost: 0, flame: 0, turns: 0, stun: 0, safe: 0, slip: 0, bump: 0, draft: 0, load: [], brolly: 0, glove: 0, gloveHit: false,
  th: 0, thv: 0, finish: null, lost: 0, hits: 0, wall: 0,
});
export const createWorld = (street, level, cars, seed = 1, { things = true, tower = false } = {}) => ({
  street, level, tower, t: 0, cars, rng: rng(seed), zones: [], next: 1, events: [], pianoAt: things && !tower ? street.piano.wakes : Infinity,
  bodies: things ? street.crates.map((c, i) => ({ id: -1 - i, kind: 'caisse', s: c.s, d: c.d, y: 0, vs: 0, vd: 0, vy: 0, age: 0, by: -1, chain: 0 })) : [],
  rows: things && !tower ? street.rows.map((r) => ({ ...r, taken: [-9, -9, -9] })) : [],
});
const note = (w, type, i, more) => w.events.push({ t: w.t, type, i, ...more });
export function addBody(w, kind, s, d, y, vs, vd, vy, by = -1, chain = 0) {
  if (w.bodies.length >= MOST_BODIES) { const old = w.bodies.findIndex((b) => b.kind === 'melon'); if (old < 0) return null; w.bodies.splice(old, 1); }
  const b = { id: w.next++, kind, s, d, y, vs, vd, vy, age: 0, by, chain };
  w.bodies.push(b);
  return b;
}
const boost = (c, kind) => { const b = BOOST[kind]; c.boost = Math.max(c.boost, b.t); const v = hyp(c.vs, c.vd) || 1; c.vs += c.vs / v * b.kick; c.vd += c.vd / v * b.kick; };

/** Falls from the rack: the thing goes on by itself. In the race it is always the last one taken. */
export function drop(w, i, side, chain = 0) {
  const c = w.cars[i], what = c.load.pop();
  if (!what) return null;
  c.lost++;
  note(w, 'drop', i, { what, chain });
  if (w.tower) return addBody(w, 'meuble', c.s - 1.5, c.d + side * 1.4, 1.6, c.vs * 0.7, c.vd + side * 3, 2, i, chain);
  if (THINGS[what]) return addBody(w, what, c.s - 1.6, c.d + side, 1, c.vs * 0.7, c.vd + side * 3, 3, i, chain);
  if (what === 'mousse') w.zones.push({ s: c.s - 2, d: c.d, long: 2.6, half: 2.4, age: 0, by: i });
  return null;
}
/** `dv`: the change of speed given by the momentum. A thing on the rack takes the first hit from behind. */
function hit(w, i, dv, why, chain, behind) {
  const c = w.cars[i];
  if (c.safe > 0 || dv < 1) return;
  if (behind && c.load.length && !w.tower) { drop(w, i, sign(c.d) || 1, chain + 1); c.safe = 0.8; note(w, 'saved', i, { why }); return; }
  c.stun = clamp(0.4 + dv / 8, 0.5, 1.05);
  c.safe = c.stun + 1.3; c.slide = 0; c.charge = 0; c.boost = 0; c.flame = 0; c.hits++;
  if (c.load.length > (w.tower ? 0 : 1)) drop(w, i, sign(c.vd) || 1, chain + 1);
  note(w, 'hit', i, { why, dv, chain });
}

export function use(w, i, pull = 0) {
  const c = w.cars[i], what = c.load.pop();
  if (!what) return null;
  const u = Math.max(0, c.vs);
  note(w, 'use', i, { what });
  if (what === 'meule') addBody(w, 'meule', c.s + 2.2, c.d, 0.2, (u + 9) * cos(c.e), (u + 9) * sin(c.e) + pull * 3, 0, i, 1);
  else if (what === 'matelas') addBody(w, 'matelas', c.s - 2.4, c.d, 0.2, u * 0.25, 0, 0, i, 1);
  else if (what === 'mousse') w.zones.push({ s: c.s - 4, d: c.d, long: 2.6, half: 2.4, age: 0, by: i });
  else if (what === 'parapluie') c.brolly = 4;
  else if (what === 'gant') { c.glove = 0.36; c.gloveHit = false; }
  return what;
}

function stepCar(w, i, command) {
  const c = w.cars[i], car = CARS[c.kind], level = LEVELS[w.level], T = w.street, at = T.at(c.s), road = at.k;
  for (const key of ['boost', 'stun', 'safe', 'slip', 'bump', 'brolly', 'glove', 'wall']) if (c[key] > 0) c[key] = Math.max(0, c[key] - DT);
  let ce = cos(c.e), se = sin(c.e), u = c.vs * ce + c.vd * se, v = -c.vs * se + c.vd * ce;
  const loose = c.stun > 0, down = command !== null && command.pull !== null && !loose, pull = down ? clamp(command.pull, -1, 1) : 0, far = Math.abs(pull);
  if (command?.use && !loose && c.glove === 0) use(w, i, pull);

  // --- slide: past the notch, hold, let go
  if (!c.air) {
    if (c.slide === 0) {
      c.hold = down && far > THUMB.notch ? c.hold + DT : 0;
      if (c.hold > THUMB.hold && u > 9) { c.slide = sign(pull); c.charge = 0; c.e += c.slide * 0.2; note(w, 'slide', i, { bend: at.k }); }
    } else if (loose || u < 7) { c.slide = 0; c.charge = 0; }
    else if (!down || pull * c.slide < THUMB.leave) release(w, i);
    ce = cos(c.e); se = sin(c.e); u = c.vs * ce + c.vd * se; v = -c.vs * se + c.vd * ce;
  }

  // --- turning. The side hold is an acceleration, so the faster, the wider: a boost inside a bend is a risk.
  let want, side = 10;
  const bite = c.boost > 0 ? BITE : 1, speed = Math.max(u, 6), most = Math.min(1.9, car.grip * (c.wall > 0 ? 1.4 : bite) / speed);
  if (loose) { want = road * c.vs - 1.6 * c.e; side = 3; }
  else if (c.slide !== 0) {
    const depth = clamp((pull * c.slide - THUMB.leave) / (1 - THUMB.leave), 0, 1);
    want = c.slide * Math.min(2.4, car.slide * bite / speed) * (0.3 + 0.7 * depth);
    side = 4.4;
    c.charge += DT * car.charge;
  } else {
    const p = clamp(far / THUMB.full, 0, 1), aim = sign(pull) * p * Math.sqrt(p) * AIM.most;
    want = clamp(level.hold * road * c.vs + AIM.speed * (aim - c.e), -most, most);
  }
  if (c.slip > 0) { want *= 0.35; side = 0.9; }
  if (c.bump > 0) side = Math.min(side, 3);
  if (c.air) {
    side = 0; want *= 0.4;
    if (far < THUMB.leave) c.hold = 0;
    if (far > THUMB.notch && c.spin === 0 && c.hold === 0) { c.spin = sign(pull); c.spun = 0; c.hold = 1; note(w, 'spin', i); }
    if (c.spin !== 0) { want = 0; c.spun += DT / SPIN; if (c.spun >= 1) { c.spin = 0; c.turns++; } }
  }
  c.r += (want - c.r) * Math.min(1, 13 * DT);
  c.e = clamp(c.e + (c.r - road * c.vs / (1 - road * c.d)) * DT, -1.3, 1.3);
  { const a = c.r * DT, sa = sin(a), ca = cos(a), u0 = u; u = u0 * ca + v * sa; v = v * ca - u0 * sa; }

  // --- push, slope, verge
  const rough = !c.air && Math.abs(c.d) > HALF;
  let goal = car.top * level.pace * (w.tower ? PILE.pace : 1) * (1 - 1.15 * clamp(at.slope, -0.16, 0.1)), force = car.push;
  if (c.boost > 0) { goal *= BOOST_TOP + FLAME * c.flame; force *= 1.7; } else if (c.draft > 0.2) goal *= 1.07;
  if (rough && c.boost === 0) goal *= 0.74;
  if (loose) goal *= 0.5;
  if (c.slip > 0) force *= 0.4;
  if (c.slide !== 0) { goal *= SLIDE_COST; force *= 1.5; } else if (!c.air && !loose) { const tight = clamp((Math.abs(c.r) / most - 0.6) / 0.4, 0, 1); goal *= 1 - SCRUB * tight; if (c.boost === 0) u -= SCRUB * 12 * tight * DT; } // a car at the end of its grip scrubs
  if (!c.air) {
    if (u < goal) u += Math.min(goal - u, force * (1 - 0.88 * (u / goal) ** 2) * DT);
    else u -= Math.min(u - goal, (loose ? 18 : 3 + (u - goal) * 1.1) * DT);
    const all = u * u + v * v, keep = c.slide !== 0 ? 0.93 : c.slip > 0 || loose ? 0.4 : 0.97; // the speed turns towards the nose
    v -= v * Math.min(1, side * DT);
    u += (Math.sqrt(Math.max(0, all - v * v)) * sign(u || 1) - u) * keep;
  }
  ce = cos(c.e); se = sin(c.e); c.vs = u * ce - v * se; c.vd = u * se + v * ce;
  const turn = road * c.vs / (1 - road * c.d) * DT, vs0 = c.vs; // the frame of the road turns under the car
  c.vs += turn * c.vd; c.vd -= turn * vs0;
  const ds = c.vs / (1 - road * c.d) * DT;
  c.s += ds; c.d += c.vd * DT;

  // --- up and down
  if (c.air) {
    c.vy -= G * (c.brolly > 0 && c.vy < 0 ? 0.45 : 1) * DT; c.y += c.vy * DT;
    if (c.y <= 0) land(w, i);
  } else {
    const ramp = T.ramps.find((q) => c.s >= q.s && c.s - ds < q.s);
    if (ramp && u > 9) { if (c.slide !== 0) release(w, i); c.vy = ramp.up + u * ramp.tan; c.air = true; c.spin = 0; c.turns = 0; c.hold = 0; note(w, 'ramp', i, { vy: c.vy }); }
  }

  // --- sides of the street: hay, awnings, hedges. They give back.
  const wall = HALF + VERGE;
  if (Math.abs(c.d) > wall) {
    const sd = sign(c.d), into = c.vd * sd;
    c.d = sd * wall;
    if (into > 0) {
      c.vd = -0.35 * c.vd - sd * 1.4; c.vs *= 1 - 0.12 - 0.3 * Math.min(1, into / 7);
      if (c.e * sd > -0.1) c.e = -sd * 0.1;
      c.wall = 0.4;
      if (into > 2.2) { c.flame = 0; c.slide = 0; c.charge = 0; c.thv += sd * into * 0.3; note(w, 'wall', i, { into, at: at.n }); }
    }
  }

  // --- the pile: a pendulum upside down
  const n = w.tower ? c.load.length : 0;
  if (n > 0) {
    const f = 3.0 + 5.2 / n, eq = -(c.air ? 0 : c.r * u) * PILE.lean;
    c.thv += (-f * f * (c.th - eq) - PILE.calm * f * c.thv) * DT; c.th += c.thv * DT;
    if (Math.abs(c.th) > 0.235 + 0.42 / n) { const sd = sign(c.th); drop(w, i, sd); c.th *= 0.4; c.thv *= 0.2; }
  }
}

function release(w, i) {
  const c = w.cars[i], q = c.charge, kind = q < CHARGE.small ? null : q < CHARGE.gold ? 'small' : q < CHARGE.late ? 'gold' : 'late';
  const all = hyp(c.vs, c.vd), way = c.vd / Math.max(1, all); // the nose snaps back towards the way the car really goes: the kick pushes down the street
  c.e = clamp(way, -0.6, 0.6) + 0.3 * (c.e - way);
  c.vs = all * cos(c.e); c.vd = all * sin(c.e); c.slide = 0; c.hold = 0; c.charge = 0; c.r *= 0.35;
  if (kind === 'gold') c.flame = Math.min(3, c.flame + 1); else if (kind === 'late') c.flame = 0;
  if (kind) boost(c, kind);
  note(w, 'release', i, { kind, charge: q });
}
function land(w, i) {
  const c = w.cars[i], fall = -c.vy;
  c.y = 0; c.vy = 0; c.air = false; c.thv += (c.th >= 0 ? 1 : -1) * fall * 0.06;
  if (c.spin !== 0 && c.spun < 0.85 && w.level !== 'tranquille') { c.vs *= 0.72; c.stun = Math.max(c.stun, 0.3); c.flame = 0; note(w, 'sat', i); }
  else if (c.spin !== 0 || c.turns > 0) { for (let q = 0; q < Math.max(1, c.turns); q++) boost(c, 'spin'); note(w, 'landed', i, { turns: Math.max(1, c.turns) }); }
  c.spin = 0; c.turns = 0; c.hold = 0;
  note(w, 'land', i, { fall });
}
const jump = (c, vy) => { if (c.air) return; c.vy = vy; c.air = true; c.spin = 0; c.turns = 0; c.hold = 1; c.slide = 0; c.charge = 0; };

/** Momentum of two round things in the plane of the road. */
function knock(a, b, ma, mb, reach, e) {
  const L = b.s - a.s, D = b.d - a.d, far = hyp(L, D);
  if (far >= reach || far === 0) return 0;
  const nx = L / far, ny = D / far, over = reach - far, all = ma + mb, rel = (a.vs - b.vs) * nx + (a.vd - b.vd) * ny;
  a.s -= nx * over * mb / all; a.d -= ny * over * mb / all; b.s += nx * over * ma / all; b.d += ny * over * ma / all;
  if (rel <= 0) return 0;
  const J = (1 + e) * rel * ma * mb / all;
  a.vs -= J / ma * nx; a.vd -= J / ma * ny; b.vs += J / mb * nx; b.vd += J / mb * ny;
  return J;
}
/** A crate opens: three melons go on without it. */
function smash(w, b, vs, by, chain) {
  if (b.age > 1e8) return;
  b.age = 2e9;
  for (let q = -1; q <= 1; q++) addBody(w, 'melon', b.s + 0.6 + 0.3 * q, clamp(b.d + q * 0.9, -HALF, HALF), 0.7, vs * 0.55 + 3, q * 2.6, 4, by, chain);
  note(w, 'smash', by, { chain });
}

export function step(w, commands) {
  w.t += DT;
  const { cars, street: T } = w;
  for (let i = 0; i < cars.length; i++) if (cars[i].finish === null) stepCar(w, i, commands[i]);

  for (let i = 0; i < cars.length; i++) { // cars against cars, slipstream, gloves
    const a = cars[i];
    let behind = false;
    if (a.finish !== null) continue;
    for (let j = 0; j < cars.length; j++) {
      const b = cars[j];
      if (i === j || b.finish !== null) continue;
      const g = b.s - a.s;
      if (g > 2.5 && g < 13 && Math.abs(b.d - a.d) < 1.8) behind = true;
      if (j > i && Math.abs(a.y - b.y) < 1.1) {
        const ma = CARS[a.kind].mass, mb = CARS[b.kind].mass, J = knock(a, b, ma, mb, 2, 0.35);
        if (J > 0) { a.bump = b.bump = 0.2; a.thv += J / ma * 0.12; b.thv -= J / mb * 0.12; if (J / ma > 1 || J / mb > 1) note(w, 'bump', i, { j }); if (J / ma > 6) hit(w, i, J / ma * 0.5, 'car', 0, g < 0); if (J / mb > 6) hit(w, j, J / mb * 0.5, 'car', 0, g > 0); }
      }
    }
    for (const b of w.bodies) if (b.kind === 'piano' && b.s - a.s > 2 && b.s - a.s < 13 && Math.abs(b.d - a.d) < 2) behind = true;
    if (!behind && a.draft > 0.8 && a.stun === 0) { boost(a, 'draft'); note(w, 'draft', i); }
    a.draft = behind ? a.draft + DT : 0;
    if (a.glove > 0 && !a.gloveHit) glove(w, i);
  }

  for (const z of w.zones) { // foam runs down the street
    z.age += DT; z.long = Math.min(5.5, 2.6 + z.age * 0.7); z.s += 0.7 * DT;
    for (let i = 0; i < cars.length; i++) { const c = cars[i]; if (c.finish === null && c.y < 0.4 && !(i === z.by && z.age < 0.7) && Math.abs(c.s - z.s) < z.long && Math.abs(c.d - z.d) < z.half) { if (c.slip === 0) { note(w, 'foam', i); if (c.slide) { c.slide = 0; c.charge = 0; } } c.slip = 0.45; } }
  }
  w.zones = w.zones.filter((z) => z.age < 9);
  stepBodies(w);

  for (const row of w.rows) for (let i = 0; i < cars.length; i++) { // stalls: what is shown is what is taken
    const c = cars[i], g = c.s - row.s;
    if (g < 0 || g > c.vs * DT * 1.2 || c.y > 1.6 || c.finish !== null) continue;
    row.lanes.forEach((d, q) => { if (Math.abs(c.d - d) < 1.4 && w.t - row.taken[q] > 0.6 && c.load.length < RACK) { row.taken[q] = w.t; c.load.push(row.shows[q]); note(w, 'pick', i, { what: row.shows[q] }); } });
  }
  const first = Math.max(...cars.map((c) => c.s));
  if (first > w.pianoAt) { w.pianoAt = Infinity; addBody(w, 'piano', T.piano.rest, -3.8, 0, 9, 1.6, 0, -1, 1); note(w, 'piano', -1); }
  cars.forEach((c, i) => { if (c.finish === null && c.s >= T.length) { c.finish = w.t; note(w, 'finish', i); } });
}

/** A padded mitt on a folding arm: nine metres in a quarter of a second, the same push on both ends. */
function glove(w, i) {
  const a = w.cars[i], out = clamp((0.36 - a.glove) / 0.24, 0, 1) * 9 + 1, tipS = a.s + out * cos(a.e), tipD = a.d + out * sin(a.e), ma = CARS[a.kind].mass;
  const near = (o) => o.s > a.s + 0.5 && o.s < tipS + 0.9 && Math.abs(o.d - (a.d + (o.s - a.s) * sin(a.e))) < 1.5 && Math.abs(o.y - a.y) < 1.2;
  const push = (o, m, J) => { const sd = sign(o.d - a.d) || 1; o.vs += J / m * 0.75; o.vd += sd * J / m * 0.66; a.vs -= J / ma * 0.3; a.gloveHit = true; };
  for (let j = 0; j < w.cars.length; j++) { const o = w.cars[j]; if (j !== i && o.finish === null && near(o)) { if (o.brolly > 0) { a.vs *= 0.7; a.gloveHit = true; note(w, 'parry', j, { what: 'gant' }); return; } push(o, CARS[o.kind].mass, 1100); hit(w, j, 1100 / CARS[o.kind].mass, 'gant', 1, true); return; } }
  for (const b of w.bodies) if (near(b)) { if (b.kind === 'caisse') { smash(w, b, a.vs + 8, i, 1); a.gloveHit = true; return; } push(b, THINGS[b.kind].mass, b.kind === 'piano' ? 1100 : 320); b.by = i; b.age = 0; b.chain = 1; return; }
  if (Math.abs(tipD) > HALF + VERGE + 1.5) { a.vs -= 5; a.vd -= sign(tipD) * 3; a.gloveHit = true; note(w, 'own', i, { what: 'gant' }); }
}

function stepBodies(w) {
  const { cars, street: T, bodies } = w;
  for (const b of bodies) {
    b.age += DT;
    const k = THINGS[b.kind];
    if (b.kind === 'caisse') continue;
    const at = T.at(b.s);
    if (b.y > 0 || b.vy > 0) { b.vy -= G * DT; b.y += b.vy * DT; if (b.y <= 0) { b.y = 0; b.vy = b.vy < -1.5 ? -b.vy * k.e : 0; } }
    else {
      const v = hyp(b.vs, b.vd);
      let loss = k.loss + k.drag * v * v;
      for (const z of w.zones) if (Math.abs(b.s - z.s) < z.long && Math.abs(b.d - z.d) < z.half) loss *= 0.15;
      b.vs -= G * k.roll * at.slope * DT;
      if (v > 0) { const cut = Math.min(1, loss * DT / v); b.vs -= b.vs * cut; b.vd -= b.vd * cut; }
      if (b.kind === 'piano') b.vd += (at.k * b.vs * b.vs * 0.55 - b.vd * 0.4 - b.d * 0.25) * DT; // its casters look for the gutter
    }
    const turn = at.k * b.vs * DT, vs0 = b.vs;
    b.vs += turn * b.vd; b.vd -= turn * vs0;
    b.s += b.vs * DT; b.d += b.vd * DT;
    if (Math.abs(b.d) > HALF + 0.6) { b.d = sign(b.d) * (HALF + 0.6); if (b.vd * b.d > 0) { b.vs *= 1 - 0.12 * Math.min(1, Math.abs(b.vd) / 8); b.vd *= -Math.max(0.35, k.e); } }
  }
  for (let p = 0; p < bodies.length; p++) for (let q = p + 1; q < bodies.length; q++) {
    const a = bodies[p], b = bodies[q], A = THINGS[a.kind], B = THINGS[b.kind];
    if (Math.abs(a.s - b.s) > 3 || Math.abs(a.y - b.y) > 1.2 || a.age > 1e8 || b.age > 1e8) continue;
    const box = a.kind === 'caisse' ? a : b.kind === 'caisse' ? b : null, other = box === a ? b : a;
    if (box) { if (other.kind !== 'caisse' && other.kind !== 'melon' && hyp(a.s - b.s, a.d - b.d) < A.r + B.r) smash(w, box, other.vs, other.by, other.chain + 1); continue; }
    if (a.kind === 'matelas' || b.kind === 'matelas') { const m = a.kind === 'matelas' ? a : b, o = m === a ? b : a; if (o.kind !== 'matelas' && o.y < 0.4 && hyp(a.s - b.s, a.d - b.d) < A.r + B.r) { o.vy = 8; note(w, 'spring', -1, { what: o.kind, chain: Math.max(a.chain, b.chain) + 1 }); o.chain = Math.max(a.chain, b.chain) + 1; } continue; }
    if (knock(a, b, A.mass, B.mass, (A.r + B.r) * 0.9, 0.5) > 40) { const n = Math.max(a.chain, b.chain) + 1; note(w, 'clash', -1, { what: a.kind + '-' + b.kind, chain: n }); a.chain = b.chain = n; }
  }
  for (const b of bodies) {
    const k = THINGS[b.kind];
    if (b.age > 1e8) continue;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (c.finish !== null || (i === b.by && b.age < 0.6) || Math.abs(c.s - b.s) > 3 || Math.abs(c.y - b.y) > 0.9 || hyp(c.s - b.s, c.d - b.d) > k.r + 0.95) continue;
      const behind = b.s < c.s;
      if (b.kind === 'caisse') { smash(w, b, c.vs, i, 1); c.vs *= 0.9; c.thv += 0.6; continue; }
      if (c.brolly > 0 && b.kind !== 'matelas') { const m = CARS[c.kind].mass; knock(c, b, m * 6, k.mass, k.r + 1, 0.9); b.by = i; b.age = 0; note(w, 'parry', i, { what: b.kind }); continue; }
      if (b.kind === 'matelas') { if (c.air || b.last === i && b.age - b.lastT < 1) continue; b.last = i; b.lastT = b.age; jump(c, 8.6); c.vs *= 0.86; c.thv += 1.4; note(w, 'spring', i, { chain: b.chain, what: 'car' }); continue; }
      if (b.kind === 'meuble') { if (b.age > 0.8 && c.stun === 0 && c.load.length < PILE.most) { c.load.push(b.kind); c.thv += 0.25 * (b.d > c.d ? 1 : -1); b.age = 1e9; note(w, 'pick', i, { what: b.kind }); } continue; }
      if (c.safe > 0) continue;
      if (b.kind === 'melon') { if (c.air) continue; jump(c, 3.4); c.vs *= 0.94; c.safe = 0.7; c.thv += 0.8 * (c.th >= 0 ? 1 : -1); c.bump = 0.35; note(w, 'melon', i, { chain: b.chain }); b.age = 1e9; continue; }
      const m = CARS[c.kind].mass, J = knock(c, b, m, k.mass, k.r + 0.95, k.e);
      if (J <= 0) continue;
      if (b.kind === 'piano') { hit(w, i, 3.4, 'piano', b.chain, behind); b.chain++; }
      else { hit(w, i, Math.max(J / m, 2.2), b.kind, b.chain, behind); b.chain++; }
    }
  }
  const last = Math.min(...cars.map((c) => (c.finish === null ? c.s : T.length)));
  w.bodies = bodies.filter((b) => b.age < THINGS[b.kind].life && b.s < T.length && b.s > last - 45);
}

/** Print of the state, to compare two runs. */
export function digest(w) {
  let h = 2166136261, n = 0;
  const view = new DataView(new ArrayBuffer(8)), eat = (x) => { view.setFloat64(0, x); for (let i = 0; i < 8; i++) h = Math.imul(h ^ view.getUint8(i), 16777619); n++; };
  for (const c of w.cars) for (const key of ['s', 'd', 'y', 'vs', 'vd', 'vy', 'e', 'r', 'slide', 'charge', 'boost', 'stun', 'safe', 'slip', 'draft']) eat(c[key]);
  for (const b of w.bodies) for (const key of ['s', 'd', 'y', 'vs', 'vd', 'vy']) eat(b[key]);
  return { print: (h >>> 0).toString(16), numbers: n };
}
