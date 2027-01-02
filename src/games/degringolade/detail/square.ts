import { cap, dim, hex, type V } from '../../../cities/mason';
import { frame, row, sides } from '../parts/streets/architecture';
import type { Point } from '../parts/streets/layout';
import type { Sites } from '../parts/streets/part';

const pale = hex(0xc3b8a7), stone = hex(0x948d82), iron = hex(0x243131), green = hex(0x285449);
const angle = (x: number,z: number) => Math.atan2(z,x)*180/Math.PI;

/** Refuge outlines, axes of the stairs and the garden fence are mapped.
 * Step spacing, rail heights and the paving on the islands are estimates. */
export function square(add: Parameters<NonNullable<Sites['banks']>>[0], islands: Point[][],
  stairs: number[][], fences: Point[][]) {
  for (const ring of islands) add(ring[0], ({m,detail}) => {
    m.use('stone');
    cap(m,[ring],.152,stone);
    for (let i=1;i<ring.length;i++) {
      const [x,z] = ring[i-1], [a,b] = ring[i];
      const w = Math.hypot(a-x,b-z);
      if (w < .05) continue;
      const n: V = [(b-z)/w,0,(x-a)/w];
      m.face(dim(stone,.72),n,[x,-.06,z],[a,-.06,b],[a,.15,b],[x,.15,z]);
      m.box(pale,[(x+a)*.5,.155,(z+b)*.5],[w+.03,.083,.41],Math.atan2(z-b,a-x),'lfbrud');
      if (detail>=2) for(let j=1;j<w-.31;j++) m.box(iron,[x+j*(a-x)/w,.2,z+j*(b-z)/w],
        [.027,.01,.38],Math.atan2(z-b,a-x),'u');
    }
  });
  for (const [x,z,a,b,width] of stairs) add([x,z],site=>{
    const L = Math.hypot(a-x,b-z), { box, bar, at } = frame(site,x,.16,z,angle(a-x,b-z));
    // Model the visible lip and first treads above the ground plane.
    box(iron,L/2,.026,0,L,.052,width);
    for (let j=0;j<6;j++) box(dim(pale,1-j*.13),.16+j*.32,.16-.019*j,0,.319,.12,width-.25);
    const h=1.04;
    for (const k of sides) {
      const d=k*width/2;
      box(stone,L/2,.13,d,L,.26,.22);
      for (const u of [0,L/2,L]) {
        box(iron,u,.64,d,.125,1.28,.12);
        box(green,u,1.29,d,.18,.14,.18);
      }
      for (const v of [.35,h]) box(green,L/2,v,d,L,.083,.084);
      if (site.detail>1) row(Math.ceil(L/.18),L,t=>box(iron,L/2+t,.67,d,.043,.68,.04,'fb'));
      bar(iron,.1,.91,d-k*.29,L*.52,.09,d-k*.29,.055);
    }
    box(iron,L,h,0,.13,.09,width);
    row(Math.ceil(width/.17),width,t=>box(green,L,.57,t,.055,.94,.045,'lr'));
    const p = at(.14,0,width/2);
    site.m.turn(green,p,[[.16,0],[.075,1.7],[.075,3.07],[.2,3.23]],6);
    site.m.turn(hex(0xe6cb91),p,[[.18,3.21],[.26,3.52],[0,3.67]],7);
  });
  for (const line of fences) for(let i=1;i<line.length;i++) {
    const [x,z]=line[i-1], [a,b]=line[i], w=Math.hypot(a-x,b-z);
    if (w<.2) continue;
    add([(x+a)/2,(z+b)/2],site=>{
      const { box }=frame(site,x,0,z,angle(a-x,b-z));
      box(stone,w/2,.2,0,w,.48,.42,'ufb');
      for(const v of [.49,1.81]) box(iron,w/2,v,0,w,.075,.08,'ufb');
      const n=Math.ceil(w/(site.detail>1?.176:.51));
      row(n,w,(t,k)=>box(iron,w/2+t,1.18,0,k%12?.042:.1,1.6,.06,'fb'));
    });
  }
}
