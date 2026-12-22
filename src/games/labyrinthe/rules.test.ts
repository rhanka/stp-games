import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { advance, createTestContext, press, STEP, tap } from '../../core/testing';
import module from './index';
import { padButton } from './layout';
import {
  allReachable, bfsDistances, BONUS_TIME, CAUGHT_TIME, cellIndex, colOf, createWorld, DELTA, DIRS, generateMaze, GUARD_LEAVE_TIME, GUARD_TIME, isOpen, LEVELS,
  mothMode, mothSpeed, mothTarget, openDirs, OPPOSITE, playerSpeed, queueDirection, REST_TIME, rowOf, segmentDistance, stepWorld, WIN_WAVES,
  type Dir, type LevelConfig, type LevelId, type MothKind, type World,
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
    const world = createWorld(createRandom(5), 'facile');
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
    const startCell = fromLight.findIndex((d, i) => d === 5 && fromPlayer[i] > 8);
    expect(startCell).toBeGreaterThanOrEqual(0);
    placeMoth(world, 'keeper', startCell, 'up');
    const moth = mothOf(world, 'keeper');
    const distTo = (cell: number): number =>
      bfsDistances(world.maze, cell)[cellIndex(world.maze.cols, Math.round(moth.x), Math.round(moth.y))];
    const lightBefore = distTo(lightCell);
    const playerBefore = distTo(playerCell);
    run(world, 0.8);
    expect(distTo(lightCell)).toBeLessThan(lightBefore);
    expect(distTo(playerCell)).toBeGreaterThanOrEqual(playerBefore);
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
      const distToDead = (): number =>
        bfsDistances(world.maze, dead)[cellIndex(world.maze.cols, Math.round(moth.x), Math.round(moth.y))];
      // She is off the light (she only ever bounced within 1 cell of it) after a few seconds.
      let leftAt = -1;
      for (let i = 0; i < (GUARD_TIME + GUARD_LEAVE_TIME) * 60 && leftAt === -1; i++) {
        stepWorld(world, STEP);
        if (distToDead() >= 3) leftAt = world.time;
      }
      expect(leftAt, `${level} keeper leaves`).toBeGreaterThan(0);
      expect(leftAt, `${level} leaves after a few seconds`).toBeLessThan(GUARD_TIME + 3);
      // Wait until she is well away on her way to the far end.
      for (let i = 0; i < GUARD_LEAVE_TIME * 60 && distToDead() < 6; i++) stepWorld(world, STEP);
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
    const roamerWorld = createWorld(createRandom(6), 'facile');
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
    const world = createWorld(createRandom(7), 'facile');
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
    run(world, BONUS_TIME);
    expect(world.bonusTimeLeft).toBe(0);
    expect(mothMode(world, moth)).toBe('awake');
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
    const world = createWorld(createRandom(8), 'facile');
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
    expect(world.lightsLeft).toBe(LEVELS.facile.cols * LEVELS.facile.rows - 1);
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
    run(world, REST_TIME + 0.1);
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

/**
 * The careful firefly: earliest moth arrivals at every cell, then only paths
 * the firefly reaches and leaves again well before any moth. Reused by the
 * first-wave test and by the full rounds steered through the game interface.
 */
const botCache = new WeakMap<World, { key: string; dir: Dir }>();

function botDirection(world: World): Dir {
  const col = Math.round(world.player.x);
  const row = Math.round(world.player.y);
  const here = cellIndex(world.maze.cols, col, row);
  const key = `${world.wave}|${here}|${world.lives}|${Math.ceil(world.bonusTimeLeft)}|${world.collected}|${world.lightsLeft}`;
  const cached = botCache.get(world);
  if (cached?.key === key) return cached.dir;
  {
            const cells = world.maze.cols * world.maze.rows;
            const stepTime = 1 / playerSpeed(world);
            const offset = (cell: number, dir: Dir): number =>
              cellIndex(world.maze.cols, colOf(world.maze, cell) + (dir === 'right' ? 1 : dir === 'left' ? -1 : 0), rowOf(world.maze, cell) + (dir === 'down' ? 1 : dir === 'up' ? -1 : 0));
            // Earliest arrival of any moth at each cell, in seconds.
            const mothTime = new Float64Array(cells).fill(99);
            for (const moth of world.moths) {
              // Nesting and flower-asleep moths still wake up: count the wait.
              const delay = moth.state === 'nest'
                ? Math.max(0, moth.releaseAt - world.playTime)
                : world.bonusTimeLeft > 0 ? world.bonusTimeLeft : 0;
              const field = bfsDistances(world.maze, cellIndex(world.maze.cols, Math.round(moth.x), Math.round(moth.y)));
              const speed = mothSpeed(world, moth);
              for (let cell = 0; cell < cells; cell++) {
                if (field[cell] >= 0) mothTime[cell] = Math.min(mothTime[cell], delay + field[cell] / speed);
              }
            }
            const lightCells = world.lights.flatMap((lit, i) => (lit ? [i] : []));
            const flowerCells = world.bonuses.flatMap((b, i) => (b ? [i] : []));
            const targets = world.lightsLeft <= 3 && flowerCells.length > 0 ? flowerCells : lightCells;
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
                if (mothTime[next] <= arrival * factor + margin) continue;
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
            if (world.lightsLeft <= 10 && targets !== flowerCells) {
              // An evening flower reachable safely comes first: it turns the endgame around.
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
            botCache.set(world, { key, dir });
            return dir;
  }
}

describe('a careful firefly can clear the first wave', () => {
  it('collects every light on Facile without losing the round, for several seeds', () => {
    for (const seed of [1, 2, 3, 5, 8, 13]) {
      const world = createWorld(createRandom(seed), 'facile');
      queueDirection(world, world.player.heading);
      let seconds = 0;
      const waveDone = (): boolean =>
        world.phase === 'over' || (world.phase === 'rest' && world.pending === 'nextWave');
      while (!waveDone() && seconds < 240) {
        if (world.phase === 'playing') queueDirection(world, botDirection(world));
        stepWorld(world, STEP);
        seconds += STEP;
      }
      expect(world.lives, `seed ${seed}`).toBeGreaterThan(0);
      expect(world.phase, `seed ${seed} in ${seconds}s`).toBe('rest');
      // The new maze is already dealt: its lights are full, the old wave's are all gathered.
      expect(world.totalCollected, `seed ${seed}`).toBe(LEVELS.facile.cols * LEVELS.facile.rows - 1);
    }
  }, 120_000);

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
  /**
   * Steers a real game with the careful firefly computed on a shadow world
   * with the same seed: every turn goes through the interface (a key press or
   * a pad tap), so a win here proves the whole round, waves included.
   */
  function playBotRound(game: ReturnType<typeof createGame>, apply: (dir: Dir) => void) {
    const shadow = createWorld(createRandom(1), 'facile');
    queueDirection(shadow, shadow.player.heading);
    apply(shadow.player.heading);
    let applied = shadow.player.heading;
    const waves = new Set<number>([1]);
    let bonusSeen = false;
    let bonusHeld = 0;
    let countingBonus = false;
    for (let i = 0; i < 60 * 600 && !game.outcome.value; i++) {
      if (shadow.phase === 'playing') {
        const dir = botDirection(shadow);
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
    expect(waves.has(2)).toBe(true);
    expect(waves.has(3)).toBe(true);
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
    expect(waves.has(2)).toBe(true);
    expect(waves.has(3)).toBe(true);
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

  it('a pad press turns nothing before release, and a slide from a pad turns the slide way', () => {
    const game = createGame(1);
    const button = padButton('left');
    const cx = button.x + button.width / 2;
    const cy = button.y + button.height / 2;
    game.input({ type: 'pointer', phase: 'down', x: cx, y: cy });
    advance(game, 0.5);
    // Still waiting at the start: the press alone has not turned anything.
    expect(game.status.value).toBe(fr.ready);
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
    run(world, CAUGHT_TIME + REST_TIME + 0.3);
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
        texts.ready,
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
    expect(fr.lostOutcome(1, 7)).toContain('1 luciole pour');
    expect(en.lostOutcome(1, 7)).toContain('1 firefly for');
    expect(fr.lostOutcome(2, 7)).toContain('2 lucioles');
    expect(en.lostOutcome(2, 7)).toContain('2 fireflies');
  });
});


