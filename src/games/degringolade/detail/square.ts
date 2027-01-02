import { cap, chance, dim, hex, type V } from '../../../cities/mason';
import { texture } from '../parts/streets/surfaces';
import { frame, row, sides } from '../parts/streets/architecture';
import type { Point } from '../parts/streets/layout';
import type { Sites } from '../parts/streets/part';

const pale = hex(0xc3b8a7), stone = hex(0x948d82), iron = hex(0x243131), green = hex(0x285449);
const angle = (x: number,z: number) => Math.atan2(z,x)*180/Math.PI;

/** The deeper avenue inside the garden and the end of the first row
 * opposite Castiglione are always seen from beyond the garden wall. */
export function garden(add: Parameters<NonNullable<Sites['banks']>>[0], trees: Point[]) {
  for (const p of trees) add(p, ({m})=>{
    const [x,z]=p, h=9.5+chance(z,x)*5.3, r=3.8+chance(x,z)*1.7;
    const green=dim(hex(0x455d30),.86+.33*chance(-x,z));
    m.base=[x,0,z];
    m.use('wood');
    m.box(hex(0x54493a),[x,2.24,z],[.39,4.5,.44],0,'fb');
    m.use('leaf');
    m.round=[x,h*.63,z];
    m.turn(i=>dim(green,.56+i*.27),m.base,[[0,1.52],[r*.79,2.6],[r*.84,h-1.8],[0,h]],5);
    for (let j=0;j<4;j++) {
      const a=j*Math.PI/2+.45;
      const point=(d: number,y: number): V => [x+r*(Math.sin(a)*d+.64*Math.cos(a)),y,z+r*(Math.cos(a)*d-.64*Math.sin(a))];
      m.face(green,[Math.cos(a),0,-Math.sin(a)],point(-1,1),point(1,1),point(1,h+.9),point(-1,h+.9));
      texture(m,j*256+1,769,254,254);
    }
    m.round=null;
  });
}

/** Refuge outlines, axes of the stairs and the garden fence are mapped.
 * Step spacing, rail heights and the paving on the islands are estimates. */
export function square(add: Parameters<NonNullable<Sites['banks']>>[0], islands: Point[][],
  stairs: number[][], fences: Point[][], hedges?: Point[][]) {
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
  for (const [x,z,a,b,width,style] of stairs) add([x,z],site=>{
    const L = Math.hypot(a-x,b-z), { box, bar, at } = frame(site,x,.16,z,angle(a-x,b-z));
    // Model the visible lip and first treads above the ground plane.
    box(iron,L/2,.026,0,L,.052,width);
    for (let j=0;j<6;j++) box(dim(pale,1-j*.13),.16+j*.32,.16-.019*j,0,.319,.12,width-.25);
    if (style) {
      // Stone parapets on the Champs and the Opéra refuges. The
      // escalator has solid cheeks and the wider stairs extra spindles.
      const glass = hex(0xf0d499), full = style===2 || site.detail===0;
      const baluster = (u: number,d: number) => {
        if (site.detail<2) return box(pale,u,.61,d,.17,.83,.19);
        site.m.turn(pale,at(u,0,d),[[.118,.24],[.128,.42],[.067,.52],[.066,.81],[.115,.94]],5);
      };
      for (const k of sides) {
        const d=width*k/2;
        box(stone,L/2,.16,d,L,.31,.33);
        box(pale,L/2,.99,d,L,.18,.41);
        if (full) box(stone,L/2,.6,d,L,.68,.33);
        else row(Math.round(L/.4),L-.31,u=>baluster(u+L/2,d));
        for (const u of [.14,L-.14]) box(pale,u,.56,d,.34,1.05,.39);
        const r=d-k*.38;
        bar(iron,.26,.93,r,L*.68,.13,r,.095);
        if (style===2) {
          bar(hex(0x878b8b),.26,.78,r,L*.68,-.02,r,.31);
          bar(iron,0,.46,r,.26,.93,r,.091);
        }
      }
      box(pale,L,1,0,.46,.2,width);
      box(stone,L,.23,0,.42,.46,width);
      if (full) box(stone,L,.67,0,.41,.63,width);
      else {
        for (const k of sides) for (let s=.43;s<width/2-.15;s+=.43) baluster(L,k*s);
        box(pale,L,.66,0,.42,.83,.43);
        if (style===1) for (const d of [-.78,0,.78]) {
          box(green,L-.26,.35,d,.14,.27,.27);
          site.m.turn(glass,at(L-.35,.34,d),[[0,-.11],[.12,0],[0,.12]],6);
        }
      }
      return;
    }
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
  for (const line of hedges ?? []) for (let i=1;i<line.length;i++) {
    const [x,z]=line[i-1], [a,b]=line[i], w=Math.hypot(a-x,b-z);
    add([(x+a)/2,(z+b)/2],site=>{
      const { box }=frame(site,x,0,z,angle(a-x,b-z));
      const tint=dim(hex(0x3b5028),.77+chance(x,z)*.29);
      box(tint,w/2,.81,0,w+.18,1.43,1.1,'lfbru');
      if (site.detail>1) box(dim(tint,1.45),w/2,1.49,0,w+.1,.23,.98,'fbu');
    });
  }
  for (const line of fences) for(let i=1;i<line.length;i++) {
    const [x,z]=line[i-1], [a,b]=line[i], w=Math.hypot(a-x,b-z);
    if (w<.2) continue;
    // Long sections of the Tuileries boundary need an owner at either
    // end, otherwise their first half vanishes on approach.
    const count=Math.ceil(w/19), width=w/count, gilt=hex(0xc29751);
    const at = (i: number): Point => [x+(a-x)*i/count,z+(b-z)*i/count];
    for(let j=0;j<count;j++) {
      add(at(j+.5),site=>{
        const [p,q]=at(j), { box }=frame(site,p,0,q,angle(a-x,b-z));
        box(stone,width/2,.2,0,width,.48,.42,'ufb');
        box(pale,width/2,.47,0,width,.09,.56,'ufb');
        for(const v of [.56,1.87]) box(iron,width/2,v,0,width,.075,.08,'ufb');
        const n=Math.ceil(width/(hedges ? [.9,.72,.44,.25] : [.63,.54,.3,.17])[site.detail]);
        row(n,width,(t,k)=>{
          box(iron,width/2+t,1.22,0,k%12?.049:.107,1.57,.06,'fb');
          if (site.detail===3) box(hedges ? iron : gilt,width/2+t,2.03,0,.071,.13,.071,'fb');
        });
        if (hedges ? (i===1 && j===0 || i===line.length-1 && j===count-1) : w>24 && (j===0 || j===count-1)) {
          const u=j===0?0:width;
          box(pale,u,1.25,0,.55,2.6,.65);
          box(stone,u,2.5,0,.75,.21,.81);
        }
      });
    }
  }
}
