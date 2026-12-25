import { expect, it } from 'vitest';
import { layout, pick, positions, view } from './layout';
import { start } from './rules';
import { tunes } from './tunes';

it('keeps the stones and controls apart and clear of both corners', () => {
  for (const [width,height] of [[336,460],[544,296],[716,336],[1256,776],[1000,744]]) {
    const scale = width === view.width ? 1 : height/320;
    const l = layout(width === view.width ? undefined : {
      width: width/scale, height: 320, wide: true, over: { left: 166/scale, right: 56/scale },
    });
    const size = (x:number,y:number,w:number,h:number) => {
      expect(Math.min(w,h)*scale).toBeGreaterThanOrEqual(44);
      expect(Math.min(x,y,l.width-x-w,l.height-y-h)).toBeGreaterThanOrEqual(0);
      if (l.wide) expect(y*scale).toBeGreaterThan(x*scale < 272 ? 108 : 48);
    };
    for (const b of l.buttons) size(b.x,b.y,b.width,b.height);
    for (const index of [0,20,50]) {
      const s = start(tunes[index],'river');
      positions(l,s,false).forEach(({x,y,radius},id) => {
        size(x-radius,y-radius,2*radius,2*radius);
        for (const a of [-1,1]) for (const b of [-1,1]) expect(pick(l,s,false,x+a*22/scale,y+b*22/scale)).toBe(id);
      });
    }
  }
});
