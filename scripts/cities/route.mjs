/**
 * A circuit from its corners: x, z, radius of the bend there, half width after it, height. Straight lines, arcs between them, then knots at the
 * same distance from each other, to the centimetre.
 */
export function route(CORNERS, step = 8, even = 5) {
  const dense = [];
  CORNERS.forEach(([x, z, radius, half, y], i) => {
    const [a, b] = [CORNERS[(i + CORNERS.length - 1) % CORNERS.length], CORNERS[(i + 1) % CORNERS.length]];
    const one = ([p, q]) => { const l = Math.hypot(p, q); return [p / l, q / l]; };
    const [u, v] = [one([a[0] - x, a[1] - z]), one([b[0] - x, b[1] - z])];
    const angle = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
    if (!radius || Math.PI - angle < 0.01) return dense.push([x, y, z, half]);
    const reach = radius / Math.tan(angle / 2);
    for (const [c, k] of [[a, 'before'], [b, 'after']]) if (reach > Math.hypot(c[0] - x, c[1] - z)) throw new Error(`corner ${i}: no room ${k}, ${reach.toFixed(1)} m`);
    const middle = one([u[0] + v[0], u[1] + v[1]]);
    const far = radius / Math.sin(angle / 2);
    const [cx, cz] = [x + middle[0] * far, z + middle[1] * far];
    const [from, to] = [Math.atan2(z + u[1] * reach - cz, x + u[0] * reach - cx), Math.atan2(z + v[1] * reach - cz, x + v[0] * reach - cx)];
    let turn = to - from;
    turn -= 2 * Math.PI * Math.round(turn / (2 * Math.PI));
    const steps = Math.max(2, Math.ceil(Math.abs(turn) * radius));
    for (let j = 0; j <= steps; j++) dense.push([cx + Math.cos(from + (turn * j) / steps) * radius, y, cz + Math.sin(from + (turn * j) / steps) * radius, a[3] + (half - a[3]) * (j / steps)]);
  });
  // The same distance between two knots everywhere: a curve through them stays on the line.
  const gap = (i) => Math.hypot(dense[(i + 1) % dense.length][0] - dense[i][0], dense[(i + 1) % dense.length][2] - dense[i][2]);
  const total = dense.reduce((sum, _, i) => sum + gap(i), 0);
  const count = Math.round(total / step);
  const knots = [];
  for (let k = 0, i = 0, past = 0; k < count; k++) {
    const goal = (k * total) / count;
    while (past + gap(i) < goal) past += gap(i++);
    const part = (goal - past) / (gap(i) || 1);
    const [p, q] = [dense[i], dense[(i + 1) % dense.length]];
    knots.push(p.map((value, axis) => Math.round((value + (q[axis] - value) * part) * 100) / 100));
  }
  // A slope that starts and ends softly: each height is the mean of `even` knots around it.
  const heights = knots.map(([, y]) => y);
  return knots.map(([x, , z, half], i) => {
    const around = Array.from({ length: even }, (_, k) => heights[(i + k - (even >> 1) + count) % count]);
    return [x, Math.round(around.reduce((sum, y) => sum + y, 0) * 100 / even) / 100, z, half];
  });
}
