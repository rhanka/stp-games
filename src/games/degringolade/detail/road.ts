import { chance, dim, hex, type Paint, type V } from '../../../cities/mason';
import type { Sites } from '../parts/streets/part';
import { texture } from '../parts/streets/surfaces';

const up: V = [0, 1, 0], iron = hex(0x292e30), seam = hex(0x636163);
const asphalt = hex(0x58575a), granite = hex(0xaaa59b);
const walk = hex(0x827e7b), pale = hex(0xebe6d7), stripe = dim(pale, .89);

/** Continue the cross streets through the walk, below the playable
 * surface. Widths are estimates. These do not extend the race route. */
export function junctions(exits: number[][]): NonNullable<Sites['banks']> {
  return add => {
    for (const [x,z,a,b,width,length] of exits) {
      const d = Math.hypot(a-x,b-z), dx = (a-x)/d, dz = (b-z)/d, w = width/2;
      add([x,z], ({m,detail}) => {
        const point = (s: number, t: number, y: number): V => [x+s*dx-t*dz,y,z+s*dz+t*dx];
        const band = (p: Paint,l: number,r: number,s: number,t: number,h: number) =>
          m.face(p,up,point(s,l,h),point(t,l,h),point(t,r,h),point(s,r,h));
        m.use('felt');
        m.base = [x,0,z];
        band(asphalt,-w,w,0,length,-.006);
        const start = width >= 12 ? 21 : 10;
        for (const sign of [-1,1]) {
          const i = sign*w;
          band(seam,i-sign*.3,i,start,length,-.003);
          band(walk,i,i+sign*3.8,start,length,-.016);
          band(granite,i,i+sign*.4,start,length,.05);
        }
        if (!detail) return;
        if (width >= 9) for (let i=start+10;i<length-3;i+=9) band(stripe,-.07,.07,i,i+2.6,.003);
        for (let i=.55-w; i<w-.5; i++) band(stripe,i,i+.46,start+2,start+5,.005);
      });
    }
  };
}

/** The cuts follow the collision boundary. Paint and repairs use only
 * the drawing surface and do not change any collision or race data. */
type Profile = {
  stripes: number[];
  cycle: boolean;
  parking: boolean;
  widening: boolean;
  fork?: { lane: number; at: number; spread: number; shift: number };
};
type Surface = NonNullable<Sites['surface']>;
export const road = (...args: [...Parameters<Surface>, Profile?]) => {
  const [site, a, b, c, crossing, station, , kerbs, paving, walks, profile] = args;
  const { m, detail } = site;
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
  const vx = dx / length, vz = dz / length;
  const at = (s: number, d: number, h: number): V => [
    a[0] + s * vx - d * vz, a[3] + h + (b[3] - a[3]) * s / length, a[1] + s * vz + d * vx,
  ];
  const slab = (p: Paint, lo: number, hi: number, y: number, start = 0, end = length) =>
    m.face(p, up, at(start,lo,y), at(end,lo,y), at(end,hi,y), at(start,hi,y));
  const left = -a[4], right = a[2] + left, offset = station - length / 2;
  const fan = paving === 'fan', sets = fan || paving === 'square';
  const ring = fan && a[2] > 30, champs = fan && !ring && a[2] > 18;
  const marceau = fan && a[2] === 10.8, george = fan && a[2] === 6.6;
  const serbie = fan && a[2] === 5.6;
  const vendome = paving === 'square';
  const { cycle: cycleway, widening, fork, stripes=walks } = profile ?? {};
  const offCrossing = (s: number, t: number) => !stripes.some(at => at>offset+s-2 && at<offset+t+2);
  const base = vendome ? hex(0xb4afa5) : fan ? hex(ring ? 0x787879 : 0x737477) : asphalt;
  const count = detail > 1 ? Math.ceil(length / 3.5) : 1;
  const periodic = (step: number, w: number, start: number, end: number, draw: (u: number, v: number) => void) => {
    for (let s = Math.floor((offset + start) / step) * step - offset; s < end; s += step) {
      if (s + w > start) draw(Math.max(s, start), Math.min(s + w, end));
    }
  };
  m.base = at(0,0,0);
  m.use('felt');
  const stones = (l: number, r: number, h: number, paint: Paint) => {
    if (!sets || detail < 2) return slab(sets ? dim(paint,.74) : paint,l,r,h);
    const n = Math.ceil((r - l) / 6.8), width = (r-l)/n;
    for (let k = 0; k < count; k++) for (let j = 0; j < n; j++) {
      slab(dim(paint,.98 + .04 * chance(j,offset,k)), l + j * width, l + (j+1) * width, h, k*length/count, (k+1)*length/count);
      texture(m, 900, fan ? 166 : 461, Math.min(120, length*40/count), Math.min(244, width*40));
    }
  };
  stones(left, right, 0, base);
  if (ring) {
    const next = Math.hypot(c[0]-b[0],c[1]-b[1]), blue = hex(0x477392);
    const point = (u: number): V => [b[0]-(c[1]-b[1])*u/next,b[3]+.012,b[1]+(c[0]-b[0])*u/next];
    m.face(blue,up,at(0,.75,.012),point(.75),point(.85),at(0,.85,.012));
  }
  if (vendome) {
    // The two flush courses of granite on either side of the small setts.
    for (const d of [left+.46,right-.77]) {
      slab(dim(granite,.69),d,d+.31,.009);
      slab(dim(granite,.94),d+.025,d+.285,.012);
      if (detail>1) periodic(1.37,.037,0,length,(s,t)=>slab(dim(granite,.73),d,d+.31,.015,s,t));
    }
  }
  const lanes = Math.max(1, Math.round(a[2] / 3.35)), lane = a[2] / lanes;
  if (!ring && paving !== 'square' && detail) {
    for (let j = 1; j < lanes; j++) {
      const u = left + j * lane;
      if (j===fork?.lane) {
        const axis = u + fork.shift;
        const { at: split, spread } = fork;
        slab(stripe,axis-.067,axis+.067,.012);
        if (offset<split && offset+length>split-22) {
          const from=Math.max(0,split-22-offset), to=Math.min(length,split-offset);
          const point=(s: number,d: number)=>at(s,axis+(split-offset-s)*spread+d,.014);
          m.face(stripe,up,point(from,0),point(from,.13),point(to,.13),point(to,0));
        }
      }
      else if (!profile?.parking && !serbie) periodic(marceau && j === 2 ? 4.4 : 9, marceau ? 2.38 : 2.8, 0, length, (s,t) => {
        // Unlike the approach to Marceau, the markings up the Champs
        // have mostly worn away across the granite.
        const strength = chance(offset+s,j);
        if (offCrossing(s,t) && (!champs || strength>.39)) {
          slab(dim(stripe,champs ? .24+.23*strength : .62+.26*strength), u-.069, u+.069, .014, s,t);
        }
      });
    }
    if (!sets) for (let j = 0; j < lanes; j++) for (const i of [-.76,.76]) {
      const u = left + (j+.5) * lane + i;
      slab(dim(asphalt,.918+.058*chance(j,i,Math.floor(station/37))), u-.27, u+.27, .004);
    }
  }
  // Keep repairs fixed to the link across district rebuilds. Exposed
  // setts break up the old topping on the Champs. On asphalt a narrow
  // tar joint follows the line of a trench before bending away.
  if (detail>1 && !vendome && length>2 && !crossing) {
    const seed = chance(station,7), worn = chance(station,5);
    const middle = left + (Math.floor(seed*lanes)+.5)*lane;
    const u = ring ? (seed-.5)*11 : middle;
    const s = length*(.08+.17*worn), t = length*(.71+.21*seed);
    const repair = dim(base,(sets ? .645 : .83)+.085*seed);
    if (offCrossing(s,t) && worn < (champs ? .8 : sets ? .33 : .56)) {
      const w = .32+.65*worn, k = s+(t-s)*.24, l = s+(t-s)*.8;
      const p = (x: number,z: number) => at(x,u+z,.006);
      m.face(repair,up,p(s,-w*.63),p(k,-w),p(k,w),p(s+.22,w*.8));
      m.face(repair,up,p(k,-w),p(l,-w*.9),p(l,w*.63),p(k,w));
      m.face(repair,up,p(l,-w*.9),p(t,-w*.57),p(t-.15,w*.54),p(l,w*.63));
      if (sets) {
        // Thin islands of tar and stone along the ragged edge.
        slab(dim(base,.69),u+w+.09,u+w+.24,.007,k,(k+l)/2);
        slab(dim(base,.71),u-w-.08,u-w+.17,.008,l-.31,t);
      }
    }
    if (!sets && seed>.26) {
      const joint = dim(asphalt,.73);
      const z = u+.45-worn, k = length*.63;
      const p = (x: number,d: number) => at(x,z+d,.009);
      m.face(joint,up,p(0,0),p(k,.16),p(k,.21),p(0,.055));
      m.face(joint,up,p(k,.16),p(t,-.43),p(t,-.36),p(k,.21));
      m.face(joint,up,p(t,-.43),p(length,-.48),p(length,-.45),p(t,-.36));
    }
  }
  // Cast-iron inspection plates and the seam of the reinstated asphalt.
  // Position and intervals are estimates. Keep these out of the islands.
  if (detail>1 && !ring && !vendome && !crossing) {
    periodic(34.7,1.08,0,length,(s,t)=>{
      if (t-s<1 || !offCrossing(s,t)) return;
      const u=chance(offset+s)<.5 ? left+lane*.66 : right-lane*.62;
      slab(dim(base,sets?.59:.87),u-.54,u+.54,.01,s,t);
      const centre=at(s+.54,u,.014);
      for(let j=0;j<10;j++){
        const p=(i: number,r: number)=>at(s+.54+r*Math.cos(i*.2*Math.PI),u+r*Math.sin(i*.2*Math.PI),.014);
        m.face(j<3 ? seam : iron,up,p(j,.39),p(j+1,.39),p(j+1,.33),p(j,.33));
        m.face(hex(0x545456),up,p(j,.33),p(j+1,.33),centre);
      }
      for(let j=-2;j<3;j++) slab(iron,u-.2,u+.2,.018,s+.52+j*.096,s+.552+j*.096);
    });
  }
  for (const sign of [-1,1]) {
    const edge = sign < 0 ? left : right, d = sign < 0 ? -b[4] : b[2] - b[4];
    const next = Math.hypot(c[0]-b[0], c[1]-b[1]);
    const end: V = [b[0] - (c[1]-b[1])*d/next, b[3], b[1]+(c[0]-b[0])*d/next];
    if (sets && detail > 1 && sign*(vx*(c[1]-b[1])-vz*(c[0]-b[0])) < -.015) {
      const n = Math.ceil(Math.abs(edge)/6);
      const point = (j: number): V => [b[0]+(end[0]-b[0])*j/n,b[3],b[1]+(end[2]-b[1])*j/n];
      for (let j=0;j<n;j++) {
        const p = at(length,edge*(j+1)/n,0), q = point(j+1);
        m.face(base,up,at(length,edge*j/n,0),point(j),q,p);
        texture(m,900,fan?166:461,Math.min(120,Math.hypot(p[0]-q[0],p[2]-q[2])*40),Math.abs(edge)*40/n);
      }
    } else m.face(sets ? dim(base,.74) : base, up, at(length,0,0), at(length,edge,0), end);
    const [from,to] = kerbs[sign < 0 ? 0 : 1];
    const edgeAt = (u: number) => edge + sign * u;
    const width = champs ? 21 : marceau ? 15 : george ? 16 : ring ? 15 : cycleway && sign>0 ? 19 : vendome ? 36 : 9;
    const pavingStone = champs || ring || vendome || fork || widening;
    const surface = pavingStone ? dim(granite, ring ? .72 : .88) : walk;
    if (vendome) {
      // No raised gutter at the edge of the bollards. Run the same
      // paving under the parked cars and meet the apron beyond them.
      const strip = edgeAt(4.5);
      stones(Math.min(edge,strip),Math.max(edge,strip),-.018,dim(base,1.035));
      slab(surface,strip,edgeAt(width),-.026);
      continue;
    }
    if (from > 0) slab(dim(surface,.89),edge,edgeAt(width),-.039,0,Math.min(from,length));
    if (to < length) slab(dim(surface,.89),edge,edgeAt(width),-.039,Math.max(from,to,0),length);
    if (to - from < .03) continue;
    // Parking edge on Serbie and George V, cycle channel on the Champs.
    // The low separator stops at the section of the junction left open.
    const parking = serbie || george || profile?.parking;
    const cycle = cycleway && sign>0;
    const wide = cycle ? 11.5 : champs ? 2.55 : parking ? 2.06 : widening ? 2.45 : 0;
    const line = (paint: Paint, l: number, r: number, h: number, s=from, t=to) => slab(paint,edgeAt(l),edgeAt(r),h,s,t);
    if (wide) {
      stones(Math.min(edge,edgeAt(wide)),Math.max(edge,edgeAt(wide)),-.012,dim(base,.89));
      if (parking && detail) periodic(1.68,.55,from,to,(p,q) => line(stripe,.08,.19,.009,p,q));
      if (cycle) {
        // The race follows the narrow lane next to the arcades. The
        // traffic lane and the cycle track lie between it and the garden.
        line(dim(asphalt,1.09),.02,5.64,.001);
        line(dim(asphalt,.98),6.29,11.5,.001);
        line(stripe,.03,.18,.01);
        line(iron,5.52,6.32,.009);
        line(granite,5.63,6.22,.088);
        line(pale,5.63,5.73,.09);
        line(stripe,6.47,6.58,.012);
        if (detail) periodic(4.5,1.49,from,to,(s,t)=>line(stripe,8.76,8.89,.014,s,t));
      }
      if (widening && detail) periodic(3.61,1.11,from,to,(s,t)=>line(stripe,.05,.18,.014,s,t));
      if (champs) {
        line(seam,.03,.5,.011);
        line(granite,.1,.42,.078);
        m.face(seam,[sign*vz,0,-sign*vx],at(from,edgeAt(.1),-.01),at(to,edgeAt(.1),-.01),
          at(to,edgeAt(.1),.078),at(from,edgeAt(.1),.078));
      }
    }
    if (marceau && sign < 0 && station > 1090) {
      line(granite,6,6.26,.037);
    }
    const l = wide, outer = l + .34;
    // A dark damp strip, then a softer penumbra where the tarmac
    // meets the gutter. Use the same material as the lane below.
    const shadow = dim(base,sets ? .57 : .78);
    if (detail && !cycle) {
      line(dim(base,sets ? .67 : .9),l-.76,l-.46,.004);
      line(shadow,l-.46,l-.29,.007);
    }
    line(iron,l-.29,l,.009);
    line(dim(seam,.76),l-.26,l-.078,.012);
    if (!parking && !ring && !champs && a[2] >= 8) line(stripe,l-.52,l-.4,.015);
    const wall = (p: Paint, s: number, t: number, u: number) => m.face(p,[sign*vz,0,-sign*vx],
      at(s,edgeAt(u),-.04),at(t,edgeAt(u),-.04),at(t,edgeAt(u),.131),at(s,edgeAt(u),.131));
    m.use('stone');
    wall(dim(granite,.56),from,to,l);
    line(granite,l,outer,.131);
    m.use('felt');
    // A strip of concrete falls to the asphalt walk. The two edging
    // courses and the trench covers stay visible along its whole length.
    m.face(surface,up,at(from,edgeAt(outer),.13),at(to,edgeAt(outer),.13),
      at(to,edgeAt(outer+1),-.023),at(from,edgeAt(outer+1),-.023));
    line(surface,outer+1,width,-.022);
    if (!detail) continue;
    if (marceau && sign < 0 && station > 1090) {
      line(dim(asphalt,1.13),2.12,6.03,-.008);
      line(granite,2.03,2.35,.051);
    }
    line(dim(granite,1.25),l,l+.05,.134);
    const strip = outer + (marceau && sign < 0 && station > 1090 ? 7.5 : cycleway && sign<0 ? .7 : 2.1);
    line(dim(surface,.72),strip,strip+.54,-.008);
    line(granite,strip+.04,strip+.5,-.003);
    if (detail < 2) continue;
    periodic(1.18,.036,from,to,(s,t) => {
      line(seam,l,outer,.137,s,t);
      line(dim(iron,1.5),l-.26,l,.018,s,t);
      line(seam,strip,strip+.54,.002,s,t);
    });
    if (pavingStone) {
      const n = detail > 2 ? 5 : 2;
      for(let j=0;j<n;j++){
        const d = outer+1+j*1.04;
        line(dim(surface,.7),d,d+.032,-.011);
        periodic(2.28,.038,from,to,(s,t)=>line(dim(surface,.73),d,d+1.04,-.009,s,t));
      }
    }
    periodic(21,.78,from,to,(s,t)=>{
      line(iron,l-.39,l,.021,s,t);
      for (let p=s+.04;p<t-.04;p+=.095) line(granite,l-.37,l-.025,.025,p,p+.033);
    });
  }
  // Addresses follow the survey stations. Stop stripes at the district
  // boundary even when it cuts right through the crossing.
  for (const s of stripes) {
    const lo=Math.max(0,s-1.7-offset), hi=Math.min(length,s+1.7-offset);
    if (hi<=lo) continue;
    const extra = widening ? 2.45 : 0;
    for (let u=left-extra+.31;u<right+(cycleway ? 11.5 : extra)-.52;u++)
      slab(dim(stripe,.73+.24*chance(s,u)),u,u+.47,.026,lo,hi);
  }
};
