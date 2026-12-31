import { hex, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { Shown } from '../../tiles/game';
import type { Grid, Room } from '../../tiles/layout';
import { BEYOND, ease, hash } from '../../tiles/numbers';
import { PLAISANCE, type BoatLook } from './boat-looks';
import type { BoatModel } from './boat-model';
import type { Harbour } from './rules';
import { basin, type waterForBoats, type WaterLine } from './water';
import type { Wake } from './wake';

export const C = {
  sea: hex(0x207f98), night: hex(0x133653), pool: hex(0x49b9ca), deep: hex(0x21849b),
  ink: hex(0x102236), foam: hex(0xd6fffa), sail: hex(0xfff9dd), red: hex(0xe33925),
  gold: hex(0xffcf49), wood: hex(0x975431), deck: hex(0xefaf66), rock: hex(0x374556),
  stone: [hex(0xb7aba0), hex(0xd5c8af)],
};
export const rim = 0.32;
export interface Pose {
  x: number;
  y: number;
  length: number;
  vertical: boolean;
  ring: number;
  selected: boolean;
}

export function poses(h: Harbour, s: Shown, still: boolean, result: Pose[] = []) {
  const held = h.at(s.to, s.pull?.cell ?? s.chosen);
  const bump = s.bump && !still ? Math.max(0, 1 - (s.time - s.bump.time) / 0.45) : 0;
  // A fast release may have carried the entire hull past the picked square.
  let bumped = bump && s.bump ? h.at(s.to, s.bump.cell) : -1;
  if (bumped < 0 && bump && s.bump) bumped = h.at(s.from, s.bump.cell);
  for (let i = 0; i < h.boats.length; i++) {
    const { length, vertical, lane } = h.boats[i];
    const hero = i === 0;
    const sail = hero && s.joy >= 0 ? 3.4 * ease(still ? 1 : Math.min(1, s.joy * 1.35)) : 0;
    const delta = +s.to[i] - +s.from[i];
    const pull = held === i && s.pull ? s.pull.offset : 0;
    const at = +s.to[i] + length / 2 + pull + sail - (still ? 0 : delta * (1 - s.t) ** 2);
    const pose = result[i] ??= { x: 0, y: 0, length, vertical, ring: 0, selected: false };
    pose.x = vertical ? lane + 0.5 : at;
    pose.y = vertical ? at : lane + 0.5;
    pose.ring = bumped === i ? bump : 0;
    pose.selected = i === held && s.joy < 0;
  }
  return result;
}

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

const glints = Array.from({ length: 64 }, (_, i) => ({
  u: hash(i), v: hash(i * 71), length: 18 + 8 * Math.sin(i),
}));

export function sea(r: Renderer, _s: Shown, rooms: readonly Room[] | null, style: BoatLook = PLAISANCE) {
  r.clear(hex(style.sea[+r.theme.dark]));
  for (const { u, v, length } of glints) {
    const x = u * r.width, y = v * (r.height + 2 * BEYOND) - BEYOND;
    r.line(x, y, x + length, y, 1.2, withAlpha(C.foam, 0.11));
  }
  if (rooms) {
    for (const { x, y } of rooms) buoy(r, x, y, 18, true);
  } else for (const x of [34, r.width - 34]) buoy(r, x, 22, 18, true);
}

export function flat(r: Renderer, s: Shown, { x,y,size:k }: Grid, h: Harbour, models: readonly BoatModel[],
  style: BoatLook, boatWater: ReturnType<typeof waterForBoats>, positions: readonly Pose[], wakes: readonly Wake[], waterTime: number) {
  const { width:w, height:d, tiles } = h.board;
  const gate = h.boats[0].lane;
  const slab = (a:number,b:number,c:number,e:number,color:Color) =>
    r.rect(x+a*k,y+b*k,c*k,e*k,color,{radius:k*0.04});
  slab(0,0,w,d,hex(style.basin[+r.theme.dark]));
  const line: WaterLine = (a,b,c,d,width,color,alpha) => r.line(x+a*k,y+b*k,x+c*k,y+d*k,width*k,withAlpha(color,alpha));
  const animated = !r.reducedMotion;
  basin(line,h,style,r.theme.dark,waterTime,animated,true);
  boatWater(line,positions,wakes,s.time,animated ? waterTime : undefined,animated,true);
  const stones = style.stone.map(hex), coping = hex(style.coping);
  for (let i=0;i<w;i++) for (const b of [-rim,d]) {
    slab(i,b,0.98,rim,stones[i%2]);
    slab(i+0.03,b < 0 ? -0.054 : d,0.92,0.054,coping);
    if (i % 2 === 0) r.circle(x+(i+0.5)*k,y+(b+rim/2)*k,0.056*k,style.child ? coping : C.ink);
  }
  for (let j=0;j<d;j++) for (const a of [-rim,w]) {
    if (a === w && j === gate) continue;
    slab(a,j,rim,0.98,stones[j%2]);
    slab(a < 0 ? -0.054 : w,j+0.03,0.054,0.92,coping);
  }
  for (let i=0;i<tiles.length;i++) {
    const a = i%w, b = Math.floor(i/w);
    if (tiles[i] === '#') {
      slab(a+0.1,b+0.12,0.8,0.76,C.rock);
      r.circle(x+(a+0.5)*k,y+(b+0.5)*k,0.19*k,C.sail,{stroke:3});
    }
  }
  for (const side of [-1,1]) {
    const a=x+(w+0.16)*k, b=y+(gate+0.5)*k;
    if (r.theme.dark) r.circle(a,b+side*0.68*k,0.49*k,withAlpha(C.gold,0.65),{halo:true});
    r.circle(a,b+side*0.68*k,0.15*k,C.ink);
    r.circle(a,b+side*0.68*k,0.105*k,C.gold);
    r.line(a-0.1*k,b+side*0.18*k,a+0.1*k,b,0.065*k,C.sail);
  }
  positions.forEach((p,i) => models[i].draw2d(r,x+p.x*k,y+p.y*k,k,p.vertical,p.selected));
}
