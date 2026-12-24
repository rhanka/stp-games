/** The machine around every table: frame, lower third, launcher, and the plain shape of each kind of part. */
import type { Color } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import type { Renderer3D } from '../../gl3d/types';
import { apron, arcOf, type Cut, cutOf, flipper, frame, hex, lantern, Painter, Pen, plankRamp, PORTHOLE, shoulders, sling, slingPosts, RAD, times, TURN, wall, wireRail } from './kit';
import { bend, squash, tilt, tremble } from './motion';
import { type Ball, curve, FLIPPER, type Flipper, LANE, LANE_TOP, SIDES, type World } from './physics';
import type { Scenery, TableView } from './scenes/types';

type Shown = (r: Renderer3D, state?: unknown) => void;
/** Milliseconds of a frame for the models that take the drawing of another level: half a frame. The one that passes them is the last. */
const HALF = 8;
/**
 * A device that goes to another level makes the models of its view again, those that are hidden at this moment as well: none of them is left for the
 * middle of a round. All of them in one frame would stop the picture, so each frame makes some. Another level is not followed before they are all made.
 */
export class Renewal {
  /** The one whose view is being drawn. A model belongs to the view that draws it first. */
  static now: Renewal;
  cut?: Cut;
  /** Milliseconds that this frame still has for it. */
  left = 0;
  readonly known: { readonly show: Shown; readonly only?: Cut }[] = [];
  readonly late = new Set<Shown>();

  begin(r: Renderer3D): Cut {
    Renewal.now = this;
    this.left = HALF;
    const cut = cutOf(r.level);
    if (this.late.size === 0 && cut !== this.cut) {
      for (const { show, only = cut } of this.known) if (only === cut) this.late.add(show);
      this.cut = cut;
    }
    return this.cut!;
  }

  /** After all that is seen: those that are hidden, too small to be seen. */
  end(r: Renderer3D) {
    r.push();
    r.scale(0);
    for (const show of this.late) if (this.left > 0) show(r);
    r.pop();
  }
}
/** A thing that is drawn once with a pen, then shown by one call. Make it once, not in a frame. `only`: the one cut that shows it. */
export const model = (name: string, draw: (w: Pen) => void, only?: Cut): Shown => {
  let mine: Cut | undefined;
  let last: unknown = '';
  const paint = (inner: Renderer3D) => draw(new Pen(inner, mine));
  const show: Shown = (r, state = last) => {
    const { now } = Renewal;
    if (mine === undefined) now.known.push({ show, only });
    const late = now.late.has(show);
    const start = late ? performance.now() : 0;
    const renewed = late && now.left > 0;
    if (!late || renewed) mine = now.cut;
    last = state;
    r.still(name, bake, paint, `${state} ${mine}`);
    if (!renewed) return;
    now.late.delete(show);
    now.left -= performance.now() - start;
  };
  return show;
};
/** Many of them, each under its own name. */
export const models = <Name extends string>(draws: Readonly<Record<Name, (w: Pen) => void>>) =>
  Object.fromEntries(Object.entries<(w: Pen) => void>(draws).map(([name, draw]) => [name, model(name, draw)])) as Record<Name, ReturnType<typeof model>>;

const TARGET = hex('d98f2a');
const DARK = hex('16202c');
const FLAME: Color = [1, 0.72, 0.3, 0.42];
const GLASS: Color = [0.56, 0.81, 0.85, 0.4];

/** Boards from the floor to the planks of a ramp, wherever the physics has its walls: no ball has room there. Their foot is under the floor. */
function skirts(w: Pen, { rails }: World, { body, wall: wood }: Scenery['colors']): void {
  w.use(body, wood, 3);
  for (const { pts, sides: [left, right, end] } of rails) {
    if (!end) continue;
    const step = w.cut ? 2 : 1;
    for (const side of [left, right]) for (let i = 0; i + 1 < side.length; i += step) {
      const j = Math.min(side.length - 1, i + step);
      const [[ax, az], [bx, bz]] = [side[i], side[j]];
      const [low, high] = [i, j].map((n) => Math.max(0.2, pts[2 * n][1])); // a wall has every second point; a low edge beside the mouth
      const long = Math.hypot(bx - ax, bz - az);
      w.at((ax + bx) / 2, (low + high) / 2 - 0.45, (az + bz) / 2, () => w.box(0, 0, 0, long + 0.02, 0.8, 0.1, 0), Math.atan2(az - bz, bx - ax), 0, Math.atan2(high - low, long));
    }
    for (let i = 1; i < end.length; i++) w.bar(end[i - 1], end[i], 0, pts[2 * left.length - 2][1] - 0.05, 0.1);
  }
}

/** Everything of the machine that never moves. */
function cabinet(w: Pen, world: World, { colors, floor, shoulders: ornaments }: Scenery): void {
  const { table } = world;
  const { body, wood, brass } = colors;
  const paint = new Painter(w.cut);
  floor(paint);
  paint.draw(w, 'satin');
  frame(w, body, wood, brass);
  skirts(w, world, colors);
  wall(w, [[LANE, LANE_TOP], [LANE, 21.4]], 0.55, 0.12, body, wood, { top: brass });
  // Two soft walls that lead the ball to the middle.
  for (const [{ c, r, a }, from] of [[SIDES.left, table.sides.from], [SIDES.right, undefined]] as const) {
    wall(w, arcOf(c, r, from ?? a[0], a[1], 10), 0.42, 0.1, body, colors.shoulder, { top: brass });
  }
  for (const side of [0, 1]) slingPosts(w, side, body, colors.shoulder, brass);
  shoulders(w, body, colors.shoulder, brass);
  apron(w, body, wood, colors.apron, brass, colors.sling);
  if (ornaments) ornaments(w);
  else for (const x of [-4.6, 3.82]) lantern(w, x, 0.44, 14.1, brass, hex('ffc766'));
}

/** The walls of a table that nobody has drawn yet. */
export function plainWalls(w: Pen, { table }: World, { colors: { body, wall: wood, brass } }: Pick<Scenery, 'colors'>): void {
  for (const { p, floor } of table.walls ?? []) if (!floor) wall(w, p, 0.42, 0.12, body, wood, { top: brass });
  for (const { c, r, a, floor } of table.arcs ?? []) if (!floor) wall(w, arcOf(c, r, a[0], a[1], Math.ceil((a[1] - a[0]) / 12)), 0.42, 0.12, body, wood, { top: brass });
}

/** The plain shapes of the parts that no scene draws, each with the motion of its kind. */
function plainParts({ parts }: World, { parts: drawn, colors }: Scenery): ((r: Renderer3D, view: TableView) => void)[] {
  const { wall: wood, brass } = colors;
  const bumper = model('bumper', (w) => {
    w.use('varnish', TARGET);
    w.lathe(0, 0, 0, [[0.6, 0], [0.5, 0.1], [0.5, 0.6], [0.62, 0.7], [0.62, 0.8], [0.4, 0.95], [0, 1]], 24);
    w.use('brass', brass);
    w.lathe(0, 0.7, 0, [[0.63, 0], [0.63, 0.06], [0.5, 0.06]], 24);
  });
  return parts.filter(({ id, kind, def }) => kind !== 'sling' && kind !== 'lane' && kind !== 'wall' && !drawn.includes(id) && !def.floor).map(({ id, kind, def }) => {
    const [a, b] = def.p ?? [def.at ?? [0, 0], def.at ?? [0, 0]];
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (kind === 'bumper') return (r, view) => {
      const size = squash(view.age(id));
      r.translate(x, 0, z);
      r.scale(1.5 - size / 2, size, 1.5 - size / 2);
      bumper(r);
    };
    if (kind === 'target' || kind === 'drop' || kind === 'door') {
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const turn = Math.atan2(a[1] - b[1], b[0] - a[0]);
      const plate = model(id, (w) => {
        w.use('enamel', TARGET);
        w.box(0, 0.42, 0, long, 0.84, 0.12, 0.04);
        w.use('brass', brass);
        w.box(0, 0.42, 0, long * 0.5, 0.3, 0.14, 0.03);
      });
      return (r, view) => {
        const height = view.up(id);
        if (height <= 0) return;
        r.translate(x, 0, z);
        r.rotateY(turn);
        r.rotateX(kind === 'drop' ? (height - 1) * 1.4 : kind === 'door' ? tremble(view.age(id)) : -tilt(view.age(id)));
        plate(r);
      };
    }
    if (kind === 'spinner') return (r, view) => {
      r.translate(x, 0.55, z);
      r.rotateX(TURN * view.turns(id));
      r.material('brass');
      r.box(0, 0, 0, 0.8, 0.5, 0.03, brass);
    };
    if (kind === 'rail') {
      const rail = model(id, (w) => (def.solid ? plankRamp(w, curve(def.path!, 0.3), def.wide ?? 1, wood, colors.rope, 1, def.mouth && Math.hypot(def.mouth[0][0] - def.mouth[1][0], def.mouth[0][1] - def.mouth[1][1])) : wireRail(w, def.path!, brass, [0.5])));
      return (r, view) => {
        if (view.on(id) && !def.ride) rail(r);
      };
    }
    return (r, view) => {
      if (view.on(id)) r.cylinder(x, 0.01, z, def.r!, 0.03, kind === 'hole' ? DARK : GLASS);
    };
  });
}

/** The angle that a flipper will turn in some seconds, less than a step, if the hand does not change its mind. */
export function soon({ a, w, held }: Pick<Flipper, 'a' | 'w' | 'held'>, seconds: number): number {
  const next = held ? Math.min(FLIPPER.pushSpeed, w + FLIPPER.push * seconds) : Math.max(-FLIPPER.fallSpeed, w - FLIPPER.fall * seconds);
  return Math.min((FLIPPER.rest + FLIPPER.up) * RAD, Math.max(0, a + ((w + next) / 2) * seconds)) - a;
}

/** Where a place is seen from a flipper turned by `a`: how far along it, and across it. */
const beside = ({ side, rest }: Flipper, a: number, px: number, pz: number) => {
  const [sin, cos] = [Math.sin(rest * RAD - a), -side * Math.cos(rest * RAD - a)];
  return { sin, cos, along: px * cos + pz * sin, across: pz * cos - px * sin };
};
/**
 * The picture shows a ball a little late and a flipper a little early, up to 1.1 apart at its tip: the ball would be drawn inside a flipper that rises, or
 * on its other side. It is drawn on the surface instead, on the side where the rules have it.
 */
export function keepOut(flippers: readonly Flipper[], { x, z, r, floor }: Ball, at: { x: number; z: number }, lead: number): void {
  for (const f of flippers) {
    const reach = f.len + f.base + r;
    if (f.floor !== floor || Math.hypot(at.x - f.x, at.z - f.z) > reach) continue;
    const { sin, cos, along, across } = beside(f, f.a + soon(f, lead), at.x - f.x, at.z - f.z);
    const real = beside(f, f.a, x - f.x, z - f.z);
    const past = along - Math.min(f.len, Math.max(0, along));
    const thick = f.base + (f.tip - f.base) * Math.min(1, Math.max(0, along / f.len)) + r;
    if (Math.abs(past) >= thick) continue;
    const side = Math.sign(real.along < 0 || real.along > f.len ? across : real.across) || 1;
    const more = Math.sqrt(thick * thick - past * past) - side * across;
    if (more <= 0 || more > reach) continue;
    at.x -= side * more * sin;
    at.z += side * more * cos;
  }
}

/** The machine of a table with its scene. */
export function createMachine(world: World, flippers: readonly Flipper[], scene: Scenery) {
  const { colors } = scene;
  const { brass } = colors;
  const parts = plainParts(world, scene);
  // One model for all those of one length: they take the drawing of a level together.
  const lengths: Record<number, ReturnType<typeof model>> = {};
  const paddles = flippers.map(({ len }, i) => lengths[len] ??= model(`flipper ${len}`, i > 1 && scene.paddle ? scene.paddle : (w) => flipper(w, len, colors.flipper, colors.band, brass)));
  const slings = [0, 1].map((side) => model(`sling ${side}`, (w) => sling(w, side, colors.rope, colors.sling, brass)));
  const knob = model('knob', (w) => w.at(0, 0, 0, () => {
    w.use('brass', brass, 2);
    w.lathe(0, 0, 0, [[0, 0], [0.09, 0], [0.1, 0.16], [0.2, 0.24], [0.3, 0.42], [0.26, 0.6], [0.12, 0.7], [0, 0.72]], 20);
  }, 0, Math.PI / 2));
  const coil = model('coil', (w) => {
    w.use('steel', hex('c9ced6'), 1);
    // Rounder than the rest at the lowest levels: with four corners in a turn, a spring would be a box.
    const steps = w.cut ? 45 : 65;
    const step = 65 / steps;
    w.tube(times(steps + 1, (i) => [Math.cos(i * step * 0.72) * 0.17, Math.sin(i * step * 0.72) * 0.17, 0.08 + i * step * 0.0137]), 0.028, 5);
  });

  return {
    still(w: Pen) {
      cabinet(w, world, scene);
      scene.still(w);
    },
    /** `pull`: 0 to 1 while the launcher is pulled. `lead`: seconds since the last update. */
    draw(r: Renderer3D, view: TableView, pull: number, lead = 0) {
      for (let i = 0; i < parts.length; i++) {
        r.push();
        parts[i](r, view);
        r.pop();
      }
      for (let i = 0; i < flippers.length; i++) {
        const { x, z, ux, uz, floor, side } = flippers[i];
        if (floor) continue;
        r.push();
        r.translate(x, 0, z);
        // The angle of the physics, never eased, and even a little ahead of it: the hand feels a delay of 30 ms.
        r.rotateY(Math.atan2(-uz, ux) - side * soon(flippers[i], lead));
        paddles[i](r);
        r.pop();
      }
      for (let side = 0; side < 2; side++) {
        const bent = bend(view.age(side ? 'slingR' : 'slingL'));
        r.push();
        r.translate((side ? 0.5 : -0.5) * bent, 0, 0);
        r.glow(bent);
        slings[side](r);
        r.pop();
      }
      if (!scene.shoulders) for (let i = 0; i < 2; i++) r.halo(i ? 3.82 : -4.6, 0.72, 14.1, 1.9, FLAME);
      const head = 20.52 + 0.62 * pull;
      r.push();
      r.translate(4.6, 0.3, head);
      r.material('brass', 2);
      r.push();
      r.rotateX(Math.PI / 2);
      r.cylinder(0, 0, 0, 0.22, 0.1, brass);
      r.pop();
      r.push();
      r.translate(0, 0.06, 1.63);
      knob(r);
      r.pop();
      r.scale(1, 1, (21.5 - head) / 0.98);
      coil(r);
      r.pop();
    },
  };
}

/** The picture of the step, in the porthole. */
export const porthole = ({ icon }: Scenery, view: TableView) => {
  const picture = model('icon', (w) => icon(w, view.step));
  return (r: Renderer3D) => {
    r.push();
    r.translate(PORTHOLE[0], 0.62, PORTHOLE[1]);
    picture(r, view.step);
    r.pop();
  };
};
