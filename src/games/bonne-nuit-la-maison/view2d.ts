import { hex, mix, withAlpha } from '../../gl/color';
import type { Renderer } from '../../gl/types';
import { flatEye } from '../../tiles/eye';
import type { Layout } from '../../tiles/layout';
import { ease, hash } from '../../tiles/numbers';
import { drawStar } from '../../tiles/ui';
import { awake, type House } from './rules';

export const C = {
  // Static changes keep the cloth and glass close in luminance.
  quietGlass: hex(0xa78058), quietCloth: hex(0x575680),
  sky: hex(0x575786), night: hex(0x242342), hills: hex(0x343457), hedge: hex(0x224655),
  wall: hex(0xd88970), brick: hex(0xb96961), roof: hex(0x813849), tile: hex(0xed8161),
  wood: hex(0x44283a), milk: hex(0xffedcc), ink: hex(0x20172b), fur: hex(0xb56342),
  light: hex(0xffd87a), cloth: hex(0x34406b), fold: hex(0x6779a6), mint: hex(0x9cfff4),
};

export function facade(layout: Layout, h: House) {
  const { width, height } = h.board;
  const b = layout.board;
  const roof = layout.wide && !layout.low ? 32 : 0;
  return flatEye({ board: { ...b, y: b.y + roof, height: b.height - roof } }, width, height, { rim: 0.14, high: 0 });
}
export type Front = ReturnType<typeof facade>;

// The rules never wait for a curtain. Even a reversal starts at its present
// opening. A full change takes over half a second in either direction.
export function evening(h: House, initial: number) {
  const open = Array.from(h.board.tiles, (_, i) => Number(awake(initial, i)));
  return {
    state: initial, rest: 0,
    update(dt: number) {
      for (const i of h.windows) {
        const target = Number(awake(this.state, i));
        const distance = target - open[i];
        open[i] += Math.sign(distance) * Math.min(Math.abs(distance), dt / 0.72);
      }
      this.rest = Math.min(1, this.rest + dt / 1.5);
    },
    room(i: number, still: boolean) {
      const lit = awake(this.state, i);
      const t = still ? Number(lit) : open[i];
      return {
        gap: ease(Math.min(1, t * 1.32)),
        light: ease(t),
        yawn: !lit && t > 0.5 ? Math.sin((1 - t) * Math.PI * 2) : 0,
      };
    },
    finish(still: boolean) {
      return this.state ? 0 : still ? 1 : ease(Math.min(1, Math.max(0, (this.rest - 0.38) * 2)));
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
  for (let i = 0; i < 68; i++) drawStar(r, hash(i * i + 5) * r.width, hash(i + 8) * (foot + 160) - 160, 1 + hash(i * 9) * 2, C.milk);
  for (let i = -2; i < r.width / 50 + 3; i++) {
    r.circle(i * 50, foot, 95 + hash(i) * 85, C.hills);
    r.circle(i * 50, foot + 15, 42 + hash(i + 8) * 40, C.hedge);
  }
  r.rect(-500, foot, r.width + 1000, 800, C.hedge);
  for (let col = 0; col < width; col++) {
    const left = x + col * u;
    const top = y + (h.board.tiles[col] === '#' ? u : 0);
    r.rect(left - 0.08*u, top - 0.1*u, 1.16*u, foot - top + 0.24*u, C.wall);
    for (let row = 0; row < height; row++) if (y + row*u >= top) {
      r.rect(left + 0.05*u, y + row*u - 0.045*u, 0.28*u, 0.08*u, C.brick, { radius: 3 });
    }
    if (col === 0) {
      r.rect(left + 0.24*u, top - 0.51*u, 0.26*u, 0.44*u, C.brick);
      r.rect(left + 0.19*u, top - 0.53*u, 0.36*u, 0.09*u, C.wood);
    }
    r.rect(left - 0.14*u, top - 0.34*u, 1.28*u, 0.36*u, C.roof, { radius: u*0.06 });
    for (let j = 0; j < 5; j++) r.rect(left + j*u/5, top - 0.31*u, 0.19*u, 0.23*u, C.tile, { radius: u*0.06 });
  }
  for (const i of h.windows) {
    const box = eye.around(i);
    const cx = box.x + u/2, cy = box.y + u/2;
    const { gap, light, yawn } = s.room(i, r.reducedMotion);
    const rect = (a: number, b: number, w: number, d: number, color: typeof C.ink) =>
      r.rect(cx + a*u, cy + b*u, w*u, d*u, color, { radius: u*0.03 });
    const dot = (a: number, b: number, radius: number, color: typeof C.ink) =>
      r.circle(cx + a*u, cy + b*u, radius*u, color);
    rect(-0.43, -0.43, 0.86, 0.87, C.wood);
    rect(-0.38, -0.38, 0.76, 0.76, mix(C.fold, r.reducedMotion ? C.quietGlass : C.light, light));
    if (gap) {
      const drop = (1-light)*0.12;
      rect(-0.012, -0.38, 0.024, 0.09+drop, C.wood);
      dot(0, -0.285+drop, 0.063, mix(C.wood, C.milk, light));
      for (const side of [-1, 1]) {
        dot(side*0.135, -0.12, 0.09, C.fur);
        dot(side*0.135, -0.12, 0.05, C.milk);
      }
      dot(0, 0.27, 0.2, C.hedge);
      dot(0, 0.04, 0.205, C.fur);
      dot(0, 0.12, 0.113, C.milk);
      for (const side of [-1, 1]) {
        if (yawn > 0.25) rect(side*0.09 - 0.04, 0, 0.08, 0.025, C.ink);
        else dot(side*0.09, 0, 0.03, C.ink);
        dot(side*0.18, 0.32, 0.067, C.fur);
      }
      dot(0, 0.1, 0.03, C.ink);
      dot(0, 0.165, 0.012 + 0.048*yawn, C.ink);
    }
    const w = 0.39 - gap*0.31;
    for (const left of [-0.39, 0.39-w]) {
      rect(left, -0.39, w, 0.78, r.reducedMotion ? C.quietCloth : C.cloth);
      for (const f of [0.13, 0.6]) rect(left + w*f, -0.38, w*0.24, 0.74, C.fold);
    }
    rect(-0.46, 0.36, 0.92, 0.085, C.milk);
  }
}

// Shared marks stay on the glass in either view. A crescent marks a nursery.
export function marks(r: Renderer, eye: Front, h: House, s: Evening, aims: number[], hint: number, layout: Layout) {
  const { size: u } = eye.grid;
  for (const i of h.windows) {
    const box = eye.around(i);
    const x = box.x + u/2, y = box.y + u/2;
    if (!h.change(i)) {
      r.circle(x, y - u*0.32, u*0.165, C.ink);
      r.circle(x, y - u*0.32, u*0.125, C.milk);
      r.circle(x + u*0.048, y - u*0.36, u*0.098, C.ink);
    }
    if (aims.includes(i)) eye.outline(r, i);
    else if (aims.some(a => awake(h.change(a), i) || (!h.change(a) && awake(h.change(i), a)))) {
      for (const side of [-1, 1]) {
        const at = x + side*u*0.39;
        r.circle(at, y, u*0.087, C.ink);
        r.circle(at, y, u*0.059, C.mint);
      }
    }
    if (hint === i) {
      r.circle(x, y, u*0.38, C.ink, { stroke: 8 });
      r.circle(x, y, u*0.38, C.light, { stroke: 4 });
      drawStar(r, x, y + u*0.35, u*0.14, C.light);
    }
  }
  const end = s.finish(r.reducedMotion);
  const x = layout.width - (layout.wide ? 55 : 36);
  const y = layout.wide ? (layout.low ? layout.buttons.hint.y - 38 : 190) : 30;
  r.circle(x, y, 31, withAlpha(C.milk, 0.08 + end*0.15));
  r.circle(x, y, 19 + end*5, C.milk);
  for (const side of [-1, 1]) {
    const at = x + side*7;
    r.line(at - 4*end, y, at + 4*end + 0.1, y, 4 - 2*end, C.wood);
  }
  if (end) {
    const bottom = layout.wide ? layout.height - 65 : 26;
    const lamp = layout.wide ? x : 36;
    r.circle(lamp, bottom, 26, withAlpha(C.light, end*0.2));
    r.rect(lamp - 12, bottom - 16, 24, 34, C.wood, { radius: 6 });
    r.rect(lamp - 8, bottom - 12, 16, 24, mix(C.cloth, C.light, end), { radius: 5 });
  }
}
