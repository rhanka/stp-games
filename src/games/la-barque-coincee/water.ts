import { hex } from '../../gl/color';
import type { Color } from '../../gl/types';
import { hash } from '../../tiles/numbers';
import type { BoatLook } from './boat-looks';
import type { BoatModel } from './boat-model';
import type { HullEdge } from './boat-meshes';
import type { Harbour } from './rules';
import type { Pose } from './view2d';
import { WAKE_SECONDS, type Wake } from './wake';

export type WaterLine = (x: number, z: number, u: number, v: number, width: number, color: Color, alpha: number) => void;

const foam = hex(0xd8f6ec);
const shade = hex(0x0a2a3c);
const silver = hex(0xb9dbf0);
const glints = Array.from({ length: 64 }, (_, i) => ({
  u: hash(i * 19 + 7), v: hash(i * 71 + 27), phase: hash(i + 142) * 2 * Math.PI,
  length: 0.18 + 0.56 * hash(i * 43),
}));

const sides = [-1, 1];
const skirt = [[0.32,0.64,0.07],[0.19,0.38,0.09],[0.08,0.16,0.13]];
const ripples = [-0.28, -0.14, 0.14, 0.28];

function basinEdge(line: WaterLine, w: number, d: number, gate: number,
  depth: number, stroke: number, color: Color, alpha: number) {
  line(0,depth,w,depth,stroke,color,alpha);
  line(0,d-depth,w,d-depth,stroke,color,alpha);
  line(depth,0,depth,d,stroke,color,alpha);
  line(w-depth,0,w-depth,gate,stroke,color,alpha);
  line(w-depth,gate+1,w-depth,d,stroke,color,alpha);
}

/** All coordinates are in board metres. The same strokes go to plan and perspective. */
export function basin(line: WaterLine, h: Harbour, look: BoatLook, dark: boolean, time: number, moving: boolean, detail: boolean) {
  const { width: w, height: d } = h.board;
  const gate = h.boats[0].lane;
  if (detail) for (const [inset, width, alpha] of skirt) {
    basinEdge(line,w,d,gate,inset,width,shade,alpha * (look.child ? 0.60 : 1));
  }
  basinEdge(line,w,d,gate,0.026,0.027,foam,dark ? 0.26 : 0.38);
  if (!detail) return;
  for (let i = 0; i < w; i++) for (const side of sides) {
    const z = side < 0 ? 0.063 : d-0.063;
    const start = i + 0.12 + 0.28 * hash(i + 11 * z);
    line(start,z,start+0.18,z,0.019,foam,0.21);
  }
  for (let j = 0; j < d; j++) for (const side of sides) {
    const x = side < 0 ? 0.063 : w-0.063;
    if (x > 1 && j === gate) continue;
    const start = j + 0.12 + 0.28 * hash(j + 11 * x);
    line(x,start,x,start+0.18,0.019,foam,0.21);
  }
  for (let i = 1; i < w; i++) line(i,0,i,d,0.021,shade,0.085);
  for (let j = 1; j < d; j++) line(0,j,w,j,0.021,shade,0.085);

  const count = look.child ? 34 : glints.length;
  for (let i = 0; i < count; i++) {
    const { u, v, phase, length } = glints[i];
    const swell = Math.sin(phase + (moving ? time * 1.14 : 0));
    const x = 0.30 + (w - 1.15) * u;
    const z = 0.25 + (d - 0.5) * v + 0.061 * swell;
    const reflection = dark ? Math.max(0,1 - Math.abs(u - 0.51 - (v - 0.5) * 0.24) * 5) : 0.6;
    const color = dark ? silver : foam;
    const alpha = (0.055 + 0.04 * swell) * (1 + reflection);
    const span = length * (look.child ? 0.84 : 1);
    line(x,z,x+span,z+0.020,look.child ? 0.046 : 0.028,color,alpha);
    if (!look.child) line(x+span*0.18,z+0.047,x+span*0.77,z+0.062,0.019,color,alpha*0.41);
  }
  const current = gate + 0.5;
  for (const v of ripples) {
    const drift = moving ? Math.sin(time * 1.45 + v * 9) * 0.16 : 0;
    line(w-0.64+drift,current+v,w+0.84+drift,current+v*0.79,0.029,foam,dark ? 0.24 : 0.31);
  }
}

export function waterForBoats(h: Harbour, models: readonly BoatModel[]) {
  const { width, height } = h.board;
  let line: WaterLine | undefined, pose: Pose, far: number;

  function stroke(a: number, b: number, c: number, d: number, width: number, alpha: number) {
    const { x, y, vertical } = pose;
    const x1 = x + (vertical ? -b : a), z1 = y + (vertical ? a : b);
    const x2 = x + (vertical ? -d : c), z2 = y + (vertical ? c : d);
    let start = 0, end = 1;
    for (let axis = 0; axis < 2; axis++) {
      const a = axis ? z1 : x1, b = axis ? z2 : x2, limit = axis ? height : far;
      if ((a < 0 && b < 0) || (a > limit && b > limit)) return;
      if (a < 0) start = Math.max(start, -a / (b-a));
      if (a > limit) start = Math.max(start, (limit-a) / (b-a));
      if (b < 0) end = Math.min(end, -a / (b-a));
      if (b > limit) end = Math.min(end, (limit-a) / (b-a));
    }
    if (start < end) line!(x1+(x2-x1)*start,z1+(z2-z1)*start,x1+(x2-x1)*end,z1+(z2-z1)*end,width,foam,alpha);
  }

  function around(edge: HullEdge, offset: number, width: number, alpha: number, start: number, end: number) {
    for (let j = start; j < end; j++) {
      const [a, w] = edge[j-1], [b, v] = edge[j];
      stroke(a,w+offset,b,v+offset,width,alpha);
    }
  }

  return (draw: WaterLine, poses: readonly Pose[], wakes: readonly Wake[], time: number,
    waterTime: number | undefined, interactive: boolean, detail: boolean,
    outlines?: readonly (readonly [HullEdge, HullEdge] | undefined)[]) => {
    line = draw;
    for (let i = 0; i < poses.length; i++) {
      const p = pose = poses[i];
      // Only the hero's wake can fan out past the gate.
      far = width + (i === 0 ? 4 : 0);
      const { stations, look } = models[i];
      const { length, beam } = look.proportions;
      const outline = outlines?.[i];
      const ring = waterTime === undefined ? 0 : (Math.sin(waterTime * 1.7 + i * 2.399) + 1) / 2;
      for (const side of sides) {
        const edge = outline?.[side > 0 ? 1 : 0];
        const foamLine = (look.child ? 0.47 : 0.34) + ring * 0.082;
        if (edge && detail) around(edge,side*0.036,0.036,foamLine,1,edge.length);
        for (let j = 1; !edge && detail && j < stations.length; j++) {
          const [a, w] = stations[j-1], [b, v] = stations[j];
          stroke(a*length,side*(w*beam+0.041),b*length,side*(v*beam+0.041),0.036,foamLine);
        }
        if (edge && waterTime !== undefined) {
          around(edge,side*(0.07+0.075*ring),0.019,(1-ring)*0.25,2,edge.length-2);
        } else if (waterTime !== undefined) {
          const hull = p.length/2;
          const swell = side*(0.39+0.075*ring);
          const alpha = (1-ring)*0.25;
          stroke(-hull*0.59,swell*0.86,-hull*0.22,swell,0.019,alpha);
          stroke(-hull*0.22,swell,hull*0.34,swell*0.98,0.019,alpha);
        }
        if (edge && interactive && p.ring) {
          around(edge,side*(0.06+(1-p.ring)*0.31),0.043,p.ring*0.75,2,edge.length-1);
        } else if (interactive && p.ring) {
          const hull = p.length/2;
          const wave = side*(0.38+(1-p.ring)*0.31);
          stroke(-hull*0.62,wave*0.77,-hull*0.15,wave,0.043,p.ring*0.75);
          stroke(-hull*0.15,wave,hull*0.55,wave*0.89,0.043,p.ring*0.75);
        }
      }
      if (!interactive) continue;
      const at = p.vertical ? p.y : p.x;
      for (const wake of wakes) {
        if (wake.boat !== i) continue;
        const fade = Math.max(0, 1 - (time-wake.end)/WAKE_SECONDS) ** 2;
        if (!fade) continue;
        const dir = Math.sign(wake.to-wake.from);
        const sternIndex = dir > 0 ? 0 : -1;
        const bowIndex = dir > 0 ? -1 : 0;
        const offset = outline?.[1].at(sternIndex)?.[0] ?? -dir*(p.length*length/2-0.03);
        const a = wake.to - at + offset, b = wake.from - at + offset;
        const distance = Math.min(2.6,Math.abs(a-b));
        const tail = a - dir*Math.max(0.30,distance);
        for (const side of sides) {
          const edge = outline?.[side > 0 ? 1 : 0];
          const stern = edge?.at(sternIndex)?.[1] ?? side*0.15;
          stroke(a,stern,a-dir*0.27,side*0.29,0.044,fade*0.72);
          stroke(a-dir*0.27,side*0.29,tail,side*(0.30+distance*0.16),0.061,fade*0.36);
          if (time-wake.end < 0.14) {
            const bow = edge?.at(bowIndex);
            const front = wake.to - at + (bow?.[0] ?? -offset);
            stroke(front,bow?.[1] ?? side*0.05,front-dir*0.32,side*0.25,0.038,fade*0.78);
            stroke(front-dir*0.32,side*0.25,front-dir*0.62,side*0.39,0.026,fade*0.45);
          }
        }
        stroke(a,0,tail,0,0.095,fade*0.29);
      }
    }
    line = undefined;
  };
}
