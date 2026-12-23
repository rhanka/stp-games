/**
 * The measures quoted in docs/design/KART_DIRECTION.md. Run: node docs/design/kart/model/measure.mjs (about twenty seconds, one thread).
 * No pixel here: scripted thumbs drive the reference model.
 */
import * as M from './model.mjs';
import { HANDS, createThumb, think } from './thumbs.mjs';

const T = M.buildStreet(), KINDS = Object.keys(M.CARS), LADDER = ['careful', 'average', 'expert'];
const f = (v, n = 1) => v.toFixed(n), mean = (a) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : 0), times = (n, make) => Array.from({ length: n }, (_, s) => make(s + 1));
const count = (w, type, ok = () => true) => w.events.filter((e) => e.type === type && ok(e)).length;

/** One car alone, no thing on the street. `at` calls `put` once, when the car reaches that place. */
export function solo(hand, level, kind, seed, put, at = Infinity) {
  const w = M.createWorld(T, level, [M.createCar(kind, 8, 0)], seed, { things: false }), b = createThumb(hand, seed * 13 + 1);
  w.cars[0].vs = 12;
  while (w.cars[0].finish === null && w.t < 200) { if (w.cars[0].s > at) { put(w, w.cars[0]); at = Infinity; } M.step(w, [think(w, 0, b), null]); }
  return { w, b, t: w.cars[0].finish ?? 200 };
}

/** The computer changes its thumb, never its car: careful when it leads the player by 30 m, sharper when it trails by 30 m. */
function company(w, b, hands) {
  const me = w.cars[0];
  if (me.finish !== null) return;
  for (let i = 1; i < b.length; i++) { const g = w.cars[i].s - me.s, k = LADDER.indexOf(hands[i]); b[i].hand = g > 30 ? LADDER[Math.max(0, k - 1)] : g < -30 ? LADDER[Math.min(2, k + 1)] : hands[i]; }
}

/** Four cars: a race, or a removal when `tower`. Car 0 is the player. */
export function run(hands, level, seed, { tower = false, watch } = {}) {
  const cars = hands.map((_, i) => M.createCar(KINDS[(i + seed) % 4], 8 - (i % 2) * 2.6, [-3.6, -1.2, 1.2, 3.6][(i + seed) % 4]));
  const w = M.createWorld(T, level, cars, seed, { tower }), b = hands.map((h, i) => createThumb(h, seed * 131 + i * 17 + 3)), m = { w, leads: 0, last: -1, near: 0, n: 0 };
  cars.forEach((c) => { c.vs = tower ? 8 : 12; if (tower) c.load = Array(M.PILE.start).fill('meuble'); });
  let end = 200;
  while (w.t < end && cars.some((c) => c.finish === null)) {
    if (!tower) company(w, b, hands);
    M.step(w, cars.map((c, i) => (c.finish === null ? think(w, i, b[i]) : null)));
    if (cars.every((c) => c.finish === null)) {
      const o = cars.map((_, i) => i).sort((p, q) => cars[q].s - cars[p].s);
      if (o[0] !== m.last && cars[o[0]].s - cars[o[1]].s > 1) { if (m.last >= 0) m.leads++; m.last = o[0]; }
      m.n++; if (cars.some((c, i) => i && Math.abs(c.s - cars[0].s) < 25)) m.near++;
    }
    if (tower) { const first = Math.min(...cars.map((c) => c.finish ?? 1e9)); if (first < 1e8) end = Math.min(end, first + M.PILE.boat); }
    watch?.(w);
  }
  const at = cars.map((c) => c.finish ?? end).sort((p, q) => p - q);
  return Object.assign(m, { t: cars[0].finish ?? end, spread: at[3] - at[0], rank: 1 + cars.filter((c, i) => i && (c.finish ?? 999) < (cars[0].finish ?? 999)).length, score: cars.map((c) => (c.finish === null ? 0 : c.load.length)), late: cars[0].finish === null });
}

if (process.argv[1].endsWith('measure.mjs')) {
  console.log(`# The street: ${f(T.length, 0)} m long, ${f(-T.cells.at(-1).h, 0)} m down\n\n# One car alone, 24 descents`);
  for (const [hand, level] of [['none', 'tranquille'], ['child', 'tranquille'], ['careful', 'tranquille'], ['none', 'normal'], ['careful', 'normal'], ['average', 'normal'], ['expert', 'normal'], ['expert', 'fou']]) {
    const R = times(24, (s) => solo(hand, level, KINDS[s % 4], s)), n = (type, ok) => f(mean(R.map((r) => count(r.w, type, ok))));
    console.log(`${hand.padEnd(8)} ${level.padEnd(10)} ${f(mean(R.map((r) => r.t)))} s, hay ${n('wall')}, slides ${n('slide')}, golden ${n('release', (e) => e.kind === 'gold')}, small ${n('release', (e) => e.kind === 'small')}, tired ${n('release', (e) => e.kind === 'late')}, turns in the air ${n('landed')}, slides not meant ${f(mean(R.map((r) => Math.max(0, count(r.w, 'slide') - r.b.meant))), 2)}`);
  }
  console.log('\n# The four cars, average thumb then expert, normal');
  for (const hand of ['average', 'expert']) console.log(hand.padEnd(8), KINDS.map((k) => `${k} ${f(mean(times(16, (s) => solo(hand, 'normal', k, s).t)))} s`).join(', '));

  console.log('\n# What one thing costs to who takes it, mean of five places and 16 descents');
  const places = [180, 420, 600, 860, 1090], base = times(16, (s) => solo('average', 'normal', 'fauteuil', s).t), body = (kind, ahead, vs, more = 0) => (w, c) => M.addBody(w, kind, c.s + ahead, c.d, 0, vs + more * c.vs, 0, 0, 9, 1);
  for (const [name, put] of [['cheese wheel in the back', body('meule', -3, 9, 1)], ['piano in the back', body('piano', -3.5, 9, 1)], ['mattress under the wheels', body('matelas', 8, 5)], ['melon under the wheels', body('melon', 6, 8)], ['foam', (w, c) => w.zones.push({ s: c.s + 12, d: c.d, long: 2.6, half: 2.4, age: 1, by: 9 })], ['mitt', (w, c) => { const k = M.createCar('fauteuil', c.s - 4, c.d - 0.4); k.vs = c.vs; k.load = ['gant']; w.cars.push(k); M.use(w, 1); }]])
    console.log(name.padEnd(26), f(mean(places.flatMap((p) => times(16, (s) => solo('average', 'normal', 'fauteuil', s, put, p).t - base[s - 1]))), 2), 's');

  console.log('\n# Races of four, 40 per line; the first thumb is the player');
  for (const [hands, level] of [[['child', 'careful', 'careful', 'careful'], 'tranquille'], [['none', 'careful', 'careful', 'careful'], 'tranquille'], [['careful', 'careful', 'average', 'average'], 'normal'], [['average', 'careful', 'average', 'average'], 'normal'], [['expert', 'careful', 'average', 'average'], 'normal'], [['expert', 'average', 'expert', 'expert'], 'fou']]) {
    const R = times(40, (s) => run(hands, level, s)), all = (type, ok) => f(mean(R.map((r) => count(r.w, type, ok)))), mine = (type) => all(type, (e) => e.i === 0);
    const chain = (k) => f(mean(R.map((r) => r.w.events.filter((e) => e.chain >= k && ['hit', 'smash', 'clash', 'spring', 'melon', 'saved'].includes(e.type)).length)));
    console.log(`${hands[0].padEnd(8)} ${level.padEnd(10)} ${f(mean(R.map((r) => r.t)))} s, places ${[1, 2, 3, 4].map((k) => f(100 * R.filter((r) => r.rank === k).length / 40, 0)).join('/')} %, the lead changes ${f(mean(R.map((r) => r.leads)))} times, first to last ${f(mean(R.map((r) => r.spread)))} s, somebody within 25 m ${f(100 * mean(R.map((r) => r.near / r.n)), 0)} % of the time`);
    console.log(`  player: takes ${mine('pick')}, uses ${mine('use')}, is hit ${mine('hit')}, saved by the rack ${mine('saved')}, jumps ${mine('land')} | street: hits ${all('hit')}, crates ${all('smash')}, things on things ${all('clash')}, mattress ${all('spring')}, third link or more ${chain(3)}`);
  }

  console.log('\n# Removal, 40 per line');
  for (const [hands, level] of [[['child', 'careful', 'careful', 'child'], 'tranquille'], [['careful', 'average', 'careful', 'hauler'], 'normal'], [['average', 'average', 'careful', 'careful'], 'normal'], [['expert', 'average', 'careful', 'careful'], 'normal'], [['none', 'careful', 'careful', 'average'], 'normal']]) {
    const R = times(40, (s) => run(hands, level, s, { tower: true })), mine = (type) => f(mean(R.map((r) => count(r.w, type, (e) => e.i === 0))));
    console.log(`${hands[0].padEnd(8)} ${level.padEnd(10)} brings ${f(mean(R.map((r) => r.score[0])))} things in ${f(mean(R.map((r) => r.t)))} s, loses ${mine('drop')}, picks up ${mine('pick')}, misses the boat ${f(100 * mean(R.map((r) => (r.late ? 1 : 0))), 0)} %`);
  }

  const seen = [], w0 = [];
  let n = 0;
  times(20, (s) => run(['average', 'careful', 'average', 'average'], 'normal', s, { watch: (w) => { const c = w.cars[0]; n++; if (c.finish === null) { seen.push(w.bodies.filter((b) => b.s > c.s - 8 && b.s < c.s + 60).length); w0.push(c.vs); } } }));
  seen.sort((a, b) => a - b); w0.sort((a, b) => a - b);
  const p = performance.now(), a = run(['average', 'average', 'average', 'average'], 'normal', 5, { watch: () => n++ }), ms = performance.now() - p, b = run(['average', 'average', 'average', 'average'], 'normal', 5);
  console.log(`\n# Load: things from 8 m behind to 60 m ahead, mean ${f(mean(seen))}, 95 % ${seen[Math.floor(seen.length * 0.95)]}, most ${seen.at(-1)}; speed, median ${f(w0[w0.length >> 1])} m/s, 99 % ${f(w0[Math.floor(w0.length * 0.99)])} m/s; one step ${f(ms / (a.w.t * 60) * 1000)} us with four thumbs; the same race twice gives the same state: ${M.digest(a.w).print === M.digest(b.w).print}`);
}
