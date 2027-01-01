/**
 * The story of a table: steps made of goals, small points, balls. The same rules for the ten tables. Pure, on top of `physics.ts`. Port of
 * `docs/design/pinball/rules.mjs`, which stays the reference.
 */
import { waits } from './hands';
import { BALL, type Ball, createSim, LANE, type LevelName, type Part, type PartKind, type Sim, type SimEvent, type SimEventType, type World } from './physics';
import type { GoalDef, GroupDef, Point } from './tables/types';

/** Points for each kind of part and bonus, multiplied by the level factor. */
export const POINTS = {
  sling: 10, other: 10, right: 100, bumper: 100, turn: 100, target: 250, drop: 500, door: 500, spot: 500, spinner: 500,
  lane: 1000, hole: 1000, rail: 2500, goal: 1000, step: 5000, story: 20000, spare: 5000, treasure: 5000,
} as const;
/** Legacy points kept for the recorded rounds and reference comparison in `plain` mode. */
const PLAIN_POINTS: Readonly<Record<string, number>> = {
  bumper: 1, spot: 1, lane: 1, spinner: 1, target: 2, drop: 2, door: 2, hole: 3, rail: 5, goal: 10, step: 50, story: 200, spare: 50,
};
/** Fixed updates with a ball in play before multiball can start. */
export const MULTIBALL_UPDATES = 90 * 60;

/** Film-time seconds for the chain window, the story bonus, the gap between launches and the treasure. */
export const FILM = { chain: 4, final: 30, apart: 0.7, stay: 10 } as const;
/** The event of the physics that makes a part count. */
const COUNTS: Readonly<Partial<Record<PartKind, SimEventType>>> = {
  sling: 'hit', bumper: 'hit', target: 'hit', drop: 'hit', door: 'hit', spot: 'pass', lane: 'pass', spinner: 'pass', hole: 'catch', rail: 'arrive',
};
const LEVEL: Readonly<Record<LevelName, 0 | 1 | 2>> = { calm: 0, classic: 1, quick: 2 };
/** Per level: score factor, balls together in the story, balls at most in the final, seconds of return in multi-ball and in the final. */
const BY_LEVEL: Readonly<Record<LevelName, readonly [1 | 2 | 3, number, number, number, number]>> = {
  calm: [1, 2, 2, 16, 30], classic: [2, 2, 3, 12, 12], quick: [3, 3, 3, 10, 10],
};

/** Whether a part is an open way on the main floor that opens or extends a chain. */
export function isWay(part: Part): boolean {
  return !part.def.floor && (part.kind === 'hole' || part.kind === 'spinner'
    || (part.kind === 'lane' && part.id !== 'inL' && part.id !== 'inR')
    || (part.kind === 'rail' && !!part.def.mouth));
}
/** Shared chain name: swapped mouths share one. */
export function chainId({ id, def }: Part): string {
  return def.swap && def.mouth ? (id < def.swap ? id : def.swap) : id;
}

/** Where a shot at a part should go: `aim` when the straight way to its middle is not free. */
export function middle(world: World, id: string): { x: number; z: number } {
  const d = world.byId[id].def;
  const at = d.aim ?? d.at;
  if (at) return { x: at[0], z: at[1] };
  const [a, b] = (d.p ?? d.mouth)!;
  return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2 };
}

/** A goal of the step, with what is left to do. `by`: the part that leads there. */
export interface Goal extends Pick<GoalDef, 'id' | 'by' | 'meter'> { count: number }

/** For sounds and drawing. */
export type RoundEvent =
  | { readonly type: 'goal'; readonly id: string; readonly left: number }
  | { readonly type: 'step'; readonly step: number }
  | { readonly type: 'gain'; readonly id: string; readonly points: number; readonly chain: number }
  | { readonly type: 'loose'; readonly balls: number }
  | { readonly type: 'treasure'; readonly id: string }
  | { readonly type: 'story-bonus'; readonly points: number }
  | { readonly type: 'served' | 'saved' | 'lost' | 'told' | 'over' | 'alone' | 'restart' };

export interface Round {
  readonly sim: Sim;
  /** Step of the story, from 0. The last one stays visible during the celebration. */
  step: number;
  score: number;
  /** Balls left, with the one that plays. */
  balls: number;
  /** Goals of the step. */
  left: Goal[];
  /** How many times the goals of the step had to be reached when it began: the "3" of "1 sur 3". */
  total: number;
  /** Seconds during which a lost ball still comes back. */
  save: number;
  /** Current chain multiplier, from 1 to 5. */
  chain: number;
  /** Seconds of film left in the chain window. */
  window: number;
  /** Seconds of film left while everything counts double. */
  double: number;
  /** Seconds of film left in the final. */
  final: number;
  /** Canonical id of the last shot in the chain. */
  last: string;
  /** Whether several balls play together. */
  loose: boolean;
  /** Id of the ramp where a ball waits, if the table has one. */
  readonly ramp: string | undefined;
  /** Whether a ball waits at the top of the ramp. */
  readonly aboard: boolean;
  /** Place of the waiting ball, or null when none waits. */
  readonly waitAt: Point | null;
  /** Open way that holds the treasure, or null. */
  readonly treasure: string | null;
  told: boolean;
  stories: number;
  over: boolean;
  /** Emptied at each update. */
  readonly events: RoundEvent[];
  /** Whether the part is a lit goal, or leads to one. */
  wants(id: string): boolean;
  /** Whether the part pays more now: the treasure, or any open way while a chain runs. */
  pays(id: string): boolean;
  /** One update of 1/60 s. */
  update(): void;
}

/** For the views: times that a goal of the step is still to be reached, 0 when it belongs to another one. */
export function leftOf({ left }: Pick<Round, 'left'>, goal: string): number {
  for (const { id, count } of left) if (id === goal) return count;
  return 0;
}
/** The ball that a rail carries now. */
export function riding({ balls }: Pick<Sim, 'balls'>, rail: string): Ball | undefined {
  for (const b of balls) if (b.rail?.part.id === rail) return b;
  return undefined;
}

export function createRound(world: World, seed = 1, plain = false): Round {
  const { table, level, levelName, byId, parts, rails } = world;
  const sim = createSim(world, seed);
  const dt = level.pace / 60;
  const [worth, many, all, saver, care] = BY_LEVEL[levelName];
  const mult = plain ? 1 : worth;
  const finalTotal = -Math.floor(-((FILM.final * 60) / level.pace));
  /** Solid parts that wait to appear, and groups of drop targets that wait to stand up again. */
  const waiting: { readonly ids: readonly string[]; wait: number; readonly group?: GroupDef }[] = [];
  let gust: { readonly ids: readonly string[]; readonly every: number; wait: number; n: number } | null = null;
  // Ramp where a ball waits to be freed. Skip ride rails so a carrier never holds two balls, and floor-1 rails.
  const ramp = rails.find(({ part, ride }) => part.def.mouth && !part.def.floor && !ride);
  const top = ramp ? Math.min(ramp.crest, ramp.len - 0.6) : 0;
  let topI = 0;
  let spot: Point | null = null;
  if (ramp) {
    const { pts, s } = ramp;
    while (topI < s.length - 2 && top > s[topI + 1]) topI++;
    const t = (top - s[topI]) / (s[topI + 1] - s[topI]);
    const p = pts[topI];
    const q = pts[topI + 1];
    spot = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  }
  const ways = parts.filter(isWay);
  const isOpen = (w: Part) => sim.on[w.index];
  let activeUpdates = 0;
  const canLoosen = () => activeUpdates >= MULTIBALL_UPDATES;
  let trips = 0;
  let need = 1;
  let due = 0;
  let cap = 0;
  let apart = 0;
  let stay = 0;
  let at = 0;
  let paid = false;
  let finalLeft = 0;

  const round: Round = {
    sim, step: 0, score: 0, balls: level.balls,
    left: [],
    total: 0,
    save: 0,
    chain: 1,
    window: 0,
    double: 0,
    final: 0,
    last: '',
    loose: false,
    ramp: ramp?.part.id,
    get aboard() { return !!ramp && !plain && !round.loose && !round.told && canLoosen() && trips + 1 >= need; },
    get waitAt() { return round.aboard ? spot : null; },
    get treasure() {
      const w = ways[at];
      return round.loose && w && isOpen(w) ? w.id : null;
    },
    told: false, stories: 0, over: false,
    events: [],
    wants(id) {
      const part = byId[id];
      const cid = part ? chainId(part) : id;
      for (let i = 0; i < round.left.length; i++) {
        const g = round.left[i];
        if (isLit(i) && (g.id === id || g.by === id || (byId[g.id] && chainId(byId[g.id]) === cid))) return true;
      }
      return false;
    },
    pays(id) {
      if (round.loose) return round.treasure === id;
      const p = byId[id];
      return round.window > 0 && !!p && isWay(p) && isOpen(p) && chainId(p) !== round.last;
    },
    update,
  };

  /** Whether the goal `n` of the step is to do now: when they come in order, only the first one left is. */
  function isLit(n: number): boolean {
    if (round.left[n].count <= 0) return false;
    if (table.story[round.step].inOrder) for (let i = 0; i < n; i++) if (round.left[i].count > 0) return false;
    return true;
  }
  const aim = () => {
    const t = round.treasure;
    if (round.loose && !t && ways.some(isOpen)) return move();
    const goals = round.told ? [] : round.left.filter((_, n) => isLit(n)).map((g) => middle(world, g.by ?? g.id));
    if (t) goals.push(middle(world, t));
    sim.goals = goals;
  };
  function begin(n: number) {
    const s = table.story[n];
    round.step = n;
    round.left = s.goals.map((g) => ({ ...g, count: (typeof g.count === 'object' ? g.count[LEVEL[levelName]] : g.count) ?? 1 }));
    round.total = round.left.reduce((sum, { count }) => sum + count, 0);
    sim.feel = { pull: 1, drag: 0, ...s.feel };
    if (s.size) sim.size = s.size;
    for (const id of gust?.ids ?? []) sim.set(id, false);
    gust = s.gust ? { ...s.gust, wait: 0, n: -1 } : null;
    for (const id of s.on ?? []) {
      if (sim.clear(id)) sim.set(id, true);
      else waiting.push({ ids: [id], wait: 0 });
    }
    for (const id of s.off ?? []) sim.set(id, false);
    aim();
  }
  function serve() {
    sim.add();
    round.save = level.save;
    round.chain = 1;
    round.window = 0;
    round.last = '';
    round.events.push({ type: 'served' });
  }

  const ended = () => (plain ? round.told : round.over);
  const factor = () => mult * (round.double > 0 ? 2 : 1);

  function update() {
    if (round.events.length) round.events.length = 0;
    const wasFree = !plain && round.window > 0 && hasFreeBall();
    const wasFinal = finalLeft > 0;
    if (round.over && !plain) return;
    if (!plain && !canLoosen() && !waits(sim) && countLive()) activeUpdates++;
    sim.step();
    if (ended()) return;
    if (wasFree && hasFreeBall()) round.window = Math.max(0, round.window - dt);
    if (!wasFinal && !isOnLauncher()) round.save = Math.max(0, round.save - dt); // it waits with the ball on the launcher
    if (!plain) climb();
    blow();
    standUp();
    for (let i = 0; i < sim.events.length && !ended(); i++) {
      const e = sim.events[i];
      const part = byId[e.id];
      if (e.type === 'lost') lose();
      else {
        if (e.type === 'spin') round.score += (plain ? PLAIN_POINTS.spinner : POINTS.turn) * factor();
        const meter = e.type === 'spin' ? 'turn' : e.type === 'back' ? 'echo' : undefined;
        if (part && (meter || COUNTS[part.kind] === e.type && (!plain || part.kind !== 'sling'))) count(part, e, meter);
      }
    }
    if (plain || ended()) return;
    if (apart > 0) apart -= dt;
    if (round.loose && (stay -= dt) <= 0) move();
    if (due > 0 && apart <= 0 && !isOnLauncher()) {
      due--;
      apart = FILM.apart;
      sim.add();
      sim.launch(0.8);
    }
    if (wasFinal) {
      if (!isOnLauncher()) round.save = Math.max(0, round.save - dt);
      if (--finalLeft <= 0) restartStory();
      else round.final = round.double = (finalLeft / finalTotal) * FILM.final;
    }
  }
  function countLive(): number {
    let n = 0;
    for (let i = 0; i < sim.balls.length; i++) if (sim.balls[i].live) n++;
    return n;
  }
  /** Frees the waiting ball when an incoming ball reaches it: the trip is paid now and the incoming ball rolls back. */
  function climb() {
    if (!round.aboard) return;
    let b: Ball | undefined;
    for (let i = 0; i < sim.balls.length; i++) {
      const q = sim.balls[i];
      if (q.rail === ramp && q.v > 0 && q.s > top - 0.8) { b = q; break; }
    }
    if (!b) return;
    sim.add({ ...b, x: spot![0], y: spot![1], z: spot![2], s: top, i: topI, v: Math.max(b.v, 6) });
    b.v = 0;
    shoot(ramp!.part, POINTS.rail);
    paid = true;
    trips = 0;
    need++;
    loosen(many);
  }
  /** Starts multi-ball play with `balls` balls together. */
  function loosen(balls: number) {
    round.loose = true;
    round.chain = 1;
    round.window = 0;
    round.last = '';
    round.save = Math.max(round.save, saver);
    cap = balls;
    due = Math.max(due, balls - countLive());
    round.events.push({ type: 'loose', balls });
    move();
  }
  /** Advances the treasure to the next open way. */
  function move() {
    stay = FILM.stay;
    if (ways.some(isOpen)) do at = (at + 1) % ways.length; while (!isOpen(ways[at]));
    aim();
  }
  function hasFreeBall(): boolean {
    for (let i = 0; i < sim.balls.length; i++) if (!sim.balls[i].rail && !sim.balls[i].hole) return true;
    return false;
  }
  function isOnLauncher(): boolean {
    for (let i = 0; i < sim.balls.length; i++) if (sim.balls[i].x > LANE && sim.balls[i].z > 19) return true;
    return false;
  }

  /** Wind: the zones of the step take turns. */
  function blow() {
    if (!gust) return;
    gust.wait -= dt;
    if (gust.wait > 0) return;
    gust.wait = gust.every;
    if (gust.n >= 0) sim.set(gust.ids[gust.n], false);
    gust.n = (gust.n + 1) % gust.ids.length;
    sim.set(gust.ids[gust.n], true);
  }
  /** Nothing solid ever appears under a ball: a group stands up again after `back` seconds, when its place is free. */
  function standUp() {
    for (let i = waiting.length - 1; i >= 0; i--) {
      const w = waiting[i];
      w.wait -= dt;
      if (w.wait > 0 || !areClear(w.ids)) continue;
      waiting.splice(i, 1);
      if (!w.group || !keeps(w.group)) for (const id of w.ids) sim.set(id, true);
    }
  }
  function areClear(ids: readonly string[]): boolean {
    for (let i = 0; i < ids.length; i++) if (!sim.clear(ids[i])) return false;
    return true;
  }
  const keeps = (group: GroupDef) => (table.story[round.step].keep ?? []).includes(group.id);

  function restartStory() {
    round.told = false;
    round.double = round.final = 0;
    waiting.length = 0;
    gust = null;
    sim.size = BALL;
    for (const part of parts) {
      if (part.on && !sim.on[part.index] && !sim.clear(part.id)) waiting.push({ ids: [part.id], wait: 0 });
      else sim.set(part.id, part.on);
    }
    begin(0);
    if (round.loose) move();
    round.events.push({ type: 'restart' });
  }

  function end() {
    if (!plain) round.score += POINTS.lane * factor(); // each ball gives something at its end
    round.double = 0;
    round.final = 0;
    round.window = 0;
    round.loose = false;
    due = 0;
    finalLeft = 0;
    round.over = true;
    if (!plain) sim.goals = [];
    round.events.push({ type: 'over' });
  }

  function lose() {
    if (ended()) return;
    const live = due + countLive();
    if (live && !round.loose) return;
    if (round.save > 0) {
      if (round.loose) {
        if (live < cap) due++;
      } else sim.add();
      round.events.push({ type: 'saved' });
      return;
    }
    if (live > 1) return;
    if (live) {
      round.loose = false;
      paid = false;
      round.events.push({ type: 'alone' });
      return aim();
    }
    round.loose = false;
    paid = false;
    round.balls--;
    round.events.push({ type: 'lost' });
    if (round.balls > 0) {
      if (!plain) round.score += POINTS.lane * factor(); // each ball gives something at its end
      return serve();
    }
    end();
  }

  function pay(id: string, points: number, c: number) {
    const gained = points * c * factor();
    round.score += gained;
    if (points * c >= 1000) round.events.push({ type: 'gain', id, points: gained, chain: c });
  }
  function shoot(part: Part, points: number) {
    const { id } = part;
    const cid = chainId(part);
    const isTreasure = round.loose && round.treasure === id;
    if (round.loose ? !isTreasure : round.window > 0 && cid === round.last) return pay(id, points, 1);
    round.chain = round.window > 0 ? Math.min(5, round.chain + 1) : 1;
    round.window = FILM.chain;
    round.last = cid;
    if (isTreasure) {
      points += POINTS.treasure;
      round.events.push({ type: 'treasure', id });
      move();
    }
    pay(id, points, round.chain);
  }

  function count(part: Part, { type, speed }: SimEvent, meter: GoalDef['meter']) {
    const { id, kind, def } = part;
    if (kind === 'lane' && (id === 'inL' || id === 'inR' || speed < 0 && !def.both)) return;
    if (kind === 'spinner' && type === 'pass' && speed < 0) {
      if (plain) round.score += PLAIN_POINTS.spinner;
      return;
    }
    const cid = chainId(part);
    let goal: Goal | null = null;
    for (let i = 0; i < round.left.length && !goal; i++) {
      const g = round.left[i];
      if ((!meter || g.meter === meter) && (g.id === id || chainId(byId[g.id]) === cid) && isLit(i)) goal = g;
    }
    if (meter) {
      if (goal && sim.on[part.index]) {
        if (!plain) pay(id, POINTS.goal, 1);
        progress(part, goal, meter === 'echo' ? 2 : 1);
      }
      return;
    }
    if (!plain && kind === 'target' && speed < 3 && !goal) return;
    if (plain) round.score += PLAIN_POINTS[kind];
    else {
      const isPaid = paid && part === ramp?.part;
      if (isPaid) paid = false;
      else if (part === ramp?.part && !round.loose) trips++;
      if (kind === 'rail' && (isPaid || !isWay(part))) { // a trip paid in advance began before the treasure: it does not win it
        if (goal) pay(id, POINTS.goal, 1);
      } else {
        const thing = kind === 'target'
          ? (id === table.sides.left ? POINTS.target : id === table.sides.right ? POINTS.right : POINTS.other)
          : POINTS[kind as keyof typeof POINTS];
        if (isWay(part) || goal) shoot(part, thing + (goal ? POINTS.goal : 0));
        else round.score += thing * factor();
      }
    }
    if (def.size) sim.size = def.size;
    if (def.swap) {
      sim.set(id, false);
      sim.set(def.swap, true);
      aim();
    }
    if (kind === 'drop') {
      sim.set(id, false);
      const group = table.groups?.find((g) => g.ids.includes(id));
      if (group && !keeps(group) && group.ids.every((q) => !sim.on[byId[q].index])) waiting.push({ ids: group.ids, wait: group.back, group });
    }
    if (goal) progress(part, goal, 1);
  }

  function progress({ id, kind, def }: Part, goal: Goal, units: number) {
    goal.count = Math.max(0, goal.count - units);
    if (plain) round.score += PLAIN_POINTS.goal;
    round.events.push({ type: 'goal', id: goal.id, left: goal.count });
    if (kind === 'door' && goal.count === 0) { // it opens only when the story asks for it
      sim.set(id, false);
      sim.set(def.opens!, true);
    }
    if (round.left.some((g) => g.count > 0)) return aim();
    round.score += (plain ? PLAIN_POINTS.step : POINTS.step) * mult;
    round.events.push({ type: 'step', step: round.step });
    if (round.step + 1 < table.story.length) return begin(round.step + 1);
    round.told = true;
    round.stories++;
    round.events.push({ type: 'told' });
    if (plain) {
      round.score += PLAIN_POINTS.story + PLAIN_POINTS.spare * (round.balls - 1);
      due = 0;
      round.loose = false;
      round.window = 0;
      sim.goals = [];
      return;
    }
    const bonus = (POINTS.story * round.stories + POINTS.spare * Math.max(0, round.balls - all)) * mult;
    round.score += bonus;
    round.events.push({ type: 'story-bonus', points: bonus });
    if (canLoosen()) {
      loosen(Math.max(2, Math.min(all, round.balls)));
      round.save = Math.max(round.save, care);
    } else aim();
    round.double = round.final = FILM.final;
    finalLeft = finalTotal;
  }

  begin(0);
  serve();
  return round;
}
