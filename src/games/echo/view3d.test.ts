import { expect, it } from 'vitest';
import { darkTestTheme, testTheme } from '../../core/testing';
import { contrast } from '../../gl/color';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { MutableVec3 } from '../../gl3d/types';
import { layout, pick, positions } from './layout';
import { start } from './rules';
import { tunes } from './tunes';
import { gold, ink, pearl, type Picture } from './view';
import { cameraFor, drawPool, place } from './view3d';

it('projects the tops onto their signs and keeps a seated view in both lights', () => {
  expect(Math.min(contrast(ink,pearl),contrast(ink,gold))).toBeGreaterThan(7);
  for (const l of [layout(),layout({ wide:true, width:588, height:320, over:{ left:178,right:61 } })]) {
    const camera = cameraFor(l);
    const s = start(tunes[59],'river');
    const spots = positions(l,s,false);
    expect(place(camera,spots[0],0).radius).toBeGreaterThan(place(camera,spots[4],0).radius);
    for (const rise of [0,1]) spots.forEach((spot,id) => {
      const { centre:[x,y,z], radius } = place(camera,spot,rise);
      const point: MutableVec3 = [0,0,0];
      for (const a of [-0.36,0,0.36]) for (const b of [-0.36,0,0.36]) {
        project(camera,x+a*radius,y,z+b*radius,point);
        expect(pick(l,s,false,point[0],point[1])).toBe(id);
      }
    });
    const picture: Picture = { layout:l, state:s, focus:-1, age:[12,12,12,12,12,12], label:'', buttons:[] };
    for (const theme of [testTheme,darkTestTheme]) {
      const r = createRecordingRenderer3D({ ...l, theme, reducedMotion:true });
      drawPool(r,camera,picture);
      expect(r.stats().triangles).toBeLessThan(60000);
      expect(r.stats().drawCalls).toBeLessThanOrEqual(40);
      const before = r.shapes();
      drawPool(r,camera,{ ...picture, age:[] });
      expect(r.shapes()).toEqual(before);
    }
  }
});
