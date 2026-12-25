/** A table that nobody has drawn yet: bare walls and the plain shape of each part, on a bare floor. For the tests: a player only gets the tables of tables/ready.ts. */
import type { Color } from '../../../gl/types';
import { NEUTRAL } from '../../../gl3d/moods';
import type { Renderer3D } from '../../../gl3d/types';
import { model, plainWalls } from '../cabinet';
import { arcOf, hex, type Pen, plankRamp, TURN, wireRail } from '../kit';
import { squash, tilt, tremble } from '../motion';
import { curve, type World } from '../physics';
import type { Scenery, TableView } from './types';

const TARGET = hex('d98f2a');
const DARK = hex('16202c');
const GLASS: Color = [0.56, 0.81, 0.85, 0.4];

const colors = {
  body: 'varnish', quiet: hex('a07a55'),
  wood: hex('4a2b1e'), brass: hex('dba94e'), shoulder: hex('6b3f28'), wall: hex('7a4b2a'), sling: hex('1f5560'), rope: hex('e6d3a4'),
  flipper: hex('b52f24'), band: hex('f3e6cc'), apron: hex('6b3f28'),
} as const;

/** The plain shape of each part, with the motion of its kind. */
function shapes({ parts }: World): ((r: Renderer3D, view: TableView) => void)[] {
  const { wall: wood, brass } = colors;
  const bumper = model('bumper', (w) => {
    w.use('varnish', TARGET);
    w.lathe(0, 0, 0, [[0.6, 0], [0.5, 0.1], [0.5, 0.6], [0.62, 0.7], [0.62, 0.8], [0.4, 0.95], [0, 1]], 24);
    w.use('brass', brass);
    w.lathe(0, 0.7, 0, [[0.63, 0], [0.63, 0.06], [0.5, 0.06]], 24);
  });
  return parts.filter(({ id, kind, def }) => kind !== 'sling' && kind !== 'lane' && kind !== 'wall' && !def.floor).map(({ id, kind, def }) => {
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
      const rail = model(id, (w) => (def.solid ? plankRamp(w, curve(def.path!, 0.3), def.wide ?? 1, wood, colors.rope, 1, def.mouth && Math.hypot(def.mouth[0][0] - def.mouth[1][0], def.mouth[0][1] - def.mouth[1][1])) : wireRail(w, def.path!, brass, [0.5], undefined, 0.6)));
      return (r, view) => {
        if (view.on(id) && !def.ride) rail(r);
      };
    }
    return (r, view) => {
      if (view.on(id)) r.cylinder(x, 0.01, z, def.r!, 0.03, kind === 'hole' ? DARK : GLASS);
    };
  });
}

export const plain = (world: World, parts = shapes(world)): Scenery => ({
  mood: NEUTRAL, lamps: [], trail: hex('ff8a2a'), colors, parts: Object.keys(world.table.parts),
  floor(p) {
    p.fill([...arcOf([0, 5], 5, 180, 0, 40), [5, 21.4], [-5, 21.4]], hex('d8b27a'), [0, 8]);
  },
  still: (w: Pen) => plainWalls(w, world, { colors }),
  draw(r, view) {
    for (const part of parts) {
      r.push();
      part(r, view);
      r.pop();
    }
  },
  icon() {},
  settled: () => 0,
});
