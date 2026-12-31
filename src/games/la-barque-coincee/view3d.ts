import { hex } from '../../gl/color';
import { bake } from '../../gl3d/bake';
import type { Mesh } from '../../gl3d/shapes';
import type { Color } from '../../gl/types';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { isAtRest, lightOf, putAround } from '../../tiles/around';
import type { Shown, View } from '../../tiles/game';
import { vesselModel } from './boats';
import { PLAISANCE, type BoatLook } from './boat-looks';
import type { BoatModel } from './boat-model';
import { boatMesh, drawBoatMesh } from './boat-meshes';
import { fleet } from './fleet';
import { harbourPlace } from './harbour';
import type { Harbour } from './rules';
import { C, flat, type Pose, poses, rim, sea } from './view2d';
import { wakeTracker } from './wake';
import { basin, waterForBoats, type WaterLine } from './water';

const sides = [-1, 1];
const reflected: readonly Color[] = [[0.64,0.92,0.89,0.16], [0.60,0.79,1,0.17]];
const motion = { y: 0, roll: 0, pitch: 0 };

export function swell(style: BoatLook, i: number, time: number, result = { y: 0, roll: 0, pitch: 0 }) {
  const phase = i * 2.399;
  result.y = (style.child ? 0.013 : 0.010) * Math.sin(time * 1.7 + phase);
  result.roll = (style.child ? 0.028 : 0.022) * Math.sin(time * 1.35 + phase);
  result.pitch = (style.child ? 0.016 : 0.013) * Math.cos(time * 1.55 + phase * 0.7);
  return result;
}

function vessel(r: Renderer3D, model: BoatModel, imported: ReturnType<typeof boatMesh>, p: Pose, time: number, animated: boolean, i: number) {
  r.push();
  r.translate(p.x, 0, p.y);
  if (p.vertical) r.rotateY(-Math.PI / 2);
  r.shadow(0, 0.012, 0, p.length * 0.96, 0.84);
  if (p.selected) model.highlight(r);
  if (animated) {
    const { y, roll, pitch } = swell(model.look, i, time, motion);
    r.translate(0, y, 0);
    r.rotateX(roll);
    r.rotateZ(pitch);
  }
  if (imported) drawBoatMesh(r, model.key, imported);
  else model.draw3d(r);
  r.pop();
}

const ripple: Mesh = {
  vertices: new Float32Array([
    -0.5, 0, -0.5, 0, 1, 0,
    -0.5, 0, 0.5, 0, 1, 0,
    0.5, 0, 0.5, 0, 1, 0,
    0.5, 0, -0.5, 0, 1, 0,
  ]),
  indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
  size: [1, 1, 1], centre: [0, 0, 0], rounds: [], parts: [],
};

export function harbourView(h: Harbour, style: BoatLook = PLAISANCE): View {
  const { width: w, height: d, tiles } = h.board;
  const gate = h.boats[0].lane + 0.5;
  const place = harbourPlace(w, d, gate);
  const wake = wakeTracker();
  const current: Pose[] = [];
  let reducedMotion = false;
  let wasMoving = false;
  let wasGliding = false;
  let lastPosition = h.start;
  let lastTime = -Infinity;
  let waterTime = 0;
  const follow = (s: Shown, reduced: boolean) => {
    const positions = poses(h,s,reduced,current);
    const preferenceChanged = reduced !== reducedMotion;
    if (s.time === lastTime && !preferenceChanged) return positions;
    const moving = s.t < 1 || !!s.pull || (s.joy >= 0 && s.joy < 1);
    const positionChanged = s.to !== lastPosition;
    // A settled jump can also interrupt a glide whose destination was already known.
    const reset = s.time < lastTime || lastTime === -Infinity ||
      ((!wasMoving || wasGliding) && !moving && s.from === s.to && s.t === 1 && positionChanged);
    reducedMotion = reduced;
    if (reset || preferenceChanged) wake.reset();
    if (reset) waterTime = 0;
    if (!reduced) {
      wake.expire(s.time);
      if (reset || preferenceChanged || moving || wasMoving || positionChanged) {
        wake.sample(positions,s.time);
        if (!reset && !preferenceChanged) waterTime += s.time - lastTime;
      }
    }
    wasMoving = moving;
    wasGliding = s.t < 1 && s.from !== s.to;
    lastPosition = s.to;
    lastTime = s.time;
    return positions;
  };
  const models = fleet(h).map(kind => vesselModel(kind, style));
  const quayState = `${style.id}-${w}-${d}-${gate}-${tiles.replace(/[^#]/g, '-')}`;
  const quayStates = [quayState, quayState + '-night'];
  const boatWater = waterForBoats(h, models);
  const seaColors = style.sea.map(hex), basinColors = style.basin.map(hex);
  const imported: ReturnType<typeof boatMesh>[] = [];
  const outlines: (NonNullable<ReturnType<typeof boatMesh>>['sides'] | undefined)[] = [];
  let waterRenderer: Renderer3D | undefined;
  const waterColor: [number, number, number, number] = [0, 0, 0, 0];
  function waterLine(y: number): WaterLine {
    return (x,z,u,v,width,color,alpha) => {
      const r = waterRenderer!;
      const length = Math.hypot(u-x,v-z);
      if (length < 0.005) return;
      r.push();
      r.translate((x+u)/2,y,(z+v)/2);
      r.rotateY(Math.atan2(z-v,u-x));
      r.scale(length+0.009, 1, width);
      waterColor[0] = color[0];
      waterColor[1] = color[1];
      waterColor[2] = color[2];
      waterColor[3] = alpha;
      r.mesh(ripple,0,0,0,waterColor);
      r.pop();
    };
  }

  const basinLine = waterLine(0.004), hullLine = waterLine(0.009);
  const drawQuay = (nightQuay: boolean) => (m: Renderer3D) => {
    m.translate(-w/2,0,-d/2);
    m.material('stone');
    const stone = (nightQuay ? [0x89828a, 0x9f9694] : style.stone).map(hex);
    const coping = hex(nightQuay ? 0x815c4c : style.coping);
    for (const side of sides) {
      const z = side < 0 ? -0.16 : d+0.16;
      for (let i=0;i<w;i++) {
        m.box(i+0.5,0,z,0.98,0.26,0.32,stone[i%2],style.child ? 0.044 : 0.014);
        m.box(i+0.5,0.019,z-side*0.146,0.96,0.047,0.039,coping,0);
        if (i % 2 === 0) m.cylinder(i+0.5,0.157,z,0.052,0.12,style.child ? coping : C.ink);
      }
      for (let j=0;j<d;j++) {
        if (side > 0 && j+0.5 === gate) continue;
        const x = side < 0 ? -0.16 : w+0.16;
        m.box(x,0,j+0.5,0.32,0.26,0.98,stone[j%2],style.child ? 0.044 : 0.014);
        m.box(x-side*0.146,0.019,j+0.5,0.039,0.047,0.96,coping,0);
      }
    }
    for (let i=0;i<tiles.length;i++) if (tiles[i] === '#') {
      const x=i%w+0.5,z=Math.floor(i/w)+0.5;
      m.box(x,0.1,z,0.8,0.36,0.78,C.rock,0.14);
      m.cylinder(x,0.285,z,0.21,0.035,C.sail);
      m.cylinder(x,0.31,z,0.14,0.024,C.ink);
    }
  };
  const quays = [drawQuay(false), drawQuay(true)];
  const look = (dark: boolean): SceneLook => ({
    whole: true, stage: { min: [-8,-1,-9], max: [8,2,7] },
    background: seaColors[+dark],
    mood: style.child && dark ? {
      ...lightOf(true, [0,0,0]),
      key: { direction: [0.5, 0.8, 0.32], color: [0.58, 0.73, 1.28], soft: 0.12 },
      sky: [0.15, 0.21, 0.36], bounce: [0.08, 0.11, 0.17],
      window: { direction: [-0.5, 0.78, -0.3], outer: 0.94, inner: 0.99, color: [0.25, 0.32, 0.55] },
    } : style.child ? lightOf(false, [1.72, 1.67, 1.54], [0.51, 0.57, 0.70]) : lightOf(dark, [1.86, 1.68, 1.46]),
    lamps: dark ? [
      { at: [w/2+0.1,0.93,gate-d/2-0.73], color: [2,1.09,0.3], reach: 1.4 },
      { at: [-w/2+0.6,1.1,-d/2], color: [1.9,0.92,0.32], reach: 1.7 },
    ] : [],
  });
  const day = look(false), night = look(true);
  /** Where each hull was when the shadows were drawn, along its lane. They are drawn again only when one has moved: see `shadows` in src/gl3d/types.ts. */
  const cast: number[] = [];
  const castMesh: ReturnType<typeof boatMesh>[] = [];
  let shadows = 0;
  const castShadows = (positions: readonly Pose[], meshes: readonly ReturnType<typeof boatMesh>[]) => {
    let moved = false;
    for (let i = 0; i < positions.length; i++) {
      const at = positions[i].vertical ? positions[i].y : positions[i].x;
      if (Math.abs(at - cast[i]) < 0.002 && castMesh[i] === meshes[i]) continue;
      cast[i] = at;
      castMesh[i] = meshes[i];
      moved = true;
    }
    if (moved) shadows++;
    day.shadows = night.shadows = shadows;
  };
  return {
    rim, high: 0.66, pitch: 64 * Math.PI / 180,
    ground2d: (r,s,rooms) => sea(r,s,rooms,style),
    draw2d(r,s,grid) {
      const positions = follow(s,r.reducedMotion);
      flat(r,s,grid,h,models,style,boatWater,positions,wake.trails,waterTime);
    },
    draw3d(r,s,begin) {
      const positions = follow(s,r.reducedMotion);
      const dark = r.theme.dark;
      for (let i = 0; i < models.length; i++) {
        const mesh = boatMesh(style, models[i].kind);
        imported[i] = mesh;
        outlines[i] = mesh?.sides;
      }
      castShadows(positions, imported);
      begin(dark ? night : day);
      const animated = !isAtRest(r);
      const detail = r.level === 'high' || r.level === 'medium';
      const time = waterTime;
      r.material('water');
      r.box(0,-0.13,0,70,0.2,70,seaColors[+dark],0);
      r.box(0,-0.05,0,w,0.1,d,basinColors[+dark],0);
      putAround(r, h.board, 0, place, 0, 1);
      const nightQuay = style.child && dark;
      r.still('harbour-quay', bake, quays[+nightQuay], quayStates[+nightQuay]);
      r.push();
      r.translate(-w/2,0,-d/2);
      r.push();
      r.material('satin');
      r.glow(dark ? style.child ? 0.24 : 0.41 : 0.18);
      waterRenderer = r;
      basin(basinLine,h,style,dark,time,animated,detail);
      for (let i=0;detail && i<4;i++) {
        const drift = animated ? Math.sin(time*0.75+i)*0.09 : 0;
        r.halo(w*(0.57-i*0.045)+drift,0.007,d*(0.16+i*0.22),d*0.36,reflected[+dark],true);
      }
      boatWater(hullLine,positions,wake.trails,s.time,animated ? time : undefined,
        !r.reducedMotion,detail,outlines);
      waterRenderer = undefined;
      r.pop();
      r.material('stone');
      if (dark) r.glow(0.65);
      for (const side of sides) {
        r.push();
        r.translate(w+0.2,0.035,gate+side*0.1);
        r.rotateY(side*0.77);
        r.box(0,0,0,0.31,0.02,0.075,C.sail,0);
        r.pop();
      }
      r.glow(0);
      for (let i = 0; i < positions.length; i++) vessel(r,models[i],imported[i],positions[i],time,animated,i);
      r.pop();
    },
  };
}
