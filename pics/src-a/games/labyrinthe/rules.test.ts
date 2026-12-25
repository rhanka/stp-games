import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { advance, createTestContext, press, STEP, tap } from '../../core/testing';
import { createRobot, lookAt } from './bot';
import { playRound, SLOW_PERSON } from './person';
import module from './index';
import { padButton } from './layout';
import {
  allReachable, bfsDistances, CAUGHT_TIME, cellIndex, colOf, createWorld, DELTA, DIRS, generateMaze, GUARD_LEAVE_TIME, GUARD_TIME, isOpen, LATE_TURN, LEVELS,
  mothMode, mothSpeed, mothTarget, openDirs, OPPOSITE, queueDirection, rowOf, segmentDistance, stepWorld, STIR_TIME, stirring,
  type Dir, type LevelConfig, type LevelId, type MothKind, type World,
} from './rules';
import { en, fr, MAX_STATUS } from './texts';
import { energyOf } from '../../shell/catalogue/organise';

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

/** A spot to park the firefly facing a wall: heading and wish both closed.
 *  A dead end if the maze has one, else any cell with a shut way. */
function waitingSpot(world: World): { col: number; row: number; heading: Dir; desired: Dir } {
  const opposite: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
  let fallback: { col: number; row: number; heading: Dir; desired: Dir } | null = null;
  for (let row = 0; row < world.maze.rows; row++) {
    for (let col = 0; col < world.maze.cols; col++) {
      const open = openDirs(world.maze, col, row);
      if (open.length === 1) {
        const heading = opposite[open[0]];
        return { col, row, heading, desired: heading };
      }
      if (!fallback && open.length < 4) {
        const heading = (Object.keys(opposite) as Dir[]).find((d) => !open.includes(d))!;
        fallback = { col, row, heading, desired: heading };
      }
    }
  }
  if (!fallback) throw new Error('no wall to face');
  return fallback;
}

function parkAtWall(world: World): void {
  const spot = waitingSpot(world);
  setPlayer(world, spot.col, spot.row, spot.heading, spot.desired);
  // No evening flower under the parked firefly: awake moths stay awake.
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
        expect(world.bonuses.filter(Boolean)).toHaveLength(config.flowers);
        expect(world.moths.map((m) => m.kind)).toEqual([...config.mothKinds]);
      }
    }
  });

  it('spreads moth nests and evening flowers differently in every maze', () => {
    // Regression: an Int32Array filled with Number.MAX_SAFE_INTEGER reads back
    // as -1, which pinned the farthest-point sampling at the first cells.
    for (const level of Object.keys(LEVELS) as LevelId[]) {
      const nests = new Set<string>();
      const flowers = new Set<string>();
      for (let seed = 1; seed <= 24; seed++) {
        const world = createWorld(createRandom(seed), level);
        nests.add(world.moths.map((m) => m.spawn).join(','));
        flowers.add(world.bonuses.flatMap((b, i) => (b ? [i] : [])).join(','));
        // No shared corner nest: homes sit apart from each other and from the flowers.
        const spawns = world.moths.map((m) => m.spawn);
        expect(new Set(spawns).size).toBe(spawns.length);
        for (const spawn of spawns) expect(world.bonuses[spawn]).toBe(false);
      }
      expect(nests.size, `${level} nest layouts`).toBeGreaterThan(10);
      expect(flowers.size, `${level} flower layouts`).toBeGreaterThan(10);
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

describe('evening flowers', () => {
  it('open away from the nests, at every level: sleep has to be fetched', () => {
    // Steps between a flower and the nearest nest: at least, and on average.
    const far = { facile: [2, 3], moyen: [4, 7], difficile: [4, 7] } as const;
    for (const level of Object.keys(LEVELS) as LevelId[]) {
      const steps: number[] = [];
      for (let seed = 1; seed <= 200; seed++) {
        const world = createWorld(createRandom(seed), level);
        const nests = world.moths.map((moth) => bfsDistances(world.maze, moth.spawn));
        world.bonuses.forEach((flower, cell) => {
          if (flower) steps.push(Math.min(...nests.map((dist) => dist[cell])));
        });
      }
      expect(Math.min(...steps), level).toBeGreaterThanOrEqual(far[level][0]);
      expect(steps.reduce((sum, step) => sum + step, 0) / steps.length, level).toBeGreaterThanOrEqual(far[level][1]);
    }
  });
});

describe('the garden of Facile', () => {
  it('has no dead end where a moth could shut a child in, and still has hedges to walk around', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const { maze } = createWorld(createRandom(seed), 'facile');
      let ways = 0;
      for (let cell = 0; cell < maze.open.length; cell++) {
        const open = openDirs(maze, colOf(maze, cell), rowOf(maze, cell)).length;
        expect(open, `seed ${seed} cell ${cell}`).toBeGreaterThanOrEqual(2);
        ways += open / 2;
      }
      const possible = maze.rows * (maze.cols - 1) + maze.cols * (maze.rows - 1);
      expect(ways / possible, `seed ${seed}`).toBeLessThan(0.95);
    }
  });
});

describe('remembered turns', () => {
  it('still takes a turn asked just after the crossing, but not one asked too late', () => {
    const world = createWorld(createRandom(1), 'facile');
    const { maze } = world;
    // A crossing on a straight way: right goes on, up opens here and not at the next cell.
    const cell = maze.open.findIndex((_, at) => {
      const [col, row] = [colOf(maze, at), rowOf(maze, at)];
      return isOpen(maze, col, row, 'right') && isOpen(maze, col, row, 'up') && !isOpen(maze, col + 1, row, 'up');
    });
    expect(cell).toBeGreaterThanOrEqual(0);
    const [col, row] = [colOf(maze, cell), rowOf(maze, cell)];
    for (const [past, turns] of [[LATE_TURN - 0.05, true], [LATE_TURN + 0.1, false]] as const) {
      parkAtWall(world);
      setPlayer(world, col + past, row, 'right');
      queueDirection(world, 'up');
      run(world, 0.25);
      expect(world.player.x === col && world.player.y < row, `${past} past`).toBe(turns);
    }
  });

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
    run(world, 0.4);
    expect(world.player.heading).toBe('up');
    expect(world.player.y).toBeLessThan(spot.row);
  });

  it('keeps a turn asked early for the next cell, when both cells open that way', () => {
    const world = createWorld(createRandom(1), 'moyen');
    const { maze } = world;
    const cell = maze.open.findIndex((_, at) => {
      const [col, row] = [colOf(maze, at), rowOf(maze, at)];
      return isOpen(maze, col, row, 'right') && isOpen(maze, col, row, 'down') && isOpen(maze, col + 1, row, 'down');
    });
    expect(cell).toBeGreaterThanOrEqual(0);
    const [col, row] = [colOf(maze, cell), rowOf(maze, cell)];
    parkAtWall(world);
    setPlayer(world, col + 0.2, row, 'right');
    queueDirection(world, 'down');
    run(world, 0.25);
    expect(world.player.x).toBe(col + 1);
    expect(world.player.y).toBeGreaterThan(row);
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

  it('keeps its face along its walk, never along the wished-for turn', () => {
    const world = createWorld(createRandom(2), 'facile');
    let cell: { col: number; row: number } | null = null;
    for (let row = 0; row < world.maze.rows && !cell; row++) {
      for (let col = 0; col < world.maze.cols - 1; col++) {
        if (isOpen(world.maze, col, row, 'right') && isOpen(world.maze, col + 1, row, 'right')) cell = { col, row };
      }
    }
    if (!cell) throw new Error('no corridor');
    parkAtWall(world);
    setPlayer(world, cell.col + 0.5, cell.row, 'right');
    queueDirection(world, 'up');
    run(world, 0.1);
    // Walking east with an up wish waiting: the face stays east, not north.
    expect(world.player.heading).toBe('right');
    expect(world.player.facing).toBe('right');
    expect(world.player.desired).toBe('up');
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
    placeMoth(world, 'keeper', cellIndex(world.maze.cols, cell.col + 1, cell.row), 'left');
    const moth = mothOf(world, 'keeper');
    moth.x = cell.col + 0.65;
    moth.prevX = moth.x;
    // One big step: in one substep they are apart, in another they have swapped sides.
    stepWorld(world, 0.5);
    expect(world.phase).toBe('caught');
    expect(world.caughtBy).toBe('keeper');
    expect(world.lives).toBe(2);
  });

  it('catches a swap inside one substep, where end points alone would miss', () => {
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
    // Deliberately very fast actors: in one substep (1/120 s) each jumps about
    // 0.6 cell, so after swapping sides they end nearly a cell apart, outside
    // the capture radius. Only the swept segment test can catch them.
    (world as unknown as { config: LevelConfig }).config = { ...LEVELS.facile, playerSpeed: 72, mothFactor: 1 };
    setPlayer(world, cell.col + 0.42, cell.row, 'right');
    placeMoth(world, 'keeper', cellIndex(world.maze.cols, cell.col + 1, cell.row), 'left');
    const moth = mothOf(world, 'keeper');
    moth.x = cell.col + 0.62;
    moth.prevX = moth.x;
    stepWorld(world, STEP);
    expect(world.phase).toBe('caught');
    expect(world.caughtBy).toBe('keeper');
    expect(world.lives).toBe(2);
  });

  it('never lets a moth pass through the firefly without a capture', () => {
    const world = createWorld(createRandom(4), 'moyen');
    parkAtWall(world);
    const spot = waitingSpot(world);
    const playerCell = cellIndex(world.maze.cols, spot.col, spot.row);
    const mothCell = cellAtDistance(world, playerCell, 4);
    // The tracker's trail is all the firefly's own cell: it walks straight here.
    world.trail = Array.from({ length: 12 }, () => playerCell);
    world.bonuses.fill(false);
    const moth = mothOf(world, 'tracker');
    placeMoth(world, 'tracker', mothCell, 'up');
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
    expect(world.caughtBy).toBe('tracker');
  });
});

describe('moth habits', () => {
  it('each habit aims at its own cell: a light, the trail behind, a wander spot, a flower', () => {
    const world = createWorld(createRandom(6), 'difficile');
    parkAtWall(world);
    const spot = waitingSpot(world);
    const playerCell = cellIndex(world.maze.cols, spot.col, spot.row);
    const lightCell = cellAtDistance(world, playerCell, 6);
    const trailCell = cellAtDistance(world, playerCell, 3);
    const wanderCell = cellAtDistance(world, playerCell, 12);
    const flowerCell = cellAtDistance(world, playerCell, 9);
    world.lights.fill(false);
    world.lights[lightCell] = true;
    world.bonuses.fill(false);
    world.bonuses[flowerCell] = true;
    // Tracker lag on Difficile is 4: the trail entry 4 back is trailCell.
    world.trail = [trailCell, playerCell, playerCell, playerCell, playerCell];
    const roamer = mothOf(world, 'roamer');
    roamer.wanderTarget = wanderCell;
    roamer.wanderUntil = world.time + 60;
    // One crafted garden, four different aims: no habit is a plain chase after
    // the firefly, and none aims ahead of it.
    expect(mothTarget(world, mothOf(world, 'keeper'))).toBe(lightCell);
    expect(mothTarget(world, mothOf(world, 'tracker'))).toBe(trailCell);
    expect(mothTarget(world, roamer)).toBe(wanderCell);
    expect(mothTarget(world, mothOf(world, 'lurker'))).toBe(flowerCell);
    const aims = new Set([lightCell, trailCell, wanderCell, flowerCell]);
    expect(aims.size).toBe(4);
    expect(aims.has(playerCell)).toBe(false);
  });

  it('Margot la gardienne vole vers la lumière, pas vers la luciole', () => {
    const world = createWorld(createRandom(5), 'moyen');
    parkAtWall(world);
    const spot = waitingSpot(world);
    const playerCell = cellIndex(world.maze.cols, spot.col, spot.row);
    const lightCell = cellAtDistance(world, playerCell, 10);
    world.lights.fill(false);
    world.lights[lightCell] = true;
    world.lightsLeft = 1;
    world.bonuses.fill(false);
    const fromLight = bfsDistances(world.maze, lightCell);
    const fromPlayer = bfsDistances(world.maze, playerCell);
    let startCell = -1;
    for (let i = 0; i < fromLight.length; i++) {
      if (fromLight[i] === 4 && (startCell === -1 || fromPlayer[i] > fromPlayer[startCell])) startCell = i;
    }
    expect(startCell).toBeGreaterThanOrEqual(0);
    expect(fromPlayer[startCell]).toBeGreaterThanOrEqual(10);
    placeMoth(world, 'keeper', startCell, 'up');
    const moth = mothOf(world, 'keeper');
    const distTo = (cell: number): number =>
      bfsDistances(world.maze, cell)[cellIndex(world.maze.cols, Math.round(moth.x), Math.round(moth.y))];
    const lightBefore = distTo(lightCell);
    const playerBefore = distTo(playerCell);
    run(world, 0.3);
    expect(distTo(lightCell)).toBeLessThan(lightBefore);
    // Not chasing the firefly: at most the one cell the way to the light passes by.
    expect(distTo(playerCell)).toBeGreaterThanOrEqual(playerBefore - 1);
  });

  it('Margot leaves a dead-end light after a few seconds, at every level, and it can be taken safely', () => {
    for (const level of Object.keys(LEVELS) as LevelId[]) {
      const world = createWorld(createRandom(5), level);
      parkAtWall(world);
      world.bonuses.fill(false);
      // A dead end whose only light is guarded by Margot, bouncing on it,
      // away from where the firefly waits parked at a wall.
      const parked = cellIndex(world.maze.cols, Math.round(world.player.x), Math.round(world.player.y));
      let dead = -1;
      for (let at = 0; at < world.maze.cols * world.maze.rows && dead === -1; at++) {
        const dirs = openDirs(world.maze, colOf(world.maze, at), rowOf(world.maze, at));
        if (dirs.length !== 1 || at === parked) continue;
        const next = cellIndex(world.maze.cols, colOf(world.maze, at) + DELTA[dirs[0]].x, rowOf(world.maze, at) + DELTA[dirs[0]].y);
        if (next !== parked) dead = at;
      }
      if (dead === -1) {
        // No dead end in this garden: any cell away from the parked firefly,
        // with a way out Margot can bounce through, shows the same guarding.
        for (let at = 0; at < world.maze.cols * world.maze.rows && dead === -1; at++) {
          const dirs = openDirs(world.maze, colOf(world.maze, at), rowOf(world.maze, at));
          if (at === parked || dirs.length === 0) continue;
          const next = cellIndex(world.maze.cols, colOf(world.maze, at) + DELTA[dirs[0]].x, rowOf(world.maze, at) + DELTA[dirs[0]].y);
          if (next !== parked) dead = at;
        }
      }
      expect(dead, level).toBeGreaterThanOrEqual(0);
      const out = openDirs(world.maze, colOf(world.maze, dead), rowOf(world.maze, dead))[0];
      const dCol = colOf(world.maze, dead);
      const dRow = rowOf(world.maze, dead);
      const neighbour = cellIndex(world.maze.cols, dCol + DELTA[out].x, dRow + DELTA[out].y);
      world.lights.fill(false);
      world.lights[dead] = true;
      world.lightsLeft = 1;
      const moth = mothOf(world, 'keeper');
      placeMoth(world, 'keeper', dead, out);
      // The firefly waits outside the garden: Margot may fly off anywhere.
      setPlayer(world, -9, 0, 'left');
      const distToDead = (): number =>
        bfsDistances(world.maze, dead)[cellIndex(world.maze.cols, Math.round(moth.x), Math.round(moth.y))];
      // She is off the light (she only ever bounced within 1 cell of it) after a few seconds.
      let leftAt = -1;
      for (let i = 0; i < (GUARD_TIME + GUARD_LEAVE_TIME + 3) * 60 && leftAt === -1; i++) {
        stepWorld(world, STEP);
        if (distToDead() >= 3) leftAt = world.time;
      }
      expect(leftAt, `${level} keeper leaves`).toBeGreaterThan(0);
      expect(leftAt, `${level} leaves after a few seconds`).toBeLessThan(GUARD_TIME + 3 + 3 / mothSpeed(world, moth));
      // On the larger gardens, wait until she is well away on her way to the far end.
      for (let i = 0; level !== 'facile' && i < GUARD_LEAVE_TIME * 60 && distToDead() < 6; i++) stepWorld(world, STEP);
      // The light can now be taken without losing a life: dash in while she is away.
      const lives = world.lives;
      const totalBefore = world.totalCollected;
      setPlayer(world, colOf(world.maze, neighbour), rowOf(world.maze, neighbour), OPPOSITE[out]);
      let taken = false;
      for (let i = 0; i < 600 && !taken; i++) {
        stepWorld(world, STEP);
        // Taking the last light ends the wave at once: the new maze relights the cell.
        taken = world.totalCollected > totalBefore;
        if (world.phase === 'caught') break;
      }
      expect(taken, `${level} dead-end light taken`).toBe(true);
      expect(world.lives, `${level} no life lost`).toBe(lives);
    }
  });

  it('Mira leaves the last flower of every dead end after a few seconds, and it can then be taken safely', () => {
    let gardens = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const world = createWorld(createRandom(seed), 'difficile');
      const { maze } = world;
      parkAtWall(world);
      const parked = cellIndex(maze.cols, world.player.x, world.player.y);
      const from = bfsDistances(maze, parked);
      const dead = maze.open.findIndex((_, at) => from[at] > 3 && openDirs(maze, colOf(maze, at), rowOf(maze, at)).length === 1);
      if (dead === -1) continue;
      gardens++;
      const out = openDirs(maze, colOf(maze, dead), rowOf(maze, dead))[0];
      const door = dead + DELTA[out].x + DELTA[out].y * maze.cols;
      world.bonuses.fill(false);
      world.bonuses[dead] = true;
      placeMoth(world, 'lurker', dead, out);
      const mira = mothOf(world, 'lurker');
      const steps = bfsDistances(maze, dead);
      const away = () => steps[cellIndex(maze.cols, Math.round(mira.x), Math.round(mira.y))];
      const began = world.time;
      while (away() < 5 && world.time - began < 60) stepWorld(world, STEP);
      expect(world.time - began, `seed ${seed}`).toBeLessThan(GUARD_TIME + 3);
      // The firefly slips in from the door: Mira has to be far enough not to come back first.
      setPlayer(world, colOf(maze, door), rowOf(maze, door), OPPOSITE[out]);
      for (let i = 0; i < 60 && world.bonuses[dead]; i++) stepWorld(world, STEP);
      expect(world.bonuses[dead], `seed ${seed}`).toBe(false);
      expect(world.lives).toBe(3);
    }
    expect(gardens).toBeGreaterThan(30);
  });

  it('Oscar suit la piste derrière la luciole, Rosalie garde son endroit choisi, Mira approche de sa fleur', () => {
    // Oscar: the cell he makes for is where the firefly stood 4 cells of trail
    // ago on Difficile, and he walks toward it while the firefly stays put.
    const trackerWorld = createWorld(createRandom(6), 'difficile');
    parkAtWall(trackerWorld);
    trackerWorld.bonuses.fill(false);
    const tSpot = waitingSpot(trackerWorld);
    const tPlayer = cellIndex(trackerWorld.maze.cols, tSpot.col, tSpot.row);
    const trailCell = cellAtDistance(trackerWorld, tPlayer, 3);
    trackerWorld.trail = [trailCell, tPlayer, tPlayer, tPlayer, tPlayer];
    const fromTrail = bfsDistances(trackerWorld.maze, trailCell);
    const fromTPlayer = bfsDistances(trackerWorld.maze, tPlayer);
    const tStart = fromTrail.findIndex((d, i) => d === 5 && fromTPlayer[i] > 6);
    expect(tStart).toBeGreaterThanOrEqual(0);
    placeMoth(trackerWorld, 'tracker', tStart, 'up');
    const oscar = mothOf(trackerWorld, 'tracker');
    const tDist = (): number =>
      bfsDistances(trackerWorld.maze, trailCell)[cellIndex(trackerWorld.maze.cols, Math.round(oscar.x), Math.round(oscar.y))];
    const tBefore = tDist();
    run(trackerWorld, 0.6);
    expect(tDist()).toBeLessThan(tBefore);
    expect(mothTarget(trackerWorld, oscar)).toBe(trailCell);

    // Rosalie: one far-off spot, kept until she gets there or six seconds pass.
    const roamerWorld = createWorld(createRandom(6), 'moyen');
    parkAtWall(roamerWorld);
    roamerWorld.bonuses.fill(false);
    const rStart = cellAtDistance(roamerWorld, roamerWorld.start, 6);
    const rTarget = cellAtDistance(roamerWorld, rStart, 8);
    placeMoth(roamerWorld, 'roamer', rStart, 'right');
    const rosalie = mothOf(roamerWorld, 'roamer');
    rosalie.wanderTarget = rTarget;
    rosalie.wanderUntil = roamerWorld.time + 60;
    const rBefore = bfsDistances(roamerWorld.maze, rTarget)[rStart];
    run(roamerWorld, 0.6);
    expect(mothTarget(roamerWorld, rosalie)).toBe(rTarget);
    const rAfter = bfsDistances(roamerWorld.maze, rTarget)[cellIndex(roamerWorld.maze.cols, Math.round(rosalie.x), Math.round(rosalie.y))];
    expect(rAfter).toBeLessThan(rBefore);

    // Mira: starts far from her flower and approaches it.
    const lurkerWorld = createWorld(createRandom(6), 'difficile');
    parkAtWall(lurkerWorld);
    lurkerWorld.bonuses.fill(false);
    const lSpot = waitingSpot(lurkerWorld);
    const lPlayer = cellIndex(lurkerWorld.maze.cols, lSpot.col, lSpot.row);
    const flowerCell = cellAtDistance(lurkerWorld, lPlayer, 7);
    lurkerWorld.bonuses[flowerCell] = true;
    const fromFlower = bfsDistances(lurkerWorld.maze, flowerCell);
    const fromLPlayer = bfsDistances(lurkerWorld.maze, lPlayer);
    const lStart = fromFlower.findIndex((d, i) => d === 8 && fromLPlayer[i] > 4);
    expect(lStart).toBeGreaterThanOrEqual(0);
    placeMoth(lurkerWorld, 'lurker', lStart, 'right');
    const mira = mothOf(lurkerWorld, 'lurker');
    run(lurkerWorld, 0.6);
    const lAfter = bfsDistances(lurkerWorld.maze, flowerCell)[cellIndex(lurkerWorld.maze.cols, Math.round(mira.x), Math.round(mira.y))];
    expect(lAfter).toBeLessThan(fromFlower[lStart]);
    expect(mothTarget(lurkerWorld, mira)).toBe(flowerCell);
  });
});

describe('evening flower bonus', () => {
  it('puts awake moths to sleep where they stand: no fleeing, no catching, no half-turn', () => {
    const world = createWorld(createRandom(7), 'moyen');
    parkAtWall(world);
    const flower = world.bonuses.findIndex(Boolean);
    const col = colOf(world.maze, flower);
    const row = rowOf(world.maze, flower);
    const heading = openDirs(world.maze, col, row)[0];
    setPlayer(world, col, row, heading);
    const moth = mothOf(world, 'keeper');
    placeMoth(world, 'keeper', cellAtDistance(world, flower, 8), 'up');
    const scoreBefore = world.score;
    stepWorld(world, STEP);
    expect(world.bonusTimeLeft).toBeGreaterThan(0);
    expect(world.announce).toBe('bonusStart');
    expect(mothMode(world, moth)).toBe('sleep');
    // Our scale around the flower: its light (1) plus the flower itself (2).
    expect(world.score - scoreBefore).toBe(3);
    const frozen = { x: moth.x, y: moth.y, heading: moth.heading };
    run(world, 0.8);
    expect(moth.x).toBe(frozen.x);
    expect(moth.y).toBe(frozen.y);
    expect(moth.heading).toBe(frozen.heading);
    // Walking straight through a sleeping moth costs nothing: no capture, no catch.
    world.bonuses.fill(false);
    const through = openDirs(world.maze, Math.round(moth.x), Math.round(moth.y))[0];
    setPlayer(world, moth.x, moth.y, through);
    stepWorld(world, STEP);
    expect(world.phase).toBe('playing');
    expect(world.lives).toBe(3);
    expect(moth.state).toBe('active');
    expect(world.caughtBy).toBeNull();
    run(world, LEVELS.moyen.flowerTime);
    expect(world.bonusTimeLeft).toBe(0);
    expect(mothMode(world, moth)).toBe('awake');
  });
});

describe('the warning before moths wake up', () => {
  it('stirs in the last moments of a sleep only, in the nest and by a flower', () => {
    const world = createWorld(createRandom(7), 'moyen');
    parkAtWall(world);
    const moth = mothOf(world, 'roamer');
    for (const [left, stirs] of [[STIR_TIME + 0.2, false], [STIR_TIME - 0.2, true]] as const) {
      moth.state = 'nest';
      moth.releaseAt = world.playTime + left;
      expect(stirring(world, moth), `nest, ${left} s left`).toBe(stirs);
      moth.state = 'active';
      world.bonusTimeLeft = left;
      expect(stirring(world, moth), `flower, ${left} s left`).toBe(stirs);
    }
    world.bonusTimeLeft = 0;
    expect(stirring(world, moth)).toBe(false);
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

  it('deals the new maze at once, rests still on it, and gives a life back', () => {
    const world = createWorld(createRandom(8), 'moyen');
    parkAtWall(world);
    const spot = waitingSpot(world);
    setPlayer(world, spot.col, spot.row, spot.heading, spot.desired);
    world.lives = 1;
    const oldMaze = world.maze;
    lastLight(world);
    const scoreBefore = world.score;
    stepWorld(world, STEP);
    expect(world.phase).toBe('rest');
    expect(world.pending).toBe('nextWave');
    expect(world.announce).toBe('waveClear');
    // One last light (1) and the wave (5): the whole of our scale.
    expect(world.score).toBe(scoreBefore + 1 + 5);
    // The rest already shows the new garden, the firefly still at its start,
    // and the life spent in the old wave is given back.
    expect(world.wave).toBe(2);
    expect(world.maze).not.toBe(oldMaze);
    expect(world.lives).toBe(2);
    expect(world.player.x).toBe(colOf(world.maze, world.start));
    expect(world.player.y).toBe(rowOf(world.maze, world.start));
    expect(world.lightsLeft).toBe(LEVELS.moyen.cols * LEVELS.moyen.rows - 1);
    run(world, 0.5);
    expect(world.phase).toBe('rest');
    expect(world.player.x).toBe(colOf(world.maze, world.start));
    expect(world.player.y).toBe(rowOf(world.maze, world.start));
    for (let i = 0; i < 200 && world.phase === 'rest'; i++) stepWorld(world, STEP);
    expect(world.phase).toBe('playing');
    expect(world.wave).toBe(2);
    // A life given back never grows past the starting three.
    world.lives = 3;
    lastLight(world);
    stepWorld(world, STEP);
    expect(world.phase).toBe('rest');
    expect(world.wave).toBe(3);
    expect(world.lives).toBe(3);
  });

  it('counts gathered lights across waves for the final words', () => {
    const world = createWorld(createRandom(8), 'facile');
    parkAtWall(world);
    const spot = waitingSpot(world);
    setPlayer(world, spot.col, spot.row, spot.heading, spot.desired);
    lastLight(world);
    stepWorld(world, STEP);
    expect(world.totalCollected).toBe(1);
    expect(world.collected).toBe(0);
    run(world, LEVELS.facile.restTime + 0.1);
    expect(world.phase).toBe('playing');
    setPlayer(
      world,
      colOf(world.maze, world.start),
      rowOf(world.maze, world.start),
      openDirs(world.maze, colOf(world.maze, world.start), rowOf(world.maze, world.start))[0],
    );
    lastLight(world);
    stepWorld(world, STEP);
    expect(world.totalCollected).toBe(2);
  });

  it('wins after the last wave of the level, two on Facile and three elsewhere, and loses gently after three tries', () => {
    for (const [level, waves] of [['facile', 2], ['moyen', 3], ['difficile', 3]] as const) {
      const won = createWorld(createRandom(8), level);
      for (let wave = 1; wave <= waves; wave++) {
        expect(won.result, `${level} wave ${wave}`).toBeNull();
        parkAtWall(won);
        const spot = waitingSpot(won);
        setPlayer(won, spot.col, spot.row, spot.heading, spot.desired);
        lastLight(won);
        stepWorld(won, STEP);
      }
      expect(won.phase).toBe('over');
      expect(won.result).toBe('won');
    }

    const lost = createWorld(createRandom(8), 'facile');
    lost.lives = 1;
    parkAtWall(lost);
    placeMoth(lost, 'keeper', cellIndex(lost.maze.cols, Math.round(lost.player.x), Math.round(lost.player.y)), 'up');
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
    placeMoth(world, 'keeper', cellIndex(world.maze.cols, Math.round(world.player.x), Math.round(world.player.y)), 'up');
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

/** A round played by the robot, which decides every `low` to `high` seconds and acts `lag` seconds after it has looked. */
function childRound(seed: number, low: number, high: number, lag = 0): { result: World['result']; seconds: number; lives: number } {
  const world = createWorld(createRandom(seed), 'facile');
  const hand = createRandom(seed * 77 + 5);
  const robot = createRobot();
  const asked: { at: number; dir: Dir }[] = [];
  let seconds = 0;
  let next = 0;
  for (; world.phase !== 'over' && seconds < 200; seconds += STEP) {
    if (seconds >= next && (world.phase === 'playing' || world.phase === 'ready')) {
      const pause = low + (high - low) * hand();
      next = seconds + pause;
      asked.push({ at: seconds + lag, dir: robot(lookAt(world), pause) });
    }
    while (asked.length > 0 && asked[0].at <= seconds) queueDirection(world, asked.shift()!.dir);
    stepWorld(world, STEP);
  }
  return { result: world.result, seconds, lives: world.lives };
}

describe('Facile, for a child who decides two or three times a second', () => {
  it.each([[0.3, 0.3, 0], [0.4, 0.4, 0], [0.5, 0.5, 0], [0.3, 0.5, 0], [0.3, 0.5, 0.2]])(
    'is won nearly every time when deciding every %f to %f s, %f s late',
    (low, high, lag) => {
      const rounds = Array.from({ length: 20 }, (_, i) => childRound(i + 1, low, high, lag));
      expect(rounds.filter(({ result }) => result === 'won').length).toBeGreaterThanOrEqual(18);
    },
    60_000,
  );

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

describe('every level, for a person: 0.3 to 0.4 s between decisions, a finger 0.2 s late, a few mistakes', () => {
  // Wider than the aims, which are measured on 200 rounds: 95 %, 50 to 65 %, 15 to 25 %.
  it.each([['facile', 0.92, 1, 120], ['moyen', 0.4, 0.75, 180], ['difficile', 0.05, 0.38, 300]] as const)(
    '%s is won between %f and %f of the time, usually within %i s',
    (level, least, most, longest) => {
      const rounds = Array.from({ length: 40 }, (_, i) => playRound(i + 1, level));
      const won = rounds.filter(({ result }) => result === 'won').length / rounds.length;
      expect(won).toBeGreaterThanOrEqual(least);
      expect(won).toBeLessThanOrEqual(most);
      expect(rounds.filter(({ seconds }) => seconds <= longest).length / rounds.length).toBeGreaterThanOrEqual(0.85);
    },
    120_000,
  );

  // The proof that Facile can be won, whatever the machine: the browser round of play.e2e.ts does not give it.
  it('facile is won by a slow person too', () => {
    const rounds = Array.from({ length: 40 }, (_, i) => playRound(i + 1, 'facile', 420, SLOW_PERSON));
    expect(rounds.filter(({ result }) => result === 'won').length / rounds.length).toBeGreaterThanOrEqual(0.92);
  }, 60_000);
});

describe('full rounds through the game interface', () => {
  /**
   * Steers a real game with the careful firefly computed on a shadow world
   * with the same seed: every turn goes through the interface (a key press or
   * a pad tap), so a win here proves the whole round, both waves included.
   */
  function playBotRound(game: ReturnType<typeof createGame>, apply: (dir: Dir) => void) {
    const shadow = createWorld(createRandom(1), 'facile');
    queueDirection(shadow, shadow.player.heading);
    apply(shadow.player.heading);
    let applied = shadow.player.heading;
    const robot = createRobot();
    const waves = new Set<number>([1]);
    let bonusSeen = false;
    let bonusHeld = 0;
    let countingBonus = false;
    for (let i = 0; i < 60 * 600 && !game.outcome.value; i++) {
      if (shadow.phase === 'playing' && i % 6 === 0) {
        const dir = robot(lookAt(shadow), 0.1);
        if (dir !== applied) {
          apply(dir);
          queueDirection(shadow, dir);
          applied = dir;
        }
      }
      stepWorld(shadow, STEP);
      game.update(STEP);
      waves.add(shadow.wave);
      if (shadow.announce === 'bonusStart') {
        expect(game.status.value).toBe(fr.bonusStart);
        bonusSeen = true;
        bonusHeld = 0;
        countingBonus = true;
      } else if (countingBonus) {
        if (shadow.phase !== 'playing') {
          countingBonus = false;
          bonusHeld = 18;
        } else {
          // The flower message stays up to be read, past the next lights gathered.
          expect(game.status.value).toBe(fr.bonusStart);
          bonusHeld++;
          if (bonusHeld >= 18) countingBonus = false;
        }
      }
    }
    return { waves, bonusSeen, bonusHeld };
  }

  it('a keyboard round steered by the careful firefly is won, through wave 2', () => {
    const game = createGame(1);
    const { waves, bonusSeen, bonusHeld } = playBotRound(game, (dir) => press(game, dir));
    expect(game.outcome.value?.result).toBe('won');
    expect([...waves]).toEqual([1, 2]);
    expect(bonusSeen).toBe(true);
    expect(bonusHeld).toBeGreaterThanOrEqual(18);
    expect(game.status.value.length).toBeLessThanOrEqual(MAX_STATUS);
    game.dispose();
  }, 120_000);

  it('a touch round on the pad, steered the same way, is won too', () => {
    const game = createGame(1);
    const { waves } = playBotRound(game, (dir) => {
      const button = padButton(dir);
      tap(game, button.x + button.width / 2, button.y + button.height / 2);
    });
    expect(game.outcome.value?.result).toBe('won');
    expect([...waves]).toEqual([1, 2]);
    game.dispose();
  }, 120_000);

  it('a wandering keyboard round comes to an end', () => {
    const game = createGame(1);
    const dirs: Dir[] = ['right', 'up', 'left', 'down'];
    for (let i = 0; i < 900 && !game.outcome.value; i++) {
      press(game, dirs[i % dirs.length]);
      advance(game, 0.5);
    }
    expect(game.outcome.value).not.toBeNull();
    expect(game.status.value.length).toBeLessThanOrEqual(MAX_STATUS);
    game.dispose();
  }, 120_000);

  it('a held pad press turns at once, and a slide from a pad turns the slide way', () => {
    const game = createGame(1);
    const button = padButton('left');
    const cx = button.x + button.width / 2;
    const cy = button.y + button.height / 2;
    game.input({ type: 'pointer', phase: 'down', x: cx, y: cy });
    advance(game, 0.5);
    // Held like an arrow key: the turn is taken on the press, not on release.
    expect(game.status.value).not.toBe(fr.ready);
    // Sliding right away from the left pad: the slide wins, not the pad.
    game.input({ type: 'pointer', phase: 'move', x: cx + 80, y: cy });
    game.input({ type: 'pointer', phase: 'up', x: cx + 80, y: cy });
    advance(game, 0.5);
    expect(game.status.value).not.toBe(fr.ready);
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

  it('a turn asked during the capture is kept whole, even shut at the start cell', () => {
    const world = createWorld(createRandom(12), 'facile');
    queueDirection(world, world.player.heading);
    run(world, 0.2);
    world.phase = 'caught';
    world.phaseTime = 0;
    world.lives = 2;
    const startCol = colOf(world.maze, world.start);
    const startRow = rowOf(world.maze, world.start);
    const shut = DIRS.find((dir) => !isOpen(world.maze, startCol, startRow, dir));
    if (!shut) throw new Error('start cell open every way');
    queueDirection(world, shut);
    run(world, CAUGHT_TIME + LEVELS.facile.restTime + 0.3);
    expect(world.phase).toBe('playing');
    // The wish survived the capture, the respawn and the rest untouched...
    expect(world.player.desired).toBe(shut);
    // ...and the firefly still walked off along its open heading meanwhile.
    expect(world.player.x !== startCol || world.player.y !== startRow).toBe(true);
  });
});

describe('texts', () => {
  it('fr and en carry the same keys and every status fits on one line', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(fr).sort());
    expect(Object.keys(en.mothNames).sort()).toEqual(Object.keys(fr.mothNames).sort());
    for (const texts of [fr, en]) {
      const statuses = [
        ...texts.ready,
        texts.soon,
        texts.lightsLeft(0),
        texts.lightsLeft(1),
        texts.lightsLeft(220),
        texts.bonusStart,
        texts.bonusEnd,
        texts.respawn,
        texts.waveClear,
        texts.waveLabel(1, 3),
        texts.waveLabel(3, 3),
        texts.wonStatus,
        texts.lostStatus,
        ...Object.values(texts.mothNames).map((name) => texts.caught(name)),
      ];
      for (const status of statuses) {
        expect(status.length, status).toBeLessThanOrEqual(MAX_STATUS);
        expect(status.trim()).not.toBe('');
      }
    }
    // One is singular, in the count and in the final words, in both languages.
    expect(fr.lightsLeft(1)).toBe('1 luciole à trouver.');
    expect(en.lightsLeft(1)).toBe('1 firefly to find.');
    expect(fr.lightsLeft(2)).toContain('lucioles');
    expect(en.lightsLeft(2)).toContain('fireflies');
    expect(fr.lostOutcome(1, 1)).toContain('1 luciole pour 1 point,');
    expect(fr.lostOutcome(2, 7)).toContain('pour 7 points,');
    expect(fr.lostOutcome(1, 7)).toContain('1 luciole pour');
    expect(en.lostOutcome(1, 7)).toContain('1 firefly for');
    expect(fr.lostOutcome(2, 7)).toContain('2 lucioles');
    expect(en.lostOutcome(2, 7)).toContain('2 fireflies');
  });

  it('says what was achieved and never calls the player back', () => {
    for (const texts of [fr, en]) {
      const all = Object.values(texts).flatMap((text) => (typeof text === 'string' ? [text] : []));
      for (const text of [...all, texts.lostOutcome(12, 14)]) expect(text).not.toMatch(/demain|attend|reviens|tomorrow|wait|come back/i);
      expect(texts.lostOutcome(12, 14)).toMatch(/12.*14/);
    }
  });
});

it('is lively for the time limits', () => {
  expect(energyOf(module.meta)).toBe('lively');
});
