import { hex, mix, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { Pen } from '../../gl3d/loft';
import type { Material } from '../../gl3d/materials';
import { loftSections, symmetric } from '../../gl3d/sections';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D, Vec3 } from '../../gl3d/types';
import { PAINT, type BoatLook, type Vessel } from './boat-looks';

/** Longitudinal station, gunwale and waterline half-beams, sheer, keel, and bottom (0 V, 1 flat). */
export type Station = readonly [x: number, gunwale: number, waterline: number, sheer: number, keel: number, bottom: number];
type Draw3 = (r: Renderer3D) => void;
type Plan = (points: readonly Vec3[], color: Color) => void;
export type Finish = readonly [color: Color, material: Material];

const { cream, timber, darkWood, brass, sail, glass, rubber } = PAINT;
export const wood: Finish = [timber, 'wood'];
export const varnish: Finish = [darkWood, 'varnish'];
export const ivory: Finish = [cream, 'enamel'];
export const metal: Finish = [brass, 'satin'];
export const window: Finish = [glass, 'varnish'];
export const cloth: Finish = [sail, 'cloth'];
export const dark: Finish = [rubber, 'satin'];

const sides = [-1, 1];
const selectionColor = hex(0xffcf49);
const point = (x: number, y: number, z: number): Vec3 => [x, y, z];
const round = lathe([[0, -0.5], [0.5, -0.5], [0.5, 0.5], [0, 0.5]], 6);

function patch(pen: Pen<'surface'>, grid: readonly (readonly Vec3[])[]) {
  for (let i = 1; i < grid.length; i++) for (let j = 1; j < grid[i].length; j++) {
    pen.face([...grid[i - 1][j - 1]], [...grid[i][j - 1]], [...grid[i][j]], [...grid[i - 1][j]]);
  }
}

function stripPlan(poly: Plan, a: Vec3, b: Vec3, width: number, color: Color) {
  const angle = Math.atan2(b[2] - a[2], b[0] - a[0]);
  const u = Math.cos(angle) * width / 2, v = Math.sin(angle) * width / 2;
  poly([point(a[0]-v,0,a[2]+u), point(b[0]-v,0,b[2]+u), point(b[0]+v,0,b[2]-u), point(a[0]+v,0,a[2]-u)], color);
}

export function outline(poly: Plan, stations: readonly Station[], color: Color, length = 1, beam = 1, y = 0) {
  for (let i = 1; i < stations.length; i++) {
    const [a, w] = stations[i - 1], [b, v] = stations[i];
    poly([point(a*length,y,-w*beam), point(a*length,y,w*beam), point(b*length,y,v*beam), point(b*length,y,-v*beam)], color);
  }
}

export class BoatModel {
  private draws: Draw3[] = [];
  private plans: ((poly: Plan) => void)[] = [];
  private readonly selection: Mesh;
  readonly key: string;
  readonly paint: Finish;

  constructor(readonly kind: Vessel, readonly stations: readonly Station[], readonly look: BoatLook, rail: Finish = ivory) {
    this.key = `vessel-${look.id}-${kind}`;
    this.paint = [hex(look.hull[kind]), look.finish];
    rail = kind === 'hero' ? this.paint : this.finish(rail);
    const halo = new Pen<'surface'>();
    halo.use('surface');
    outline(points => halo.face(...points.map(p => [...p])), stations, cream, 1.045, 1.19, 0.027);
    this.selection = halo.meshes()[0][1];
    const pen = new Pen<'surface'>();
    loftSections(pen, 'surface', stations.map(([x, gun, water, top, keel, flat], i) => {
      // Solid transoms/stems cap the open interior. Round bilges and flat bottoms carry their beam lower.
      const end = i === 0 || i === stations.length - 1;
      const rim = Math.min(look.proportions.gunwale, gun * 0.4);
      const floor = end ? top : keel + 0.05;
      return [x, symmetric([
        [0, keel], [water * (0.48 + 0.34 * flat), keel * (0.70 + 0.28 * flat)],
        [water, 0], [gun, top], [gun - rim, top], [gun * 0.67, floor], [0, floor],
      ])];
    }));
    this.mesh(pen, this.paint);
    this.plans.push(poly => outline(poly, stations, this.paint[0]));
    // Open cockpit: the floor sits down inside the sheer and the gunwale follows every station.
    const boards = new Pen<'surface'>();
    boards.use('surface');
    outline(points => boards.face(...points.map(p => [...p])), stations, darkWood, 1, 0.63, 0.028);
    this.mesh(boards, this.finish(varnish));
    this.plans.push(poly => outline(poly, stations, this.finish(varnish)[0], 1, 0.82));
    const band = new Pen<'surface'>();
    band.use('surface');
    for (const side of sides) {
      const course = stations.map(([x, gun, water, top]) => {
        const lower = Math.max(0.01, top - (kind === 'hero' ? 0.075 : 0.037));
        const rim = Math.min(kind === 'hero' ? 0.085 : look.proportions.gunwale, gun * 0.45);
        return [point(x, lower, side * (water + (gun - water) * (lower / top) + 0.002)),
          point(x, top + 0.003, side * (gun + 0.002)), point(x, top + 0.003, side * (gun - rim))];
      });
      patch(band, side > 0 ? course : [...course].reverse());
      for (let i = 1; i < course.length; i++) {
        const [, a, b] = course[i - 1], [, c, d] = course[i];
        this.plans.push(poly => poly([a,b,d,c], rail[0]));
      }
    }
    this.mesh(band, rail);
  }

  private finish(finish: Finish): Finish {
    if (!this.look.child) return finish;
    const key = (Object.keys(PAINT) as (keyof typeof PAINT)[]).find(key => PAINT[key] === finish[0]);
    const color = key ? hex(this.look.trim[key]) : finish[0];
    return [color, finish[1] === 'enamel' || finish[1] === 'varnish' ? 'satin' : finish[1]];
  }

  at(x: number): Station {
    const i = this.stations.findIndex(([a]) => a >= x);
    if (i <= 0) return i === 0 ? this.stations[0] : this.stations.at(-1)!;
    const a = this.stations[i - 1], b = this.stations[i];
    const t = (x - a[0]) / (b[0] - a[0]);
    return a.map((v, j) => v + t * (b[j] - v)) as unknown as Station;
  }

  /** Sheer-following foredecks, lower floorboards, and hatch covers share their plan and their loft. */
  deck(from: number, to: number, beam: number, height: (s: Station) => number, finish: Finish, seams = 2, crown = 0.008) {
    finish = this.finish(finish);
    const stations = [this.at(from), ...this.stations.filter(([x]) => x > from && x < to), this.at(to)];
    const pen = new Pen<'surface'>();
    loftSections(pen, 'surface', stations.map(s => {
      const y = height(s), w = s[1] * beam;
      return [s[0], [[-w,y-0.017], [w,y-0.017], [w,y], [0,y+crown], [-w,y]]];
    }));
    this.mesh(pen, finish);
    this.plans.push(poly => outline(poly, stations, finish[0], 1, beam));
    if (seams === 0) return;
    const lines = new Pen<'surface'>();
    lines.use('surface');
    const seam = mix(finish[0], darkWood, 0.44);
    for (let i = 1; i <= seams; i++) {
      const z = (2 * i / (seams + 1) - 1);
      const edge = stations.map(s => {
        const y = height(s)+crown*(1-Math.abs(z))+0.002;
        const centre = s[1]*beam*z;
        const width = Math.min((1-Math.abs(z))*s[1]*beam, 0.006);
        return [point(s[0],y,centre-width),point(s[0],y,centre+width)];
      });
      patch(lines,[...edge].reverse());
      for (let j = 1; j < edge.length; j++) {
        const [a,b] = edge[j-1], [c,d] = edge[j];
        this.plans.push(poly => poly([a,b,d,c], seam));
      }
    }
    this.mesh(lines,[seam,finish[1]]);
  }

  foredeck(from: number, finish: Finish = wood, seams = 3) {
    this.deck(from, this.stations.at(-1)![0], 0.93, s => s[3] + 0.004, finish, seams);
  }

  box(finish: Finish, x: number, y: number, z: number, l: number, h: number, w: number) {
    finish = this.finish(finish);
    this.draws.push(r => {
      r.material(finish[1]);
      r.box(x,y,z,l,h,w,finish[0],this.look.child && h >= 0.08 && w >= 0.13 ? 0.022 : 0);
    });
    this.plans.push(poly => {
      poly([point(x-l/2,y,z-w/2),point(x+l/2,y,z-w/2),point(x+l/2,y,z+w/2),point(x-l/2,y,z+w/2)], finish[0]);
      if (h > 0.027 && w > 0.08) stripPlan(poly, point(x-l/2,y,z+w/2), point(x+l/2,y,z+w/2), 0.012, mix(finish[0], rubber, 0.38));
    });
  }

  spar(finish: Finish, a: Vec3, b: Vec3, width: number, tube = false) {
    finish = this.finish(finish);
    const [dx,dy,dz] = b.map((v,i) => v - a[i]);
    this.draws.push(r => {
      r.push();
      r.translate(a[0]+dx/2,a[1]+dy/2,a[2]+dz/2);
      r.rotateY(-Math.atan2(dz, dx));
      r.rotateZ(Math.atan2(dy, Math.hypot(dx, dz)));
      r.material(finish[1]);
      const length = Math.hypot(dx,dy,dz);
      if (tube) {
        r.rotateZ(-Math.PI / 2);
        r.scale(width, length, width);
        r.mesh(round,0,0,0,finish[0]);
      } else r.box(0,0,0,length,width,width,finish[0],0);
      r.pop();
    });
    this.plans.push(poly => {
      const end = Math.hypot(dx,dz) > 0.001 ? b : point(a[0]+width, b[1], a[2]);
      stripPlan(poly,a,end,width,finish[0]);
    });
  }

  star(finish: Finish, x: number, y: number, radius: number) {
    finish = this.finish(finish);
    const pen = new Pen<'surface'>();
    pen.use('surface');
    const centre = point(x,y,0);
    const edge = Array.from({length:10}, (_, i) => {
      const angle = -i*Math.PI/5, r = i % 2 ? radius*0.42 : radius;
      return point(x+r*Math.cos(angle),y,r*Math.sin(angle));
    });
    for (let i = 0; i < edge.length; i++) {
      const triangle = [centre,edge[i],edge[(i+1)%edge.length]];
      pen.face(...triangle.map(p => [...p]));
      this.plans.push(poly => poly(triangle,finish[0]));
    }
    this.mesh(pen,finish);
  }

  ring(finish: Finish, x: number, y: number, z: number, radius: number, width: number) {
    finish = this.finish(finish);
    const pen = new Pen<'surface'>();
    pen.use('surface');
    const rows = Array.from({length:9}, (_, i) => {
      const angle = i*Math.PI/4;
      return [radius-width,radius].map(r => point(x+r*Math.cos(angle),y,z+r*Math.sin(angle)));
    });
    patch(pen,rows);
    this.mesh(pen,finish);
    for (let i = 1; i < rows.length; i++) {
      this.plans.push(poly => poly([rows[i-1][0], rows[i-1][1], rows[i][1], rows[i][0]],finish[0]));
    }
  }

  /** Inflatable collar, tapering along the gunwale. */
  sponsons(finish: Finish) {
    for (const side of sides) {
      const pen = new Pen<'surface'>();
      const sections = this.stations.map(([x,gun,,top], i) => {
        const radius = i === this.stations.length - 1 ? 0.054 : 0.088;
        const z = side * (gun - radius + 0.034);
        return { x, z, y: top-0.025, radius };
      });
      loftSections(pen, 'surface', sections.map(({x,z,y,radius}) =>
        [x, Array.from({length:6}, (_, i) => [z + radius*Math.cos(i*Math.PI/3), y + radius*Math.sin(i*Math.PI/3)])]));
      this.mesh(pen,finish);
      for (let i = 1; i < sections.length; i++) {
        const a = sections[i-1], b = sections[i];
        this.plans.push(poly => poly([
          point(a.x,a.y,a.z-a.radius), point(b.x,b.y,b.z-b.radius),
          point(b.x,b.y,b.z+b.radius), point(a.x,a.y,a.z+a.radius),
        ], finish[0]));
      }
    }
  }

  /** Thin cloth has two faces. The midpoint of each row gives the sail its draft. */
  rig(finish: Finish, rows: readonly (readonly Vec3[])[]) {
    finish = this.finish(finish);
    const pen = new Pen<'surface'>();
    pen.use('surface');
    patch(pen, rows);
    patch(pen, [...rows].reverse());
    this.mesh(pen, finish);
    for (let i = 1; i < rows.length; i++) for (let j = 1; j < rows[i].length; j++) {
      const color = mix(finish[0], timber, (i + j) % 2 ? 0.13 : 0.035);
      this.plans.push(poly => poly([rows[i-1][j-1], rows[i][j-1], rows[i][j], rows[i-1][j]], color));
    }
  }

  private mesh(pen: Pen<'surface'>, [color, material]: Finish) {
    const [[, mesh]] = pen.meshes();
    this.draws.push(r => {
      r.material(material, 0.37);
      r.mesh(mesh,0,0,0,color);
    });
  }

  highlight(r: Renderer3D) {
    r.push();
    r.material('satin');
    r.glow(0.52);
    r.scale(this.look.proportions.length, 1, this.look.proportions.beam);
    r.mesh(this.selection,0,0,0,selectionColor);
    r.pop();
  }

  private readonly drawHull = (m: Renderer3D) => {
    const { length, sheer, beam } = this.look.proportions;
    m.scale(length, sheer, beam);
    for (const draw of this.draws) draw(m);
  };

  draw3d(r: Renderer3D) {
    r.still(this.key, bake, this.drawHull);
  }

  draw2d(r: Renderer, x: number, y: number, k: number, vertical: boolean, selected = false) {
    const { length, beam } = this.look.proportions;
    const poly: Plan = (points, color) => r.poly(points.flatMap(([u,,v]) =>
      vertical ? [x-v*k*beam,y+u*k*length] : [x+u*k*length,y+v*k*beam]), color);
    const shadow: Plan = (points, color) => poly(points.map(([u,h,v]) => point(u+0.027,h,v+0.037)), color);
    outline(shadow, this.stations, withAlpha(rubber, 0.38), 1.01, 1.07);
    if (selected) outline(poly, this.stations, hex(0xffcf49), 1.04, 1.19);
    for (const draw of this.plans) draw(poly);
  }
}
