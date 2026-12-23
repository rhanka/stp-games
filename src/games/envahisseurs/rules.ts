/**
 * Pure rules of "La nuit des lampions": no DOM, no drawing, and the random source is given.
 *
 * The field is a plane seen the same way by both views: `x` across, in metres, 0 in the middle; `d` is the distance to the
 * harbour, 0 at the cart and growing towards the open sea. Ships stand on seven lanes, so that one look tells their column.
 * Nothing hurts at once: a ship swells before it blows, shakes before it dives, and leans before it changes column.
 */
import { randomInt } from '../../core/random';
import { COLUMNS, type GiantKind, type Kind, type Level, LETTERS, type Night, type Wave, waveAt, waveCount } from './waves';

export const LANES = 7;
export const LANE = 2;
/** The middle of the cart stays between -CART_REACH and CART_REACH. */
export const CART_REACH = 6.4;
export const laneX = (lane: number): number => (lane - (LANES - 1) / 2) * LANE;
export const laneOf = (x: number): number => clamp(Math.round(x / LANE + (LANES - 1) / 2), 0, LANES - 1);

/** Distance of the first row when a wave starts, and between two rows. */
export const FRONT = 13;
export const ROW = 2.6;
/** One step of the rows towards the harbour. */
const ADVANCE = 1.15;
/** Below this distance, a ship can reach a lantern. The warning starts well before. */
export const QUAY = 2.6;
export const NEAR = 6.4;
/** How far the ships go back once they have a lantern. */
const RETREAT = 7;
/** Ships come from there. */
export const FAR = 30;
export const SHELTER_D = 3;
export const SHELTERS = [laneX(1), laneX(3), laneX(5)] as const;
export const SHELTER_COLUMNS = 4;
export const SHELTER_ROWS = 2;
export const BLOCK = 0.5;

export const ROCKET_SPEED = 21;
const ROCKET_RANGE = 27.5;
/** Seconds between two rockets. */
export const FIRE_EVERY = 0.55;
const FAN = 3.4;
const RAIN_AT = 19;
const RAIN_SPEED = 15;
export const POWER_TIME = 10;
const DROP_SPEED = 4.6;
/** Seconds during which a drop waits on the quay. */
const DROP_REST = 2.5;
const CATCH = 1.25;

const KEY_SPEED = 10;
const FOLLOW_SPEED = 26;
/** The place asked by a finger is rounded to this fraction of a metre, about 2 CSS px. */
const GRAIN = 0.1;

const SLIDE = 0.28;
export const SWAP_TIME = 0.55;
export const BOUQUET_TIME = 0.6;
export const BOUQUET_REACH = 5.2;
/** The cart cannot lose two lanterns within this time. */
export const SAFE_TIME = 2.2;
export const FIRST_ANNOUNCE = 3;
export const ANNOUNCE = 2.4;
const CLEAR_TIME = 1.3;
export const END_TIME = 2;

export const GOLDEN_D = 24;
const GOLDEN_SPEED = 3.4;
export const GIANT_D = 17;
export const GIANT_HALF = 5;

export type Power = 'fan' | 'bounce' | 'rain';
export const POWERS = ['fan', 'bounce', 'rain'] as const;

interface LevelRules {
  lanterns: number;
  /** Seconds between two steps of a full formation. */
  beat: number;
  blowEvery: number;
  /** Seconds during which a ship swells before it blows. */
  inhale: number;
  puffSpeed: number;
  mostPuffs: number;
  /** Share of the puffs that come from the lane of the cart. */
  aim: number;
  trickEvery: number;
  /** Seconds of warning before a dive or a change of column. */
  warn: number;
  dive: number;
  gauge: number;
  /** One drop for this many ships. */
  dropEvery: number;
  /** Hits for one weak point of a giant. */
  point: number;
  /** Lanes that a giant blows on at the same time. */
  breath: number;
}

export const LEVEL_RULES: Readonly<Record<Level, LevelRules>> = {
  facile: {
    lanterns: 5, beat: 1.25, blowEvery: 2.4, inhale: 1.1, puffSpeed: 4.8, mostPuffs: 3, aim: 0.3, trickEvery: 4.5, warn: 1.2, dive: 6.5,
    gauge: 12, dropEvery: 6, point: 3, breath: 1,
  },
  moyen: {
    lanterns: 4, beat: 0.9, blowEvery: 0.85, inhale: 0.85, puffSpeed: 7.5, mostPuffs: 8, aim: 0.5, trickEvery: 2.6, warn: 0.95, dive: 9,
    gauge: 15, dropEvery: 8, point: 4, breath: 2,
  },
  difficile: {
    lanterns: 3, beat: 0.64, blowEvery: 0.5, inhale: 0.65, puffSpeed: 9.8, mostPuffs: 12, aim: 0.55, trickEvery: 1.6, warn: 0.75, dive: 11.5,
    gauge: 18, dropEvery: 9, point: 5, breath: 3,
  },
};

export const HITS: Readonly<Record<Kind, number>> = { plain: 1, shield: 2, diver: 1, twin: 1, half: 1, dancer: 1, big: 6, golden: 1 };
const POINTS: Readonly<Record<Kind, number>> = { plain: 10, shield: 20, diver: 20, twin: 10, half: 10, dancer: 20, big: 60, golden: 150 };
/** Half of the width that a rocket can touch. */
export const HALF: Readonly<Record<Kind, number>> = { plain: 0.85, shield: 0.85, diver: 0.85, twin: 0.95, half: 0.7, dancer: 0.85, big: 1.7, golden: 1.1 };
const SCORE_POINT = 40;
const SCORE_GIANT = 300;
const SCORE_WAVE = 50;

export interface Ship {
  readonly id: number;
  readonly kind: Kind;
  hits: number;
  /** Place in the formation; `row` 0 is the nearest, and a half ship flies between two rows. */
  col: number;
  row: number;
  x: number;
  d: number;
  /** `warn` announces the trick of this ship; `rise` brings a diver back to its place; `free` is out of the rows. */
  mode: 'march' | 'warn' | 'dive' | 'rise' | 'free';
  /** Seconds left in `warn`, or before the next change of lane of a big ship. */
  timer: number;
  /** Seconds left before the puff, 0 when the ship does not blow. */
  blow: number;
  /** What is left of a change of column: distance at its start, then seconds. */
  shift: number;
  shiftTimer: number;
}

export interface Rocket { x: number; d: number; vx: number; vd: number; power: Power | null; bounces: number; last: number }
/** A breath of wind: it blows out one lantern. */
export interface Puff { x: number; d: number }
export interface Drop { x: number; d: number; power: Power; rest: number }

export interface WeakPoint {
  /** Distance to the middle of the giant. */
  offset: number;
  hits: number;
  open: boolean;
  /** From 0 to 1 while it is about to open. */
  hint: number;
  /** Place on the wheel of the carousel, in radians. */
  angle: number;
}
export interface Giant {
  readonly kind: GiantKind;
  x: number;
  d: number;
  time: number;
  points: WeakPoint[];
  /** The heart of the moon, out of reach until every other point is lit. */
  heart: boolean;
  /** Points that are open or about to be. */
  turn: number;
  timer: number;
  /** Lanes that it is about to blow on, and the seconds left. */
  lanes: number[];
  blow: number;
  next: number;
  /** True once it has told that it comes near. */
  near: boolean;
}

export type GameEvent =
  | { type: 'wave' | 'launch' | 'clear' | 'near' | 'golden' | 'full' | 'empty' | 'win' | 'lose' | 'moved' }
  /** `hits` is what is left: 0 sends the ship home. */
  | { type: 'hit'; id: number; kind: Kind; hits: number; x: number; d: number }
  | { type: 'giant-hit'; giant: GiantKind; hits: number; x: number; d: number }
  | { type: 'blocked'; x: number; d: number }
  | { type: 'giant-out'; giant: GiantKind; x: number; d: number }
  | { type: 'warn'; kind: Kind; x: number; d: number }
  | { type: 'lost'; why: 'puff' | 'ship' | 'theft'; left: number; x: number }
  | { type: 'crumble'; shelter: number; x: number }
  | { type: 'dodged'; x: number }
  | { type: 'drop'; power: Power; x: number; d: number }
  | { type: 'caught'; power: Power; x: number }
  | { type: 'bouquet'; x: number; d: number };

export type Phase = 'announce' | 'wave' | 'clear' | 'winning' | 'losing' | 'won' | 'lost';

export interface Game {
  readonly random: () => number;
  readonly level: Level;
  readonly night: Night;
  readonly rules: LevelRules;
  /** Scene of the tutorial: no wave to finish, and the last lantern stays. */
  readonly practice: boolean;
  phase: Phase;
  timer: number;
  /** Seconds of play, for what floats and turns. */
  time: number;
  waveIndex: number;
  wave: Wave;
  score: number;
  lanterns: number;
  safe: number;
  cart: number;
  /** Place asked by the player, or null. */
  goal: number | null;
  /** -1, 0 or 1 while an arrow is held. */
  steer: number;
  fire: number;
  power: Power | null;
  powerTimer: number;
  gauge: number;
  bouquet: { x: number; d: number; timer: number; touched: number[] } | null;
  ships: Ship[];
  rockets: Rocket[];
  puffs: Puff[];
  drops: Drop[];
  /** Blocks left in each column of each shelter. */
  shelters: number[][];
  giant: Giant | null;
  form: {
    offset: number; from: number; direction: 1 | -1; advance: number; advanceFrom: number;
    beat: number; slide: number; total: number; near: boolean;
  };
  blowIn: number;
  trickIn: number;
  goldenIn: number;
  sent: number;
  nextId: number;
  lastPower: Power | null;
  /** What happened during the last step. */
  events: GameEvent[];
}

export function clamp(value: number, low: number, high: number): number {
  return value < low ? low : value > high ? high : value;
}
const ease = (t: number): number => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

const newShelters = (): number[][] => SHELTERS.map(() => Array<number>(SHELTER_COLUMNS).fill(SHELTER_ROWS));

export function addShip(game: Game, kind: Kind, col: number, row: number, mode: Ship['mode'] = 'march'): Ship {
  const ship: Ship = { id: game.nextId++, kind, hits: HITS[kind], col, row, x: laneX(col), d: FAR, mode, timer: 0, blow: 0, shift: 0, shiftTimer: 0 };
  game.ships.push(ship);
  return ship;
}

function createGiant(kind: GiantKind, hits: number): Giant {
  const offsets = kind === 'carp' ? [-3, 0, 3] : kind === 'carousel' ? [0, 0, 0, 0] : [-4, -2, 0, 2, 4];
  return {
    kind, x: 0, d: GIANT_D, time: 0, heart: false, turn: -1, timer: 1, lanes: [], blow: 0, next: 2.5, near: false,
    points: offsets.map((offset, i) => ({ offset, hits, open: false, hint: 0, angle: (i * 2 * Math.PI) / offsets.length })),
  };
}

export interface Setup { random: () => number; level: Level; night: Night; prepared?: string }

export function createGame({ random, level, night, prepared }: Setup): Game {
  const rules = LEVEL_RULES[level];
  const game: Game = {
    random, level, night, rules, practice: prepared !== undefined, phase: 'announce', timer: FIRST_ANNOUNCE, time: 0, waveIndex: 0,
    wave: { name: 'scouts', rows: [] }, score: 0, lanterns: rules.lanterns, safe: 0, cart: 0, goal: null, steer: 0, fire: 0,
    power: null, powerTimer: 0, gauge: 0, bouquet: null, ships: [], rockets: [], puffs: [], drops: [], shelters: newShelters(), giant: null,
    form: { offset: 1, from: 1, direction: 1, advance: 0, advanceFrom: 0, beat: 0, slide: 0, total: 1, near: false },
    blowIn: 0, trickIn: 0, goldenIn: Infinity, sent: 0, nextId: 1, lastPower: null, events: [],
  };
  if (prepared === undefined) openWave(game, 0);
  else prepareScene(game, prepared);
  return game;
}

/** Scenes of the tutorial. Their ships wait: only what the step explains happens. */
function prepareScene(game: Game, scene: string): void {
  game.phase = 'wave';
  game.blowIn = game.trickIn = Infinity;
  game.form.beat = Infinity;
  const row = (kinds: readonly (readonly [Kind, number])[]) => {
    for (const [kind, lane] of kinds) addShip(game, kind, lane - 1, 0);
  };
  if (scene === 'glisse') game.fire = Infinity;
  if (scene === 'tire') row([['plain', 1]]);
  if (scene === 'esquive') {
    row([['plain', 3]]);
    game.form.advance = game.form.advanceFrom = 5;
    game.ships[0].blow = 0.6;
    game.ships[0].hits = 99; // it stays, whatever the rockets do
    game.fire = Infinity;
    game.shelters = SHELTERS.map(() => Array<number>(SHELTER_COLUMNS).fill(0));
  }
  if (scene === 'bouquet') {
    row([['plain', 2], ['shield', 3], ['plain', 4]]);
    game.fire = Infinity;
    game.gauge = game.rules.gauge;
  }
  if (scene === 'attrape') {
    row([['plain', 0], ['plain', 1], ['plain', 2]]);
    game.drops.push({ x: laneX(1), d: 8, power: 'fan', rest: Infinity });
  }
  placeShips(game, 0);
}

function openWave(game: Game, index: number): void {
  const { rules, random } = game;
  const wave = waveAt(game.night, index, random);
  game.waveIndex = index;
  game.wave = wave;
  game.phase = 'announce';
  game.timer = index === 0 ? FIRST_ANNOUNCE : ANNOUNCE;
  if (index % 4 === 0) game.shelters = newShelters();
  game.ships = [];
  game.form = { offset: 1, from: 1, direction: random() < 0.5 ? 1 : -1, advance: 0, advanceFrom: 0, beat: beatOf(game, 1), slide: 0, total: 1, near: false };
  wave.rows.forEach((letters, i) => {
    [...letters].forEach((letter, col) => {
      if (letter !== '.') addShip(game, LETTERS[letter], col, wave.rows.length - 1 - i);
    });
  });
  game.form.total = Math.max(1, game.ships.length);
  for (const lane of wave.big ?? []) {
    const ship = addShip(game, 'big', lane, wave.rows.length, 'free');
    ship.d = FRONT + wave.rows.length * ROW;
    ship.timer = 3;
  }
  game.giant = wave.giant ? createGiant(wave.giant, rules.point) : null;
  game.fire = 0;
  game.blowIn = rules.blowEvery * (0.8 + random() * 0.6);
  game.trickIn = rules.trickEvery * (0.6 + random() * 0.6);
  game.goldenIn = !wave.giant && random() < 0.5 ? 5 + random() * 8 : Infinity;
  placeShips(game, 0);
  game.events.push({ type: 'wave' });
}

/** Later waves are a little faster; the endless night keeps going, up to a limit that stays playable. */
const pace = (game: Game): number => (game.night === 'sansfin' ? Math.max(0.2, 1 - 0.055 * game.waveIndex) : 1 - 0.022 * game.waveIndex);
/** The fewer ships are left, the faster they step. */
const beatOf = (game: Game, share: number): number => game.rules.beat * pace(game) * (0.42 + 0.58 * share);

const marching = (ship: Ship): boolean => ship.mode !== 'free' && ship.kind !== 'golden';

/** Puts each ship of the rows on its place of the formation. Divers in flight keep their own. */
function placeShips(game: Game, dt: number): void {
  const { form } = game;
  const slide = ease(1 - form.slide / SLIDE);
  const column = form.from + (form.offset - form.from) * slide;
  const advance = form.advanceFrom + (form.advance - form.advanceFrom) * slide;
  // They come from the open sea during the announcement, in good order.
  const coming = game.phase === 'announce' ? 1 - ease(1 - game.timer / (game.waveIndex === 0 ? FIRST_ANNOUNCE : ANNOUNCE)) : 0;
  for (const ship of game.ships) {
    if (!marching(ship)) continue;
    ship.shiftTimer = Math.max(0, ship.shiftTimer - dt);
    const x = laneX(column + ship.col) + ship.shift * (1 - ease(1 - ship.shiftTimer / SWAP_TIME));
    const d = FRONT + ship.row * ROW - advance + coming * (12 + ship.row * 2);
    if (ship.mode === 'dive') continue;
    ship.x = x;
    if (ship.mode === 'rise') {
      ship.d = Math.max(d, ship.d - 14 * dt);
      if (ship.d === d) ship.mode = 'march';
    } else ship.d = d;
  }
}

function stepFormation(game: Game, dt: number): void {
  const { form } = game;
  form.slide = Math.max(0, form.slide - dt);
  let first = Infinity;
  let last = -Infinity;
  let front = Infinity;
  let count = 0;
  for (const ship of game.ships) {
    if (!marching(ship)) continue;
    count++;
    first = Math.min(first, ship.col);
    last = Math.max(last, ship.col);
    if (ship.mode !== 'dive' && ship.mode !== 'rise') front = Math.min(front, FRONT + ship.row * ROW - form.advance);
  }
  if (count === 0) return;
  form.beat -= dt;
  if (form.beat > 0) return;
  form.beat += beatOf(game, Math.min(1, count / form.total));
  form.slide = SLIDE;
  form.from = form.offset;
  form.advanceFrom = form.advance;
  const next = form.offset + form.direction;
  if (next + first >= 0 && next + last <= LANES - 1) {
    form.offset = next;
    return;
  }
  form.direction = form.direction === 1 ? -1 : 1;
  if (front - ADVANCE < QUAY) {
    // They unhook one lantern and carry it away, up to the sky: the player gets room again.
    form.advance = Math.max(0, form.advance - RETREAT);
    form.near = false;
    lose(game, 'theft', game.cart);
    return;
  }
  form.advance += ADVANCE;
  if (!form.near && front - ADVANCE < NEAR) {
    form.near = true;
    game.events.push({ type: 'near' });
  }
}

function stepShips(game: Game, dt: number): void {
  const { rules, ships } = game;
  for (const ship of ships) {
    if (ship.mode === 'warn') {
      ship.timer -= dt;
      if (ship.timer > 0) continue;
      if (ship.kind === 'diver') ship.mode = 'dive';
      else changeColumn(game, ship);
    } else if (ship.mode === 'dive') {
      ship.d -= rules.dive * dt;
      if (Math.abs(ship.d) < 0.7 && Math.abs(ship.x - game.cart) < 1.35) lose(game, 'ship', ship.x);
      if (ship.d < -2.5) {
        ship.mode = 'rise';
        ship.d = FAR;
      }
    } else if (ship.kind === 'big') {
      ship.timer -= dt;
      if (ship.timer <= 0) {
        ship.timer = 4;
        ship.col = clamp(ship.col + (game.random() < 0.5 ? -1 : 1), 1, LANES - 2);
      }
      const way = laneX(ship.col) - ship.x;
      ship.x += clamp(way, -0.9 * dt, 0.9 * dt);
      if (ship.d >= NEAR && ship.d - 0.42 * dt < NEAR) game.events.push({ type: 'near' });
      ship.d -= 0.42 * dt;
      if (ship.d < QUAY) {
        ship.hits = 0;
        lose(game, 'theft', ship.x);
      }
    } else if (ship.kind === 'golden') {
      ship.x += ship.timer * dt;
      if (Math.abs(ship.x) > 11) ship.hits = 0;
    }
  }
  placeShips(game, dt);
}

/** Exchanges two neighbours of a row, or takes the empty place. */
function changeColumn(game: Game, ship: Ship): void {
  ship.mode = 'march';
  const side = ship.col === 0 ? 1 : ship.col >= COLUMNS - 1 ? -1 : game.random() < 0.5 ? -1 : 1;
  const col = ship.col + side;
  const other = game.ships.find((candidate) => marching(candidate) && candidate !== ship && candidate.row === ship.row && candidate.col === col);
  if (other) {
    if (other.mode !== 'march') return;
    other.shift = side * LANE;
    other.shiftTimer = SWAP_TIME;
    other.col = ship.col;
  }
  ship.shift = -side * LANE;
  ship.shiftTimer = SWAP_TIME;
  ship.col = col;
}

function stepTricks(game: Game, dt: number): void {
  const { rules, random, ships } = game;
  game.trickIn -= dt;
  if (game.trickIn > 0) return;
  game.trickIn = rules.trickEvery * pace(game) * (0.7 + random() * 0.6);
  if (game.level === 'facile' && ships.some(({ mode }) => mode === 'dive' || mode === 'warn')) return;
  const ready = ships.filter((ship) => ship.mode === 'march' && ship.blow === 0 && (ship.kind === 'diver' || ship.kind === 'dancer'));
  if (ready.length === 0) return;
  const ship = ready[randomInt(random, ready.length)];
  ship.mode = 'warn';
  ship.timer = rules.warn;
  game.events.push({ type: 'warn', kind: ship.kind, x: ship.x, d: ship.d });
}

function stepBreath(game: Game, dt: number): void {
  const { rules, random, ships } = game;
  for (const ship of ships) {
    if (ship.blow <= 0) continue;
    ship.blow = Math.max(0, ship.blow - dt);
    if (ship.blow === 0) game.puffs.push({ x: ship.x, d: ship.d - 0.6 });
  }
  // The scene of the tutorial blows again and again, until the player is ready.
  if (game.practice && game.puffs.length === 0) for (const ship of ships) if (ship.hits > 9 && ship.blow === 0) ship.blow = 1.4;
  game.blowIn -= dt;
  if (game.blowIn > 0) return;
  game.blowIn = rules.blowEvery * pace(game) * (0.7 + random() * 0.6);
  if (game.puffs.length + ships.filter(({ blow }) => blow > 0).length >= rules.mostPuffs + Math.floor(game.waveIndex / 5)) return;
  // Only the nearest ship of a lane blows, and never one that is already on the quay.
  const first: (Ship | undefined)[] = Array(LANES).fill(undefined);
  for (const ship of ships) {
    if (ship.kind === 'golden' || (ship.mode !== 'march' && ship.mode !== 'free') || ship.blow > 0 || ship.d < 5.5) continue;
    const lane = laneOf(ship.x);
    if (!first[lane] || ship.d < first[lane].d) first[lane] = ship;
  }
  const ready = first.filter((ship) => ship !== undefined);
  if (ready.length === 0) return;
  const aimed = random() < rules.aim;
  const any = ready[randomInt(random, ready.length)];
  const ship = aimed ? ready.reduce((best, one) => (Math.abs(one.x - game.cart) < Math.abs(best.x - game.cart) ? one : best)) : any;
  ship.blow = rules.inhale;
}

function stepGolden(game: Game, dt: number): void {
  game.goldenIn -= dt;
  if (game.goldenIn > 0) return;
  game.goldenIn = Infinity;
  const side = game.random() < 0.5 ? -1 : 1;
  const ship = addShip(game, 'golden', 0, 0, 'free');
  ship.x = side * 10;
  ship.d = GOLDEN_D;
  ship.timer = -side * GOLDEN_SPEED;
  game.events.push({ type: 'golden' });
}

// Giants.

/** Seconds during which a point shows that it will open, then stays open. */
const HINT_TIME = 0.8;
const OPEN_TIME: Readonly<Record<Level, number>> = { facile: 3.2, moyen: 2.6, difficile: 2.1 };
const HEART_HITS = 2;

/** Points of the carousel turn: they can be reached on the near side only. */
export const WHEEL = 3.4;

function stepGiant(game: Game, giant: Giant, dt: number): void {
  const { rules, random } = game;
  giant.time += dt;
  giant.x = Math.sin(giant.time * 0.55) * (giant.kind === 'moon' ? 1 : 2);
  giant.d -= 0.1 * dt;
  const living = giant.points.filter(({ hits }) => hits > 0);
  if (giant.kind === 'carousel') {
    for (const point of giant.points) {
      point.angle += 0.75 * dt;
      point.offset = Math.sin(point.angle) * WHEEL;
      const near = Math.cos(point.angle);
      point.open = point.hits > 0 && near > 0.1;
      point.hint = point.open ? 1 : point.hits > 0 ? clamp((near + 0.5) / 0.6, 0, 1) : 0;
    }
  } else {
    giant.timer -= dt;
    const shown = giant.points.filter(({ hint }) => hint > 0);
    for (const point of shown) {
      if (point.hits <= 0) {
        point.open = false;
        point.hint = 0;
      } else if (!point.open) {
        point.hint = Math.min(1, point.hint + dt / HINT_TIME);
        point.open = point.hint === 1;
      }
    }
    if (giant.timer <= 0 || !shown.some(({ hits }) => hits > 0)) {
      giant.timer = HINT_TIME + OPEN_TIME[game.level];
      const before = shown.filter(({ hits }) => hits > 0);
      for (const point of giant.points) {
        point.open = false;
        point.hint = 0;
      }
      const others = living.filter((point) => !before.includes(point));
      const from = others.length > 0 ? others : living;
      const count = giant.kind === 'moon' ? 2 : 1;
      const start = from.length > 0 ? randomInt(random, from.length) : 0;
      for (let i = 0; i < Math.min(count, from.length); i++) from[(start + i) % from.length].hint = 0.01;
    }
  }
  if (living.length === 0) {
    if (giant.kind === 'moon' && !giant.heart) {
      giant.heart = true;
      giant.timer = 0;
      giant.points = [{ offset: 0, hits: rules.point * HEART_HITS, open: false, hint: 0, angle: 0 }];
    } else beatGiant(game, giant);
    return;
  }
  // It breathes in, and the lanes that it will blow on light up on the water.
  if (giant.blow > 0) {
    giant.blow -= dt;
    if (giant.blow <= 0) {
      for (const lane of giant.lanes) game.puffs.push({ x: laneX(lane), d: giant.d - 1 });
      giant.lanes = [];
    }
  } else {
    giant.next -= dt;
    if (giant.next <= 0) {
      giant.next = rules.blowEvery * pace(game) * (1 + random() * 0.4);
      giant.blow = rules.inhale + 0.2;
      const lanes = Array.from({ length: LANES }, (_, lane) => lane);
      if (random() < rules.aim) giant.lanes.push(...lanes.splice(laneOf(game.cart), 1));
      while (giant.lanes.length < rules.breath) giant.lanes.push(...lanes.splice(randomInt(random, lanes.length), 1));
    }
  }
  if (!giant.near && giant.d < NEAR + 2.5) {
    giant.near = true;
    game.events.push({ type: 'near' });
  }
  if (giant.d < NEAR + 1) {
    giant.d = GIANT_D;
    giant.near = false;
    lose(game, 'theft', giant.x);
  }
}

function beatGiant(game: Game, giant: Giant): void {
  game.giant = null;
  game.score += SCORE_GIANT;
  game.lanterns = Math.min(game.rules.lanterns, game.lanterns + 1);
  game.events.push({ type: 'giant-out', giant: giant.kind, x: giant.x, d: giant.d });
}

/** True when the rocket stops on the giant. */
function hitGiant(game: Game, giant: Giant, rocket: Rocket): boolean {
  if (rocket.vd < 0 || Math.abs(rocket.x - giant.x) > GIANT_HALF || rocket.d < giant.d || rocket.d > giant.d + 1.2) return false;
  const point = giant.points.find(({ open, offset }) => open && Math.abs(rocket.x - giant.x - offset) < 1.05);
  if (point) hitPoint(game, giant, point, 1);
  else game.events.push({ type: 'blocked', x: rocket.x, d: rocket.d });
  return true;
}

function hitPoint(game: Game, giant: Giant, point: WeakPoint, strength: number): void {
  point.hits = Math.max(0, point.hits - strength);
  fill(game, 1);
  game.score += SCORE_POINT / (point.hits === 0 ? 1 : 4);
  const x = giant.x + point.offset;
  game.events.push({ type: 'giant-hit', giant: giant.kind, hits: point.hits, x, d: giant.d });
  if (point.hits === 0) dropAt(game, x, giant.d);
}

// Rockets.

function fill(game: Game, amount: number): void {
  if (game.gauge >= game.rules.gauge) return;
  game.gauge = Math.min(game.rules.gauge, game.gauge + amount);
  if (game.gauge === game.rules.gauge) game.events.push({ type: 'full' });
}

function dropAt(game: Game, x: number, d: number): void {
  const choices = POWERS.filter((power) => power !== game.lastPower);
  const power = choices[randomInt(game.random, choices.length)];
  game.lastPower = power;
  // Within reach of the cart, whatever the place of the ship.
  game.drops.push({ x: clamp(x, -CART_REACH, CART_REACH), d, power, rest: DROP_REST });
  game.events.push({ type: 'drop', power, x, d });
}

function hitShip(game: Game, ship: Ship, strength: number): void {
  ship.hits = Math.max(0, ship.hits - strength);
  const { id, kind, hits, x, d } = ship;
  game.events.push({ type: 'hit', id, kind, hits, x, d });
  if (hits > 0) return;
  game.score += POINTS[kind];
  if (kind === 'golden') {
    fill(game, game.rules.gauge);
    dropAt(game, x, d);
    return;
  }
  if (kind === 'twin') {
    // One half goes to each side, ahead of its row, so that it never covers another ship.
    for (const col of [Math.max(0, ship.col - 1), Math.min(COLUMNS - 1, ship.col + 1)]) {
      const half = addShip(game, 'half', col, ship.row - 0.45, ship.mode === 'march' || ship.mode === 'warn' ? 'march' : 'rise');
      half.shift = (ship.col - col) * LANE;
      half.shiftTimer = SWAP_TIME;
      half.x = x;
      half.d = d;
    }
  }
  game.sent++;
  if (game.sent % game.rules.dropEvery === 0) dropAt(game, x, d);
}

function launch(game: Game): void {
  const { cart: x, power } = game;
  const rocket = (vx: number): Rocket => ({ x, d: 0.8, vx, vd: ROCKET_SPEED, power, bounces: power === 'bounce' ? 2 : 0, last: 0 });
  game.rockets.push(rocket(0));
  if (power === 'fan') game.rockets.push(rocket(-FAN), rocket(FAN));
  game.events.push({ type: 'launch' });
}

/** The rocket opens and its sparks fall on three lanes, from behind the ships. */
function rain(game: Game, x: number, d: number): void {
  for (let side = -1; side <= 1; side++) {
    game.rockets.push({ x: x + side * LANE, d: Math.min(ROCKET_RANGE, d + 5), vx: 0, vd: -RAIN_SPEED, power: null, bounces: 0, last: 0 });
  }
}

function stepRockets(game: Game, dt: number): void {
  const flying = game.rockets;
  game.rockets = [];
  for (const rocket of flying) {
    rocket.x += rocket.vx * dt;
    rocket.d += rocket.vd * dt;
    if (rocket.d > ROCKET_RANGE || Math.abs(rocket.x) > 9.5 || (rocket.vd < 0 && rocket.d < 4)) continue;
    if (rocket.power === 'rain' && rocket.d >= RAIN_AT) {
      rain(game, rocket.x, rocket.d - 3);
      continue;
    }
    if (game.giant && hitGiant(game, game.giant, rocket)) continue;
    const ship = game.ships.find((one) =>
      one.hits > 0 && one.id !== rocket.last && Math.abs(one.d - rocket.d) < 0.55 && Math.abs(one.x - rocket.x) < HALF[one.kind]);
    if (!ship) {
      game.rockets.push(rocket);
      continue;
    }
    hitShip(game, ship, 1);
    if (rocket.vd > 0 && ship.kind !== 'golden') fill(game, 1);
    if (rocket.power === 'rain') rain(game, rocket.x, rocket.d);
    if (rocket.bounces > 0) {
      let next: Ship | null = null;
      let best = 9;
      for (const one of game.ships) {
        const far = Math.hypot(one.x - rocket.x, one.d - rocket.d);
        if (one.hits > 0 && one !== ship && far < best) {
          best = far;
          next = one;
        }
      }
      if (next) {
        rocket.bounces--;
        rocket.last = ship.id;
        rocket.vx = ((next.x - rocket.x) / best) * ROCKET_SPEED;
        rocket.vd = ((next.d - rocket.d) / best) * ROCKET_SPEED;
        game.rockets.push(rocket);
      }
    }
  }
}

function stepBouquet(game: Game, dt: number): void {
  const { bouquet } = game;
  if (!bouquet) return;
  bouquet.timer += dt;
  const reach = BOUQUET_REACH * Math.min(1, bouquet.timer / (BOUQUET_TIME * 0.7));
  for (const ship of [...game.ships]) {
    if (ship.hits <= 0 || bouquet.touched.includes(ship.id) || Math.hypot(ship.x - bouquet.x, ship.d - bouquet.d) > reach) continue;
    bouquet.touched.push(ship.id);
    hitShip(game, ship, 3);
  }
  if (bouquet.timer >= BOUQUET_TIME) game.bouquet = null;
}

/** Sends the big firework when the gauge is full: it opens over the nearest ships and scatters every puff. */
export function sendBouquet(game: Game): boolean {
  if (game.phase !== 'wave') return false;
  if (game.gauge < game.rules.gauge || game.bouquet) {
    game.events.push({ type: 'empty' });
    return false;
  }
  game.gauge = 0;
  game.puffs = [];
  let d = game.giant ? game.giant.d : 15;
  let best = Infinity;
  for (const ship of game.ships) {
    const far = Math.abs(ship.x - game.cart) * 2 + ship.d;
    if (ship.kind === 'golden' || far >= best) continue;
    best = far;
    d = ship.d;
  }
  // A little further than the first ship, so that the rows behind it are in the light too.
  game.bouquet = { x: game.cart, d: best < Infinity ? d + 1.5 : d, timer: 0, touched: [] };
  game.events.push({ type: 'bouquet', x: game.cart, d: game.bouquet.d });
  if (game.giant) for (const point of game.giant.points) if (point.hits > 0) hitPoint(game, game.giant, point, 1);
  return true;
}

// What comes down.

function lose(game: Game, why: 'puff' | 'ship' | 'theft', x: number): void {
  if (game.safe > 0 || game.phase !== 'wave') return;
  if (game.practice && game.lanterns === 1) return;
  game.lanterns--;
  game.safe = SAFE_TIME;
  game.events.push({ type: 'lost', why, left: game.lanterns, x });
  if (game.lanterns > 0) return;
  game.phase = 'losing';
  game.timer = END_TIME;
  game.puffs = [];
  game.rockets = [];
  game.events.push({ type: 'lose' });
}

/** Takes one block of a shelter above `x`. False when nothing is left there. */
function crumble(game: Game, x: number): boolean {
  for (let shelter = 0; shelter < SHELTERS.length; shelter++) {
    const column = Math.floor((x - SHELTERS[shelter]) / BLOCK + SHELTER_COLUMNS / 2);
    // A puff is wider than a block: it also meets the neighbour on each side.
    for (const at of [column, column - 1, column + 1]) {
      if (!(game.shelters[shelter][at] > 0)) continue;
      game.shelters[shelter][at]--;
      game.events.push({ type: 'crumble', shelter, x: SHELTERS[shelter] + (at + 0.5 - SHELTER_COLUMNS / 2) * BLOCK });
      return true;
    }
  }
  return false;
}

function stepPuffs(game: Game, dt: number): void {
  const way = game.rules.puffSpeed * dt;
  game.puffs = game.puffs.filter((puff) => {
    const before = puff.d;
    puff.d -= way;
    if (before > SHELTER_D && puff.d <= SHELTER_D && crumble(game, puff.x)) return false;
    if (Math.abs(puff.d) < 0.5 && Math.abs(puff.x - game.cart) < 1.05) {
      lose(game, 'puff', puff.x);
      return false;
    }
    if (puff.d > -1.5) return true;
    if (Math.abs(puff.x - game.cart) < 4.5) game.events.push({ type: 'dodged', x: puff.x });
    return false;
  });
}

function takeDrop(game: Game, { power, x }: Drop): void {
  game.power = power;
  game.powerTimer = POWER_TIME;
  game.score += 5;
  game.events.push({ type: 'caught', power, x });
}

function stepDrops(game: Game, dt: number): void {
  game.drops = game.drops.filter((drop) => {
    drop.d = Math.max(0, drop.d - DROP_SPEED * dt);
    if (drop.d < 0.6 && Math.abs(drop.x - game.cart) < CATCH) {
      takeDrop(game, drop);
      return false;
    }
    if (drop.d === 0) drop.rest -= dt;
    return drop.rest > 0;
  });
}

export function steerTo(game: Game, x: number): void {
  game.goal = clamp(Math.round(x / GRAIN) * GRAIN, -CART_REACH, CART_REACH);
}

function moveCart(game: Game, dt: number): void {
  const before = game.cart;
  if (game.steer !== 0) {
    game.cart = clamp(game.cart + game.steer * KEY_SPEED * dt, -CART_REACH, CART_REACH);
    game.goal = null;
  } else if (game.goal !== null) {
    const way = game.goal - game.cart;
    game.cart = Math.abs(way) <= FOLLOW_SPEED * dt ? game.goal : game.cart + Math.sign(way) * FOLLOW_SPEED * dt;
  }
  if (game.cart !== before) game.events.push({ type: 'moved' });
}

/** Advances the game. `events` then holds what happened since the last step, inputs included. */
export function stepGame(game: Game, dt: number): void {
  if (game.phase === 'won' || game.phase === 'lost') return;
  game.time += dt;
  game.safe = Math.max(0, game.safe - dt);
  if (game.phase !== 'losing') moveCart(game, dt);
  game.timer -= dt;
  switch (game.phase) {
    case 'announce':
      placeShips(game, dt);
      if (game.timer <= 0) game.phase = 'wave';
      return;
    case 'clear':
      if (game.timer <= 0) openWave(game, game.waveIndex + 1);
      return;
    case 'winning':
      if (game.timer <= 0) game.phase = 'won';
      return;
    case 'losing':
      if (game.timer <= 0) game.phase = 'lost';
      return;
    default:
  }

  game.fire -= dt;
  if (game.fire <= 0) {
    game.fire += FIRE_EVERY;
    launch(game);
  }
  if (game.power) {
    game.powerTimer -= dt;
    if (game.powerTimer <= 0) game.power = null;
  }
  stepFormation(game, dt);
  stepTricks(game, dt);
  stepShips(game, dt);
  if (game.giant) stepGiant(game, game.giant, dt);
  else stepBreath(game, dt);
  stepGolden(game, dt);
  stepRockets(game, dt);
  stepBouquet(game, dt);
  stepPuffs(game, dt);
  stepDrops(game, dt);
  game.ships = game.ships.filter(({ hits }) => hits > 0);
  if (game.phase === 'wave' && !game.practice && !game.giant && game.ships.every(({ kind }) => kind === 'golden')) endWave(game);
}

function endWave(game: Game): void {
  game.score += SCORE_WAVE;
  game.ships = [];
  game.puffs = [];
  game.rockets = [];
  game.bouquet = null;
  // What was still falling comes to the cart: a wave never ends with a regret.
  for (const drop of game.drops) takeDrop(game, drop);
  game.drops = [];
  const last = game.waveIndex + 1 === waveCount(game.night);
  game.phase = last ? 'winning' : 'clear';
  game.timer = last ? END_TIME : CLEAR_TIME;
  game.events.push({ type: last ? 'win' : 'clear' });
}
