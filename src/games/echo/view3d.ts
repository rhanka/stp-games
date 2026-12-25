import { hex } from '../../gl/color';
import { createPerspectiveCamera } from '../../gl3d/camera';
import { DAY, EVENING } from '../../gl3d/moods';
import { pickGround } from '../../gl3d/picking';
import { plate } from '../../gl3d/shapes';
import type { Camera, MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { positions, type Layout, type Spot } from './layout';
import { activity, gold, pearl, type Picture, rocks, shapes } from './view';

const profiles = shapes.map(outline => plate(outline, 0.48, 0.11));
const moss = hex(0x759747), jade = hex(0x387457), reed = hex(0x98b94c);
const clay = hex(0xae6943), stone = hex(0x697979), blush = hex(0xffaca9);
const water = hex(0x448996), deep = hex(0x234866);
const morning: SceneLook = {
  whole: true, mood: DAY, light: [-0.48,1,0.38],
  stage: { min: [-8,-0.3,-6], max: [8,2,5] },
};
const evening: SceneLook = {
  ...morning, mood: { ...EVENING, pool: undefined, sky: [0.32,0.38,0.56] },
  lamps: [{ at: [-2,2,-1], color: [1.5,1.1,0.6], reach: 2.4 }, { at: [3,2,1], color: [0.7,1,1.8], reach: 2 }],
};
export const cameraFor = (l: Layout) => createPerspectiveCamera(l, {
  pitch: 50 * Math.PI/180, distance: 10, fov: 0.72,
});
function at(camera: Camera, x: number, y: number, height = 0) {
  const v: MutableVec3 = [0,0,0];
  pickGround(camera,x,y,v,height);
  return v;
}
/** The shared glyph lies on the top face, at the same place as in the flat view. */
export function place(camera: Camera, p: Spot, rise: number) {
  const y = p.y - rise * 0.14 * p.radius;
  const h = 0.31 + rise * 0.18;
  const centre = at(camera,p.x,y,h);
  const radius = at(camera,p.x+p.radius,y,h)[0] - centre[0];
  return { centre, radius };
}
function lily(r: Renderer3D, x: number, z: number, size: number) {
  r.push();
  r.translate(x,0.02,z);
  r.scale(size);
  r.material('leaf');
  r.cylinder(0,0,0,0.54,0.05,jade);
  for (let i=0;i<7;i++) {
    r.rotateY(2*Math.PI/7);
    r.push();
    r.rotateZ(0.34);
    r.scale(1,0.33,0.52);
    r.sphere(0.18,0.22,0,0.21,i%2 ? pearl : blush);
    r.pop();
  }
  r.sphere(0,0.16,0,0.12,gold);
  r.pop();
}
function bank(r: Renderer3D, camera: Camera) {
  r.material('water');
  r.box(0,-0.11,0,64,0.22,48,r.theme.dark ? deep : water,0);
  // A crescent of moss with bulrushes beyond the stepping stones.
  for (let i=-8;i<=8;i++) {
    const x = i*0.94;
    const z = -5.2 + Math.sin(i*1.8)*0.32;
    r.material('stone');
    r.sphere(x,0,z,0.76,stone);
    r.material('grass');
    r.sphere(x+0.24,0.19,z-0.2,0.72,i%2 ? moss : jade);
    if (i%3 === 0) {
      for (let j=-2;j<=2;j++) {
        r.push();
        r.translate(x+j*0.14,0,z+0.64);
        r.rotateZ(-j*0.2);
        r.material('leaf');
        r.cone(0,0.58,0,0.1,1.35,reed);
        if (j%2 === 0) {
          r.cylinder(0,0.7,0,0.025,1.4,jade);
          r.material('felt');
          r.cylinder(0,1.32,0,0.07,0.38,clay);
        }
        r.pop();
      }
    }
  }
  for (const edge of [-20,r.width+20]) {
    for (let i=0;i<7;i++) {
      const [x,,z] = at(camera,edge,(i+0.3)*r.height/7);
      r.material('stone');
      r.sphere(x,0,z,0.22+0.1*Math.cos(i),stone);
      if (i%3 === 0) lily(r,x+(edge ? -0.48 : 0.48),z,0.74);
      else {
        r.material('leaf');
        for (let j=0;j<4;j++) {
          r.push();
          r.translate(x,0.15,z);
          r.rotateY(j*1.7);
          r.rotateZ(0.22);
          r.scale(1,0.18,0.37);
          r.sphere(0.18,0,0,0.36,j%2 ? jade : moss);
          r.pop();
        }
      }
    }
  }
}
export function drawPool(r: Renderer3D, camera: Camera, p: Picture) {
  r.begin(camera,r.theme.dark ? evening : morning);
  bank(r,camera);
  positions(p.layout,p.state,r.reducedMotion).forEach((spot,id) => {
    const { rise } = activity(p,id);
    const { centre:[x,y,z], radius } = place(camera,spot,r.reducedMotion ? 0 : rise);
    r.shadow(x,0.01,z,2*radius,2.2*radius);
    r.push();
    r.material('stone',id);
    r.translate(x,y-0.24,z);
    r.rotateX(-Math.PI/2);
    r.scale(radius,radius*1.1,1);
    r.mesh(profiles[id],0,0,0,rocks[id]);
    r.pop();
  });
}
