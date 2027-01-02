import type { Sight } from '../../../cities/city';
import { dim, hex, Mason, type Paint, type V } from '../../../cities/mason';
import type { Sites } from '../parts/streets/part';

const metal = hex(0x223032), bronze = hex(0x67523d), enamel = hex(0x25554d);
const chalk = hex(0xeae2cb), glass = hex(0xc5d6db), brass = hex(0xba9558);
const empty = () => {};

/** Shared models in metres. The model origin is on the walk, x parallel
 * to the kerb. A group of identical objects costs one instanced call. */
function casting(kind: number, distant = false) {
  const m = new Mason();
  m.use('satin');
  const box = (colour: Paint, x: number, y: number, z: number, w: number, h: number, d: number, sides?: string) =>
    m.box(colour,[x,y,z],[w,h,d],0,sides);
  const post = (x: number, z: number, h: number, r = .048) =>
    m.turn(metal, [x,0,z], [[r,-.08],[r,h],[r*1.42,h+.054],[0,h+.13]], 5);
  if (kind === 5) {
    // Bands of hand-chosen colour on the poster drum, no text or signs.
    const inks = [0x376073,0xc56037,0xecc47d,0x854047,0x31594f,0xbd7649].map(hex);
    m.turn(enamel,[0,0,0],[[.73,.39],[.68,.52],[.646,.57]],10);
    m.turn(i=>i===1?brass:enamel,[0,0,0],[[.671,2.91],[.695,3.05],[.792,3.11],[.763,3.21]],10);
    m.turn(metal,[0,0,0],[[.15,3.57],[.074,3.81],[.1,3.92],[0,4.01]],6);
    for (let i=0;i<12;i++) {
      const p=(j: number,h: number): V => [.668*Math.cos(j*Math.PI/6),h,.668*Math.sin(j*Math.PI/6)];
      const n=p(i+.5,0), v=.8+i%4*.16;
      m.face(inks[i>>1],n,p(i,v),p(i+1,v),p(i+1,2.73),p(i,2.73));
      m.face(inks[(i+4)%6],n,p(i,.59),p(i+1,.59),p(i+1,v),p(i,v));
    }
  } else if (kind === 8) {
    // Newspaper stand, shutter rails, open counter and folding wings.
    for (const sign of [-1,1]) {
      box(enamel,1.27*sign,1.37,.89,.11,2.58,.27);
      box(metal,1.02*sign,2.29,1.21,.07,.09,.93);
      box(hex(0x406a62),1.11*sign,1.22,1.31,.18,2.29,.57);
      box(brass,1.11*sign,2.24,1.34,.2,.08,.62);
    }
    box(enamel,0,2.38,1.36,2.69,.14,1.11);
    box(enamel,0,.99,1.17,2.41,.12,.78);
    box(metal,0,1.68,1.02,1.97,1.21,.081);
    for (let i=0;i<7;i++) box([chalk,glass,bronze][i%3],(i-3)*.247,1.26,1.14,.21,.4,.09,'flr');
  } else if (kind === 10) {
    for (const k of [-1,1]) {
      box(metal,1.18*k,.56,.77,.123,1.14,.13);
      for(let j=0;j<7;j++) box(enamel,1.18*k,.6,j*.18-.48,.049,.74,.055,'lr');
    }
    m.turn(enamel,[-1.17,0,.79],[[.117,.02],[.083,.81],[.057,2.82],[.159,2.93]],6);
    m.turn(chalk,[-1.17,2.93,.79],[[.18,0],[.245,.26],[0,.43]],6);
    for(let j=0;j<5;j++) box(dim(chalk,.93-.16*j),0,.31-j*.015,.661-j*.251,2.23,.04,.239,'u');
  } else if (kind === 15) {
    // Four suspended bowls on curved arms around the tall cast-iron post.
    m.turn(metal,[0,0,0],[[.28,-.05],[.22,.65],[.11,1.17],[.069,8.62],[.16,8.76],[0,9.12]],6);
    for (let j=0; j<4; j++) {
      const a=j*Math.PI/2, p = (r: number, y: number): V => [Math.cos(a)*r,y,Math.sin(a)*r];
      const q=p(1.16,8.47);
      m.bar(metal,p(0,8.69),p(.58,9.08),.069);
      m.bar(metal,p(.58,9.08),p(1.07,8.94),.069);
      m.bar(metal,p(1.07,8.94),p(1.16,8.63),.069);
      m.turn((i)=>i<1?glass:i===2?brass:metal,q,[[0,-.47],[.31,-.18],[.39,-.03],[.4,.04],[0,.24]],6);
    }
  } else if (kind === 16) {
    // Rail sections, including a short foot visible on each side.
    for (const s of [-1,1]) {
      box(metal,s*1.14,.52,0,.082,1.14,.07);
      box(metal,s*1.14,.052,0,.14,.09,.31);
      box(enamel,0,.59+s*.44,0,2.31,.069,.075);
    }
    for (let j=-4; j<=4; j++) box(metal,j*.235,.59,0,.043,.86,.043,'fb');
  } else if (kind === 17) {
    post(0,0,.86);
    m.turn(bronze,[0,0,0],[[.081,.03],[.06,.26]],5);
  } else if (kind === 18) {
    // Lean the frame towards the rack. Open rims, spokes, crank, fork,
    // handlebars, saddle and the small carrier over the rear wheel.
    const cycle=hex(0x257983);
    for (const x of [-.54,.54]) for (let i=0;i<12;i++) {
      const p=(j: number,r: number): V => [x+r*Math.sin(j*Math.PI/6), .37+r*Math.cos(j*Math.PI/6),0];
      const a=p(i,.354), b=p(i+1,.354);
      for (const s of [-1,1]) m.face(metal,[0,0,s],a,b,p(i+1,.303),p(i,.303));
      if (i%3===0) m.bar(bronze,[x,.37,0],b,.013);
    }
    const crank: V=[-.09,.31,0], head: V=[.39,.78,0], saddle: V=[-.19,.81,0];
    for (const a of [[-.54,.37,0] as V,head]) {
      m.bar(cycle,a,crank,.062);
      m.bar(cycle,a,saddle,.049);
    }
    m.bar(metal,crank,[-.22,.93,0],.055);
    m.bar(metal,[.54,.37,0],[.34,1.07,0],.061);
    box(metal,.34,1.08,0,.055,.055,.49);
    box(metal,-.21,.94,0,.26,.074,.16);
    box(enamel,-.57,.77,0,.41,.047,.18);
  } else if (kind === 19) {
    // Two woven chairs on either side of a round brass-edged table.
    if (distant) {
      box(chalk,0,.74,0,.59,.08,.59,'ufblr');
      box(metal,0,.35,0,.09,.7,.09,'fb');
      for (const s of [-1,1]) {
        box(bronze,s*.59,.25,0,.32,.43,.35,'flrb');
        box(hex(0xb4593b),s*.78,.67,0,.067,.51,.43,'fblr');
      }
      return m.model();
    }
    m.turn(i=>i<2?metal:i===2?brass:chalk,[0,0,0],[[.23,0],[.046,.13],[.046,.71],[.345,.75],[0,.78]],7);
    for (const s of [-1,1]) {
      const x=.59*s;
      box(hex(0xad5539),x,.44,0,.41,.085,.43);
      box(hex(0xb4593b),x+s*.19,.765,0,.055,.32,.43);
      for (const d of [-.155,.155]) {
        m.bar(bronze,[x+s*.22,-.024,d],[x+s*.176,.93,d],.047);
        m.bar(bronze,[x-s*.21,-.024,d],[x-s*.164,.46,d],.045);
      }
      box(chalk,x+s*.19,.78,0,.068,.053,.44);
    }
  } else if (kind === 20) {
    const dark = hex(0x314845), oak = hex(0x667059);
    for(const s of [-.64,.64]) {
      for (const d of [-1,1]) m.bar(dark,[s,0,d*.28],[s,.46,0],.092);
      box(dark,s,.52,0,.094,.91,.077);
      box(dark,s,.39,0,.11,.1,.83);
    }
    for(const z of [-.32,-.12,.12,.32]) box(oak,0,.48,z,1.86,.077,.18);
    for(const h of [.72,.91]) box(oak,0,h,0,1.88,.154,.072);
  } else if (kind === 21) {
    // Avenue Marceau and the single curved lanterns along George V.
    m.turn(metal,[0,0,0],[[.23,-.09],[.16,.84],[.088,1.31],[.059,6.86]],5);
    m.bar(metal,[0,6.79,0],[0,7.18,.51],.078);
    m.bar(metal,[0,7.18,.51],[0,7.2,1.08],.073);
    m.bar(metal,[0,7.2,1.08],[0,6.77,1.46],.072);
    m.turn(i=>i===0?chalk:metal,[0,6.65,1.46],[[0,-.24],[.32,-.05],[.35,.034],[.055,.19]],6);
  } else if (kind === 22) {
    const deep=hex(0x285246);
    box(deep,0,.31,0,.88,.64,.85);
    box(metal,0,.63,0,.96,.11,.94);
    m.turn(i=>dim(hex(0x536837),.63+i*.19),[0,.65,0],[[.2,0],[.43,.23],[.43,.54],[.28,.82],[0,.91]],7);
  } else if (kind === 23) {
    // Opposing, flared Paris lanterns on a cast column with scrolls.
    m.turn(metal,[0,0,0],[[.246,-.08],[.207,.62],[.133,.78],[.083,4.57],[.177,4.65],[0,4.99]],5);
    for (const k of [-1,1]) {
      const p: V = [k*.79,5.17,0];
      m.bar(metal,[0,4.54,0],[.58*k,4.78,0],.119);
      m.bar(metal,[.58*k,4.78,0],p,.091);
      m.bar(metal,[k*.36,4.72,0],[k*.27,4.98,0],.055);
      m.turn(i=>i===1?chalk:metal,p,[[.065,-.19],[.18,0],[.29,.57],[.36,.64],[.1,.85],[0,1.03]],5);
      for (const s of [-1,1]) m.bar(metal,[k*.79+s*.18,5.17,0],[k*.79+s*.29,5.74,0],.04);
    }
  } else if (kind === 24) {
    if (distant) {
      box(chalk,0,.22,0,.206,.382,.206,'ufblr');
      box(metal,0,.042,0,.23,.106,.23,'fblr');
      return m.model();
    }
    m.turn(i=>i===0 ? metal : i===1 ? hex(0x9a9891) : chalk,
      [0,0,0],[[.14,-.026],[.12,.065],[.109,.405],[0,.413]],6);
  } else if (kind===34 || kind===35) {
    // Stationary, faceless silhouettes. Two poses share the same scale
    // as the café chairs. A soft dark base anchors the feet to the walk.
    const tall = kind===34, jacket=hex(tall ? 0xa35136 : 0xe2caa1);
    const trousers=hex(tall ? 0x273a4a : 0x42576c), h=tall ? 1.48 : 1.37;
    m.use('matte');
    if (distant) {
      for (const s of [-1,1]) box(trousers,s*.099,.41,0,.154,.85,.155,'fblr');
      box(jacket,0,h-.345,0,.481,.658,.286,'ufblr');
      box(bronze,0,h+.15,0,.235,.318,.225,'ufblr');
      return m.model();
    }
    box(hex(0x69635e),0,.009,0,.52,.012,.35,'u');
    for (const sign of [-1,1]) {
      const x=sign*.114, z=sign*(tall?.039:.083);
      m.bar(trousers,[x,.05,z],[sign*.09,.91,0],.144);
      box(metal,x,.06,z+.04,.151,.12,.26,'ufblr');
      m.bar(jacket,[sign*.195,h-.117,0],[sign*.24,h-.622,sign<0?.11:.03],.113);
    }
    box(jacket,0,h-.345,0,.389,.658,.286,'ufblr');
    if (!tall) box(bronze,-.231,.918,.069,.165,.26,.297,'ufblr');
    m.turn(i=>i<2 ? hex(tall ? 0x996944 : 0xcb9874) : metal,[0,h,0],
      [[.087,-.042],[.142,.12],[.137,.229],[.093,.3],[0,.317]],5);
  } else if (kind === 27) {
    // The mapped standard carries the higher central light. Its four
    // neighbours sit on short flared branches, lower than the crown.
    m.turn(metal,[0,0,0],[[.118,4.57],[.22,4.71],[.125,4.85]],6);
    for (let j=0;j<4;j++) {
      const a = j * Math.PI / 2;
      const at = (r: number, y: number): V => [r*Math.cos(a),y,r*Math.sin(a)];
      m.bar(metal,at(0,4.63),at(.52,4.94),.135);
      m.bar(metal,at(.52,4.94),at(.68,5.39),.098);
      m.turn(i=>i===1 ? chalk : metal,at(.68,5.37),[[.08,-.12],[.186,0],[.31,.5],[.35,.61],[0,.83]],5);
    }
  } else if (kind === 28) {
    // The shorter branch on the garden walk overhangs the cycle track.
    m.turn(metal,[0,0,0],[[.09,3.67],[.16,3.79],[.091,3.94]],6);
    m.bar(metal,[0,3.71,0],[0,4.07,-.86],.113);
    m.bar(metal,[0,4.07,-.86],[0,4.47,-1.07],.106);
    m.bar(metal,[0,4.04,-.73],[0,4.26,-.43],.087);
    m.turn(i=>i===1 ? chalk : metal,[0,4.4,-1.07],[[.081,-.1],[.17,0],[.28,.49],[.31,.55],[0,.84]],6);
  } else if (kind === 32 || kind === 33) {
    if (kind===32) {
      // Paired lower lights and a stepped base on the Opéra refuges.
      m.turn(metal,[0,0,0],[[.39,0],[.35,.26],[.27,.34],[.19,1.25],[.27,1.29],[.14,1.42]],6);
      for (const k of [-1,1]) {
        m.bar(metal,[0,3.38,0],[.56*k,3.63,0],.122);
        m.bar(metal,[.56*k,3.63,0],[.74*k,3.99,0],.082);
        m.turn(i=>i===1 ? chalk : metal,[.74*k,3.97,0],[[.089,-.1],[.16,0],[.25,.51],[.32,.56],[0,.75]],5);
      }
    } else {
      // The small clock on the east walk has hands but no lettering.
      box(metal,0,3.32,0,.97,.73,.39);
      for (const k of [-1,1]) {
        box(chalk,0,3.32,.204*k,.836,.605,.031,'fb');
        m.bar(metal,[0,3.32,.245*k],[k*.21,3.36,.245*k],.045);
        m.bar(metal,[0,3.32,.245*k],[-k*.09,3.54,.245*k],.046);
      }
    }
  } else if (kind === 29) {
    // Parked two-wheelers outside the arcades of Castiglione. A stepped
    // seat, a swept leg shield and a small windscreen form the silhouette.
    const body=hex(0x263046), tyre=hex(0x17171d);
    box(tyre,0,.03,0,1.64,.03,.58,'u');
    for (const x of [-.62,.62]) {
      const p=(i: number,k: number): V => [x+.255*Math.sin(i*Math.PI/4),.27+.255*Math.cos(i*Math.PI/4),k*.114];
      for (let i=0;i<8;i++) {
        const a=(i+.5)*Math.PI/4;
        m.face(tyre,[Math.sin(a),Math.cos(a),0],p(i,-1),p(i,1),p(i+1,1),p(i+1,-1));
      }
      for (const k of [-1,1]) {
        for (let i=0;i<8;i++) m.face(tyre,[0,0,k],p(i,k),p(i+1,k),[x,.27,k*.114]);
        box(glass,x,.27,k*.119,.165,.18,.016,'fb');
      }
    }
    box(body,-.37,.47,0,.93,.39,.48,'lfbru');
    box(tyre,-.32,.728,0,1.02,.145,.475,'lfbru');
    box(body,.28,.296,0,.52,.127,.453,'fbu');
    m.bar(body,[.41,.3,0],[.55,.98,0],.378);
    box(metal,.51,1.03,0,.16,.126,.734,'lfbru');
    box(chalk,.757,.882,0,.047,.102,.199,'r');
    box(hex(0x8d352f),-.85,.596,0,.04,.096,.26,'l');
    m.face(hex(0x526074),[.85,.44,0],[.68,1,-.251],[.68,1,.251],[.39,1.43,.191],[.39,1.43,-.191]);
  } else if (kind === 25 || kind === 26 || kind === 30 || kind === 31) {
    // Parked outside the course. Plain saloon and hatchback outlines
    // with no plates or badges. Both share the same swept clearance.
    const saloon = kind===25 || kind===30;
    const boot = saloon ? -1.03 : -1.5, top = saloon ? 1.34 : 1.49;
    const coat = hex(kind===25 ? 0x39414a : kind===26 ? 0xcfc9bf : kind===30 ? 0x8a9097 : 0x303134);
    const tyre = hex(0x181a1e), tint = hex(0x1d303e);
    box(tyre,0,.044,0,3.94,.015,1.69,'u');
    box(tyre,0,.262,0,3.72,.22,1.55,'flrb');
    box(coat,0,.599,0,3.82,.515,1.6,'flrbu');
    box(tyre,1.916,.536,0,.031,.174,.86,'r');
    const panel = (a: V,b: V,c: V,d: V,n: V) => m.face(tint,n,a,b,c,d);
    for (const s of [-1,1]) {
      const z = s*.76;
      panel([-1.55,.857,z],[1.22,.857,z],[.61,top,s*.59],[boot,top,s*.59],[0,.2,s]);
      if (!distant) m.bar(coat,[-.19,.85,z],[-.21,top,s*.59],.087);
      const end = s>0 ? 1.22 : -1.55, rim = s>0 ? .61 : boot;
      panel([end,.857,-.76],[end,.857,.76],[rim,top,.59],[rim,top,-.59],[s,.32,0]);
      if (distant) {
        box(s>0 ? glass : hex(0xaa312b),s*1.922,.713,0,.044,.109,1.33,'lr');
        continue;
      }
      box(dim(coat,.75),s*1.91,.379,0,.092,.115,1.56,'lrud');
      box(coat,.873,1.013,s*.838,.21,.119,.184,'lrufb');
      for (const k of [-1,1]) {
        box(s>0 ? glass : hex(0xaa312b),s*1.922,.713,k*.55,.044,.135,.42,'lr');
        const at = (j: number,r: number): V => [k*1.21+r*Math.cos(j*Math.PI/4),.32+r*Math.sin(j*Math.PI/4),s*.819];
        for (let i=0;i<8;i++) {
          m.face(tyre,[0,0,s],at(i,.32),at(i+1,.32),at(i+1,.17),at(i,.17));
          m.face(hex(0x938e85),[0,0,s],at(i,.17),at(i+1,.17),at(0,0));
        }
      }
    }
    box(coat,(boot+.61)/2,top,0,.67-boot,.068,1.23,'ufblr');
  }
  return m.model();
}

type Fit = NonNullable<Sites['fixtures']>;
export function fixtures(light?: (o: Parameters<Fit>[0][number]) => [kind: number, angle: number] | undefined): Fit {
  return (objects, locate, jobs) => {
    const points = objects.flatMap(o => {
      const [x,z] = o.at;
      const override = o.kind===1 ? light?.(o) : undefined;
      if (!override && o.kind<15 && o.kind!==5 && o.kind!==8 && o.kind!==10) return [];
      const [,y] = locate(o.at);
      // Vary the colour within each row without adding a mesh per car.
      const parked = o.kind===25 || o.kind===26;
      const variation = Math.floor(Math.abs(2*x+z)) % 7;
      const kind = override?.[0] ?? (parked && variation<3 ? o.kind+5 : o.kind);
      const turn = override?.[1] ?? -o.angle*Math.PI/180;
      return [{ x,y,z,kind,turn,dist:0, drawn:false }];
    });
    return batchesFor(objects,points,jobs);
  };
}

type Fixture = {
  x: number; y: number; z: number; kind: number; turn: number;
  dist: number; drawn: boolean; near?: boolean;
};
const reducible = new Set([19,24,25,26,30,31,34,35]);
function batchesFor(objects: { kind: number }[], points: Fixture[], jobs?: (() => void)[]): ReturnType<Fit> {
  // Take these out of the district builder. They live in the instanced
  // draws alone. Never remove any of the ordinary survey records.
  for (let i=objects.length-1; i>=0; i--) if (objects[i].kind>=15) objects.splice(i,1);
  const kinds = new Set(points.map(p => p.kind));
  const batches = new Map([...kinds].map(kind => {
    const batch = (far: boolean) => {
      let model: ReturnType<typeof casting>;
      const item = { name:'paris-fixture-'+kind+(far?'-far':''), bake:()=>model, cost:0 };
      const cast = () => {
        model = casting(kind,far);
        item.cost = model.indices.length/3;
      };
      if (jobs) jobs.push(cast);
      else cast();
      return item;
    };
    const near = batch(false);
    return [kind,{near, far:reducible.has(kind) ? batch(true) : near}];
  }));
  const visible: typeof points = [];
  return (r, eye) => {
    const sight = eye as Sight;
    const max = r.level==='high' ? 112 : r.level==='medium' ? 78 : 46;
    visible.length=0;
    for (const p of points) {
      const x=p.x-eye.x, z=p.z-eye.z;
      const reach = p.kind===15 ? max*1.45 : p.kind===17 ? max*.58 : max;
      const d=x*x+z*z;
      const front = x*sight.lookX+z*sight.lookZ;
      if (d>reach*reach || front < -2 || Math.abs(x*sight.lookZ-z*sight.lookX) > front*sight.wide+5) {
        p.drawn=false;
        continue;
      }
      // Keep the present model over a four-metre band. A new object
      // must beat the previous occupant of the last slot by 1.5 m.
      const boundary = p.near === undefined ? 32 : p.near ? 34 : 30;
      p.near=d<=boundary*boundary;
      p.dist=Math.sqrt(d)-(p.drawn ? 1.5 : 0);
      visible.push(p);
    }
    visible.sort((a,b)=>a.dist-b.dist);
    let room = r.level==='high' ? 2300 : r.level==='medium' ? 1580 : 730;
    for (const p of visible) {
      const pair=batches.get(p.kind)!;
      const b=p.near ? pair.near : pair.far;
      p.drawn=b.cost<=room;
      if (!p.drawn) continue;
      room-=b.cost;
      r.push();
      r.translate(p.x,p.y,p.z);
      r.rotateY(p.turn);
      r.still(b.name,b.bake,empty);
      r.pop();
    }
  };
}
