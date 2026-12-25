/**
 * What moves only on the screen: confetti, visitors who bow and fly home, squashes and recoil. Both views read it. It hears the
 * events of the rules, never answers them, and has its own random source.
 */
import { createRandom } from '../../core/random';
import { BOUQUET_REACH, type Game, POWERS } from './rules';
import type { GiantKind, Kind } from './waves';

/** Bit of paper, from the plane of the ships: `y` is its height above it. */
export interface Bit { x: number; y: number; d: number; vx: number; vy: number; vd: number; life: number; span: number; size: number; turn: number; tone: number }
/** A visitor on the way home. */
export interface Leaver { kind: Kind | GiantKind; x: number; d: number; age: number }

export const MOST_BITS = 150;
export const LEAVE_TIME = 1.5;
export const GIANT_LEAVE_TIME = 2.4;
export const SQUASH_TIME = 0.22;
export const RECOIL_TIME = 0.16;
/** Longer than any motion: what never happened is over. */
const LONG = 100;

export interface Show {
  readonly bits: Bit[];
  leavers: Leaver[];
  /** Seconds since the last rocket, the last lantern lost and the last hit on a giant. */
  launched: number;
  lost: number;
  struck: number;
  /** Way of the cart, from -1 to 1, softened: it leans, and its wheels turn. */
  lean: number;
  roll: number;
  /** Seconds since the last hit on a ship, by number. */
  squash: Map<number, number>;
  update(dt: number): void;
}

export const isGiant = (kind: Kind | GiantKind): kind is GiantKind => kind === 'carp' || kind === 'carousel' || kind === 'moon';

export function createShow(game: Game): Show {
  const random = createRandom(7);
  let next = 0;
  let cart = game.cart;
  let party = 0;

  const burst = (count: number, x: number, d: number, spread: number, tone: number | null = null) => {
    for (let i = 0; i < count; i++) {
      const bit = show.bits[next];
      next = (next + 1) % MOST_BITS;
      const angle = ((i + random()) / count) * 2 * Math.PI;
      const speed = spread * (0.4 + random() * 0.6);
      bit.x = x;
      bit.y = 0;
      bit.d = d;
      bit.vx = Math.sin(angle) * speed;
      bit.vy = Math.cos(angle) * speed + spread * 0.35;
      bit.vd = (random() - 0.5) * speed;
      bit.span = bit.life = 0.6 + random() * 0.5;
      bit.size = 0.17 + random() * 0.14;
      bit.turn = random() * 6;
      bit.tone = tone ?? Math.floor(random() * 8);
    }
  };

  const show: Show = {
    bits: Array.from({ length: MOST_BITS }, () => ({ x: 0, y: 0, d: 0, vx: 0, vy: 0, vd: 0, life: 0, span: 1, size: 0, turn: 0, tone: 0 })),
    leavers: [],
    launched: LONG, lost: LONG, struck: LONG,
    lean: 0, roll: 0,
    squash: new Map(),
    update(dt) {
      show.launched += dt;
      show.lost += dt;
      show.struck += dt;
      for (const [id, age] of show.squash) {
        if (age > SQUASH_TIME) show.squash.delete(id);
        else show.squash.set(id, age + dt);
      }
      for (const event of game.events) {
        switch (event.type) {
          case 'launch': show.launched = 0; break;
          case 'hit':
            show.squash.set(event.id, 0);
            if (event.hits > 0) burst(5, event.x, event.d, 3);
            else {
              burst(event.kind === 'golden' ? 30 : event.kind === 'big' ? 24 : 12, event.x, event.d, event.kind === 'golden' ? 7 : 5, event.kind === 'golden' ? 6 : null);
              if (show.leavers.length < 8) show.leavers.push({ kind: event.kind, x: event.x, d: event.d, age: 0 });
            }
            break;
          case 'giant-hit':
            show.struck = 0;
            burst(event.hits === 0 ? 18 : 6, event.x, event.d - 1, 5);
            break;
          case 'giant-out':
            for (let i = -2; i <= 2; i++) burst(14, event.x + i * 1.7, event.d - 1, 7);
            show.leavers.push({ kind: event.giant, x: event.x, d: event.d, age: 0 });
            break;
          case 'blocked': burst(3, event.x, event.d - 1.6, 2, 6); break;
          case 'crumble': burst(6, event.x, 3, 2.5); break;
          case 'lost':
            show.lost = 0;
            burst(8, event.x, 0, 2.5, 6);
            break;
          case 'caught': burst(10, event.x, 0, 3.5, POWERS.indexOf(event.power)); break;
          case 'bouquet':
            for (let i = 0; i < 6; i++) burst(8, event.x + Math.sin(i) * BOUQUET_REACH * 0.5, event.d + Math.cos(i) * 2, 7, i);
            break;
          default:
        }
      }
      if (game.phase === 'winning') {
        party -= dt;
        if (party <= 0) {
          party = 0.22;
          burst(12, (random() - 0.5) * 11, 5 + random() * 12, 6);
        }
      }
      const speed = dt > 0 ? (game.cart - cart) / dt : 0;
      cart = game.cart;
      show.roll += speed * dt;
      show.lean += (Math.max(-1, Math.min(1, speed / 10)) - show.lean) * (1 - Math.exp(-10 * dt));
      for (const bit of show.bits) {
        if (bit.life <= 0) continue;
        bit.life -= dt;
        // Paper: thrown fast, soon held by the air, then it floats down.
        const drag = Math.exp(-3.2 * dt);
        bit.vx *= drag;
        bit.vd *= drag;
        bit.vy = bit.vy * drag - 5 * dt;
        bit.x += bit.vx * dt;
        bit.y += bit.vy * dt;
        bit.d += bit.vd * dt;
        bit.turn += dt * 9;
      }
      for (const leaver of show.leavers) leaver.age += dt;
      show.leavers = show.leavers.filter(({ kind, age }) => age < (isGiant(kind) ? GIANT_LEAVE_TIME : LEAVE_TIME));
    },
  };
  return show;
}
