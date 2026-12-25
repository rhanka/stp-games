import { withAlpha } from '../../gl/color';
import type { Color } from '../../gl/types';
import { plate } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { isAtRest, lightOf } from '../../tiles/around';
import type { View } from '../../tiles/game';
import { hash } from '../../tiles/numbers';
import type { Harbour } from './rules';
import { C, flat, hull, type Pose, poses, rim, sea } from './view2d';

const bodies = [plate(hull(2), 0.18, 0.035), plate(hull(3), 0.18, 0.035)];
const sail = plate([[0,0],[0.69,0],[0,0.55]], 0.025, 0.005);
const flag = plate([[0,0],[-0.43,0.1],[0,0.2]], 0.02, 0.003);

function vessel(r: Renderer3D, p: Pose, time: number) {
  const { length, hero, paint, selected, wake, ring } = p;
  r.push();
  r.translate(p.x, 0, p.y);
  if (p.vertical) r.rotateY(-Math.PI / 2);
  r.shadow(0, 0.012, 0, length, 0.86);
  if (wake || ring) for (const side of [-1, 1]) {
    r.push();
    r.translate(-wake * (length / 2 - 0.1), 0.022, side * (0.39 + 0.09 * (1 - ring)));
    r.rotateY(side * wake * 0.49);
    r.box(0, 0, 0, wake ? 0.74 : 0.54, 0.01, 0.045, withAlpha(C.foam, wake ? 0.86 : ring), 0);
    r.pop();
  }
  r.translate(0, 0.015 * Math.sin(time * 2 + p.x + p.y), 0);
  r.rotateX(ring * 0.08 * Math.sin(ring * 8));
  r.material('varnish');
  function layer(y: number, wide: number, long: number, color: Color) {
    r.push();
    r.translate(0, y, 0);
    r.rotateX(-Math.PI / 2);
    r.scale(long, wide, 1);
    r.mesh(bodies[length - 2], 0, 0, 0, color);
    r.pop();
  }
  if (selected) {
    r.push();
    r.glow(0.52);
    layer(0.038, 1.23, 1.04, C.gold);
    r.pop();
  }
  layer(0.08, 1, 1, C.ink);
  layer(0.125, 0.91, 0.96, paint);
  layer(0.142, 0.73, 0.82, hero ? C.red : C.deck);
  if (hero) {
    r.material('wood');
    r.box(-0.19, 0.44, 0, 0.048, 0.53, 0.048, C.ink, 0);
    r.material('cloth');
    // The sail leans back so that the eye above the water sees its whole face.
    r.push();
    r.translate(-0.15, 0.25, 0.21);
    r.rotateX(-0.86);
    r.mesh(sail, 0, 0, 0, C.sail);
    r.pop();
    r.push();
    r.translate(-0.2, 0.52, 0.06);
    r.rotateX(-0.7);
    r.mesh(flag, 0, 0, 0, C.gold);
    r.pop();
    r.box(0.57, 0.224, 0, 0.075, 0.023, 0.42, C.sail, 0);
  } else if (length === 2) {
    for (const side of [-1, 1]) {
      r.push();
      r.rotateY(side * 0.36);
      r.box(-0.04, 0.265 + side * 0.018, 0, 1.05, 0.036, 0.05, C.wood, 0);
      r.box(-0.49, 0.265 + side * 0.018, 0, 0.23, 0.043, 0.12, C.ink, 0.014);
      r.pop();
    }
  } else for (const x of [-0.78, -0.14, 0.5]) {
    r.material('wood');
    r.box(x, 0.307, 0, 0.51, 0.18, 0.46, C.wood, 0.024);
    for (const side of [-1, 1]) {
      r.push();
      r.translate(x, 0.4, 0);
      r.rotateY(side * 0.72);
      r.box(0, 0, 0, 0.56, 0.018, 0.058, C.deck, 0);
      r.pop();
    }
  }
  r.pop();
}

function beacon(r: Renderer3D, x: number, z: number, high: number, light: number) {
  r.push();
  r.translate(x, 0.12, z);
  r.material('enamel');
  r.cylinder(0, high / 2, 0, 0.119, high, C.red);
  r.cylinder(0, high / 2, 0, 0.122, high * 0.38, C.sail);
  r.cylinder(0, high, 0, 0.15, 0.05, C.ink);
  r.cone(0, high + 0.21, 0, 0.16, 0.12, C.ink);
  r.glow(light);
  r.cylinder(0, high + 0.09, 0, 0.104, 0.16, C.gold);
  r.halo(0, high + 0.09, 0.09, 0.94, [1, 0.69, 0.2, light * 0.48]);
  r.pop();
}

function jetty(r: Renderer3D, x: number, z: number) {
  r.push();
  r.translate(x, 0, z);
  r.material('wood');
  for (let i = -5; i <= 5; i++) r.box(0, 0.04, i * 0.24, 1.2, 0.13, 0.225, i % 2 ? C.deck : C.wood, 0.014);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) r.cylinder(side * 0.51, 0.08, end * 1.14, 0.095, 0.53, C.wood);
    r.box(side * 0.42, 0.54, -0.6, 0.06, 0.93, 0.06, C.ink, 0);
  }
  r.material('cloth');
  for (let i = -2; i <= 2; i++) for (const side of [-1, 1]) {
    r.push();
    r.translate(i * 0.238, 0.88, -0.6 + side * 0.29);
    r.rotateX(side * 0.39);
    r.box(0, 0, 0, 0.24, 0.052, 0.64, i % 2 ? C.sail : C.red, 0);
    r.pop();
  }
  r.pop();
}

export function harbourView(h: Harbour): View {
  const { width: w, height: d, tiles } = h.board;
  const gate = h.boats[0].lane + 0.5;
  const look = (dark: boolean): SceneLook => ({
    whole: true, stage: { min: [-8,-1,-9], max: [8,2,7] },
    background: dark ? C.night : C.sea,
    mood: lightOf(dark, [1.85, 1.68, 1.46]),
    lamps: dark ? [
      { at: [w/2+0.1,0.93,gate-d/2-0.73], color: [2,1.09,0.3], reach: 1.4 },
      { at: [-w/2+0.6,1.1,-d/2], color: [1.9,0.92,0.32], reach: 1.7 },
    ] : [],
  });
  const day = look(false), night = look(true);
  return {
    rim, high: 0.45, pitch: 55 * Math.PI / 180,
    ground2d: sea,
    draw2d: (r,s,grid) => flat(r,s,grid,h),
    draw3d(r,s,begin) {
      const dark = r.theme.dark;
      begin(dark ? night : day);
      const time = isAtRest(r) ? 0 : s.time;
      const light = dark ? 1.35 : 0.25;
      r.material('water');
      r.box(0,-0.13,0,70,0.2,70,dark ? C.night : C.sea,0);
      r.box(0,-0.05,0,w,0.1,d,dark ? C.deep : C.pool,0);
      r.push();
      r.translate(-w/2,0,-d/2);
      // Short broken glints outside the mole as well as inside the basin.
      for (let i = 0; i < 155; i++) {
        const x = (hash(i*13)-0.5)*16+w/2, z = (hash(i*47)-0.5)*16+d/2;
        const gleam = Math.sin(time*1.6+i*7);
        r.box(x+0.09*gleam,0.006,z,0.25+0.12*gleam,0.006,0.028,withAlpha(C.foam,0.32+0.16*gleam),0);
      }
      for (let i=1;i<w;i++) r.box(i,0.003,d/2,0.018,0.004,d,withAlpha(C.ink,0.23),0);
      for (let j=1;j<d;j++) r.box(w/2,0.003,j,w,0.004,0.018,withAlpha(C.ink,0.23),0);
      r.material('stone');
      for (const side of [-1,1]) {
        const z = side < 0 ? -0.16 : d+0.16;
        for (let i=0;i<w;i++) r.box(i+0.5,0,z,0.99,0.26,0.32,C.stone[i%2],0.032);
        for (let j=0;j<d;j++) {
          if (side > 0 && j+0.5 === gate) continue;
          r.box(side < 0 ? -0.16 : w+0.16,0,j+0.5,0.32,0.26,0.99,C.stone[j%2],0.032);
        }
      }
      for (let i=0;i<tiles.length;i++) if (tiles[i] === '#') {
        const x=i%w+0.5,z=Math.floor(i/w)+0.5;
        r.box(x,0.1,z,0.8,0.36,0.78,C.rock,0.14);
        r.cylinder(x,0.285,z,0.21,0.035,C.sail);
        r.cylinder(x,0.31,z,0.14,0.024,C.ink);
      }
      beacon(r,0.6,-0.16,0.82,light);
      beacon(r,w+0.16,gate-0.73,0.53,light+(s.joy>=0 && !r.reducedMotion ? Math.sin(s.joy*Math.PI) : 0));
      beacon(r,w+0.16,gate+0.86,0.14,light);
      for (const side of [-1,1]) {
        r.push();
        r.translate(w+0.2,0.035,gate+side*0.1);
        r.rotateY(side*0.77);
        r.box(0,0,0,0.31,0.02,0.075,C.sail,0);
        r.pop();
      }
      jetty(r,-1.57,d/2);
      jetty(r,w-1.1,-2.08);
      for (const p of poses(h,s,r.reducedMotion)) vessel(r,p,time);
      r.pop();
    },
  };
}
