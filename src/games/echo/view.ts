import { hex, mix, withAlpha } from '../../gl/color';
import { drawButton, drawUndo, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { positions, type Layout, type Spot } from './layout';
import { answer, onBeat, period, singing, timed, type State } from './rules';

export interface Picture {
  state: State;
  layout: Layout;
  focus: number;
  /** Age in ticks of each finger or hint strike, separate from the call. */
  age: number[];
  label: string;
  buttons: string[];
}
export const rocks = [0x62b4d1, 0x90bc70, 0xf3ad58, 0xaf90c6, 0xffcf51, 0xbacbd4].map(hex);
export const ink = hex(0x14273c), pearl = hex(0xfff4d2), gold = hex(0xffcf57);
const bold = { weight: 'bold' } as const;
const tau = 2 * Math.PI;

/** Shared stone profiles, in radii. The moon has a shallow bite on the right. */
export const shapes = rocks.map((_, id) => {
  const n = [24, 20, 8, 24, 5, 24][id];
  return Array.from({ length: n }, (_, i): [number, number] => {
    const a = i * tau / n;
    const x = Math.sin(a), y = -Math.cos(a);
    if (id === 1) return [x * (0.84 + y * 0.27), y];
    if (id === 3 && x > 0) return [x * (0.66 + y * y * 0.65), y];
    return [x * (id === 5 ? 0.76 : 1), y * (id === 0 ? 0.88 : 1)];
  });
});

/** A wave, a leaf, the sun, the moon, a star and a whorl, cut into pale stone. */
function sign(r: Renderer, id: number, x: number, y: number, u: number, face: Color) {
  const line = (a: number, b: number, c: number, d: number) => r.line(x + a*u, y + b*u, x + c*u, y + d*u, Math.max(1.8, u * 0.18), ink);
  if (id === 0) {
    for (const h of [-0.25, 0.3]) for (let i = -6; i < 6; i++)
      line(i/7, h + Math.sin(i/2)*0.25, (i+1)/7, h + Math.sin((i+1)/2)*0.25);
  } else if (id === 1) {
    r.poly([x-u*0.6,y+u*0.6, x-u*0.52,y-u*0.29, x+u*0.7,y-u*0.76, x+u*0.5,y+u*0.34], ink);
    r.line(x-u*0.55,y+u*0.55,x+u*0.33,y-u*0.34,0.14*u,face);
    line(-0.8,0.8,-0.5,0.5);
  } else if (id === 2) {
    r.circle(x,y,u*0.46,ink);
    for (let i=0;i<8;i++) {
      const a = i*tau/8, c = Math.cos(a), d = Math.sin(a);
      line(c*0.69,d*0.69,c*0.92,d*0.92);
    }
  } else if (id === 3) {
    r.circle(x,y,u*0.8,ink);
    r.circle(x+u*0.33,y-u*0.2,u*0.65,face);
  } else if (id === 4) {
    for (let i=0;i<10;i++) {
      const a = i*tau/10, b = a+tau/10, f = i%2 ? 0.47 : 1, g = i%2 ? 1 : 0.47;
      r.poly([x+f*u*Math.sin(a),y-f*u*Math.cos(a), x+g*u*Math.sin(b),y-g*u*Math.cos(b),x,y],ink);
    }
  } else {
    for (let i=0;i<32;i++) {
      const a=i*0.34, b=a+0.34;
      line(i/37*Math.cos(a),i/37*Math.sin(a),(i+1)/37*Math.cos(b),(i+1)/37*Math.sin(b));
    }
  }
}
export function activity(p: Picture, id: number) {
  const s = p.state, beat = s.time % period(s);
  const call = singing(s).includes(id) && beat < period(s) * 0.78;
  const struck = p.age[id] < 32;
  const age = call ? beat / (period(s)*0.78) : struck ? p.age[id]/32 : 1;
  return { call, struck, age, rise: Math.sin(Math.PI * age) };
}

function pond(r: Renderer, l: Layout) {
  const dark = r.theme.dark;
  const water = hex(dark ? 0x173551 : 0x388a98);
  r.clear(water);
  for (let i=0;i<48;i++) {
    const x = (i * 137) % l.width, y = (i*i*31) % l.height;
    r.line(x,y,x+8+i%14,y,2,withAlpha(pearl,0.17));
  }
  for (let i=0;i<18;i++) {
    const x = (i*79)%l.width, y = i%2 ? l.height - 6 : 3;
    r.circle(x,y,18+i%16,hex(dark ? 0x215349 : 0x487b46));
    r.line(x,y,x+10,y+(i%2?-12:12),3,hex(0x9abd72));
  }
}
function stone(r: Renderer, { x, y, radius }: Spot, id: number, lift: number) {
  r.circle(x,y+radius*0.14,radius,withAlpha(ink,0.4));
  for (let layer=0;layer<3;layer++) {
    const c = [mix(rocks[id],ink,0.5),mix(rocks[id],pearl,0.5),rocks[id]][layer];
    const scale = radius * (layer === 2 ? 0.91 : 1);
    const cy = y-lift+(layer ? 0 : radius*0.12);
    const points = shapes[id].map(([a,b]) => [x+a*scale,cy+b*scale]);
    if (id !== 3) r.poly(points.flat(),c);
    else points.forEach((v,i) => r.poly([x,cy,...v,...points[(i+1)%points.length]],c));
  }
}
function score(r: Renderer, p: Picture) {
  const { state:s, layout:l } = p;
  const across = l.wide && l.inset >= 54;
  const width = across ? 378 : l.wide ? 212 : 324;
  const x = l.wide && !across ? Math.max(l.width/2, 4.9*l.inset + width/2) : l.width/2;
  const y = across ? 26 : l.wide ? 39 : 45;
  const start = x-width/2;
  r.rect(start,across ? 2 : 4,width,across ? 48 : l.wide ? 70 : 82,ink,{radius:16});
  r.text(p.label,across ? start+87 : x,across ? y : y-17,16,pearl,bold);
  const cx = across ? x+88 : x, cy = across ? y : y+13;
  const step = l.wide ? 24 : 35;
  const demo = s.phase === 'listen';
  for (let i=0;i<s.length;i++) {
    const at = cx + step*(i-(s.length-1)/2);
    const beat = demo ? s.tune.beats[i] : answer(s,i);
    const now = demo ? Math.floor(s.time/period(s)) === i : s.count === i;
    const done = demo ? s.time >= i*period(s) : i < s.count;
    const pair = beat.length === 2;
    if (now) r.rect(at-step/2+1,cy-16,step-2,32,gold,{radius:8,stroke:2});
    for (const [j,id] of beat.entries()) {
      const py = cy+(pair ? j*13-6.5 : 0);
      if (done || (now && id === s.half)) {
        r.circle(at,py,pair?6:10,pearl);
        sign(r,id,at,py,pair?5:8,pearl);
      } else r.circle(at,py,pair?4:6,pearl,{stroke:2});
    }
  }
  if (timed(s)) {
    const full = Math.min(1,s.time/period(s));
    const bottom = cy+19;
    r.rect(cx-90,bottom-2,180,4,withAlpha(pearl,0.26),{radius:2});
    const filled = r.reducedMotion ? Math.floor(full*6)/6 : full;
    if (filled > 0) r.rect(cx-90,bottom-2,180*filled,4,gold);
    if (onBeat(s)) r.circle(cx+90,bottom,5,gold);
  }
}

export function draw(r: Renderer, p: Picture, flat: boolean) {
  if (flat) pond(r,p.layout);
  positions(p.layout,p.state,r.reducedMotion).forEach((spot,id) => {
    const { x, y, radius:u } = spot;
    const { call, struck, age, rise } = activity(p,id);
    const lift = r.reducedMotion ? 0 : u*0.14*rise;
    if (flat) stone(r,spot,id,lift);
    const cy = y-lift;
    const face = call ? gold : pearl;
    r.circle(x,cy,u*0.56,ink);
    r.circle(x,cy,u*0.51,face);
    sign(r,id,x,cy,u*0.44,face);
    if (call || struck || (p.state.phase === 'answer' && p.state.half === id)) {
      r.circle(x,cy,u*0.67,ink,{stroke:5});
      r.circle(x,cy,u*0.65,pearl,{stroke:2.5});
      if (call) r.circle(x,cy-u*0.8,u*0.11,pearl);
      if (struck) r.circle(x,cy+u*0.8,u*0.1,gold);
      if (!r.reducedMotion && age<1) r.circle(x,y,u*(0.88+age*0.32),withAlpha(pearl,1-age),{stroke:2});
    }
    if (id === p.focus) {
      r.circle(x,y,u*1.09,ink,{stroke:6});
      r.circle(x,y,u*1.09-1.5,gold,{stroke:3});
    }
  });
  score(r,p);
  p.layout.buttons.forEach((b,i) => {
    if (i === 2) {
      const can = p.state.phase === 'answer' && (p.state.count > 0 || p.state.half !== null);
      drawUndo(r,b,can ? 'ready' : 'flat',false,p.focus === p.state.tune.stones+i,14);
      return;
    }
    const look = p.state.phase === 'answer' ? 'ready' : 'flat';
    const y = drawButton(r,b,look,false,p.focus === p.state.tune.stones+i);
    r.text(p.buttons[i],b.x+b.width/2,y,15,inkOf(r.theme,look),bold);
  });
}
