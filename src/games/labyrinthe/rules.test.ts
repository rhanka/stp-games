import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { advance, createTestContext, press, STEP, tap } from '../../core/testing';
import module from './index';
import { padButton } from './layout';
import {
  allReachable, bfsDistances, CAUGHT_TIME, cellIndex, colOf, createWorld, generateMaze, isOpen, LEVELS,
  mothMode, mothSpeed, openDirs, playerSpeed, queueDirection, REST_TIME, rowOf, segmentDistance, stepWorld, WIN_WAVES,
  type Dir, type LevelId, type MothKind, type World,
} from './rules';
import { en, fr, MAX_STATUS } from './texts';

const { meta } = module;
const createGame = (seed: number, options: Record<string, string> = {}) =>
  module.create(createTestContext({ seed, meta, options: { niveau: 'facile', vue: '2d', ...options } }));

const run = (world: World, seconds: number): void => {
  for (let i = Math.round(seconds / STEP); i > 0; i--) stepWorld(world, STEP);
};

function setPlayer(world: World, col: number, row: number, heading: Dir, desired: Dir = heading): void {
  world.phase = 'playing';
  world.player.x = col;
  world.player.y = row;
  world.player.prevX = col;
  world.player.prevY = row;
  world.player.heading = heading;
  world.player.desired = desired;
  world.player.facing = desired;
}

function mothOf(world: World, kind: MothKind): World['moths'][number] {
  const moth = world.moths.find((m) => m.kind === kind);
  if (!moth) throw new Error(`no ${kind} moth`);
  return moth;
}

function placeMoth(world: World, kind: MothKind, cell: number, heading: Dir): void {
  const moth = mothOf(world, kind);
  moth.x = colOf(world.maze, cell);
  moth.y = rowOf(world.maze, cell);
  moth.prevX = moth.x;
  moth.prevY = moth.y;
  moth.heading = heading;
  moth.state = 'active';
  moth.releaseAt = 0;
}

function cellAtDistance(world: World, from: number, distance: number): number {
  const dist = bfsDistances(world.maze, from);
  const found = dist.findIndex((d) => d === distance);
  if (found === -1) throw new Error(`no cell at distance ${distance}`);
  return found;
}

/** A dead end, to park the firefly facing a wall: heading and wish both closed. */
function waitingSpot(world: World): { col: number; row: number; heading: Dir; desired: Dir } {
  const opposite: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
  for (let row = 0; row < world.maze.rows; row++) {
    for (let col = 0; col < world.maze.cols; col++) {
      const open = openDirs(world.maze, col, row);
      if (open.length === 1) {
        const heading = opposite[open[0]];
        return { col, row, heading, desired: heading };
      }
    }
  }
  throw new Error('no dead end');
}

function parkAtWall(world: World): void {
  const spot = waitingSpot(world);
  setPlayer(world, spot.col, spot.row, spot.heading, spot.desired);
  // No moon flower under the parked firefly: the chasse stays a chasse.
  world.bonuses[cellIndex(world.maze.cols, spot.col, spot.row)] = false;
  for (const moth of world.moths) {
    moth.state = 'nest';
    moth.releaseAt = 999;
  }
}

describe('generated mazes', () => {
  it('are fully reachable, with every light and flower reachable, at every size', () => {
    for (const level of Object.keys(LEVELS) as LevelId[]) {
      const config = LEVELS[level];
      for (let seed = 1; seed <= 8; seed++) {
        const world = createWorld(createRandom(seed), level);
        expect(world.maze.cols).toBe(config.cols);
        expect(world.maze.rows).toBe(config.rows);
        expect(allReachable(world.maze)).toBe(true);
        const dist = bfsDistances(world.maze, world.start);
        world.lights.forEach((lit, cell) => {
          if (lit) expect(dist[cell], `${level} seed ${seed} light ${cell}`).toBeGreaterThanOrEqual(0);
        });
        world.bonuses.forEach((flower, cell) => {
          if (flower) expect(dist[cell]).toBeGreaterThanOrEqual(0);
        });
        expect(world.lightsLeft).toBe(config.cols * config.rows - 1);
        expect(world.bonuses.filter(Boolean)).toHaveLength(4);
        expect(world.moths.map((m) => m.kind)).toEqual([...config.mothKinds]);
      }
    }
  });

  it('depend only on the seed, keep their borders closed and braid loops in', () => {
    const a = generateMaze(createRandom(9), 9, 13, 0.2);
    const b = generateMaze(createRandom(9), 9, 13, 0.2);
    expect(b.open).toEqual(a.open);
    expect(generateMaze(createRandom(10), 9, 13, 0.2).open).not.toEqual(a.open);
    for (let row = 0; row < a.rows; row++) {
      expect(isOpen(a, 0, row, 'left')).toBe(false);
      expect(isOpen(a, a.cols - 1, row, 'right')).toBe(false);
    }
    for (let col = 0; col < a.cols; col++) {
      expect(isOpen(a, col, 0, 'up')).toBe(false);
      expect(isOpen(a, col, a.rows - 1, 'down')).toBe(false);
    }
    // Braiding opens strictly more passages than the perfect maze.
    const passages = (maze: typeof a) => maze.open.reduce((sum, bits) => sum + (bits & 2 ? 1 : 0) + (bits & 4 ? 1 : 0), 0);
    expect(passages(generateMaze(createRandom(3), 11, 15, 0.25))).toBeGreaterThan(passages(generateMaze(createRandom(3), 11, 15, 0)));
  });
});

describe('remembered turns', () => {
  it('turns at the next opening, not before', () => {
    const world = createWorld(createRandom(1), 'facile');
    let spot: { col: number; row: number } | null = null;
    for (let row = 0; row < world.maze.rows && !spot; row++) {
      for (let col = 0; col < world.maze.cols - 1; col++) {
        if (isOpen(world.maze, col, row, 'right') && !isOpen(world.maze, col, row, 'up') && isOpen(world.maze, col + 1, row, 'up')) {
          spot = { col, row };
          break;
        }
      }
    }
    if (!spot) throw new Error('no remembered-turn spot in this maze');
    parkAtWall(world);
    setPlayer(world, spot.col, spot.row, 'right', 'right');
    queueDirection(world, 'up');
    run(world, 0.1);
    // Still on the row, heading for the opening.
    expect(world.player.y).toBe(spot.row);
    run(world, 0.2);
    expect(world.player.heading).toBe('up');
    expect(world.player.y).toBeLessThan(spot.row);
  });

  it('reverses at once in mid-corridor and waits at a closed wall', () => {
    const world = createWorld(createRandom(1), 'facile');
    const spot = waitingSpot(world);
    parkAtWall(world);
    setPlayer(world, spot.col, spot.row, spot.heading, spot.heading);
    run(world, 0.5);
    const before = { x: world.player.x, y: world.player.y };
    queueDirection(world, spot.desired);
    run(world, 0.4);
    expect(world.player.x).toBe(before.x);
    expect(world.player.y).toBe(before.y);

    const corridor = createWorld(createRandom(2), 'facile');
    let cell: { col: number; row: number } | null = null;
    for (let row = 0; row < corridor.maze.rows && !cell; row++) {
      for (let col = 0; col < corridor.maze.cols - 1; col++) {
        if (isOpen(corridor.maze, col, row, 'right') && isOpen(corridor.maze, col + 1, row, 'right')) cell = { col, row };
      }
    }
    if (!cell) throw new Error('no corridor');
    parkAtWall(corridor);
    setPlayer(corridor, cell.col + 0.5, cell.row, 'right');
    queueDirection(corridor, 'left');
    run(corridor, 0.2);
    expect(corridor.player.x).toBeLessThan(cell.col + 0.5);
  });
});

describe('collisions between steps', () => {
  it('caught a crossing that ends each step on opposite sides', () => {
    expect(segmentDistance(0, 0, 1, 0, 1, 0, 0, 0)).toBe(0);
    expect(segmentDistance(0, 0, 1, 0, 0, 1, 1, 1)).toBe(1);
    const world = createWorld(createRandom(3), 'facile');
    let cell: { col: number; row: number } | null = null;
    for (let row = 0; row < world.maze.rows && !cell; row++) {
      for (let col = 0; col < world.maze.cols - 2; col++) {
        if (isOpen(world.maze, col, row, 'right') && isOpen(world.maze, col + 1, row, 'right') && isOpen(world.maze, col + 2, row, 'right')) {
          cell = { col, row };
        }
      }
    }
    if (!cell) throw new Error('no three-cell corridor');
    parkAtWall(world);
    world.bonuses.fill(false);
    setPlayer(world, cell.col + 0.35, cell.row, 'right');
    placeMoth(world, 'direct', cellIndex(world.maze.cols, cell.col + 1, cell.row), 'left');
    const moth = mothOf(world, 'direct');
    moth.x = cell.col + 0.65;
    moth.prevX = moth.x;
    // One big step: in one substep they are apart, in another they have swapped sides.
    stepWorld(world, 0.5);
    expect(world.phase).toBe('caught');
    expect(world.caughtBy).toBe('direct');
    expect(world.lives).toBe(2);
  });

  it('never lets a moth pass through the firefly without a capture', () => {
    const world = createWorld(createRandom(4), 'facile');
    parkAtWall(world);
    const spot = waitingSpot(world);
    const playerCell = cellIndex(world.maze.cols, spot.col, spot.row);
    const mothCell = cellAtDistance(world, playerCell, 4);
    const moth = mothOf(world, 'direct');
    placeMoth(world, 'direct', mothCell, 'up');
    moth.state = 'active';
    let caught = false;
    for (let i = 0; i < 600 && !caught; i++) {
      stepWorld(world, STEP);
      // While the round goes on, the moth is never inside capture range at a step's end:
      // the swept check caught every crossing between steps.
      if (world.phase === 'playing') {
        expect(Math.hypot(moth.x - world.player.x, moth.y - world.player.y)).toBeGreaterThanOrEqual(0.44);
      }
      caught = world.phase === 'caught';
    }
    expect(caught).toBe(true);
    expect(world.caughtBy).toBe('direct');
  });
});

describe('moth habits', () => {
  it('Jeanne la directe fonce vers la luciole', () => {
    const world = createWorld(createRandom(5), 'facile');
    parkAtWall(world);
    const spot = waitingSpot(world);
    const playerCell = cellIndex(world.maze.cols, spot.col, spot.row);
    placeMoth(world, 'direct', cellAtDistance(world, playerCell, 5), 'up');
    const moth = mothOf(world, 'direct');
    const startDist = bfsDistances(world.maze, playerCell)[cellIndex(world.maze.cols, Math.round(moth.x), Math.round(moth.y))];
    run(world, 1);
    const nowDist = bfsDistances(world.maze, playerCell)[cellIndex(world.maze.cols, Math.round(moth.x), Math.round(moth.y))];
    expect(nowDist).toBeLessThan(startDist);
    for (let i = 0; i < 360 && world.phase === 'playing'; i++) stepWorld(world, STEP);
    expect(world.phase).toBe('caught');
    expect(world.caughtBy).toBe('direct');
  });

  it('Gaspard vise devant la luciole, Rosalie se promène, Léopold reste loin puis approche', () => {
    const ambushWorld = createWorld(createRandom(6), 'facile');
    parkAtWall(ambushWorld);
    // A straight run east: the firefly runs east, and Gaspard aims ahead of it.
    let spot: { col: number; row: number } | null = null;
    for (let row = 0; row < ambushWorld.maze.rows && !spot; row++) {
      for (let col = 0; col < ambushWorld.maze.cols - 4; col++) {
        if ([0, 1, 2, 3].every((k) => isOpen(ambushWorld.maze, col + k, row, 'right'))) {
          spot = { col, row };
          break;
        }
      }
    }
    if (!spot) throw new Error('no straight run east');
    setPlayer(ambushWorld, spot.col, spot.row, 'right');
    const ahead = cellIndex(ambushWorld.maze.cols, spot.col + LEVELS.facile.ambushAhead, spot.row);
    placeMoth(ambushWorld, 'ambush', cellAtDistance(ambushWorld, ahead, 6), 'up');
    const gus = mothOf(ambushWorld, 'ambush');
    const distToAhead = (): number =>
      bfsDistances(ambushWorld.maze, ahead)[cellIndex(ambushWorld.maze.cols, Math.round(gus.x), Math.round(gus.y))];
    const before = distToAhead();
    let intercepted = false;
    let closest = before;
    for (let i = 0; i < 240 && ambushWorld.phase === 'playing'; i++) {
      stepWorld(ambushWorld, STEP);
      closest = Math.min(closest, distToAhead());
      intercepted = ambushWorld.caughtBy === 'ambush';
    }
    // Gaspard heads for the cells ahead of the firefly and meets it there.
    expect(intercepted || closest < before).toBe(true);

    const wanderWorld = createWorld(createRandom(6), 'facile');
    parkAtWall(wanderWorld);
    const far = cellAtDistance(wanderWorld, wanderWorld.start, 12);
    placeMoth(wanderWorld, 'wander', far, 'right');
    const rosalie = mothOf(wanderWorld, 'wander');
    const visited = new Set<string>();
    for (let i = 0; i < 90; i++) {
      stepWorld(wanderWorld, STEP);
      visited.add(`${Math.round(rosalie.x)},${Math.round(rosalie.y)}`);
    }
    expect(visited.size).toBeGreaterThan(2);

    const shyWorld = createWorld(createRandom(6), 'difficile');
    parkAtWall(shyWorld);
    const leo = mothOf(shyWorld, 'shy');
    const corner = cellIndex(shyWorld.maze.cols, 0, 0);
    const playerCellOf = cellIndex(shyWorld.maze.cols, Math.round(shyWorld.player.x), Math.round(shyWorld.player.y));
    const fromCorner = bfsDistances(shyWorld.maze, corner);
    const fromPlayer = bfsDistances(shyWorld.maze, playerCellOf);
    const startCell = fromCorner.findIndex((d, i) => d === 8 && fromPlayer[i] > 4);
    expect(startCell).toBeGreaterThanOrEqual(0);
    placeMoth(shyWorld, 'shy', startCell, 'right');
    leo.corner = 0;
    const distBefore = fromCorner[startCell];
    run(shyWorld, 0.6);
    const distAfter = bfsDistances(shyWorld.maze, corner)[cellIndex(shyWorld.maze.cols, Math.round(leo.x), Math.round(leo.y))];
    expect(distAfter).toBeLessThan(distBefore);
  });
});

describe('moon flower bonus', () => {
  it('puts active moths to fleeing sleep, lets the firefly catch them, then wakes them', () => {
    const world = createWorld(createRandom(7), 'facile');
    parkAtWall(world);
    const flower = world.bonuses.findIndex(Boolean);
    const col = colOf(world.maze, flower);
    const row = rowOf(world.maze, flower);
    const heading = openDirs(world.maze, col, row)[0];
    setPlayer(world, col, row, heading);
    const moth = mothOf(world, 'direct');
    placeMoth(world, 'direct', cellAtDistance(world, flower, 8), 'up');
    stepWorld(world, STEP);
    expect(world.bonusTimeLeft).toBeGreaterThan(0);
    expect(world.announce).toBe('bonusStart');
    expect(mothMode(world, moth)).toBe('flee');
    const scoreBefore = world.score;
    world.player.x = moth.x;
    world.player.y = moth.y;
    world.player.prevX = moth.x;
    world.player.prevY = moth.y;
    world.player.heading = heading;
    world.player.desired = heading;
    stepWorld(world, STEP);
    expect(moth.state).toBe('eaten');
    expect(world.announce).toBe('mothEaten');
    expect(world.announcePoints).toBe(200);
    expect(world.score - scoreBefore).toBeGreaterThanOrEqual(200);
    run(world, 8);
    expect(world.bonusTimeLeft).toBe(0);
    expect(mothMode(world, moth)).not.toBe('flee');
  });
});

describe('waves, tries, win and loss', () => {
  function lastLight(world: World): void {
    world.lights.fill(false);
    const col = Math.round(world.player.x);
    const row = Math.round(world.player.y);
    const cell = cellIndex(world.maze.cols, col, row);
    world.lights[cell] = true;
    world.lightsLeft = 1;
  }

  it('rests between waves, then deals a new maze', () => {
    const world = createWorld(createRandom(8), 'facile');
    parkAtWall(world);
    const spot = waitingSpot(world);
    setPlayer(world, spot.col, spot.row, spot.heading, spot.desired);
    lastLight(world);
    const scoreBefore = world.score;
    stepWorld(world, STEP);
    expect(world.phase).toBe('rest');
    expect(world.pending).toBe('nextWave');
    expect(world.announce).toBe('waveClear');
    expect(world.score).toBe(scoreBefore + 10 + 250);
    for (let i = 0; i < 200 && world.phase === 'rest'; i++) stepWorld(world, STEP);
    expect(world.wave).toBe(2);
    expect(world.phase).toBe('playing');
    expect(world.lightsLeft).toBe(LEVELS.facile.cols * LEVELS.facile.rows - 1);
  });

  it('wins clearly after the third wave and loses gently after three tries', () => {
    const won = createWorld(createRandom(8), 'facile');
    won.wave = WIN_WAVES;
    parkAtWall(won);
    const spot = waitingSpot(won);
    setPlayer(won, spot.col, spot.row, spot.heading, spot.desired);
    lastLight(won);
    stepWorld(won, STEP);
    expect(won.phase).toBe('over');
    expect(won.result).toBe('won');

    const lost = createWorld(createRandom(8), 'facile');
    lost.lives = 1;
    parkAtWall(lost);
    placeMoth(lost, 'direct', cellIndex(lost.maze.cols, Math.round(lost.player.x), Math.round(lost.player.y)), 'up');
    stepWorld(lost, STEP);
    expect(lost.phase).toBe('caught');
    expect(lost.lives).toBe(0);
    run(lost, CAUGHT_TIME + 0.2);
    expect(lost.phase).toBe('over');
    expect(lost.result).toBe('lost');
  });

  it('respawns on the same maze after a capture, keeping the remaining lights', () => {
    const world = createWorld(createRandom(8), 'facile');
    parkAtWall(world);
    placeMoth(world, 'direct', cellIndex(world.maze.cols, Math.round(world.player.x), Math.round(world.player.y)), 'up');
    stepWorld(world, STEP);
    expect(world.phase).toBe('caught');
    const leftBefore = world.lightsLeft;
    run(world, CAUGHT_TIME + 0.1);
    expect(world.phase).toBe('rest');
    expect(world.lightsLeft).toBe(leftBefore);
    for (let i = 0; i < 200 && world.phase === 'rest'; i++) stepWorld(world, STEP);
    expect(world.phase).toBe('playing');
    expect(world.player.x).toBe(colOf(world.maze, world.start));
    expect(world.player.y).toBe(rowOf(world.maze, world.start));
    expect(world.moths.every((m) => m.state === 'nest')).toBe(true);
  });
});

describe('a careful firefly can clear the first wave', () => {
  it('collects every light on Facile without losing the round, for several seeds', () => {
    for (const seed of [1, 2]) {
      const world = createWorld(createRandom(seed), 'facile');
      queueDirection(world, world.player.heading);
      let seconds = 0;
      let botCacheKey = '';
      const waveDone = (): boolean =>
        world.phase === 'over' || (world.phase === 'rest' && world.pending === 'nextWave');
      while (!waveDone() && seconds < 240) {
        if (world.phase === 'playing') {
          const col = Math.round(world.player.x);
          const row = Math.round(world.player.y);
          const here = cellIndex(world.maze.cols, col, row);
          const bonus = world.bonusTimeLeft > 0;
          const hunting = bonus && world.bonusTimeLeft > 2;
          const cacheKey = `${here}|${world.lives}|${bonus}|${hunting}|${world.collected}`;
          if (cacheKey !== botCacheKey) {
            botCacheKey = cacheKey;
            const cells = world.maze.cols * world.maze.rows;
            const stepTime = 1 / playerSpeed(world);
            const offset = (cell: number, dir: Dir): number =>
              cellIndex(world.maze.cols, colOf(world.maze, cell) + (dir === 'right' ? 1 : dir === 'left' ? -1 : 0), rowOf(world.maze, cell) + (dir === 'down' ? 1 : dir === 'up' ? -1 : 0));
            // Earliest arrival of any moth at each cell, in seconds.
            const mothTime = new Float64Array(cells).fill(99);
            const active = world.moths.filter((m) => m.state === 'active');
            if (!hunting) {
              for (const moth of world.moths) {
                // Sleeping moths still wake up: count their release delay in the arrival time.
                const delay = moth.state === 'nest'
                  ? Math.max(0, moth.releaseAt - world.playTime)
                  : moth.state === 'eaten' ? 2.5 : 0;
                const field = bfsDistances(world.maze, cellIndex(world.maze.cols, Math.round(moth.x), Math.round(moth.y)));
                const speed = mothSpeed(world, moth);
                for (let cell = 0; cell < cells; cell++) {
                  if (field[cell] >= 0) mothTime[cell] = Math.min(mothTime[cell], delay + field[cell] / speed);
                }
              }
            }
            const lightCells = world.lights.flatMap((lit, i) => (lit ? [i] : []));
            const flowerCells = world.bonuses.flatMap((b, i) => (b ? [i] : []));
            const targets = hunting && active.length > 0
              ? active.map((m) => cellIndex(world.maze.cols, Math.round(m.x), Math.round(m.y)))
              : !hunting && world.lightsLeft <= 3 && flowerCells.length > 0
                ? flowerCells
                : lightCells;
            // Dijkstra over cells the firefly can reach and leave again before a moth arrives:
            // a cell is allowed only when the moth needs longer than the way there and back, plus a margin.
            // With a handful of lights left, the margin shrinks: a dash in and out is worth the risk.
            const factor = world.lightsLeft <= 3 ? 1.15 : world.lightsLeft <= 10 ? 1.3 : 1.7;
            const margin = world.lightsLeft <= 3 ? 0.35 : world.lightsLeft <= 10 ? 0.45 : 0.6;
            const dist = new Float64Array(cells).fill(Number.POSITIVE_INFINITY);
            const firstStep = new Array<Dir>(cells).fill(world.player.heading);
            const done = new Array<boolean>(cells).fill(false);
            dist[here] = 0;
            for (;;) {
              let at = -1;
              let best = Number.POSITIVE_INFINITY;
              for (let cell = 0; cell < cells; cell++) {
                if (!done[cell] && dist[cell] < best) {
                  best = dist[cell];
                  at = cell;
                }
              }
              if (at === -1) break;
              done[at] = true;
              for (const dir of openDirs(world.maze, colOf(world.maze, at), rowOf(world.maze, at))) {
                const next = offset(at, dir);
                if (done[next]) continue;
                const arrival = dist[at] + stepTime;
                if (!hunting && mothTime[next] <= arrival * factor + margin) continue;
                if (arrival < dist[next]) {
                  dist[next] = arrival;
                  firstStep[next] = at === here ? dir : firstStep[at];
                }
              }
            }
            let target = -1;
            for (const cell of targets) {
              if (dist[cell] < (target === -1 ? Number.POSITIVE_INFINITY : dist[target])) target = cell;
            }
            if (!hunting && world.lightsLeft <= 10 && targets !== flowerCells) {
              // A moon flower reachable safely comes first: it turns the endgame around.
              let flower = -1;
              for (const cell of flowerCells) {
                if (Number.isFinite(dist[cell]) && (flower === -1 || dist[cell] < dist[flower])) flower = cell;
              }
              if (flower !== -1) target = flower;
            }
            let dir: Dir;
            if (target !== -1 && target !== here && Number.isFinite(dist[target])) {
              dir = firstStep[target];
            } else if (target === here) {
              dir = world.player.heading;
            } else {
              // No safe way there: dash towards the nearest goal, preferring the safer side.
              const fromHere = bfsDistances(world.maze, here);
              let nearest = -1;
              for (const cell of targets) {
                if (fromHere[cell] >= 0 && (nearest === -1 || fromHere[cell] < fromHere[nearest])) nearest = cell;
              }
              dir = world.player.heading;
              if (nearest !== -1) {
                const toGoal = bfsDistances(world.maze, nearest);
                let bestScore = Number.POSITIVE_INFINITY;
                for (const candidate of openDirs(world.maze, col, row)) {
                  const next = offset(here, candidate);
                  const score = (toGoal[next] < 0 ? 99 : toGoal[next]) * 10 - mothTime[next] * 2;
                  if (score < bestScore) {
                    bestScore = score;
                    dir = candidate;
                  }
                }
              } else {
                let bestMargin = Number.NEGATIVE_INFINITY;
                for (const candidate of openDirs(world.maze, col, row)) {
                  const margin = mothTime[offset(here, candidate)] - stepTime;
                  if (margin > bestMargin) {
                    bestMargin = margin;
                    dir = candidate;
                  }
                }
              }
            }
            world.player.desired = dir;
            world.player.facing = dir;
          }
        }
        stepWorld(world, STEP);
        seconds += STEP;
      }
      expect(world.lives, `seed ${seed}`).toBeGreaterThan(0);
      expect(world.phase, `seed ${seed} in ${seconds}s`).toBe('rest');
      expect(world.lightsLeft).toBe(0);
    }
  }, 30_000);

  it('is deterministic for the same seed and the same turns', () => {
    const play = (): unknown => {
      const world = createWorld(createRandom(11), 'moyen');
      queueDirection(world, 'right');
      const dirs: Dir[] = ['right', 'up', 'left', 'down', 'up', 'right'];
      for (let i = 0; i < 900; i++) {
        if (i % 45 === 0) queueDirection(world, dirs[(i / 45) % dirs.length]);
        stepWorld(world, STEP);
      }
      return {
        score: world.score,
        lives: world.lives,
        phase: world.phase,
        player: [world.player.x, world.player.y],
        moths: world.moths.map((m) => [m.x, m.y, m.state]),
      };
    };
    expect(play()).toEqual(play());
  });
});

describe('full rounds through the game interface', () => {
  it('a keyboard round parked facing right ends in a gentle loss', () => {
    const game = createGame(1);
    for (let i = 0; i < 600 && !game.outcome.value; i++) {
      press(game, 'right');
      advance(game, 0.5);
    }
    expect(game.outcome.value?.result).toBe('lost');
    expect(game.status.value.length).toBeLessThanOrEqual(MAX_STATUS);
    game.dispose();
  });

  it('a touch round on the pad ends in a gentle loss', () => {
    const game = createGame(1);
    const button = padButton('right');
    tap(game, button.x + button.width / 2, button.y + button.height / 2);
    for (let i = 0; i < 600 && !game.outcome.value; i++) {
      tap(game, button.x + button.width / 2, button.y + button.height / 2);
      advance(game, 0.5);
    }
    expect(game.outcome.value?.result).toBe('lost');
    expect((game.score.value ?? 0)).toBeGreaterThanOrEqual(0);
    game.dispose();
  });

  it('a fast swipe never costs the next tap', () => {
    // A seed whose start cell opens left but not right makes the kept turn observable in the score.
    let seed = -1;
    for (let candidate = 1; candidate < 200 && seed === -1; candidate++) {
      const probe = createWorld(createRandom(candidate), 'facile');
      const col = colOf(probe.maze, probe.start);
      const row = rowOf(probe.maze, probe.start);
      if (isOpen(probe.maze, col, row, 'left') && !isOpen(probe.maze, col, row, 'right')) seed = candidate;
    }
    expect(seed).toBeGreaterThan(0);
    const game = createGame(seed);
    // Swipe right (the whole gesture, then the shell swipe), then tap the left pad at once.
    game.input({ type: 'pointer', phase: 'down', x: 180, y: 200 });
    game.input({ type: 'pointer', phase: 'move', x: 260, y: 202 });
    game.input({ type: 'pointer', phase: 'up', x: 260, y: 202 });
    game.input({ type: 'swipe', direction: 'right' });
    const button = padButton('left');
    tap(game, button.x + button.width / 2, button.y + button.height / 2);
    // Even a delayed copy of the first swipe must not steal the tap's turn.
    game.input({ type: 'swipe', direction: 'right' });
    advance(game, 1);
    expect(game.score.value).toBeGreaterThan(0);
    expect(game.status.value).not.toBe(fr.ready);
    game.dispose();
  });

  it('a turn asked during the rest is kept for the restart', () => {
    const world = createWorld(createRandom(12), 'facile');
    queueDirection(world, world.player.heading);
    run(world, 0.2);
    world.phase = 'caught';
    world.phaseTime = 0;
    world.lives = 2;
    queueDirection(world, 'left');
    run(world, CAUGHT_TIME + REST_TIME + 0.3);
    expect(world.player.desired).toBe('left');
  });
});

describe('texts', () => {
  it('fr and en carry the same keys and every status fits on one line', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(fr).sort());
    expect(Object.keys(en.mothNames).sort()).toEqual(Object.keys(fr.mothNames).sort());
    for (const texts of [fr, en]) {
      const statuses = [
        texts.ready,
        texts.lightsLeft(0),
        texts.lightsLeft(1),
        texts.lightsLeft(220),
        texts.bonusStart,
        texts.bonusEnd,
        texts.mothEaten(200),
        texts.mothEaten(1600),
        texts.respawn,
        texts.waveClear,
        texts.waveStart(1),
        texts.waveStart(3),
        texts.wonStatus,
        texts.lostStatus,
        ...Object.values(texts.mothNames).map((name) => texts.caught(name)),
      ];
      for (const status of statuses) {
        expect(status.length, status).toBeLessThanOrEqual(MAX_STATUS);
        expect(status.trim()).not.toBe('');
      }
    }
  });
});


