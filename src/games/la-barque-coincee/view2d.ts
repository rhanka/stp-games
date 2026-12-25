import { hex, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { Point2 } from '../../gl3d/shapes';
import type { Shown } from '../../tiles/game';
import type { Grid, Room } from '../../tiles/layout';
import { BEYOND, ease, hash } from '../../tiles/numbers';
import type { Harbour } from './rules';

export const C = {
  sea: hex(0x207f98), night: hex(0x133653), pool: hex(0x49b9ca), deep: hex(0x21849b),
  ink: hex(0x102236), foam: hex(0xd6fffa), sail: hex(0xfff9dd), red: hex(0xe33925),
  gold: hex(0xffcf49), wood: hex(0x975431), deck: hex(0xefaf66), rock: hex(0x374556),
  stone: [hex(0xb7aba0), hex(0xd5c8af)], paint: [hex(0x13695f), hex(0x374a88), hex(0x863d5a)],
};
export const rim = 0.32;
export function hull(length: number): Point2[] {
  const a = length / 2 - 0.06;
  return [[-a,-0.24],[-a+0.16,-0.37],[a-0.48,-0.37],[a-0.2,-0.24],[a,0],
    [a-0.2,0.24],[a-0.48,0.37],[-a+0.16,0.37],[-a,0.24]];
}

export function poses(h: Harbour, s: Shown, still: boolean) {
  const held = h.at(s.to, s.pull?.cell ?? s.chosen);
  const bump = s.bump && !still ? Math.max(0, 1 - (s.time - s.bump.time) / 0.28) : 0;
  // A fast release may have carried the entire hull past the picked square.
  let bumped = bump && s.bump ? h.at(s.to, s.bump.cell) : -1;
  if (bumped < 0 && bump && s.bump) bumped = h.at(s.from, s.bump.cell);
  return h.boats.map(({ length, vertical, lane }, i) => {
    const hero = i === 0;
    const sail = hero && s.joy >= 0 ? 3.4 * ease(still ? 1 : Math.min(1, s.joy * 1.35)) : 0;
    const delta = +s.to[i] - +s.from[i];
    const pull = held === i && s.pull ? s.pull.offset : 0;
    const at = +s.to[i] + length / 2 + pull + sail - (still ? 0 : delta * (1 - s.t) ** 2);
    const wake = still ? 0 : Math.sign(pull || (sail && sail < 3.4 ? 1 : s.t < 1 ? delta : 0));
    const ring = bumped === i ? bump : 0;
    return {
      x: vertical ? lane + 0.5 : at, y: vertical ? at : lane + 0.5,
      length, vertical, hero, wake, ring, selected: i === held && s.joy < 0,
      paint: hero ? C.red : C.paint[i % 3],
    };
  });
}
export type Pose = ReturnType<typeof poses>[number];

export function buoy(r: Renderer, x: number, y: number, size: number, won: boolean) {
  r.circle(x, y, size * 0.88, C.ink);
  r.circle(x, y, size * 0.76, won ? C.red : C.rock);
  if (!won) return;
  for (const side of [-1, 1]) {
    r.line(x, y, x + side * size * 0.66, y, size * 0.32, C.sail);
    r.line(x, y, x, y + side * size * 0.66, size * 0.32, C.sail);
  }
  r.circle(x, y, size * 0.37, C.ink);
}

// Harbours are at most nine squares on each side.
const ripples = Array.from({ length: 81 }, (_, i) => 0.16 + hash(i) * 0.6);
const glints = Array.from({ length: 130 }, (_, i) => ({
  u: hash(i), v: hash(i * 71), length: 18 + 8 * Math.sin(i),
}));

export function sea(r: Renderer, _s: Shown, rooms: readonly Room[] | null) {
  r.clear(r.theme.dark ? C.night : C.sea);
  for (const { u, v, length } of glints) {
    const x = u * r.width, y = v * (r.height + 2 * BEYOND) - BEYOND;
    r.line(x, y, x + length, y, 2, withAlpha(C.foam, 0.22));
  }
  if (rooms) {
    for (const { x, y } of rooms) buoy(r, x, y, 18, true);
  } else for (const x of [34, r.width - 34]) buoy(r, x, 22, 18, true);
}

function boat(r: Renderer, p: Pose, x: number, y: number, k: number) {
  const at = (u: number, v: number) => p.vertical ? [x-v*k,y+u*k] as const : [x+u*k,y+v*k] as const;
  const line = (a: number,b: number,c: number,d: number,w: number,color: Color) => r.line(...at(a,b), ...at(c,d), k*w, color);
  const shell = (scale: number, color: Color) => r.poly(hull(p.length).flatMap(([a,b]) => at(a*scale,b*scale)), color);
  if (p.wake) for (const side of [-1,1]) line(-p.wake*(p.length/2-0.3),0,-p.wake*(p.length/2+0.25),side*0.44,0.04,C.foam);
  if (p.ring) r.circle(x,y,k*(0.78-p.ring*0.35),withAlpha(C.foam,p.ring),{stroke:2});
  if (p.selected) shell(1.085, C.gold);
  shell(1,C.ink);
  shell(0.94,p.paint);
  shell(0.80,p.hero ? C.red : C.deck);
  if (p.hero) {
    line(-0.21,-0.35,-0.21,0.31,0.065,C.ink);
    r.poly([...at(-0.16,-0.32),...at(0.53,0.22),...at(-0.16,0.22)],C.sail);
    r.poly([...at(-0.23,-0.34),...at(-0.66,-0.21),...at(-0.23,-0.09)],C.gold);
    for (const side of [-1,1]) line(0.57,0.21*side,0.77,0,0.055,C.sail);
  } else if (p.length === 2) {
    for (const side of [-1,1]) {
      line(-0.55,side*0.2,0.47,-side*0.19,0.065,C.wood);
      line(-0.56,side*0.2,-0.38,side*0.14,0.12,C.ink);
    }
  } else for (const u of [-0.8,-0.12,0.56]) {
    line(u,-0.055,u,0.055,0.42,C.wood);
    line(u-0.13,-0.16,u+0.13,0.16,0.055,C.deck);
    line(u+0.13,-0.16,u-0.13,0.16,0.055,C.deck);
  }
}

export function flat(r: Renderer, s: Shown, { x,y,size:k }: Grid, h: Harbour) {
  const { width:w, height:d, tiles } = h.board;
  const gate = h.boats[0].lane;
  const slab = (a:number,b:number,c:number,e:number,color:Color) =>
    r.rect(x+a*k,y+b*k,c*k,e*k,color,{radius:k*0.04});
  slab(0,0,w,d,r.theme.dark ? C.deep : C.pool);
  for (let i=0;i<w;i++) for (const b of [-rim,d]) slab(i,b,0.98,rim,C.stone[i%2]);
  for (let j=0;j<d;j++) for (const a of [-rim,w]) {
    if (a === w && j === gate) continue;
    slab(a,j,rim,0.98,C.stone[j%2]);
  }
  for (let i=0;i<tiles.length;i++) {
    const a = i%w, b = Math.floor(i/w);
    slab(a+0.01,b+0.01,0.98,0.98,withAlpha(C.ink,0.09));
    if (tiles[i] === '#') {
      slab(a+0.1,b+0.12,0.8,0.76,C.rock);
      r.circle(x+(a+0.5)*k,y+(b+0.5)*k,0.19*k,C.sail,{stroke:3});
    } else slab(a+0.14,b+ripples[i],0.22,0.035,withAlpha(C.foam,0.53));
  }
  for (const side of [-1,1]) {
    const a=x+(w+0.16)*k, b=y+(gate+0.5)*k;
    if (r.theme.dark) r.circle(a,b+side*0.68*k,0.49*k,withAlpha(C.gold,0.65),{halo:true});
    r.circle(a,b+side*0.68*k,0.15*k,C.ink);
    r.circle(a,b+side*0.68*k,0.105*k,C.gold);
    r.line(a-0.1*k,b+side*0.18*k,a+0.1*k,b,0.065*k,C.sail);
  }
  for (const p of poses(h,s,r.reducedMotion)) boat(r,p,x+p.x*k,y+p.y*k,k);
}
