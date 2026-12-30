import { hex, withAlpha } from '../../gl/color';
import { bake } from '../../gl3d/bake';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { isAtRest, lightOf, putAround } from '../../tiles/around';
import type { View } from '../../tiles/game';
import { vesselModel } from './boats';
import { PLAISANCE, type BoatLook } from './boat-looks';
import type { BoatModel } from './boat-model';
import { fleet } from './fleet';
import { harbourPlace } from './harbour';
import type { Harbour } from './rules';
import { C, flat, type Pose, poses, rim, sea } from './view2d';

function vessel(r: Renderer3D, model: BoatModel, p: Pose, time: number) {
  const { length, selected, wake, ring } = p;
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
  if (selected) model.highlight(r);
  r.translate(0, time ? 0.015 * Math.sin(time * 2 + p.x + p.y) : 0, 0);
  r.rotateX(ring * 0.08 * Math.sin(ring * 8));
  model.draw3d(r);
  r.pop();
}

export function harbourView(h: Harbour, style: BoatLook = PLAISANCE): View {
  const { width: w, height: d, tiles } = h.board;
  const gate = h.boats[0].lane + 0.5;
  const place = harbourPlace(w, d, gate);
  const models = fleet(h).map(kind => vesselModel(kind, style));
  const quayState = `${style.id}-${w}-${d}-${gate}-${tiles.replace(/[^#]/g, '-')}`;
  const look = (dark: boolean): SceneLook => ({
    whole: true, stage: { min: [-8,-1,-9], max: [8,2,7] },
    background: hex(style.sea[+dark]),
    mood: style.child ? lightOf(dark, [1.72, 1.67, 1.54], [0.51, 0.57, 0.70]) : lightOf(dark, [1.86, 1.68, 1.46]),
    lamps: dark ? [
      { at: [w/2+0.1,0.93,gate-d/2-0.73], color: [2,1.09,0.3], reach: 1.4 },
      { at: [-w/2+0.6,1.1,-d/2], color: [1.9,0.92,0.32], reach: 1.7 },
    ] : [],
  });
  const day = look(false), night = look(true);
  return {
    rim, high: 0.45, pitch: 55 * Math.PI / 180,
    ground2d: (r,s,rooms) => sea(r,s,rooms,style),
    draw2d: (r,s,grid) => flat(r,s,grid,h,models,style),
    draw3d(r,s,begin) {
      const dark = r.theme.dark;
      begin(dark ? night : day);
      const time = isAtRest(r) ? 0 : s.time;
      r.material('water');
      r.box(0,-0.13,0,70,0.2,70,hex(style.sea[+dark]),0);
      r.box(0,-0.05,0,w,0.1,d,hex(style.basin[+dark]),0);
      putAround(r, h.board, 0, place, 0, 1);
      r.still('harbour-quay', bake, m => {
        m.translate(-w/2,0,-d/2);
        m.material('stone');
        const stone = style.stone.map(hex);
        const coping = hex(style.coping);
        for (const side of [-1,1]) {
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
      }, quayState);
      r.push();
      r.translate(-w/2,0,-d/2);
      for (let i=1;i<w;i++) r.box(i,0.003,d/2,0.018,0.004,d,withAlpha(C.ink,0.23),0);
      for (let j=1;j<d;j++) r.box(w/2,0.003,j,w,0.004,0.018,withAlpha(C.ink,0.23),0);
      r.material('stone');
      for (const side of [-1,1]) {
        r.push();
        r.translate(w+0.2,0.035,gate+side*0.1);
        r.rotateY(side*0.77);
        r.box(0,0,0,0.31,0.02,0.075,C.sail,0);
        r.pop();
      }
      poses(h,s,r.reducedMotion).forEach((p,i) => vessel(r,models[i],p,time));
      r.pop();
    },
  };
}
