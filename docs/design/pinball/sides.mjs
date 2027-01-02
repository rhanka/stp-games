/**
 * The counter of the balls lost by the sides, one for the robots of the reference and for the tests of the game.
 *
 * A ball may leave only through the opening: the gap between the tips of the two flippers, where they are at that moment. It can go neither
 * through a flipper nor over its pin, so every other way out is a side. After the opening, the tip of a rising flipper may throw it into a corner:
 * where it meets the line of the drain says nothing. A ball that goes back up through the opening has to pass it again.
 */

/** Pieces of a way between two updates: a tip moves by up to 0.6 meanwhile. */
const PIECES = 16;
const tip = (f) => [f.x + f.len * f.ux, f.z + f.len * f.uz];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/**
 * Where a ball that went from `a` to `b` in one update turned, when something struck it on the way: the lines of its two speeds cross there. Null
 * when it went straight. The third number is the share of the way before it.
 */
function turning(a, b) {
  const cross = a.vx * b.vz - a.vz * b.vx;
  if (Math.abs(cross) < 1e-6) return null;
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const before = (dx * b.vz - dz * b.vx) / cross;
  const after = (a.vx * dz - a.vz * dx) / cross;
  if (before < 0 || after < 0 || before + after > 1 / 30) return null;
  return [a.x + a.vx * before, a.z + a.vz * before, before / (before + after || 1)];
}

/** Returns a function to call after each update: how many balls were lost by a side in it. Make it before the first update. */
export function sideWatch(sim) {
  const [left, right] = sim.flippers;
  const seen = new Map();
  let tips = [tip(left), tip(right)];
  const place = (b, passed) => ({ x: b.x, z: b.z, vx: b.vx, vz: b.vz, passed });
  /** On the floor of the flippers, not on a rail nor in a hole: only there can it pass the opening. */
  const rolls = (b) => b.floor === left.floor && !b.rail && !b.hole;

  function follow(b, now) {
    if (!rolls(b)) {
      seen.delete(b);
      return false;
    }
    const last = seen.get(b);
    if (!last) { // new here, or back from a rail, a hole or another floor: it has passed nothing
      seen.set(b, place(b, false));
      return false;
    }
    const turn = turning(last, b);
    const at = (t) => {
      if (!turn) return mix([last.x, last.z], [b.x, b.z], t);
      return t < turn[2] ? mix([last.x, last.z], turn, t / turn[2]) : mix(turn, [b.x, b.z], (t - turn[2]) / (1 - turn[2] || 1));
    };
    /** How far below the line of the tips, and where along it: from 0 at the left tip to 1 at the right one. */
    const from = (t) => {
      const [[lx, lz], [rx, rz]] = [mix(tips[0], now[0], t), mix(tips[1], now[1], t)];
      const [x, z] = at(t);
      const [ux, uz] = [rx - lx, rz - lz];
      const long = ux * ux + uz * uz;
      return { below: (ux * (z - lz) - uz * (x - lx)) / Math.sqrt(long), along: (ux * (x - lx) + uz * (z - lz)) / long };
    };
    let passed = last.passed;
    let one = from(0);
    for (let i = 1; i <= PIECES; i++) {
      const two = from(i / PIECES);
      if (one.below < 0 !== two.below < 0) {
        const t = one.below / (one.below - two.below);
        const along = one.along + (two.along - one.along) * t;
        if (along > 0 && along < 1) passed = two.below >= 0;
      }
      one = two;
    }
    seen.set(b, place(b, passed));
    return passed;
  }

  return () => {
    const now = [tip(left), tip(right)];
    let lost = 0;
    for (const e of sim.events) if (e.type === 'lost') {
      // A ball that came and went within one update was never seen: nothing says that it passed the opening.
      if (!follow(e.ball, now)) lost++;
      seen.delete(e.ball);
    }
    for (const b of sim.balls) follow(b, now);
    tips = now;
    return lost;
  };
}
