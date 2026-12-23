/** Scripted thumbs. They see the car as it was `delay` seconds ago, move at a limited speed and miss by some pixels. */
import { AIM, LEVELS, CARS, CHARGE, DT, HALF, THUMB, clamp, rng, rnd, sign } from './model.mjs';
export const HANDS = {
  none: { none: true },
  careful: { delay: 0.3, ahead: 0.6, error: 5, speed: 420, slides: 0, line: 0, gain: 0.75, late: 0, spins: 0, wait: 3 },
  child: { delay: 0.4, ahead: 0.25, error: 12, speed: 380, slides: 0.35, line: 0, gain: 0.5, late: 0.35, spins: 0.3, wait: 3.5, coarse: true },
  average: { delay: 0.28, ahead: 0.6, error: 6, speed: 520, slides: 0.8, line: 0.45, gain: 0.8, late: 0.24, spins: 0.4, wait: 2.2 },
  hauler: { delay: 0.2, ahead: 0.85, error: 2.5, speed: 800, slides: 0, line: 0.8, gain: 1, late: 0.05, spins: 0, wait: 1.2 },
  expert: { delay: 0.2, ahead: 0.85, error: 2.5, speed: 800, slides: 1, line: 1, gain: 1, late: 0.05, spins: 1, wait: 1.2, pumps: true },
};
const PX = THUMB.px, FULL = THUMB.full * PX, NOTCH = THUMB.notch * PX;
export const createThumb = (hand, seed) => ({ hand, rng: rng(seed), px: 0, down: false, past: [], error: 0, errorT: 0, sliding: 0, slideFor: 0, aim: 1, choice: null, wait: 1.5, lane: null, laneRow: -1, spin: null, up: 0, meant: 0, over: 0 });
export function think(w, i, b) {
  const H = HANDS[b.hand], c = w.cars[i], T = w.street, K = CARS[c.kind];
  if (H.none) return null;
  b.past.push({ s: c.s, d: c.d, vs: c.vs, vd: c.vd, e: c.e, slide: c.slide, charge: c.charge, air: c.air, y: c.y, vy: c.vy, stun: c.stun });
  if (b.past.length > Math.round(H.delay / DT)) b.past.shift();
  const o = b.past[0], u = Math.max(5, o.vs), t = H.delay * H.ahead;
  const s = o.s + o.vs * t, e = o.e, d = o.d + o.vd * t; // what the eyes guess of now
  b.errorT -= DT; b.wait -= DT;
  if (b.errorT <= 0) { b.error = (rnd(b.rng) + rnd(b.rng) + rnd(b.rng) - 1.5) * 1.63 * H.error; b.errorT = 0.3; }
  const look = (m) => T.at(s + m).k, near = (look(u * 0.1) + look(u * 0.22) + look(u * 0.34)) / 3;
  const left = (sg) => { let a = 0; for (let m = 0; m < 80; m += 0.5) { const k = look(m) * sg; if (k <= 0.004) { if (a > 0 || m > 12) break; } else a += k * 0.5; } return a; };

  // Where to be across the street: outside, inside, outside; then stalls and dangers.
  const soon = look(u * 1.1), here = look(u * 0.3);
  let goal = Math.abs(here) > 1 / 60 ? sign(here) * 4.2 * H.line : Math.abs(soon) > 1 / 60 ? -sign(soon) * 3.2 * H.line : 0;
  const row = w.rows.find((r) => r.s - s > 0 && r.s - s < 32);
  if (row && c.load.length < 2 && Math.abs(here) < 1 / 25) { if (b.laneRow !== row.s) { b.laneRow = row.s; b.lane = [...row.lanes].sort((p, q) => Math.abs(p - d) + 0 - Math.abs(q - d))[rnd(b.rng) < 0.7 ? 0 : 1]; } goal = b.lane; }
  for (const q of w.bodies) { const g = q.s - s, closing = o.vs - q.vs; if (q.by === i && q.age < 1 || g < 0 || g > Math.max(6, closing * 1.3) || Math.abs(q.d - goal) > 2.3 || q.age < H.delay) continue; if (H.line && (q.kind === 'caisse' && b.hand === 'average')) continue; goal = q.d + (q.d > 0 ? -2.9 : 2.9); }
  if (w.tower && c.load.length < 8) { let best = 22; for (const q of w.bodies) if (q.kind === 'meuble' && q.age > H.delay && q.s - s > 3 && q.s - s < best && Math.abs(q.d - d) < 0.4 * (q.s - s)) { best = q.s - s; goal = q.d; } }
  for (const z of w.zones) { const g = z.s - s; if (g > 0 && g < u * 1.1 && Math.abs(z.d - goal) < z.half + 1 && z.age > H.delay) goal = z.d + (z.d > 0 ? -1 : 1) * (z.half + 1.5); }
  for (const q of w.cars) { const g = q.s - s; if (q !== c && g > 1.5 && g < 7 && Math.abs(q.d - goal) < 1.8 && o.vs - q.vs > 0.8) goal = q.d + (q.d > 0 ? -2.4 : 2.4); }
  goal = clamp(goal, -HALF + 0.9, HALF - 0.9);

  const way = o.vd / u, hold = LEVELS[w.level].hold, need = near * o.vs * 1.02 + H.gain * (-2.4 * way + 0.3 * (goal - d));
  const aim = clamp((1 - hold) * near * o.vs / AIM.speed + H.gain * 0.075 * (goal - d), -AIM.most, AIM.most);
  let px = 0, down = true, use = false;
  if (o.air && !c.stun) { // in the air, a push past the notch is a pirouette
    if (b.spin === null) { const T0 = (c.vy + Math.sqrt(Math.max(0, c.vy * c.vy + 40 * c.y))) / 20; b.spin = T0 > (H.pumps ? 0.62 : 0.56) && rnd(b.rng) < H.spins ? (rnd(b.rng) < 0.5 ? -1 : 1) : 0; }
    if (b.spin && c.spin === 0 && c.turns === 0) px = b.spin * 62; else { px = 0; down = false; }
  } else if (b.sliding) {
    if (!o.air) b.spin = null;
    const sd = b.sliding, depth = clamp((sd * need / Math.min(2.4, K.slide / u) - 0.3) / 0.7, 0, 1), rest = left(sd);
    px = sd * (22 + depth * 42);
    b.slideFor += DT;
    if (b.slideFor < 0.12) px = sd * 62;
    else if (o.slide !== 0) {
      const out = sd * e >= rest - 0.1 + b.off, gold = H.pumps && c.charge > CHARGE.gold + 0.07 + b.off, near = H.pumps && c.charge > CHARGE.gold - 0.3 && c.charge < CHARGE.gold + 0.05;
      if ((out || rest < 0.04) && !near || gold || H.pumps && Math.abs(d + o.vd * 0.25) > 5.6 && sign(d) === sd) { b.sliding = 0; b.up = 0.07; b.choice = gold && rest > 0.5 ? null : 0; }
    } else if (b.slideFor > 0.5) b.sliding = 0;
  } else {
    b.spin = null;
    const kk = look(u * ((H.pumps ? 0.32 : 0.18) + (b.off ?? 0) * 0.3)), rest = left(sign(kk)), hard = Math.abs(kk) * u * u > K.grip * 0.86;
    if (hard && rest > (H.pumps ? 0.6 : 0.45) && c.stun === 0 && u > 11 && !o.air) {
      if (b.choice === null) { b.choice = rnd(b.rng) < H.slides ? 1 : 0; b.off = (rnd(b.rng) * 2 - 1) * H.late; }
      if (b.choice === 1 && b.up <= 0) { b.sliding = sign(kk); b.slideFor = 0; b.meant++; }
    } else if (Math.abs(look(u * 0.3)) < 1 / 50) b.choice = null;
    const p = Math.abs(aim) / AIM.most;
    px = sign(aim) * Math.pow(p, 2 / 3) * FULL;
    if (H.coarse) px = sign(px) * (Math.abs(px) < 8 ? 0 : Math.abs(px) < 28 ? 20 : FULL);
    px += b.error * (0.35 + 0.65 * Math.abs(px) / FULL);
    if (Math.abs(px) < 4 && Math.abs(goal - d) < 0.8) { down = false; px = 0; }
  }
  if (b.up > 0) { b.up -= DT; down = false; px = 0; }

  // Something on the rack, and somebody to give it to
  if (c.load.length && b.wait <= 0 && !c.air && c.stun === 0 && !b.sliding && !w.tower) {
    const top = c.load[c.load.length - 1], some = (f) => w.cars.some((q, j) => j !== i && q.finish === null && f(q.s - c.s, Math.abs(q.d - c.d)));
    const good = { meule: some((g, a) => g > 4 && g < 28 && a < 2.4), gant: some((g, a) => g > 1.5 && g < 9.5 && a < 1.7), matelas: some((g) => g < -4 && g > -26), mousse: some((g) => g < -4 && g > -26), parapluie: w.bodies.some((q) => q.kind !== 'caisse' && Math.abs(q.s - c.s) < 14) }[top];
    if (good) { use = true; b.wait = H.wait * (0.6 + rnd(b.rng) * 0.8); }
  }
  const go = H.speed * DT;
  b.px += clamp(px - b.px, -go, go);
  if (!down && b.up <= 0 && Math.abs(b.px) > 6) down = true;
  if (!down) b.px = 0;
  b.down = down;
  if (!b.sliding && !c.air && Math.abs(b.px) > NOTCH) b.over++;
  return { pull: down ? clamp(b.px / PX, -1, 1) : null, use };
}
