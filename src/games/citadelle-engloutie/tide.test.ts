import { expect, it } from 'vitest';
import { copyState, TILE, tileAt } from '../../platform';
import { breath, CYCLE, touches } from './breath';
import { ROOMS } from './deeper';
import { explore, unsafe } from './robot';
import { diverOf, enterRoom, isDrowned, jetWater, seaOf, stepDive, type Dive } from './dive';

const room = ROOMS.find(({ id }) => id === 'souffle')!;
const jets = room.jets!;
const paces = ['calme', 'normal', 'vif'] as const;

// No slopes, movers or currents here. With no input x never changes. Between
// cuts the same columns hold her feet and stop her head (body.ts, EPS),
// and the same streams cross her. Include the cuts themselves for strict >.
function returns({ state, level, weight }: Dive) {
  const half = state.hero.w / 2;
  const foot = half - 1e-6;
  const cuts = [
    ...Array.from({ length: level.width + 1 }, (_, i) => [i, i - foot, i + foot]).flat(),
    ...jets.flatMap(({ mouth, fan }) => [Math.min(mouth, fan) - half, Math.max(mouth, fan) + half]),
  ].sort((a, b) => a - b);
  const stone = (x: number, y: number) => !!(tileAt(level, x, y) & TILE.solid);
  const homes = new Map<string, [number, number]>();
  for (const x of cuts.flatMap((cut, i) => [cut, (cut + (cuts[i + 1] ?? cut)) / 2])) {
    if (x < 1 + half || x > level.width - 1 - half) continue;
    const columns = [Math.floor(x - foot), Math.floor(x + foot)];
    for (let y = 1; y < level.height - 1; y++) {
      if (!stone(Math.floor(x), y - 1) || columns.some((c) => stone(c, y) || stone(c, y + 1))) continue;
      if (jets.some((jet) => touches(jet, x, y, state.hero.w, weight.tall))) continue;
      const walls = columns.map((c) => room.rows.map((row) => Number(row[c] === '#')).join(''));
      const streams = jets.map((jet) => touches(jet, x, jet.y, state.hero.w, weight.tall));
      homes.set([y, ...walls, ...streams].join(), [x, y]);
    }
  }
  return [...homes.values()];
}

it.each(paces)('can wait at every return through the entire %s tide', (pace) => {
  const dive = enterRoom(room, pace);
  const homes = returns(dive);
  expect(homes).toHaveLength(27);
  for (const [x, y] of [...homes, [1.5, 12], [8.5, 1]]) {
    const state = copyState(dive.state);
    Object.assign(state.hero, { x, y, safeX: x, safeY: y, peak: y });
    while (!state.won && !isDrowned(dive, state)) {
      stepDive(dive, state, { x: 0 });
      if (state.hero.x !== x || state.events.some(({ type }) => type === 'down')) throw Error(`Return at ${x},${y} failed on step ${state.steps}`);
    }
  }
}, 20_000);

it.each(paces)('can swim against either pit wall through the %s flood', (pace) => {
  for (const x of [-1, 1]) {
    const dive = enterRoom(room, pace);
    const { state } = dive;
    Object.assign(state.hero, { x: 8.5, y: 1, peak: 1, safeX: 8.5, safeY: 1 });
    const low = dive.tide!.ebb * 60 - dive.early;
    while (state.steps < low || seaOf(dive, state.steps) < 4.31) stepDive(dive, state, { x: 0 });
    while (seaOf(dive, state.steps) < 5.5) {
      stepDive(dive, state, { x });
      if (state.events.some(({ type }) => type === 'down')) throw Error(`Pit at ${state.steps}`);
    }
  }
});

it.each(paces)('can leave every full warning during the %s tide', (pace) => {
  const dive = enterRoom(room, pace);
  const { run } = dive.weight;
  const checked = new Set<number>();
  for (let steps = 0; !isDrowned(dive, { ...dive.state, steps }); steps += CYCLE) {
    // The farthest points from cover on either side, including both lips.
    for (const [n, y, xs] of [[1, 12, [8.2, 9.99, 10, 11.8]], [2, 8, [5.7, 8, 10.3]], [3, 4, [5.7, 5.99, 10, 10.3]]] as const) {
      if (breath(steps, jetWater(dive, steps), jets[n]) !== 'bubbles') continue;
      checked.add(n);
      for (const x of xs) for (const vx of [-run, 0, run, null]) for (const duck of n === 1 ? [false, true] : [true]) {
        if (!steps && vx === null) continue; // No jump in progress before entry.
        const state = copyState(dive.state);
        state.steps = steps - Number(vx === null);
        Object.assign(state.hero, { x, y, peak: y, vx: vx ?? 0, seen: state.steps });
        if (vx === null) stepDive(dive, state, { x: 0, jump: true });
        const side = x < 10 ? -1 : 1;
        for (let i = 1; i < 144; i++) {
          stepDive(dive, state, { x: !duck && i <= (vx === null ? 86 : 53) ? side : 0, down: duck });
          if (state.events.some(({ type }) => type === 'down')) throw Error(`Jet ${n} at ${state.steps} from ${x}, speed ${vx}`);
        }
      }
    }
  }
  expect([...checked].sort()).toEqual([1, 2, 3]);
}, 20_000);

it.each(paces)('blows on standing divers but lets them run clear at %s', pace => {
  const dive = enterRoom(room, pace);
  for (const [n, x, y, direction] of [[1, 10, 12, 1], [2, 8, 8, -1], [3, 5.99, 4, -1], [3, 10, 4, 1]]) {
    for (const run of [false, true]) {
      const state = copyState(dive.state);
      state.steps = 1260;
      Object.assign(state.hero, { x, y, peak: y, seen: state.steps });
      const hits: number[] = [];
      for (let i = 1; i < 144; i++) {
        stepDive(dive, state, { x: run && i <= 53 ? direction : 0 });
        if (state.events.some(e => e.type === 'down' && e.name === 'jet')) hits.push(i);
      }
      expect(hits, 'jet ' + n).toEqual(run ? [] : [96]);
    }
  }
});

it('keeps the high jet above a jump while it blows', () => {
  const dive = enterRoom(room, 'normal');
  const { state } = dive;
  let peak = 12;
  for (let i = 1; i < 144; i++) {
    stepDive(dive, state, { x: 0, jump: i === 78 });
    if (i >= 96) {
      expect(breath(i, jetWater(dive, i), jets[0])).toBe('blow');
      peak = Math.max(peak, state.hero.y);
    }
    expect(state.events.some(e => e.type === 'down')).toBe(false);
  }
  expect(peak).toBeGreaterThan(12.8);
});

it('can finish a leap, pull up or climb out of water before the last jet blows', () => {
  for (const [move, start, x, y, warning] of [
    ['leap', 1205, 1.5, 4, 1260],
    ['pull', 740, 9.7, 2.5, 756],
    ['out', 735, 9.7, 2, 756],
  ] as const) {
    const dive = enterRoom(room, 'normal');
    const { state } = dive;
    state.steps = start;
    Object.assign(state.hero, { x, y, peak: y, seen: start });
    let seen = false;
    for (let i = start + 1; i <= warning + 96; i++) {
      stepDive(dive, state, { x: state.hero.x < 11 ? 1 : 0, jump: move === 'leap' && i === start + 49 });
      const hero = diverOf(state);
      seen ||= move === 'leap' ? hero.act === 'air' && hero.jump === 'leap' : hero.act === move;
      expect(state.events.some(e => e.type === 'down')).toBe(false);
    }
    expect(seen, move).toBe(true);
    expect(breath(state.steps, jetWater(dive, state.steps), jets[3])).toBe('blow');
    expect(state.hero.x).toBeGreaterThan(10.3);
  }
});

it('distinguishes timing, speed and homes and checks even a late winning return from step zero', () => {
  const dive = enterRoom(room, 'normal');
  const starts = [[1260, 0, 1.5], [1355, 0, 1.5], [1260, 5.2, 1.5], [1260, 0, 1.51], [600, 0, 1.5], [852, 0, 1.5]].map(([steps, vx, safeX]) => {
    const state = copyState(dive.state);
    state.steps = steps;
    Object.assign(state.hero, { x: 10, y: 12, seen: steps, vx, safeX });
    return state;
  });
  const late = copyState(dive.state);
  late.steps = 8200;
  late.won = true;
  Object.assign(late.hero, { safeX: 10, safeY: 12 });
  const found = explore(dive, { starts: [...starts, late], clock: true, choices: () => [] });
  expect(found.states).toBe(7);
  expect(unsafe(dive, found.nodes, 8192)).toEqual(['10,12']);
  // The second crossing is submerged at first. A dry replay would hit at 96.
  Object.assign(late.hero, { safeX: 8, safeY: 8 });
  const lower = explore(dive, { starts: [late], clock: true, choices: () => [] });
  expect(unsafe(dive, lower.nodes, 599)).toEqual([]);
  expect(unsafe(dive, lower.nodes, 600)).toEqual(['8,8']);
});
