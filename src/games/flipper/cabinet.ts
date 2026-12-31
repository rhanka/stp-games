/** The machine around every table: frame, lower third, launcher. */
import type { Color } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import type { Renderer3D } from '../../gl3d/types';
import { apron, arcOf, flipper, frame, hex, lantern, Painter, Pen, PLATE, PORTHOLE, shoulders, sling, slingPosts, RAD, times, wall } from './kit';
import { bend } from './motion';
import { type Ball, FLIPPER, type Flipper, LANE, LANE_TOP, SIDES, type World } from './physics';
import type { Scenery, TableView } from './scenes/types';

/** A thing that is drawn once with a pen, then shown by one call. Make it once, not in a frame. */
export const model = (name: string, draw: (w: Pen) => void) => {
  const paint = (inner: Renderer3D) => draw(new Pen(inner));
  return (r: Renderer3D, state?: unknown) => r.still(name, bake, paint, state);
};
/** Many of them, each under its own name. */
export const models = <Name extends string>(draws: Readonly<Record<Name, (w: Pen) => void>>) =>
  Object.fromEntries(Object.entries<(w: Pen) => void>(draws).map(([name, draw]) => [name, model(name, draw)])) as Record<Name, ReturnType<typeof model>>;

const FLAME: Color = [1, 0.72, 0.3, 0.42];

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

/** The angle that a flipper will turn in some seconds, less than a step, if the hand does not change its mind. */
export function soon({ a, w, held }: Pick<Flipper, 'a' | 'w' | 'held'>, seconds: number): number {
  const next = held ? Math.min(FLIPPER.pushSpeed, w + FLIPPER.push * seconds) : Math.max(-FLIPPER.fallSpeed, w - FLIPPER.fall * seconds);
  return Math.min((FLIPPER.rest + FLIPPER.up) * RAD, Math.max(0, a + ((w + next) / 2) * seconds)) - a;
}

/**
 * The picture shows a ball a little late and a flipper a little early, up to 1.1 apart at its tip: the ball would be drawn inside a flipper that rises, or
 * on its other side. It is drawn on the surface instead, on the side where the rules have it. Only the flippers that `draw` shows count: those of the
 * lowest floor. Called for each ball in each picture: it makes no object.
 */
export function keepOut(flippers: readonly Flipper[], { x, z, r, floor }: Ball, at: { x: number; z: number }, lead: number): void {
  if (floor) return;
  for (let i = 0; i < flippers.length; i++) {
    const f = flippers[i];
    const reach = f.len + Math.max(f.base, f.tip) + r;
    const px = at.x - f.x;
    const pz = at.z - f.z;
    if (f.floor || px * px + pz * pz > reach * reach) continue;
    const angle = f.rest * RAD - f.a - soon(f, lead);
    const sin = Math.sin(angle);
    const cos = -f.side * Math.cos(angle);
    const along = px * cos + pz * sin;
    const across = pz * cos - px * sin;
    const on = Math.min(f.len, Math.max(0, along));
    const past = along - on;
    const thick = f.base + ((f.tip - f.base) * on) / f.len + r;
    if (Math.abs(past) >= thick) continue;
    // Beyond an end, the ball goes round it by the nearest way.
    const real = (x - f.x) * f.ux + (z - f.z) * f.uz;
    const side = (real < 0 || real > f.len ? across : (z - f.z) * f.ux - (x - f.x) * f.uz) < 0 ? -1 : 1;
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
  const paddles = flippers.map(({ len }, i) => model(`flipper ${len}`, i > 1 && scene.paddle ? scene.paddle : (w) => flipper(w, len, colors.flipper, colors.band, brass)));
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
    still(w: Pen, room?: boolean) {
      cabinet(w, world, scene);
      scene.still(w, room);
    },
    /** `pull`: 0 to 1 while the launcher is pulled. `lead`: seconds since the last update. */
    draw(r: Renderer3D, view: TableView, pull: number, lead = 0) {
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
    r.translate(PORTHOLE[0], PLATE + 0.02, PORTHOLE[1]);
    picture(r, view.step);
    r.pop();
  };
};
