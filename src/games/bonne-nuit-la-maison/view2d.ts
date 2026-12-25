import type { GameShape } from '../../core/contract';
import { hex } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { flatEye } from '../../tiles/eye';
import { type Layout, layoutOf } from '../../tiles/layout';
import { ease, hash } from '../../tiles/numbers';
import { awake, type House } from './rules';

export type Ink = [number, number, number, number];
export function writeMix(out: Ink, a: Color, b: Color, amount: number): Ink {
  out[0] = a[0] + (b[0] - a[0]) * amount;
  out[1] = a[1] + (b[1] - a[1]) * amount;
  out[2] = a[2] + (b[2] - a[2]) * amount;
  out[3] = a[3] + (b[3] - a[3]) * amount;
  return out;
}
export function writeAlpha(out: Ink, color: Color, alpha: number): Ink {
  out[0] = color[0];
  out[1] = color[1];
  out[2] = color[2];
  out[3] = alpha;
  return out;
}

const glassInks: Ink[] = Array.from({ length: 25 }, (): Ink => [0, 0, 0, 1]);
const lampInks: Ink[] = Array.from({ length: 25 }, (): Ink => [0, 0, 0, 1]);
const haloInk: Ink = [0, 0, 0, 1];
const lampHaloInk: Ink = [0, 0, 0, 1];
const lampInk: Ink = [0, 0, 0, 1];
const pose = { gap: 0, light: 0, yawn: 0 };
const brickOpt = { radius: 3 };
const roofOpt = { radius: 0 };
const tileOpt = { radius: 0 };
const paneOpt = { radius: 0 };
const hintOuter = { stroke: 8 };
const hintInner = { stroke: 4 };
const lampOuter = { radius: 6 };
const lampInner = { radius: 5 };
const flatFolds = [0.13, 0.6] as const;
const kite = Array<number>(8).fill(0);

function drawSmallStar(r: Renderer, x: number, y: number, size: number, color: Color) {
  kite[0] = x;
  kite[1] = y;
  for (let i = 0; i < 10; i += 2) {
    const a = ((i - 1) * Math.PI) / 5;
    const b = (i * Math.PI) / 5;
    const c = ((i + 1) * Math.PI) / 5;
    kite[2] = x + Math.sin(a) * size * 0.5;
    kite[3] = y - Math.cos(a) * size * 0.5;
    kite[4] = x + Math.sin(b) * size;
    kite[5] = y - Math.cos(b) * size;
    kite[6] = x + Math.sin(c) * size * 0.5;
    kite[7] = y - Math.cos(c) * size * 0.5;
    r.poly(kite, color);
  }
}

export const C = {
  // Static changes keep the cloth and glass close in luminance (|dL| < 0.04).
  quietGlass: hex(0x8f714c), quietCloth: hex(0x686790),
  sky: hex(0x575786), night: hex(0x242342), hills: hex(0x343457), hedge: hex(0x224655),
  wall: hex(0xd88970), brick: hex(0xb96961), roof: hex(0x813849), tile: hex(0xed8161),
  wood: hex(0x44283a), milk: hex(0xffedcc), ink: hex(0x20172b), fur: hex(0xb56342),
  light: hex(0xffd87a), cloth: hex(0x34406b), fold: hex(0x6779a6), mint: hex(0x9cfff4),
};

// Compact 16:9 landscape uses the large thumb controls even with no side overlay.
export function layoutFor(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  if (shape.wide && shape.over.left <= 0 && shape.width > 1.7 * shape.height && shape.width <= 2.1 * shape.height) {
    return layoutOf({ ...shape, over: { left: 0.36 * shape.height, right: shape.over.right } });
  }
  return layoutOf(shape);
}

export function facade(layout: Layout, h: House) {
  const { width, height } = h.board;
  const b = layout.board;
  // Smallest roof margin that puts the 1280 x 720 flat share above 0.45 (487^2 / (974.48 * 540) = 0.4507).
  const roof = layout.wide ? 45 : 18;
  const rim = layout.wide ? 0.2 : 0.14;
  return flatEye({ board: { ...b, y: b.y + roof, height: b.height - roof } }, width, height, { rim, high: 0 });
}
export type Front = ReturnType<typeof facade>;

// The rules never wait for a curtain. Each window allows at most two light
// reversals per second, with or without reduced motion.
export function evening(h: House, initial: number) {
  const n = h.board.tiles.length;
  const open = Array.from(h.board.tiles, (_, i) => Number(awake(initial, i)));
  const quiet = open.slice();
  const dir = Array<number>(n).fill(0);
  const prev = Array<number>(n).fill(-1);
  const last = Array<number>(n).fill(-1);
  const qDir = Array<number>(n).fill(0);
  const qPrev = Array<number>(n).fill(-1);
  const qLast = Array<number>(n).fill(-1);
  let value = initial;
  let now = 0;
  const canTurn = (i: number, want: number, d: number[], p: number[], l: number[]) => {
    if (want === d[i]) return true;
    if (now - p[i] < 1) return false;
    p[i] = l[i];
    l[i] = now;
    d[i] = want;
    return true;
  };
  return {
    get state() { return value; },
    set state(next: number) {
      value = next;
      for (const i of h.windows) {
        const target = Number(awake(value, i));
        if (target !== quiet[i] && canTurn(i, target ? 1 : -1, qDir, qPrev, qLast)) quiet[i] = target;
      }
    },
    rest: 0,
    update(dt: number) {
      now += dt;
      for (const i of h.windows) {
        const target = Number(awake(value, i));
        const distance = target - open[i];
        if (distance && canTurn(i, Math.sign(distance), dir, prev, last)) {
          open[i] += Math.sign(distance) * Math.min(Math.abs(distance), dt / 0.72);
        }
        if (target !== quiet[i] && canTurn(i, target ? 1 : -1, qDir, qPrev, qLast)) quiet[i] = target;
      }
      this.rest = Math.min(1, this.rest + dt / 1.5);
    },
    room(i: number, still: boolean, out = { gap: 0, light: 0, yawn: 0 }) {
      const lit = awake(value, i);
      const t = still ? quiet[i] : open[i];
      out.gap = ease(Math.min(1, t * 1.32));
      out.light = ease(t);
      out.yawn = !lit && t > 0.5 ? Math.sin((1 - t) * Math.PI * 2) : 0;
      return out;
    },
    get closed() {
      return h.windows.every(i => open[i] === 0 && quiet[i] === 0);
    },
    finish(still: boolean) {
      return value ? 0 : still ? 1 : ease(Math.min(1, Math.max(0, (this.rest - 0.38) * 2)));
    },
  };
}
export type Evening = ReturnType<typeof evening>;

export function drawFlat(r: Renderer, eye: Front, h: House, s: Evening) {
  const sky = r.theme.dark ? C.night : C.sky;
  r.clear(sky);
  const { x, y, size: u } = eye.grid;
  const { width, height } = h.board;
  const foot = y + height * u;
  for (let i = 0; i < 68; i++) r.circle(hash(i * i + 5) * r.width, hash(i + 8) * (foot + 160) - 160, 1 + hash(i * 9) * 2, C.milk);
  for (let i = -2; i < r.width / 50 + 3; i++) {
    r.circle(i * 50, foot, 95 + hash(i) * 85, C.hills);
    r.circle(i * 50, foot + 15, 42 + hash(i + 8) * 40, C.hedge);
  }
  r.rect(-500, foot, r.width + 1000, 800, C.hedge);
  roofOpt.radius = u * 0.06;
  tileOpt.radius = u * 0.06;
  paneOpt.radius = u * 0.03;
  for (let col = 0; col < width; col++) {
    const left = x + col * u;
    const top = y + (h.board.tiles[col] === '#' ? u : 0);
    r.rect(left - 0.08*u, top - 0.1*u, 1.16*u, foot - top + 0.24*u, C.wall);
    for (let row = 0; row < height; row++) if (y + row*u >= top) {
      r.rect(left + 0.05*u, y + row*u - 0.045*u, 0.28*u, 0.08*u, C.brick, brickOpt);
    }
    if (col === 0) {
      const cap = Math.max(0, top - 0.53*u);
      r.rect(left + 0.24*u, cap + 0.02*u, 0.26*u, top - 0.07*u - (cap + 0.02*u), C.brick);
      r.rect(left + 0.19*u, cap, 0.36*u, 0.09*u, C.wood);
    }
    r.rect(left - 0.14*u, top - 0.34*u, 1.28*u, 0.36*u, C.roof, roofOpt);
    for (let j = 0; j < 5; j++) r.rect(left + j*u/5, top - 0.31*u, 0.19*u, 0.23*u, C.tile, tileOpt);
  }
  for (const i of h.windows) {
    const cx = x + (i % width + 0.5) * u;
    const cy = y + (Math.floor(i / width) + 0.5) * u;
    const { gap, light, yawn } = s.room(i, r.reducedMotion, pose);
    r.rect(cx - 0.43*u, cy - 0.43*u, 0.86*u, 0.87*u, C.wood, paneOpt);
    // Avoid reusing a single mutated colour buffer across windows, which breaks recorded draw calls.
    const glassEnd = r.reducedMotion ? C.quietGlass : C.light;
    const glass = light === 0 ? C.fold : light === 1 ? glassEnd : writeMix(glassInks[i % glassInks.length], C.fold, glassEnd, light);
    r.rect(cx - 0.38*u, cy - 0.38*u, 0.76*u, 0.76*u, glass, paneOpt);
    if (gap) {
      const drop = (1-light)*0.12;
      r.rect(cx - 0.012*u, cy - 0.38*u, 0.024*u, (0.09+drop)*u, C.wood, paneOpt);
      const lamp = light === 0 ? C.wood : light === 1 ? C.milk : writeMix(lampInks[i % lampInks.length], C.wood, C.milk, light);
      r.circle(cx, cy + (-0.285+drop)*u, 0.063*u, lamp);
      for (let side = -1; side <= 1; side += 2) {
        r.circle(cx + side*0.135*u, cy - 0.12*u, 0.09*u, C.fur);
        r.circle(cx + side*0.135*u, cy - 0.12*u, 0.05*u, C.milk);
      }
      r.circle(cx, cy + 0.27*u, 0.2*u, C.hedge);
      r.circle(cx, cy + 0.04*u, 0.205*u, C.fur);
      r.circle(cx, cy + 0.12*u, 0.113*u, C.milk);
      for (let side = -1; side <= 1; side += 2) {
        if (yawn > 0.25) r.rect(cx + (side*0.09 - 0.04)*u, cy, 0.08*u, 0.025*u, C.ink, paneOpt);
        else r.circle(cx + side*0.09*u, cy, 0.03*u, C.ink);
        r.circle(cx + side*0.18*u, cy + 0.32*u, 0.067*u, C.fur);
      }
      r.circle(cx, cy + 0.1*u, 0.03*u, C.ink);
      r.circle(cx, cy + 0.165*u, (0.012 + 0.048*yawn)*u, C.ink);
    }
    const w = 0.39 - gap*0.31;
    const cloth = r.reducedMotion ? C.quietCloth : C.cloth;
    for (let k = 0; k < 2; k++) {
      const left = k ? 0.39 - w : -0.39;
      r.rect(cx + left*u, cy - 0.39*u, w*u, 0.78*u, cloth, paneOpt);
      for (const f of flatFolds) r.rect(cx + (left + w*f)*u, cy - 0.38*u, w*0.24*u, 0.74*u, C.fold, paneOpt);
    }
    r.rect(cx - 0.46*u, cy + 0.36*u, 0.92*u, 0.085*u, C.milk, paneOpt);
  }
}

// Shared marks stay on the glass in either view. A crescent marks a nursery.
export function marks(r: Renderer, eye: Front, h: House, s: Evening, aims: number[], hint: number, layout: Layout) {
  const { x: gx, y: gy, size: u } = eye.grid;
  const cols = h.board.width;
  let changed = 0;
  for (const a of aims) changed ^= h.change(a);
  for (const i of h.windows) {
    const x = gx + (i % cols + 0.5) * u;
    const y = gy + (Math.floor(i / cols) + 0.5) * u;
    if (!h.change(i)) {
      r.circle(x, y - u*0.32, u*0.165, C.ink);
      r.circle(x, y - u*0.32, u*0.125, C.milk);
      r.circle(x + u*0.048, y - u*0.36, u*0.098, C.ink);
    }
    if (aims.includes(i)) {
      if (h.change(i)) eye.outline(r, i);
      else {
        // Draw corner brackets on a held nursery so it looks distinct from a switch.
        const edge = u * 0.48;
        const arm = u * 0.18;
        for (let pass = 0; pass < 2; pass++) {
          const ink = pass ? C.milk : C.ink;
          const stroke = pass ? 2 : 5;
          for (let sx = -1; sx <= 1; sx += 2) {
            for (let sy = -1; sy <= 1; sy += 2) {
              const cx = x + sx * edge;
              const cy = y + sy * edge;
              r.line(cx, cy, cx - sx * arm, cy, stroke, ink);
              r.line(cx, cy, cx, cy - sy * arm, stroke, ink);
            }
          }
        }
      }
    } else if (awake(changed, i)) {
      for (let side = -1; side <= 1; side += 2) {
        const at = x + side*u*0.39;
        r.circle(at, y, u*0.087, C.ink);
        r.circle(at, y, u*0.059, C.mint);
      }
    }
    if (hint === i) {
      r.circle(x, y, u*0.38, C.ink, hintOuter);
      r.circle(x, y, u*0.38, C.light, hintInner);
      drawSmallStar(r, x, y + u*0.35, u*0.14, C.light);
    }
  }
  const end = s.finish(r.reducedMotion);
  const gap = layout.board.x - (layout.buttons.again.x + layout.buttons.again.width);
  const aside = layout.wide && layout.low && gap >= 70;
  const x = aside ? (layout.buttons.again.x + layout.buttons.again.width + layout.board.x) / 2
    : layout.wide && layout.low ? layout.buttons.again.x + layout.buttons.again.width / 2
    : layout.width - (layout.wide ? 55 : 36);
  const y = aside ? layout.buttons.again.y + layout.buttons.again.height / 2
    : layout.wide ? (layout.low ? layout.buttons.again.y - 44 : 190) : 31;
  r.circle(x, y, 31, writeAlpha(haloInk, C.milk, 0.08 + end*0.15));
  r.circle(x, y, 19 + end*5, C.milk);
  for (let side = -1; side <= 1; side += 2) {
    const at = x + side*7;
    r.line(at - 4*end, y, at + 4*end + 0.1, y, 4 - 2*end, C.wood);
  }
  if (end) {
    const bottom = aside ? layout.buttons.map.y + layout.buttons.map.height / 2
      : layout.wide ? (layout.low ? layout.buttons.again.y - 134 : 290) : 26;
    const lamp = layout.wide ? x : 36;
    r.circle(lamp, bottom, 26, writeAlpha(lampHaloInk, C.light, end*0.2));
    r.rect(lamp - 12, bottom - 16, 24, 34, C.wood, lampOuter);
    r.rect(lamp - 8, bottom - 12, 16, 24, writeMix(lampInk, C.cloth, C.light, end), lampInner);
  }
}
