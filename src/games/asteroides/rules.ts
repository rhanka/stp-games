/**
 * Rules of "Le remorqueur des comètes": a space tug that drifts among comets, cracks them, and tows their crystals to a lighthouse.
 * No DOM, no drawing, no Math.random: the same seed and the same moves of the helm give the same round.
 *
 * Metres and seconds. x goes to the right, y towards the player. The field has no walls: what leaves on one side comes back on the
 * other. An angle of 0 looks away from the player, a positive one turns to the right.
 */
import {
  type CometKind, type Level, type Sector, sectorOf, type Size, type Trip, TRIPS, type Tuning, TUNING,
} from './sectors';

export const WIDTH = 10;
export const DEPTH = 16;
export const SHIP_RADIUS = 0.42;
/** By size. */
export const RADII = [0, 0.46, 0.8, 1.25] as const;
export const CRYSTAL_RADIUS = 0.24;
export const START = { x: WIDTH / 2, y: 13.2 } as const;

export const TOP_SPEED = 5.4;
const THRUST = 11;
const DRAG = 0.35;
const TURN_SPEED = 4;
const LAUNCH_SPEED = 4;
/** A place given by a tap is forgotten there: the tug then drifts. */
const ARRIVED = 0.4;
/** Steps of the way of a launch chosen with a finger: the same tap then gives the same round on every screen. */
export const AIM_STEP = Math.PI / 36;

export const SHOT_SPEED = 13;
const SHOT_LIFE = 0.45;
export const FIRE_RANGE = 5.2;
const RECOIL = 0.4;
const TURRET_SPEED = 14;
/** The hammer in front of the tug corrects its aim by this angle. */
const ASSIST = 0.3;

/** The line catches a crystal by itself this near. */
export const HOOK_REACH = 1.2;
/** A press catches a small comet this near. */
export const GRAB_REACH = 2.6;
export const THROW_SPEED = 10;
const THROW_LIFE = 0.75;
/** A throw is offered when it touches its target this long before its end, in seconds: the target can still turn a little. */
const THROW_SPARE = 0.05;
export const LINE_FIRST = 0.95;
export const LINE_NEXT = 0.6;
export const LONGEST = 12;
/** Hits given by a comet that swings on the line, before it breaks into a crystal. */
const SWING_HITS = 3;

export const LIGHTHOUSE_REACH = 1.7;
const UNLOAD_EVERY = 0.1;

/** At the start of a sector, nothing is nearer to the tug than this, whatever the seed. */
export const SAFE_START = 4.6;
const SAFE_ARRIVAL = 4;
export const ANNOUNCE = 1.6;
const CALM = 0.3;
const HIT_CALM = 1.7;

export const CLEAR_TIME = 2.6;
export const END_TIME = 1.8;

export const SMUGGLER_RADIUS = 0.6;
const SMUGGLER_SPEED = 3.3;
const SMUGGLER_WORK = 0.9;

export interface Point { x: number; y: number }
export interface Body extends Point { id: number; vx: number; vy: number }

export interface Comet extends Body {
  kind: CometKind;
  size: Size;
  /** Hits left before a hollow one opens. */
  hits: number;
  age: number;
  /** Seconds during which it hurts nobody: it has just come out of a larger one. */
  calm: number;
  /** Not wholly on the field yet: the edges do not count for it. */
  entering: boolean;
}

export interface Crystal extends Body {
  life: number;
  /** Seconds before the line can catch it. */
  wait: number;
}

/** What hangs on the line, from the tug to the end. */
export interface Link extends Body { what: 'crystal' | 'comet'; kind: CometKind; hits: number }
export interface Thrown extends Body { what: 'crystal' | 'comet'; kind: CometKind; life: number }
const reachOf = ({ what }: Link | Thrown): number => (what === 'comet' ? RADII[1] : CRYSTAL_RADIUS);
export const isCrystal = ({ what }: Link): boolean => what === 'crystal';
export interface Shot extends Body { life: number; angle: number }

export type Side = 'top' | 'right' | 'bottom' | 'left';
const SIDES: readonly Side[] = ['top', 'right', 'bottom', 'left'];

/** Something about to enter, shown on the edge beforehand. */
export interface Arrival { id: number; side: Side; at: number; time: number; kind: CometKind; size: Size; angle: number }

export interface Smuggler extends Body {
  mode: 'come' | 'work' | 'flee';
  time: number;
  loot: number;
  /** Way out. */
  way: number;
}

export interface Ship extends Point {
  vx: number;
  vy: number;
  angle: number;
  /** Way of the hammer. */
  turret: number;
  reload: number;
  hull: number;
  shield: boolean;
  recharge: number;
  /** Seconds during which nothing can hurt it again. */
  calm: number;
  /** Push of the engine, from 0 to 1. */
  push: number;
}

export type Surprise = 'crystals' | 'shield' | 'pulse' | 'traveller';
export type GameEvent =
  | { type: 'ready' | 'launched' | 'clear' | 'winning' | 'losing' | 'shield' | 'nothing' | 'smuggler' | 'stolen' | 'caught' }
  | { type: 'shot'; x: number; y: number; angle: number }
  | { type: 'cracked'; x: number; y: number; angle: number; size: Size; kind: CometKind; by: Cause }
  | { type: 'dented' | 'merged'; x: number; y: number; size: Size }
  | { type: 'opened'; x: number; y: number; surprise: Surprise }
  | { type: 'hooked' | 'cut'; x: number; y: number; count: number }
  | { type: 'grabbed' | 'thrown'; x: number; y: number }
  | { type: 'delivered'; x: number; y: number; row: number; points: number }
  | { type: 'hit'; x: number; y: number; angle: number; shield: boolean }
  /** The tug has gone through an edge: `side` is the one where it comes out. */
  | { type: 'crossed'; x: number; y: number; side: Side };
type Cause = 'shot' | 'swing' | 'throw' | 'ship';

export type Phase = 'ready' | 'play' | 'clear' | 'winning' | 'losing' | 'won' | 'lost';

/** What the player asks. `index.ts` writes it, the rules read it, and forget a `goal` once it is reached. */
export interface Helm {
  /** Place where to go, moved in place when the tug goes through an edge. It can lie beyond one: the tug then goes through. */
  goal: Point | null;
  /** The finger is still down: the goal is not forgotten. */
  held: boolean;
  /** From -1 to 1. */
  turn: number;
  thrust: boolean;
  fire: boolean;
  /** `around`: the hammer finds the nearest danger by itself. `ahead`: it strikes by itself what comes in front. */
  hammer: 'around' | 'ahead' | 'hand';
}
export const createHelm = (): Helm => ({ goal: null, held: false, turn: 0, thrust: false, fire: false, hammer: 'around' });

export interface Game {
  readonly level: Level;
  readonly trip: Trip;
  readonly rules: Tuning;
  readonly random: () => number;
  phase: Phase;
  /** Seconds since the start of the phase. */
  phaseTime: number;
  time: number;
  index: number;
  sector: Sector;
  score: number;
  /** Crystals brought in this sector. */
  brought: number;
  /** The same since the start. */
  total: number;
  ship: Ship;
  lighthouse: Point;
  comets: Comet[];
  crystals: Crystal[];
  line: Link[];
  thrown: Thrown[];
  shots: Shot[];
  arrivals: Arrival[];
  smuggler: Smuggler | null;
  nextArrival: number;
  nextSmuggler: number;
  /** Crystals unloaded in a row, and the time before the next one. */
  row: number;
  unload: number;
  /** Seconds during which the line cannot be cut again. */
  lineCalm: number;
  nextId: number;
  /** What has just happened. The caller empties it. */
  events: GameEvent[];
}

export const clamp = (value: number, least: number, most: number): number => Math.min(most, Math.max(least, value));
const wrap = (value: number, size: number) => ((value % size) + size) % size;
/** Shortest way from one place to another, over the edges when it is shorter. */
export const across = (from: number, to: number, size: number): number => {
  const way = to - from;
  return way - size * Math.round(way / size);
};
export const turnTo = (from: number, to: number): number => across(from, to, 2 * Math.PI);
export const angleOf = (dx: number, dy: number): number => Math.atan2(dx, -dy);

/** From `from` to `to`; a body that is still entering is only where it is drawn. */
const wayX = (from: Point, to: Point, direct = false) => (direct ? to.x - from.x : across(from.x, to.x, WIDTH));
const wayY = (from: Point, to: Point, direct = false) => (direct ? to.y - from.y : across(from.y, to.y, DEPTH));
export const distance = (from: Point, to: Point, direct = false): number => Math.hypot(wayX(from, to, direct), wayY(from, to, direct));

export const radiusOf = ({ size }: { size: Size }): number => RADII[size];
export const isOver = (game: Game): boolean => game.phase === 'won' || game.phase === 'lost';
export const sectorCount = (game: Game): number | null => TRIPS[game.trip].count;

const PACE = [0, 1.45, 1.1, 0.75] as const;

function addComet(game: Game, kind: CometKind, size: Size, x: number, y: number, angle: number, speed: number, init: Partial<Comet> = {}): Comet {
  const comet: Comet = {
    id: game.nextId++, kind, size, x, y, vx: Math.sin(angle) * speed, vy: -Math.cos(angle) * speed,
    hits: kind === 'hollow' ? 2 : 1, age: 0, calm: 0, entering: false, ...init,
  };
  game.comets.push(comet);
  return comet;
}

const paceOf = (game: Game, size: Size) => PACE[size] * game.rules.pace * (game.sector.pace ?? 1);

function addCrystal(game: Game, x: number, y: number, vx: number, vy: number, wait = 0.15) {
  game.crystals.push({ id: game.nextId++, x: wrap(x, WIDTH), y: wrap(y, DEPTH), vx, vy, life: game.rules.melt, wait });
}

/** A place far from the tug, always, and from the other comets when there is one. */
function freePlace(game: Game, size: Size): Point {
  const { random, comets, ship } = game;
  let best: Point = { x: 0, y: 0 };
  let most = -Infinity;
  for (let i = 0; i < 12; i++) {
    const place = { x: random() * WIDTH, y: random() * DEPTH };
    let room = Math.min(0, distance(place, ship) - SAFE_START - RADII[size]) * 10;
    for (const comet of comets) room += Math.min(0, distance(place, comet) - RADII[size] - radiusOf(comet) - 0.4);
    if (room > most) [best, most] = [place, room];
    if (room === 0) break;
  }
  // Too near after all these tries: as far as it takes, straight up or down. Half of the field is deeper than any of these distances.
  const dx = across(ship.x, best.x, WIDTH);
  const dy = across(ship.y, best.y, DEPTH);
  const safe = SAFE_START + RADII[size];
  if (Math.hypot(dx, dy) < safe) best.y = wrap(ship.y + (dy < 0 ? -1 : 1) * (Math.sqrt(safe * safe - dx * dx) + 0.01), DEPTH);
  return best;
}

function openSector(game: Game, index: number) {
  const { random, rules, ship } = game;
  const lesson = sectorOf(game.trip, index);
  const sector = { ...lesson, goal: Math.round(lesson.goal * rules.goal) };
  Object.assign(game, {
    phase: 'ready', phaseTime: 0, index, sector, brought: 0, comets: [], crystals: [], line: [], thrown: [], shots: [], arrivals: [],
    smuggler: null, nextArrival: sector.interval * rules.interval, nextSmuggler: sector.smuggler ?? Infinity, row: 0, unload: 0, lineCalm: 0,
    lighthouse: { x: sector.lighthouse[0], y: sector.lighthouse[1] },
  } satisfies Partial<Game>);
  Object.assign(ship, {
    ...START, vx: 0, vy: 0, angle: 0, turret: 0, reload: 0, shield: true, recharge: 0, calm: 0, push: 0,
    hull: Math.min(rules.hull, ship.hull + (index > 0 ? rules.repair : 0)),
  } satisfies Partial<Ship>);
  for (const [kind, size] of sector.start) {
    const { x, y } = freePlace(game, size);
    addComet(game, kind, size, x, y, random() * 2 * Math.PI, paceOf(game, size) * (0.8 + random() * 0.4));
  }
  for (let i = 0; i < (sector.loose ?? 0); i++) {
    const { x, y } = freePlace(game, 1);
    const angle = random() * 2 * Math.PI;
    addCrystal(game, x, y, Math.sin(angle) * 0.3, Math.cos(angle) * 0.3, 0);
  }
  game.events.push({ type: 'ready' });
}

export interface GameInit { random: () => number; level: Level; trip: Trip; /** Scene of the tutorial. */ lesson?: string }

export function createGame({ random, level, trip, lesson }: GameInit): Game {
  const rules = TUNING[level];
  const game: Game = {
    level, trip, rules, random, phase: 'ready', phaseTime: 0, time: 0, index: 0, sector: sectorOf(trip, 0), score: 0, brought: 0, total: 0,
    ship: { ...START, vx: 0, vy: 0, angle: 0, turret: 0, reload: 0, hull: rules.hull, shield: true, recharge: 0, calm: 0, push: 0 },
    lighthouse: { x: 0, y: 0 }, comets: [], crystals: [], line: [], thrown: [], shots: [], arrivals: [], smuggler: null,
    nextArrival: 0, nextSmuggler: Infinity, row: 0, unload: 0, lineCalm: 0, nextId: 1, events: [],
  };
  openSector(game, 0);
  if (lesson) openLesson(game, lesson);
  return game;
}

/** Scenes of the tutorial: the tug in the middle, looking up, and one thing in front of it. Nothing else ever comes. */
function openLesson(game: Game, lesson: string) {
  const { ship } = game;
  Object.assign(game, { comets: [], crystals: [], nextArrival: Infinity, nextSmuggler: Infinity, lighthouse: { x: 5, y: 4 } } satisfies Partial<Game>);
  game.sector = { ...game.sector, goal: 8, keep: 0 };
  ship.y = 11;
  if (lesson === 'elan') return;
  game.phase = 'play';
  // Out of range: one has to come nearer.
  if (lesson === 'marteau') addComet(game, 'ice', 2, 5, 4, 0, 0);
  if (lesson === 'bord') Object.assign(ship, { x: 7.6, y: 9 });
  if (lesson === 'cable') addCrystal(game, 5, 7.6, 0, 0, 0);
  if (lesson === 'cable') game.lighthouse.y = 2;
  if (lesson === 'phare') for (let i = 0; i < 3; i++) hang(game, { x: 5, y: 12 + i * LINE_NEXT }, 'crystal', 'ice');
  if (lesson === 'lancer') {
    ship.y = 12;
    game.lighthouse = { x: 1.6, y: 2 };
    hang(game, { x: 5.4, y: 12.9 }, 'comet', 'ice');
    // Within reach of a throw, out of range of the hammer.
    addComet(game, 'ice', 3, 5, 5, 0, 0);
  }
}

/** Turns the waiting tug towards a place. */
export function aimAt(game: Game, x: number, y: number): void {
  const { ship } = game;
  if (game.phase !== 'ready' || Math.hypot(x - ship.x, y - ship.y) < 0.3) return;
  ship.angle = ship.turret = Math.round(angleOf(x - ship.x, y - ship.y) / AIM_STEP) * AIM_STEP;
}

export function launch(game: Game): boolean {
  if (game.phase !== 'ready') return false;
  const { ship } = game;
  ship.vx = Math.sin(ship.angle) * LAUNCH_SPEED;
  ship.vy = -Math.cos(ship.angle) * LAUNCH_SPEED;
  setPhase(game, 'play');
  game.events.push({ type: 'launched' });
  return true;
}

function setPhase(game: Game, phase: Phase) {
  game.phase = phase;
  game.phaseTime = 0;
}

function hang(game: Game, { x, y }: Point, what: Link['what'], kind: CometKind) {
  const { ship } = game;
  game.line.push({ id: game.nextId++, what, kind, hits: SWING_HITS, x: wrap(x, WIDTH), y: wrap(y, DEPTH), vx: ship.vx, vy: ship.vy });
}

/** What a press on the line would do now. */
export type LineUse = 'throw' | 'grab' | 'none';

function comesNearest(game: Game, reach: number, fits: (comet: Comet) => boolean): Comet | null {
  let best: Comet | null = null;
  let least = reach;
  for (let i = 0; i < game.comets.length; i++) {
    const comet = game.comets[i];
    if (!fits(comet)) continue;
    const far = distance(game.ship, comet, comet.entering) - radiusOf(comet);
    if (far >= least) continue;
    best = comet;
    least = far;
  }
  return best;
}
const canGrab = (comet: Comet) => comet.size === 1 && !comet.entering;

/** Where the end of the line would go: `findThrow` writes it. */
const aim = { vx: 0, vy: 0 };

/**
 * Seconds before the end of the line touches this body, thrown to where it will be, or Infinity when it cannot: too far, or still
 * outside the field. `direct` for a body that the edges do not concern.
 */
function flight(game: Game, from: Link, to: Body, radius: number, direct: boolean): number {
  const current = direct && to === game.smuggler ? undefined : game.sector.current;
  const dx = wayX(from, to, direct);
  const dy = wayY(from, to, direct);
  const vx = to.vx + (current?.[0] ?? 0);
  const vy = to.vy + (current?.[1] ?? 0);
  const far = Math.hypot(dx, dy);
  // Both are at the same place after `time`: |d + v time| = THROW_SPEED time.
  const a = THROW_SPEED * THROW_SPEED - vx * vx - vy * vy;
  const b = dx * vx + dy * vy;
  const time = (b + Math.sqrt(b * b + a * far * far)) / a;
  if (!(time > 0)) return Infinity;
  // On the way there, the gap shrinks steadily: they touch before their middles meet.
  const touch = Math.max(0, time * (1 - (radius + reachOf(from)) / far));
  if (touch > THROW_LIFE - THROW_SPARE) return Infinity;
  aim.vx = dx / time + vx;
  aim.vy = dy / time + vy;
  if (direct) {
    const x = from.x + aim.vx * touch;
    const y = from.y + aim.vy * touch;
    if (x < 0 || x > WIDTH || y < 0 || y > DEPTH) return Infinity;
  }
  return touch;
}

/** Finds what the end of the line can be thrown at: the smuggler first, then what it touches soonest. The way goes to `aim`. */
function findThrow(game: Game, from: Link): boolean {
  const { smuggler, comets } = game;
  // Once she has dropped everything, she is left alone.
  if (smuggler && (smuggler.mode !== 'flee' || smuggler.loot > 0) && flight(game, from, smuggler, SMUGGLER_RADIUS, true) < Infinity) return true;
  let least = Infinity;
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < comets.length; i++) {
    const time = flight(game, from, comets[i], radiusOf(comets[i]), comets[i].entering);
    if (time >= least) continue;
    least = time;
    ({ vx, vy } = aim);
  }
  aim.vx = vx;
  aim.vy = vy;
  return least < Infinity;
}

export function lineUse(game: Game): LineUse {
  if (game.phase !== 'play') return 'none';
  const last = game.line.at(-1);
  if (last?.what !== 'comet' && game.line.length < LONGEST && comesNearest(game, GRAB_REACH, canGrab)) return 'grab';
  return last && findThrow(game, last) ? 'throw' : 'none';
}

/** Catches the small comet that is near, or throws the end of the line at what it can reach. */
export function useLine(game: Game): LineUse {
  const use = lineUse(game);
  const { line, events } = game;
  if (use === 'none') {
    if (game.phase === 'play') events.push({ type: 'nothing' });
  } else if (use === 'grab') {
    const comet = comesNearest(game, GRAB_REACH, canGrab)!;
    game.comets.splice(game.comets.indexOf(comet), 1);
    hang(game, comet, 'comet', comet.kind);
    events.push({ type: 'grabbed', x: comet.x, y: comet.y });
  } else {
    const { what, kind, x, y } = line.pop()!;
    // `lineUse` has just found the way.
    game.thrown.push({ id: game.nextId++, what, kind, x, y, vx: aim.vx, vy: aim.vy, life: THROW_LIFE });
    events.push({ type: 'thrown', x, y });
  }
  return use;
}

/** The first comet nearer than `reach` to the body. With `calm`, those that have just come out of a larger one count too. */
function firstTouched(comets: readonly Comet[], body: Point, reach: number, share = 1, calm = true): Comet | undefined {
  for (let i = 0; i < comets.length; i++) {
    const comet = comets[i];
    if ((calm || comet.calm === 0) && distance(body, comet, comet.entering) < radiusOf(comet) * share + reach) return comet;
  }
  return undefined;
}

function removeComet(game: Game, comet: Comet) {
  const at = game.comets.indexOf(comet);
  if (at >= 0) game.comets.splice(at, 1);
}

/** One blow, along `angle`. Returns the pieces, which fly to both sides. */
function crack(game: Game, comet: Comet, angle: number, by: Cause): Comet[] {
  const { random, events } = game;
  const { x, y, kind, size, vx, vy } = comet;
  if (kind === 'hollow') {
    comet.hits--;
    comet.vx += Math.sin(angle) * 0.4;
    comet.vy -= Math.cos(angle) * 0.4;
    if (comet.hits > 0) {
      events.push({ type: 'dented', x, y, size });
      return [];
    }
    removeComet(game, comet);
    game.score += 10;
    open(game, x, y);
    return [];
  }
  removeComet(game, comet);
  game.score += by === 'throw' || by === 'swing' ? 10 : 5;
  events.push({ type: 'cracked', x, y, angle, size, kind, by });
  if (size === 1) {
    addCrystal(game, x, y, vx * 0.25, vy * 0.25);
    return [];
  }
  const smaller = (size - 1) as Size;
  const speed = paceOf(game, smaller) * (kind === 'ice' ? 1.2 : 0.65);
  return [-1, 1].map((side) => {
    const way = angle + side * (0.9 + random() * 0.7);
    const reach = RADII[smaller] * 0.8;
    const piece = addComet(game, kind, smaller, wrap(x + Math.sin(way) * reach, WIDTH), wrap(y - Math.cos(way) * reach, DEPTH), way, speed, { calm: CALM });
    piece.vx += vx * 0.3;
    piece.vy += vy * 0.3;
    return piece;
  });
}

function open(game: Game, x: number, y: number) {
  const { random, ship } = game;
  const draw = random();
  let surprise: Surprise = draw < 0.5 ? 'crystals' : draw < 0.72 ? 'shield' : draw < 0.86 ? 'pulse' : 'traveller';
  if (surprise === 'shield' && ship.shield) surprise = 'crystals';
  if (surprise === 'crystals') {
    for (let i = 0; i < 3; i++) addCrystal(game, x, y, Math.sin((i * 2 * Math.PI) / 3) * 0.6, Math.cos((i * 2 * Math.PI) / 3) * 0.6);
  } else {
    addCrystal(game, x, y, 0, 0);
    if (surprise === 'shield') ship.shield = true;
    if (surprise === 'traveller') game.score += 100;
    if (surprise === 'pulse') {
      for (const comet of game.comets) {
        const far = distance(ship, comet, comet.entering);
        if (comet.entering || far > 6) continue;
        const speed = Math.max(0.8, Math.hypot(comet.vx, comet.vy));
        comet.vx = (wayX(ship, comet) / far) * speed;
        comet.vy = (wayY(ship, comet) / far) * speed;
      }
    }
  }
  game.events.push({ type: 'opened', x, y, surprise });
}

/** Everything from `at` to the end floats away. */
function cutLine(game: Game, at: number, wait = 0.9) {
  const cut = game.line.splice(at);
  if (cut.length === 0) return;
  for (const { what, kind, x, y, vx, vy } of cut) {
    if (what === 'crystal') addCrystal(game, x, y, vx * 0.3, vy * 0.3, wait);
    else addComet(game, kind, 1, x, y, angleOf(vx, vy), Math.min(1.5, Math.hypot(vx, vy)), { calm: 1 });
  }
  game.lineCalm = 1.2;
  game.events.push({ type: 'cut', x: cut[0].x, y: cut[0].y, count: cut.length });
}

function moveShip(game: Game, helm: Helm, dt: number) {
  const { ship, line } = game;
  const thrust = THRUST / (1 + line.length * 0.035);
  let ax = 0;
  let ay = 0;
  if (helm.goal) {
    const dx = helm.goal.x - ship.x;
    const dy = helm.goal.y - ship.y;
    const far = Math.hypot(dx, dy);
    if (!helm.held && far < ARRIVED) helm.goal = null;
    else if (far > 0.05) {
      const speed = Math.min(TOP_SPEED, far * 2.6);
      ax = ((dx / far) * speed - ship.vx) * 7;
      ay = ((dy / far) * speed - ship.vy) * 7;
      const asked = Math.hypot(ax, ay);
      if (asked > thrust) {
        ax = (ax / asked) * thrust;
        ay = (ay / asked) * thrust;
      }
      if (far > 0.35) ship.angle += clamp(turnTo(ship.angle, angleOf(dx, dy)), -9 * dt, 9 * dt);
    }
  } else {
    ship.angle += helm.turn * TURN_SPEED * dt;
    if (helm.thrust) {
      ax = Math.sin(ship.angle) * thrust * 0.75;
      ay = -Math.cos(ship.angle) * thrust * 0.75;
    }
  }
  ship.push = Math.min(1, Math.hypot(ax, ay) / (THRUST * 0.6));
  const { current } = game.sector;
  const slow = Math.exp(-DRAG * dt);
  ship.vx = (ship.vx + (ax + (current?.[0] ?? 0) * 0.5) * dt) * slow;
  ship.vy = (ship.vy + (ay + (current?.[1] ?? 0) * 0.5) * dt) * slow;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > TOP_SPEED) {
    ship.vx *= TOP_SPEED / speed;
    ship.vy *= TOP_SPEED / speed;
  }
  const x = ship.x + ship.vx * dt;
  const y = ship.y + ship.vy * dt;
  ship.x = wrap(x, WIDTH);
  ship.y = wrap(y, DEPTH);
  // Once through an edge, the place to go is on this side.
  if (helm.goal) {
    helm.goal.x = helm.goal.x + ship.x - x;
    helm.goal.y = helm.goal.y + ship.y - y;
  }
  const side: Side | null = x < 0 ? 'right' : x >= WIDTH ? 'left' : y < 0 ? 'bottom' : y >= DEPTH ? 'top' : null;
  if (side) game.events.push({ type: 'crossed', x: ship.x, y: ship.y, side });
}

/** The way to strike a body that moves. */
function lead(from: Point, to: Body, direct: boolean): number {
  const time = distance(from, to, direct) / SHOT_SPEED;
  return angleOf(wayX(from, to, direct) + to.vx * time, wayY(from, to, direct) + to.vy * time);
}

/** Way of the most pressing thing in range, or null. */
function danger(game: Game, cone: number): number | null {
  const { ship, comets, smuggler } = game;
  let best: number | null = null;
  let least = Infinity;
  if (smuggler?.mode === 'work' && distance(ship, smuggler, true) < FIRE_RANGE) {
    best = lead(ship, smuggler, true);
    if (Math.abs(turnTo(ship.angle, best)) < cone) return best;
    best = null;
  }
  for (let i = 0; i < comets.length; i++) {
    const comet = comets[i];
    const far = distance(ship, comet, comet.entering);
    const gap = far - radiusOf(comet);
    if (gap > FIRE_RANGE) continue;
    const nearing = -(wayX(ship, comet, comet.entering) * (comet.vx - ship.vx) + wayY(ship, comet, comet.entering) * (comet.vy - ship.vy)) / (far || 1);
    const urgency = gap - nearing * 0.5;
    if (urgency >= least) continue;
    const way = lead(ship, comet, comet.entering);
    if (Math.abs(turnTo(ship.angle, way)) >= cone) continue;
    best = way;
    least = urgency;
  }
  return best;
}

function strike(game: Game, helm: Helm, dt: number) {
  const { ship, shots } = game;
  ship.reload = Math.max(0, ship.reload - dt);
  const around = helm.hammer === 'around';
  const way = danger(game, around ? 4 : ASSIST);
  const goal = way ?? ship.angle;
  ship.turret += clamp(turnTo(ship.turret, goal), -TURRET_SPEED * dt, TURRET_SPEED * dt);
  const asked = helm.hammer === 'hand' ? helm.fire : way !== null;
  if (!asked || ship.reload > 0 || Math.abs(turnTo(ship.turret, goal)) > 0.1) return;
  ship.reload = game.rules.reload;
  const sin = Math.sin(ship.turret);
  const cos = Math.cos(ship.turret);
  const x = wrap(ship.x + sin * 0.5, WIDTH);
  const y = wrap(ship.y - cos * 0.5, DEPTH);
  shots.push({ id: game.nextId++, x, y, vx: sin * SHOT_SPEED, vy: -cos * SHOT_SPEED, life: SHOT_LIFE, angle: ship.turret });
  ship.vx -= sin * RECOIL;
  ship.vy += cos * RECOIL;
  game.events.push({ type: 'shot', x, y, angle: ship.turret });
}

function move(game: Game, body: Body, dt: number, drifts: boolean) {
  body.x += body.vx * dt;
  body.y += body.vy * dt;
  if (!drifts) return;
  const { current, swirl } = game.sector;
  if (current) {
    body.x += current[0] * dt;
    body.y += current[1] * dt;
  }
  if (swirl) {
    const dx = body.x - game.lighthouse.x;
    const dy = body.y - game.lighthouse.y;
    // Nothing turns near the edges, where both sides must agree.
    const strength = swirl * dt * Math.max(0, 1 - (dx / (WIDTH / 2)) ** 2) * Math.max(0, 1 - (dy / (DEPTH / 2)) ** 2);
    body.x -= dy * strength;
    body.y += dx * strength;
  }
}

const settle = (body: Body) => {
  body.x = wrap(body.x, WIDTH);
  body.y = wrap(body.y, DEPTH);
};

function moveComets(game: Game, dt: number) {
  const { comets } = game;
  for (let i = 0; i < comets.length; i++) {
    const comet = comets[i];
    comet.age += dt;
    comet.calm = Math.max(0, comet.calm - dt);
    move(game, comet, dt, true);
    if (!comet.entering) {
      settle(comet);
      continue;
    }
    const r = radiusOf(comet);
    if (comet.x >= r && comet.x <= WIDTH - r && comet.y >= r && comet.y <= DEPTH - r) comet.entering = false;
    // A current can carry it along the edge: it then joins the others.
    else if (comet.age > 8) {
      comet.entering = false;
      settle(comet);
    }
  }
  // Two pieces of clay pull at each other, then stick.
  for (let i = 0; i < comets.length; i++) {
    const a = comets[i];
    if (a.kind !== 'clay' || a.size === 3 || a.entering || a.age < 1.4) continue;
    for (let j = i + 1; j < comets.length; j++) {
      const b = comets[j];
      if (b.kind !== 'clay' || b.size !== a.size || b.entering || b.age < 1.4) continue;
      const far = distance(a, b);
      if (far > radiusOf(a) * 2 + 1.6) continue;
      const dx = wayX(a, b);
      const dy = wayY(a, b);
      if (far > radiusOf(a) * 1.7) {
        const pull = (0.9 * dt) / far;
        a.vx += dx * pull;
        a.vy += dy * pull;
        b.vx -= dx * pull;
        b.vy -= dy * pull;
        continue;
      }
      const size = (a.size + 1) as Size;
      const x = wrap(a.x + dx / 2, WIDTH);
      const y = wrap(a.y + dy / 2, DEPTH);
      // Never on the tug: the two pieces wait.
      if (distance(game.ship, { x, y }) < RADII[size] + SHIP_RADIUS + 0.5) continue;
      comets.splice(j, 1);
      comets.splice(i, 1);
      const angle = angleOf(a.vx + b.vx, a.vy + b.vy);
      addComet(game, 'clay', size, x, y, angle, paceOf(game, size));
      game.events.push({ type: 'merged', x, y, size });
      return;
    }
  }
}

function moveShots(game: Game, dt: number) {
  const { shots, comets, smuggler } = game;
  for (let i = shots.length - 1; i >= 0; i--) {
    const shot = shots[i];
    shot.life -= dt;
    move(game, shot, dt, false);
    settle(shot);
    const struck = firstTouched(comets, shot, 0.14);
    if (struck) crack(game, struck, shot.angle, 'shot');
    // Busy with a hook, she cannot dodge.
    const caught = !struck && smuggler?.mode === 'work' && distance(shot, smuggler, true) < SMUGGLER_RADIUS + 0.2;
    if (caught) catchSmuggler(game);
    if (struck || caught || shot.life <= 0) shots.splice(i, 1);
  }
}

function moveCrystals(game: Game, dt: number) {
  const { crystals, ship, line } = game;
  for (let i = crystals.length - 1; i >= 0; i--) {
    const crystal = crystals[i];
    crystal.wait = Math.max(0, crystal.wait - dt);
    crystal.life -= dt;
    move(game, crystal, dt, true);
    settle(crystal);
    const hooked = crystal.wait === 0 && line.length < LONGEST && distance(ship, crystal) < HOOK_REACH;
    if (hooked) {
      // Before a comet that swings: it stays at the end.
      const last = line.at(-1)?.what === 'comet' ? line.pop() : undefined;
      hang(game, crystal, 'crystal', 'ice');
      if (last) line.push(last);
      game.events.push({ type: 'hooked', x: crystal.x, y: crystal.y, count: line.length });
    }
    if (hooked || crystal.life <= 0) crystals.splice(i, 1);
  }
}

function moveThrown(game: Game, dt: number) {
  const { thrown, comets, smuggler } = game;
  for (let i = thrown.length - 1; i >= 0; i--) {
    const thing = thrown[i];
    thing.life -= dt;
    move(game, thing, dt, false);
    settle(thing);
    const r = reachOf(thing);
    const angle = angleOf(thing.vx, thing.vy);
    const struck = firstTouched(comets, thing, r);
    if (struck) {
      const pieces = crack(game, struck, angle, 'throw');
      // One blow for each: a comet is strong enough to break what it has just split.
      if (thing.what === 'comet') for (const piece of pieces) crack(game, piece, angle, 'throw');
    }
    const caught = !struck && smuggler !== null && distance(thing, smuggler, true) < SMUGGLER_RADIUS + r;
    if (caught) catchSmuggler(game);
    if (!struck && !caught && thing.life > 0) continue;
    thrown.splice(i, 1);
    if (thing.what === 'comet' && !struck && !caught) addComet(game, thing.kind, 1, thing.x, thing.y, angle, 1.2, { calm: CALM });
    else addCrystal(game, thing.x, thing.y, -thing.vx * 0.08, -thing.vy * 0.08);
  }
}

function moveLine(game: Game, dt: number) {
  const { ship, line, comets, rules } = game;
  game.lineCalm = Math.max(0, game.lineCalm - dt);
  const slow = Math.exp(-0.7 * dt);
  for (let i = 0; i < line.length; i++) {
    const link = line[i];
    const before = i === 0 ? ship : line[i - 1];
    link.vx *= slow;
    link.vy *= slow;
    link.x += link.vx * dt;
    link.y += link.vy * dt;
    const dx = wayX(before, link);
    const dy = wayY(before, link);
    const far = Math.hypot(dx, dy);
    const length = i === 0 ? LINE_FIRST : LINE_NEXT;
    if (far > length) {
      const nx = dx / far;
      const ny = dy / far;
      link.x -= nx * (far - length);
      link.y -= ny * (far - length);
      const away = (link.vx - before.vx) * nx + (link.vy - before.vy) * ny;
      if (away > 0) {
        link.vx -= nx * away;
        link.vy -= ny * away;
        if (i === 0) {
          ship.vx += nx * away * 0.03;
          ship.vy += ny * away * 0.03;
        }
      }
    }
    settle(link);
  }
  for (let i = 0; i < line.length; i++) {
    const link = line[i];
    const met = firstTouched(comets, link, reachOf(link) * 0.8, 1, false);
    if (!met) continue;
    if (link.what === 'comet') {
      crack(game, met, angleOf(wayX(link, met, met.entering), wayY(link, met, met.entering)), 'swing');
      if (--link.hits <= 0) link.what = 'crystal';
    } else if (game.lineCalm === 0 && met.size >= rules.cuts) {
      cutLine(game, i);
      return;
    }
  }
}

function hitShip(game: Game, comet: Comet) {
  const { ship, rules, events } = game;
  const angle = angleOf(wayX(comet, ship, comet.entering), wayY(comet, ship, comet.entering));
  const shield = ship.shield;
  events.push({ type: 'hit', x: ship.x, y: ship.y, angle, shield });
  ship.vx = Math.sin(angle) * 3.2;
  ship.vy = -Math.cos(angle) * 3.2;
  ship.calm = HIT_CALM;
  ship.recharge = rules.recharge;
  crack(game, comet, angle + Math.PI, 'ship');
  if (shield) {
    ship.shield = false;
    return;
  }
  ship.hull--;
  cutLine(game, 0);
  if (ship.hull > 0) return;
  setPhase(game, 'losing');
  events.push({ type: 'losing' });
}

function guardShip(game: Game, dt: number) {
  const { ship, comets } = game;
  ship.calm = Math.max(0, ship.calm - dt);
  if (!ship.shield) {
    ship.recharge -= dt;
    if (ship.recharge <= 0) {
      ship.shield = true;
      game.events.push({ type: 'shield' });
    }
  }
  if (ship.calm > 0) return;
  const comet = firstTouched(comets, ship, SHIP_RADIUS, 0.92, false);
  if (comet) hitShip(game, comet);
}

function catchSmuggler(game: Game) {
  const { smuggler } = game;
  if (!smuggler) return;
  for (let i = 0; i <= smuggler.loot; i++) addCrystal(game, smuggler.x, smuggler.y, Math.sin(i * 2.4) * 0.7, Math.cos(i * 2.4) * 0.7);
  game.score += 100;
  smuggler.loot = 0;
  smuggler.mode = 'flee';
  smuggler.time = 0;
  game.events.push({ type: 'caught' });
}

/** She wants the end of the line, or a crystal that floats. She never hurts anybody. */
function moveSmuggler(game: Game, dt: number) {
  const { smuggler, sector, random, line, crystals, shots } = game;
  if (!smuggler) {
    game.nextSmuggler -= dt;
    if (game.nextSmuggler > 0) return;
    const right = random() < 0.5;
    game.smuggler = {
      id: game.nextId++, x: right ? WIDTH + 1.4 : -1.4, y: 3 + random() * 9, vx: 0, vy: 0, mode: 'come', time: 0, loot: 0, way: right ? 1 : -1,
    };
    game.events.push({ type: 'smuggler' });
    return;
  }
  smuggler.time += dt;
  const last = line.at(-1);
  let prey: Body | undefined = last?.what === 'crystal' ? last : undefined;
  if (!prey) {
    for (let i = 0; i < crystals.length; i++) {
      if (!prey || distance(smuggler, crystals[i], true) < distance(smuggler, prey, true)) prey = crystals[i];
    }
  }
  let goalX = smuggler.way * 30;
  let goalY = smuggler.y;
  let speed = SMUGGLER_SPEED * 1.25;
  if (smuggler.mode === 'come' && smuggler.time > 16) smuggler.mode = 'flee';
  if (smuggler.mode === 'come') {
    speed = SMUGGLER_SPEED;
    goalX = prey ? prey.x : WIDTH / 2 + Math.sin(smuggler.time) * 3;
    goalY = prey ? prey.y : DEPTH / 2 + Math.cos(smuggler.time) * 4;
    if (prey && distance(smuggler, prey, true) < 0.8) [smuggler.mode, smuggler.time] = ['work', 0];
  } else if (smuggler.mode === 'work') {
    if (!prey || distance(smuggler, prey, true) > 1.8) [smuggler.mode, smuggler.time] = ['come', 0];
    else {
      goalX = prey.x;
      goalY = prey.y;
      if (smuggler.time > SMUGGLER_WORK) {
        if (last === prey) line.pop();
        else crystals.splice(crystals.indexOf(prey as Crystal), 1);
        smuggler.loot = 1;
        [smuggler.mode, smuggler.time] = ['flee', 0];
        game.events.push({ type: 'stolen' });
      }
    }
  }
  const dx = goalX - smuggler.x;
  const dy = goalY - smuggler.y;
  const far = Math.hypot(dx, dy) || 1;
  const wish = Math.min(speed, far * 4);
  let vx = (dx / far) * wish;
  let vy = (dy / far) * wish;
  if (smuggler.mode !== 'work') {
    for (let i = 0; i < shots.length; i++) {
      const shot = shots[i];
      if (distance(shot, smuggler, true) > 1.7) continue;
      // Aside, along the shorter way.
      const side = Math.sign((smuggler.x - shot.x) * -shot.vy + (smuggler.y - shot.y) * shot.vx) || 1;
      vx += (-shot.vy / SHOT_SPEED) * side * 5;
      vy += (shot.vx / SHOT_SPEED) * side * 5;
    }
  }
  const ease = 1 - Math.exp(-5 * dt);
  smuggler.vx += (vx - smuggler.vx) * ease;
  smuggler.vy += (vy - smuggler.vy) * ease;
  smuggler.x += smuggler.vx * dt;
  smuggler.y += smuggler.vy * dt;
  if (smuggler.mode === 'flee' && (smuggler.x < -1.5 || smuggler.x > WIDTH + 1.5)) {
    game.smuggler = null;
    game.nextSmuggler = (sector.smuggler ?? 10) * 1.3;
  }
}

const along = (side: Side) => (side === 'top' || side === 'bottom' ? WIDTH : DEPTH);
/** The place at `at` metres along a side, `out` metres outside. */
export const gateX = (side: Side, at: number, out = 0): number => (side === 'left' ? -out : side === 'right' ? WIDTH + out : at);
export const gateY = (side: Side, at: number, out = 0): number => (side === 'top' ? -out : side === 'bottom' ? DEPTH + out : at);
const INWARD: Record<Side, number> = { top: Math.PI, right: -Math.PI / 2, bottom: 0, left: Math.PI / 2 };

function announce(game: Game, side: Side, at: number, delay = 0) {
  const { random, sector } = game;
  const [kind, size] = sector.mix[Math.floor(random() * sector.mix.length)];
  game.arrivals.push({ id: game.nextId++, side, at, time: ANNOUNCE + delay, kind, size, angle: INWARD[side] + (random() - 0.5) * (sector.shower ? 0.1 : 0.9) });
}

function bringComets(game: Game, dt: number) {
  const { arrivals, sector, rules, random, comets, ship } = game;
  for (let i = arrivals.length - 1; i >= 0; i--) {
    const arrival = arrivals[i];
    arrival.time -= dt;
    if (arrival.time > 0) continue;
    const x = gateX(arrival.side, arrival.at, RADII[arrival.size] + 0.1);
    const y = gateY(arrival.side, arrival.at, RADII[arrival.size] + 0.1);
    // It waits outside while the tug is at the gate.
    if (Math.hypot(x - ship.x, y - ship.y) < 2.2 + RADII[arrival.size]) continue;
    arrivals.splice(i, 1);
    addComet(game, arrival.kind, arrival.size, x, y, arrival.angle, Math.max(1, paceOf(game, arrival.size)), { entering: true });
  }
  game.nextArrival -= dt;
  let load = 0;
  for (let i = 0; i < comets.length; i++) load += comets[i].size;
  for (let i = 0; i < arrivals.length; i++) load += arrivals[i].size;
  if (load === 0) game.nextArrival = Math.min(game.nextArrival, 0.3);
  if (game.nextArrival > 0 || load >= sector.keep * rules.crowd) return;
  game.nextArrival = sector.interval * rules.interval;
  if (sector.shower) {
    const side = SIDES[Math.floor(random() * 4)];
    const count = side === 'top' || side === 'bottom' ? 4 : 5;
    const gap = Math.floor(random() * count);
    for (let i = 0; i < count; i++) if (i !== gap) announce(game, side, ((i + 0.5) / count) * along(side), 0.4 + i * 0.12);
    return;
  }
  let best: { side: Side; at: number } | null = null;
  let most = -1;
  for (let i = 0; i < 6 && most < SAFE_ARRIVAL; i++) {
    const side = SIDES[Math.floor(random() * 4)];
    const at = (0.1 + random() * 0.8) * along(side);
    const far = Math.hypot(gateX(side, at) - ship.x, gateY(side, at) - ship.y);
    if (far > most) [best, most] = [{ side, at }, far];
  }
  announce(game, best!.side, best!.at);
}

function useLighthouse(game: Game, dt: number) {
  const { ship, line, lighthouse, sector } = game;
  if (sector.wander) {
    lighthouse.x = sector.lighthouse[0] + Math.sin(game.phaseTime * 0.32) * 2.8;
    lighthouse.y = sector.lighthouse[1] + Math.sin(game.phaseTime * 0.23) * 3.6;
  }
  game.unload -= dt;
  const at = line.findLastIndex(isCrystal);
  if (at < 0 || distance(ship, lighthouse) > LIGHTHOUSE_REACH) {
    if (game.unload < -0.4) game.row = 0;
    // The whole line counts, even past the goal, but nobody has to come back for the rest of it.
    if (game.brought >= sector.goal) openWay(game);
    return;
  }
  if (game.unload > 0) return;
  game.unload = UNLOAD_EVERY;
  const [{ x, y }] = line.splice(at, 1);
  game.row++;
  game.brought++;
  game.total++;
  const points = game.row * 10;
  game.score += points;
  game.events.push({ type: 'delivered', x, y, row: game.row, points });
  if (game.brought >= sector.goal && !line.some(isCrystal)) openWay(game);
}

/** The sector is done. */
function openWay(game: Game) {
  const { count } = TRIPS[game.trip];
  const last = count !== null && game.index === count - 1;
  setPhase(game, last ? 'winning' : 'clear');
  game.arrivals.length = 0;
  game.smuggler = null;
  game.events.push({ type: last ? 'winning' : 'clear' });
}

/** Advances by `dt` seconds. */
export function stepGame(game: Game, helm: Helm, dt: number): void {
  if (isOver(game)) return;
  game.time += dt;
  game.phaseTime += dt;
  const { ship } = game;
  if (game.phase === 'ready') {
    ship.angle += helm.turn * 2.4 * dt;
    ship.turret = ship.angle;
    return;
  }
  if (game.phase === 'play') {
    moveShip(game, helm, dt);
    strike(game, helm, dt);
    moveComets(game, dt);
    moveShots(game, dt);
    moveThrown(game, dt);
    moveCrystals(game, dt);
    moveLine(game, dt);
    moveSmuggler(game, dt);
    bringComets(game, dt);
    guardShip(game, dt);
    if (game.phase === 'play') useLighthouse(game, dt);
    return;
  }
  // The end of a sector: the tug drifts, and nothing can be won or lost.
  const slow = Math.exp(-1.2 * dt);
  ship.vx *= slow;
  ship.vy *= slow;
  ship.push = 0;
  ship.x = wrap(ship.x + ship.vx * dt, WIDTH);
  ship.y = wrap(ship.y + ship.vy * dt, DEPTH);
  moveComets(game, dt);
  if (game.phase === 'losing') {
    ship.angle += 2.2 * dt;
    if (game.phaseTime >= END_TIME) setPhase(game, 'lost');
  } else if (game.phaseTime >= CLEAR_TIME) {
    if (game.phase === 'winning') setPhase(game, 'won');
    else openSector(game, game.index + 1);
  }
}
