/**
 * The careful firefly: it plans a route to a light through cells no moth can
 * reach before it (earliest moth arrivals first), commits to that route, and
 * follows its junctions from wherever it actually is. Committing matters: a
 * robot that replans its target at every cell dithers at junctions, and a
 * remembered turn applied a little late (held key, late swipe, a robot
 * re-planning at intervals) still lands on the planned junction. Only a
 * route a moth is about to step on is abandoned, for a fresh plan.
 * Shared by the unit tests and the browser full-round script.
 */
import { bfsDistances, cellIndex, colOf, mothSpeed, openDirs, playerSpeed, rowOf, OPPOSITE, type Dir, type World } from './rules';

const botCache = new WeakMap<World, { key: string; dir: Dir }>();
interface RouteState { route: number[]; target: number; wave: number; lives: number; lastIdx: number }
const routes = new WeakMap<World, RouteState>();

export function botDirection(world: World): Dir {
  const col = Math.round(world.player.x);
  const row = Math.round(world.player.y);
  const here = cellIndex(world.maze.cols, col, row);
  const key = `${world.wave}|${here}|${world.player.heading}|${world.lives}|${Math.ceil(world.bonusTimeLeft)}|${world.collected}|${world.lightsLeft}`;
  const cached = botCache.get(world);
  if (cached?.key === key) return cached.dir;
  const cells = world.maze.cols * world.maze.rows;
  const stepTime = 1 / playerSpeed(world);
  const offset = (cell: number, dir: Dir): number =>
    cellIndex(world.maze.cols, colOf(world.maze, cell) + (dir === 'right' ? 1 : dir === 'left' ? -1 : 0), rowOf(world.maze, cell) + (dir === 'down' ? 1 : dir === 'up' ? -1 : 0));
  const dirBetween = (a: number, b: number): Dir => {
    const dx = colOf(world.maze, b) - colOf(world.maze, a);
    const dy = rowOf(world.maze, b) - rowOf(world.maze, a);
    return dx > 0 ? 'right' : dx < 0 ? 'left' : dy > 0 ? 'down' : 'up';
  };

  // Earliest arrival of any moth at each cell, in seconds.
  const mothTime = new Float64Array(cells).fill(99);
  for (const moth of world.moths) {
    const delay = moth.state === 'nest'
      ? Math.max(0, moth.releaseAt - world.playTime)
      : world.bonusTimeLeft > 0 ? world.bonusTimeLeft : 0;
    const field = bfsDistances(world.maze, cellIndex(world.maze.cols, Math.round(moth.x), Math.round(moth.y)));
    const speed = mothSpeed(world, moth);
    for (let cell = 0; cell < cells; cell++) {
      if (field[cell] >= 0) mothTime[cell] = Math.min(mothTime[cell], delay + field[cell] / speed);
    }
  }

  const findIdx = (state: RouteState): number => {
    let best = -1;
    let bestGap = Number.POSITIVE_INFINITY;
    for (let i = 0; i < state.route.length; i++) {
      if (state.route[i] !== here) continue;
      const gap = Math.abs(i - state.lastIdx);
      if (gap < bestGap) { bestGap = gap; best = i; }
    }
    return best;
  };
  // A moth about to step on the next route cells: abandon the route.
  const routeDanger = (state: RouteState, idx: number): boolean => {
    if (world.bonusTimeLeft > 0) return false;
    for (const moth of world.moths) {
      if (moth.state !== 'active') continue;
      for (let i = idx + 1; i <= Math.min(idx + 2, state.route.length - 1); i++) {
        const c = state.route[i];
        if (Math.hypot(moth.x - colOf(world.maze, c), moth.y - rowOf(world.maze, c)) < 1.6) return true;
      }
    }
    return false;
  };

  let state = routes.get(world);
  let idx = state ? findIdx(state) : -1;
  const usable = state !== undefined && state.wave === world.wave && state.lives === world.lives &&
    idx >= 0 && idx < state.route.length - 1 && (world.lights[state.target] || world.bonuses[state.target]) &&
    !routeDanger(state, idx);
  if (!usable) {
    // Plan: safest route to the committed light if it is still there, else to
    // the nearest safely reachable light (an evening flower first near the end).
    const lightCells = world.lights.flatMap((lit, i) => (lit ? [i] : []));
    const flowerCells = world.bonuses.flatMap((b, i) => (b ? [i] : []));
    const targets = world.lightsLeft <= 3 && flowerCells.length > 0 ? flowerCells : lightCells;
    const factor = world.lightsLeft <= 3 ? 1.3 : world.lightsLeft <= 10 ? 1.7 : 2.2;
    const margin = world.lightsLeft <= 3 ? 0.5 : world.lightsLeft <= 10 ? 0.8 : 1.0;
    const dist = new Float64Array(cells).fill(Number.POSITIVE_INFINITY);
    const parent = new Int32Array(cells).fill(-1);
    const done = new Array<boolean>(cells).fill(false);
    dist[here] = 0;
    for (;;) {
      let at = -1;
      let best = Number.POSITIVE_INFINITY;
      for (let cell = 0; cell < cells; cell++) {
        if (!done[cell] && dist[cell] < best) { best = dist[cell]; at = cell; }
      }
      if (at === -1) break;
      done[at] = true;
      for (const dir of openDirs(world.maze, colOf(world.maze, at), rowOf(world.maze, at))) {
        const next = offset(at, dir);
        if (done[next]) continue;
        const arrival = dist[at] + stepTime;
        if (mothTime[next] <= arrival * factor + margin) continue;
        if (arrival < dist[next]) { dist[next] = arrival; parent[next] = at; }
      }
    }
    let target = -1;
    for (const cell of targets) {
      if (dist[cell] < (target === -1 ? Number.POSITIVE_INFINITY : dist[target])) target = cell;
    }
    if (state && world.lightsLeft > 10 && world.lights[state.target] && Number.isFinite(dist[state.target])) target = state.target;
    if (world.lightsLeft <= 10 && targets !== flowerCells) {
      let flower = -1;
      for (const cell of flowerCells) {
        if (Number.isFinite(dist[cell]) && (flower === -1 || dist[cell] < dist[flower])) flower = cell;
      }
      if (flower !== -1) target = flower;
    }
    let par = parent;
    if (target === -1 || !Number.isFinite(dist[target])) {
      // No safe way there: least risky route to the nearest goal.
      const risk = new Float64Array(cells).fill(Number.POSITIVE_INFINITY);
      const riskParent = new Int32Array(cells).fill(-1);
      const riskDone = new Array<boolean>(cells).fill(false);
      risk[here] = 0;
      for (;;) {
        let at = -1;
        let best = Number.POSITIVE_INFINITY;
        for (let cell = 0; cell < cells; cell++) {
          if (!riskDone[cell] && risk[cell] < best) { best = risk[cell]; at = cell; }
        }
        if (at === -1) break;
        riskDone[at] = true;
        for (const step of openDirs(world.maze, colOf(world.maze, at), rowOf(world.maze, at))) {
          const next = offset(at, step);
          if (riskDone[next]) continue;
          const arrival = best + stepTime;
          const cost = arrival + (mothTime[next] <= arrival + 0.3 ? 30 : 0);
          if (cost < risk[next]) { risk[next] = cost; riskParent[next] = at; }
        }
      }
      for (const cell of targets) {
        if (risk[cell] < (target === -1 ? Number.POSITIVE_INFINITY : risk[target])) target = cell;
      }
      par = riskParent;
    }
    if (target === -1 || target === here) {
      const dir = world.player.heading;
      botCache.set(world, { key, dir });
      return dir;
    }
    const route: number[] = [];
    let cur = target;
    while (cur !== here && cur >= 0) { route.push(cur); cur = par[cur]; }
    route.reverse();
    state = { route: [here, ...route], target, wave: world.wave, lives: world.lives, lastIdx: 0 };
    routes.set(world, state);
    idx = 0;
  }
  state!.lastIdx = idx;
  // Follow the route: first step, or the first turn ahead along a plain
  // corridor (never past a junction where that turn is already open).
  const route = state!.route;
  const first = dirBetween(route[idx], route[idx + 1]);
  let prev = first;
  let dir = first;
  // Look ahead only when already walking the route's way: asked for early at a
  // cell the firefly enters facing a wall, a later turn can leave it stuck
  // there (heading and wish both shut). The first step alone never does.
  for (let i = idx + 1; world.player.heading === first && i < route.length - 1; i++) {
    const d = dirBetween(route[i], route[i + 1]);
    if (d === prev) continue;
    if (d !== OPPOSITE[prev]) {
      let blocked = false;
      for (let j = idx; j < i; j++) {
        const opens = openDirs(world.maze, colOf(world.maze, route[j]), rowOf(world.maze, route[j]));
        if (opens.length > 2 && opens.includes(d)) { blocked = true; break; }
      }
      if (!blocked) dir = d;
    }
    break;
  }
  botCache.set(world, { key, dir });
  return dir;
}
