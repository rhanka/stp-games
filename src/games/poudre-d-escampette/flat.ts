/** The mountain seen from above, for a device without 3D and for whoever likes a map. The skier goes down the picture. */
import { withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { VIEW } from './controls';
import { paint } from './hero3d';
import { clamp } from './maths';
import type { Mode, Play } from './mode';
import type { HeroId, Ride } from './rules';
import type { Hour } from './sky';
import { BRIDGE, chamoisX, PIECE, ROAD, TUNNEL } from './slope';

/** Units for a metre in the upright box, and where the skier stands from the top. */
const SCALE = 9.4;
const FOOT = 0.27;
const ROW = 4;
/** Drawn above and below the box, for a page that is higher: the run has no end there. */
const BLEED = 130;

const [INK, WHITE, PINE, PINE2, TRUNK, ROCK, ICE, ROAD_GREY, RED, BLUE, PINK, GOLD, ORANGE, BROWN, TEAL] =
  [0x1d2748, 0xffffff, 0x1c6655, 0x2f8a6b, 0x5b3d2f, 0x8b94a8, 0xa9dcf3, 0x676e7d, 0xff3b4e, 0x2468f2, 0xff4f7b, 0xffcf3a, 0xff8a1f, 0x9b6238, 0x1fb6c4].map(paint);
const COATS: Readonly<Record<HeroId, readonly Color[]>> = {
  noisette: [0xffb21f, 0x17b8a6, 0xff3f6e].map(paint), nox: [0x2b2d5b, 0xf07a2b, 0x7a3cff].map(paint),
  louis: [0xe23b34, 0x7a5236, 0xc07a3a].map(paint), fondue: [0xb04fc4, 0xeef0f6, 0xff7a2e].map(paint),
};
const HOURS: Readonly<Record<Hour, readonly [land: Color, run: Color, lane: Color]>> = {
  morning: [paint(0xdce9f8), paint(0xf6faff), paint(0xe9f2fc)], evening: [paint(0xf0cfd9), paint(0xffebe6), paint(0xfaddde)],
  night: [paint(0x2c3f78), paint(0x4c66ab), paint(0x4259a0)], storm: [paint(0xc4d1e2), paint(0xe2eaf4), paint(0xd5e0ee)],
};

const [GORGE, RAMP, GHOST] = [paint(0x5b7fb8), withAlpha(paint(0xb7cdee), 0.9), withAlpha(paint(0x5dbdee), 0.65)];

export interface Flat {
  fit(width: number, height: number): void;
  /** Outline of the snow where one can ski. */
  field(): readonly number[];
  draw(r: Renderer, ride: Ride, hour: Hour, play: Play | null, clock: number, mode?: Mode): void;
}

export function createFlat(): Flat {
  let [width, height] = [VIEW.width, VIEW.height];
  const quad = [0, 0, 0, 0, 0, 0, 0, 0];
  return {
    fit(wide, high) {
      width = wide;
      height = high;
    },
    field() {
      const half = Math.min(width / 2, (34 * SCALE * height) / VIEW.height);
      return [width / 2 - half, 0, width / 2 + half, 0, width / 2 + half, height, width / 2 - half, height];
    },
    draw(r, { slope, rider, gone, door, time }, hour, play, clock) {
      const u = (SCALE * height) / VIEW.height;
      /** Size of the signs, which have no metres. */
      const z = u / SCALE;
      const [land, run, lane] = HOURS[hour];
      r.clear(land);
      const eye = slope.centre(rider.s + 8) * 0.5 + rider.x * 0.5;
      const X = (x: number) => width / 2 + (x - eye) * u;
      const Y = (s: number) => height * FOOT + (s - rider.s) * u;
      const first = Math.floor((rider.s - (height * FOOT + BLEED) / u - 2) / ROW);
      const last = Math.ceil((rider.s + (height * (1 - FOOT) + BLEED) / u) / ROW);
      /** A slice of the run, between two shares of its width. */
      const slice = (s: number, long: number, a: number, b: number, color: Color) => {
        const [c, d] = [slope.centre(s), slope.centre(s + long)];
        const [h, g] = [slope.half(s + 0.01), slope.half(s + long - 0.01)];
        quad[0] = X(c + a * h); quad[1] = Y(s); quad[2] = X(c + b * h); quad[3] = quad[1];
        quad[4] = X(d + b * g); quad[5] = Y(s + long) + 0.6; quad[6] = X(d + a * g); quad[7] = quad[5];
        r.poly(quad, color);
      };
      for (let i = first; i <= last; i++) {
        const s = i * ROW;
        const { idea } = slope.piece(Math.floor(s / PIECE));
        const at = s - Math.floor(s / PIECE) * PIECE;
        const ice = slope.snow(slope.centre(s + 2), s + 2) === 'ice';
        if (idea === 'p' && at >= BRIDGE.from - 1 && at < BRIDGE.to) r.rect(0, Y(s), width, ROW * u + 1, withAlpha(GORGE, hour === 'night' ? 0.35 : 0.8));
        slice(s, ROW, -1, 1, ice ? ICE : run);
        if (!ice) {
          slice(s, ROW, -0.62, -0.3, lane);
          slice(s, ROW, 0.05, 0.36, lane);
        }
        // What rises is light uphill and grey downhill.
        if (idea === 'b' || idea === 'm') {
          const rise = slope.soil(slope.centre(s), s + ROW) - slope.soil(slope.centre(s), s) + slope.plan.steep * ROW;
          slice(s, ROW, -1, 1, withAlpha(INK, clamp(-rise * 0.16, 0, 0.2)));
        }
      }
      const from = Math.floor((first * ROW) / PIECE);
      const to = Math.floor((last * ROW) / PIECE);
      for (let k = from; k <= to; k++) {
        const { idea, ramp, gate, things, herd } = slope.piece(k);
        const start = k * PIECE;
        if (idea === 'x') {
          r.rect(0, Y(start + ROAD.from), width, ROAD.long * u, ROAD_GREY);
          for (let i = -8; i <= 8; i++) r.rect(X(slope.centre(start) + i * 5), Y(start + ROAD.from + ROAD.long / 2) - 1.5, 2.4 * u, 3, WHITE);
          const bus = slope.centre(start + 25) + (k % 2 ? 1 : -1) * (slope.plan.half + 7);
          r.rect(X(bus) - 3.5 * u, Y(start + 22), 7 * u, 2.6 * u, GOLD, { radius: 5 });
          r.rect(X(bus) - 3 * u, Y(start + 22.6), 6 * u, 1.3 * u, WHITE, { radius: 3 });
        }
        if (k * PIECE === slope.length || k === 0) {
          const s = k === 0 ? 13 : slope.length;
          const [middle, half] = [slope.centre(s), slope.plan.half];
          for (let i = 0; i < 14; i++) for (let j = 0; j < 2; j++) r.rect(X(middle - half + (i * half) / 7), Y(s) + j * 6 * z, (half * u) / 7 + 0.5, 6 * z, (i + j) % 2 ? INK : WHITE);
        }
        if (ramp) {
          r.rect(X(ramp.x - ramp.half), Y(ramp.s), ramp.half * 2 * u, ramp.long * u, RAMP, { radius: 4 });
          r.rect(X(ramp.x - ramp.half), Y(ramp.s + ramp.long) - 6 * z, ramp.half * 2 * u, 7 * z, PINK, { radius: 3 });
        }
        if (gate) {
          const passed = k < door;
          const color = k % 2 ? RED : BLUE;
          for (const side of [-1, 1]) {
            r.rect(X(gate.x + side * gate.half) - (side < 0 ? 13 * z : 0), Y(gate.s) - 7 * z, 13 * z, 9 * z, passed ? withAlpha(color, 0.35) : color, { radius: 2 });
            r.circle(X(gate.x + side * gate.half), Y(gate.s), 3.4 * z, INK);
          }
          if (!passed) r.line(X(gate.x - gate.half), Y(gate.s), X(gate.x + gate.half), Y(gate.s), 2, withAlpha(color, 0.35));
        }
        for (let i = 0; i < things.length; i++) {
          const thing = things[i];
          const { kind, x, s, size } = thing;
          const [px, py] = [X(x), Y(s)];
          if (px < -40 || px > width + 40 || gone.has(thing)) continue;
          if (kind === 'pine') {
            r.circle(px + 5, py + 6, 1.9 * size * u, withAlpha(INK, 0.14));
            r.circle(px, py, 1.75 * size * u, PINE);
            r.circle(px, py, 1.2 * size * u, WHITE);
            r.circle(px, py, 0.95 * size * u, PINE2);
            r.circle(px, py, 0.4 * size * u, WHITE);
          } else if (kind === 'rock') {
            r.circle(px, py, 1.2 * size * u, ROCK);
            r.circle(px - 2, py - 2, 0.8 * size * u, WHITE);
          } else if (kind === 'snowman') {
            r.circle(px + 3, py + 4, 0.9 * size * u, withAlpha(INK, 0.18));
            r.circle(px, py, 0.85 * size * u, WHITE);
            r.circle(px, py, 0.85 * size * u, withAlpha(INK, 0.3), { stroke: 1.5 });
            r.circle(px, py, 0.42 * size * u, INK);
            r.line(px, py + 3, px, py + 0.9 * u, 3, ORANGE);
          } else if (kind === 'chalet') {
            r.rect(px - 2.6 * size * u, py - 2.3 * size * u, 5.2 * size * u, 4.6 * size * u, TRUNK, { radius: 3 });
            r.rect(px - 2.5 * size * u, py - 2.2 * size * u, 2.4 * size * u, 4.4 * size * u, WHITE, { radius: 3 });
            r.rect(px + 0.1 * size * u, py - 2.2 * size * u, 2.4 * size * u, 4.4 * size * u, lane, { radius: 3 });
          } else {
            if (kind === 'torch') r.circle(px, py, (15 + 2 * (r.reducedMotion ? 0 : Math.sin(clock * 11 + s))) * z, withAlpha(ORANGE, 0.3));
            r.circle(px, py, 3.6 * z, kind === 'torch' ? GOLD : x > slope.centre(s) ? RED : TEAL);
          }
        }
        for (let i = 0; i < herd.length; i++) {
          const one = herd[i];
          const [px, py] = [X(chamoisX(one, time)), Y(one.s)];
          const way = Math.cos(time * one.pace + one.turn) > 0 ? 1 : -1;
          r.rect(px - 0.7 * u, py - 0.3 * u, 1.4 * u, 0.6 * u, BROWN, { radius: 5 });
          r.circle(px + way * 0.8 * u, py, 0.32 * u, BROWN);
          for (const side of [-1, 1]) r.line(px + way * 0.8 * u, py + side * 2, px + way * 0.45 * u, py + side * 5, 2, INK);
        }
        if (idea === 'u') {
          for (let at = TUNNEL.from + 2; at < TUNNEL.to; at += ROW) slice(start + at, ROW, -1.2, 1.2, withAlpha(ICE, at % 8 < 4 ? 0.5 : 0.32));
        }
      }
      if (play?.ghost && !play.ghost.done) {
        r.circle(X(play.ghost.x), Y(play.ghost.s), 0.7 * u, GHOST);
        r.circle(X(play.ghost.x), Y(play.ghost.s), 0.35 * u, withAlpha(WHITE, 0.8));
      }
      const high = Math.max(0, rider.y - slope.ground(rider.x, rider.s));
      drawSkier(r, rider.hero, X(rider.x), Y(rider.s), u * (1 + Math.min(1, high * 0.12)), rider.heading, play ? rider.spin + rider.flip : 0, rider.fall, high * u * 0.35, rider.edge);
      if (rider.spray > 0.25 && !r.reducedMotion) for (let i = 0; i < 5; i++) {
        const t = (clock * 3 + i * 0.2) % 1;
        r.circle(X(rider.x) - (rider.edge * t * 26 + Math.sin(i * 9) * 5) * z, Y(rider.s) - t * 26 * z, (2 + 6 * t) * z, withAlpha(WHITE, 0.7 * (1 - t)));
      }
      const ball = play?.ball;
      if (ball) {
        const size = ball.size * u;
        r.circle(X(ball.x) + 6, Y(ball.s) + 8, size, withAlpha(INK, 0.2));
        r.circle(X(ball.x), Y(ball.s), size, WHITE);
        r.circle(X(ball.x), Y(ball.s), size, withAlpha(INK, 0.35), { stroke: 2 });
        for (let i = 0; i < 6; i++) {
          const roll = Math.sin(ball.roll + i * 1.7);
          r.circle(X(ball.x) + Math.sin(i * 2.4) * size * 0.6, Y(ball.s) + roll * size * 0.7, size * 0.16, i < ball.taken ? [INK, PINE2, RED, BROWN, TRUNK][i % 5] : lane);
        }
      }
    },
  };
}

/** From above: skis, coat, hat. `up`: how far its shadow is. */
export function drawSkier(r: Renderer, hero: HeroId, x: number, y: number, u: number, heading: number, turn: number, fall: number, up: number, edge: number): void {
  const [coat, hat, gear] = COATS[hero];
  // Larger than life, with a dark edge: it is found at once on the snow.
  u *= 1.5;
  r.circle(x + up + 2, y + up + 3, 0.7 * u, withAlpha(INK, 0.22));
  if (fall > 0) {
    const size = (0.6 + 0.5 * Math.min(1, fall * 2)) * u;
    r.circle(x, y, size, WHITE);
    r.circle(x, y, size, withAlpha(INK, 0.3), { stroke: 2 });
    r.circle(x + Math.sin(fall * 14) * size * 0.8, y + Math.cos(fall * 14) * size * 0.8, 0.3 * u, hat);
    r.circle(x - Math.sin(fall * 14) * size * 0.8, y - Math.cos(fall * 14) * size * 0.8, 0.22 * u, gear);
    return;
  }
  const way = heading + turn;
  const [sin, cos] = [Math.sin(way), Math.cos(way)];
  const place = (across: number, along: number, draw: (px: number, py: number) => void) => draw(x + (cos * across + sin * along) * u, y + (cos * along - sin * across) * u);
  if (hero === 'fondue') r.circle(x, y, 0.85 * u, gear);
  else for (const side of hero === 'nox' ? [0] : [-0.27, 0.27]) {
    place(side, -0.9, (ax, ay) => place(side, 1, (bx, by) => r.line(ax, ay, bx, by, (hero === 'nox' ? 0.42 : 0.2) * u, gear)));
  }
  place(-0.55, 0.15, (ax, ay) => place(0.55, 0.15, (bx, by) => r.line(ax, ay, bx, by, 0.28 * u, coat)));
  r.circle(x, y, 0.5 * u + 2, INK);
  r.circle(x, y, 0.5 * u, coat);
  place(edge * 0.2, 0.08, (px, py) => {
    r.circle(px, py, 0.36 * u, hat);
    r.circle(px, py, 0.14 * u, WHITE);
  });
}
