/** What moves only on the screen, for both views: sparks, waves, points that fly up, the lean of the tug. It never touches the rules. */
import { createRandom } from '../../core/random';
import { approach } from '../../gl3d/camera';
import { type Game, type GameEvent, LONGEST, type Side, turnTo } from './rules';
import type { CometKind } from './sectors';

export type Tone = CometKind | 'gold' | 'flame' | 'hull';
export const TONES: readonly Tone[] = ['ice', 'clay', 'hollow', 'gold', 'flame', 'hull'];

/** `h` is a height over the plane of play. */
export interface Spark { x: number; y: number; h: number; vx: number; vy: number; vh: number; size: number; life: number; span: number; tone: Tone }
/** A ring that grows on the plane. */
export interface Wave { x: number; y: number; from: number; to: number; life: number; span: number; tone: Tone }
export interface Label { x: number; y: number; text: string; life: number }

const MAX_SPARKS = 130;
const LABEL_TIME = 1;
/** Seconds of the kick of the hammer, and of the nudge of the camera. */
const KICK_TIME = 0.16;
const NUDGE_TIME = 0.2;
const EDGE_TIME = 0.5;
export const SQUASH_TIME = 0.35;

export interface Effects {
  readonly sparks: readonly Spark[];
  readonly waves: readonly Wave[];
  readonly labels: readonly Label[];
  /** Seconds since the start, pauses excluded. */
  readonly clock: number;
  /** To the right when positive, in radians. */
  readonly roll: number;
  /** The nose goes down when it pushes. */
  readonly pitch: number;
  /** From 1 to 0 after each blow of the hammer. */
  readonly kick: number;
  /** From 1 to 0 after a shock. */
  readonly squash: number;
  /** Shift of the camera, in metres. */
  readonly nudge: { readonly x: number; readonly y: number };
  /** Edge that the tug has just crossed, and what is left of its light, from 1 to 0. */
  readonly edge: { readonly side: Side; readonly at: number; readonly left: number } | null;
  hear(event: GameEvent): void;
  update(dt: number): void;
}

/** Lets the time go by, and removes what is over. */
function grow(things: { life: number }[], dt: number) {
  for (let i = things.length - 1; i >= 0; i--) {
    things[i].life -= dt;
    if (things[i].life <= 0) things.splice(i, 1);
  }
}

export function createEffects(game: Game): Effects {
  /** Its own generator: the one of the round belongs to the rules. */
  const random = createRandom(7);
  const sparks: Spark[] = [];
  /** Sparks that are over: the next ones are written over them. */
  const spare: Spark[] = [];
  const waves: Wave[] = [];
  const labels: Label[] = [];
  /** Points of the row being delivered. */
  let gain = 0;
  const nudge = { x: 0, y: 0 };
  let [clock, roll, pitch, kick, squash, puff] = [0, 0, 0, 0, 0, 0];
  let [push, pushX, pushY] = [0, 0, 0];
  let edge: { side: Side; at: number; left: number } | null = null;
  let angle = game.ship.angle;

  const spark = (x: number, y: number, way: number, speed: number, rise: number, size: number, span: number, tone: Tone, h = 0) => {
    const one = (sparks.length === MAX_SPARKS ? sparks.shift() : spare.pop()) ?? { x, y, h, vx: 0, vy: 0, vh: rise, size, life: span, span, tone };
    one.x = x;
    one.y = y;
    one.h = h;
    one.vx = Math.sin(way) * speed;
    one.vy = -Math.cos(way) * speed;
    one.vh = rise;
    one.size = size;
    one.life = one.span = span;
    one.tone = tone;
    sparks.push(one);
  };
  /** All around, or in a fan of `spread` radians around `way`. */
  const burst = (count: number, x: number, y: number, speed: number, size: number, tone: Tone, way = 0, spread = 2 * Math.PI) => {
    for (let i = 0; i < count; i++) {
      const aim = way + ((i + random()) / count - 0.5) * spread;
      spark(x, y, aim, speed * (0.5 + random() * 0.7), 1 + random() * 3, size * (0.6 + random() * 0.8), 0.45 + random() * 0.25, tone);
    }
  };
  const wave = (x: number, y: number, from: number, to: number, span: number, tone: Tone) => waves.push({ x, y, from, to, life: span, span, tone });
  const shove = (way: number, strength: number) => {
    push = 1;
    pushX = Math.sin(way) * strength;
    pushY = -Math.cos(way) * strength;
  };

  const effects = {
    sparks,
    nudge,
    waves,
    labels,
    get clock() { return clock; },
    get roll() { return roll; },
    get pitch() { return pitch; },
    get kick() { return kick; },
    get squash() { return squash; },
    get edge() { return edge; },
    hear(event: GameEvent) {
      switch (event.type) {
        case 'shot':
          kick = 1;
          burst(3, event.x, event.y, 2.4, 0.09, 'flame', event.angle, 0.9);
          break;
        case 'cracked':
          burst(6 + event.size * 4, event.x, event.y, 2 + event.size, 0.1 + event.size * 0.035, event.kind);
          wave(event.x, event.y, 0.3 * event.size, 0.7 + event.size * 0.7, 0.35, event.kind);
          if (event.by === 'throw' || event.size === 3) shove(event.angle, 0.12);
          break;
        case 'dented':
          burst(6, event.x, event.y, 2.4, 0.12, 'hollow');
          break;
        case 'merged':
          burst(8, event.x, event.y, 1.6, 0.14, 'clay');
          wave(event.x, event.y, 1.8, 0.7, 0.35, 'clay');
          break;
        case 'opened':
          burst(20, event.x, event.y, 4, 0.15, 'hollow');
          burst(10, event.x, event.y, 2.6, 0.13, 'gold');
          wave(event.x, event.y, 0.4, event.surprise === 'pulse' ? 6 : 2.2, event.surprise === 'pulse' ? 0.7 : 0.45, 'gold');
          break;
        case 'hooked':
          burst(5, event.x, event.y, 1.8, 0.09, 'gold');
          wave(event.x, event.y, 0.6, 0.2, 0.25, 'gold');
          break;
        case 'grabbed':
          wave(event.x, event.y, 1, 0.4, 0.25, 'hull');
          break;
        case 'thrown':
          burst(6, event.x, event.y, 2, 0.1, 'hull');
          break;
        case 'cut':
          burst(4 + event.count * 2, event.x, event.y, 2.4, 0.1, 'gold');
          break;
        case 'delivered':
          burst(7, event.x, event.y, 2.4, 0.11, 'gold');
          // One label only, which grows with the row: two of them would lie over each other.
          gain = (event.row === 1 ? 0 : gain) + event.points;
          labels[0] = { x: game.lighthouse.x, y: game.lighthouse.y - 1, text: `+${gain}`, life: LABEL_TIME };
          break;
        case 'hit':
          squash = 1;
          burst(event.shield ? 12 : 20, event.x, event.y, 4, 0.13, event.shield ? 'ice' : 'hull');
          wave(event.x, event.y, 0.6, event.shield ? 2 : 2.6, 0.4, event.shield ? 'ice' : 'hull');
          shove(event.angle, 0.22);
          break;
        case 'shield':
          wave(game.ship.x, game.ship.y, 2, 0.9, 0.4, 'ice');
          break;
        case 'caught':
          if (game.smuggler) burst(16, game.smuggler.x, game.smuggler.y, 3.4, 0.13, 'gold');
          break;
        case 'crossed':
          edge = { side: event.side, at: event.side === 'left' || event.side === 'right' ? event.y : event.x, left: 1 };
          burst(8, event.x, event.y, 2.6, 0.09, 'ice');
          break;
        case 'launched':
          burst(10, game.ship.x, game.ship.y, 3, 0.13, 'flame', game.ship.angle + Math.PI, 1.2);
          break;
        case 'clear':
        case 'winning': {
          const { x, y } = game.lighthouse;
          for (let i = 0; i < 3; i++) wave(x, y, 0.3 + i * 0.5, 3 + i * 2, 0.7 + i * 0.25, 'gold');
          burst(event.type === 'winning' ? 44 : 26, x, y, 6, 0.17, 'gold');
          burst(14, x, y, 5, 0.15, 'hull');
          break;
        }
        case 'ready':
          sparks.length = waves.length = labels.length = 0;
          edge = null;
          [roll, pitch, squash, angle] = [0, 0, 0, game.ship.angle];
          break;
        default:
      }
    },
    update(dt: number) {
      clock += dt;
      const { ship } = game;
      const turn = dt > 0 ? turnTo(angle, ship.angle) / dt : 0;
      angle = ship.angle;
      // It leans into the turn, and to the side where it slides.
      const slide = ship.vx * Math.cos(ship.angle) + ship.vy * Math.sin(ship.angle);
      roll = approach(roll, Math.max(-0.6, Math.min(0.6, turn * 0.09 - slide * 0.05)), 9, dt);
      pitch = approach(pitch, ship.push * 0.22, 8, dt);
      kick = Math.max(0, kick - dt / KICK_TIME);
      squash = Math.max(0, squash - dt / SQUASH_TIME);
      push = Math.max(0, push - dt / NUDGE_TIME);
      const swing = Math.sin(push * Math.PI) * push;
      nudge.x = pushX * swing;
      nudge.y = pushY * swing;
      if (edge) {
        edge.left -= dt / EDGE_TIME;
        if (edge.left <= 0) edge = null;
      }
      puff -= dt;
      if (ship.push > 0.25 && puff <= 0 && game.phase === 'play') {
        // A heavy line makes a thicker smoke.
        puff = 0.045;
        const back = ship.angle + Math.PI;
        const way = back + (random() - 0.5) * 0.5;
        const size = 0.1 + (0.07 * game.line.length) / LONGEST + random() * 0.05;
        spark(ship.x + Math.sin(back) * 0.6, ship.y - Math.cos(back) * 0.6, way, 1.2 + ship.push * 1.6, 0.3, size, 0.4, 'flame');
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const one = sparks[i];
        one.life -= dt;
        if (one.life <= 0) {
          // The order between sparks does not show: the last one takes the place.
          const last = sparks.pop()!;
          if (last !== one) sparks[i] = last;
          spare.push(one);
          continue;
        }
        one.x += one.vx * dt;
        one.y += one.vy * dt;
        one.h += one.vh * dt;
        const slow = Math.exp(-2 * dt);
        one.vx *= slow;
        one.vy *= slow;
        one.vh -= 5 * dt;
      }
      grow(waves, dt);
      grow(labels, dt);
    },
  };
  return effects;
}

/** Radius of a wave now: fast, then slower. */
export const waveRadius = ({ from, to, life, span }: Wave): number => to + (from - to) * (life / span) ** 2;
