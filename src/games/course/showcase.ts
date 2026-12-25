import type { Renderer, ShowcaseSpec, ShowcaseView } from '../../core/contract';
import { mix, withAlpha } from '../../gl/color';
import { plate } from '../../gl3d/plate';
import { stand } from '../../gl3d/turntable';
import { finish, type Finish, marks, type Paint } from './paint';
import { decal, drawCar, type ShapeId, vehicle } from './vehicles';

export const showcase: ShowcaseSpec = {
  option: 'pilote',
  paintOption: 'couleur',
  rows: ['circuit', 'niveau'],
  defaults: { '7-10': { niveau: 'moyen' }, '11-14': { niveau: 'moyen' }, '15': { niveau: 'moyen' } },
};

function portrait(r: Renderer, id: ShapeId, colors: Finish, angle: number, x: number, y: number, size: number) {
  const picture = plate(r, x, y, size, angle, (19 * Math.PI) / 180);
  const { spec, body, wheel } = vehicle(id);
  for (const [role, mesh] of body) picture.mesh(mesh, colors[role]);
  picture.mesh(decal(id, colors.paint), colors.trim);
  for (const side of [-1, 1])
    for (const front of [true, false]) {
      const radius = front ? spec.front : spec.rear;
      for (const [role, mesh] of wheel)
        picture.mesh(
          mesh,
          colors[role],
          side * spec.track,
          radius,
          front ? spec.frontZ : spec.rearZ,
          side * (front ? spec.frontW : spec.rearW),
          radius,
          side * radius,
        );
    }
  picture.draw();
}

export function createShowcase(): ShowcaseView {
  const low = stand(showcase, 1.76, 1.66);
  const tall = stand(showcase, 1.76, 1.94);
  return {
    describe: ({ pilote }) => ({ value: pilote }),
    draw3d(r, { pilote, couleur }, angle) {
      const colors = finish(r.theme, couleur as Paint);
      const display = pilote === 'dune' ? tall : low;
      display(r, angle, () => drawCar(r, pilote as ShapeId, colors));
    },
    draw2d(r, { pilote, couleur }, angle) {
      const colors = finish(r.theme, couleur as Paint);
      const { width: w, height: h, theme } = r;
      const size = Math.min(w / 4.55, h / 3.17);
      const x = w / 2,
        y = h * 0.63;
      r.clear(theme.surface);
      r.line(x - 1.13 * size, y + 0.19 * size, x + 1.13 * size, y + 0.19 * size, 1.19 * size, theme.accent);
      r.line(x - 1.13 * size, y + 0.1 * size, x + 1.13 * size, y + 0.1 * size, 1.2 * size, theme.raised);
      r.line(x - 0.62 * size, y + 0.12 * size, x + 0.62 * size, y + 0.12 * size, 0.62 * size, withAlpha(colors.dark, 0.22));
      portrait(r, pilote as ShapeId, colors, angle, x, y, size);
      const d = Math.min(w * 0.195, h * 0.34);
      r.rect(w - d - 6, 6, d, d * 0.75, theme.raised, { radius: 9 });
      portrait(r, pilote as ShapeId, colors, Math.PI, w - d / 2 - 6, 6 + d * 0.56, d * 0.29);
    },
    drawChoice(r, option, value) {
      const { width: w, height: h, theme } = r;
      if (option === 'pilote') {
        portrait(r, value as ShapeId, finish(theme, 'orange'), -1.16, w / 2, h * 0.7, Math.min(w / 3.6, h / 2.9));
      } else if (option === 'couleur') {
        const { body, trim, paint, dark } = finish(theme, value as Paint);
        const radius = Math.min(w, h) * 0.46;
        r.circle(w / 2, h / 2, radius, dark);
        r.circle(w / 2, h / 2, radius - 1.5, body);
        for (const path of marks[paint])
          r.poly(
            path.map((p, i) => (i % 2 ? h / 2 - p * radius * 0.69 : w / 2 + p * radius * 0.69)),
            trim,
          );
      } else landscape(r, value);
    },
  };
}

/** Three tiny scenes, from the same landmarks seen along the road. */
function landscape(r: Renderer, track: string) {
  const { width: w, height: h, theme } = r;
  const [blue, orange, , , green, yellow] = theme.vivid;
  const white = theme.dark ? theme.inverse : theme.background;
  const sky = mix(blue, white, 0.53);
  const leaf = mix(green, blue, 0.38);
  const u = Math.min(w / 100, h / 60);
  const x = w / 2,
    y = h * 0.55;
  r.clear(sky);
  r.circle(0.75 * w, h * 0.26, 10 * u, yellow);
  r.rect(0, y, w, h - y, track === 'potager' ? green : track === 'plage' ? blue : white);
  if (track === 'potager') {
    for (const a of [-0.7, 0, 0.7]) r.line(x - 18 * u, y, x + (-18 + Math.sin(a) * 19) * u, y - Math.cos(a) * 23 * u, 6 * u, leaf);
    r.poly([x - 33 * u, y - 6 * u, x - 4 * u, y - 6 * u, x - 21 * u, y + 22 * u], orange);
    r.line(x + 15 * u, y, x + 15 * u, y + 17 * u, 5 * u, leaf);
    r.circle(x + 15 * u, y, 13 * u, yellow);
    r.circle(x + 15 * u, y, 7 * u, mix(orange, theme.text, 0.7));
  } else if (track === 'plage') {
    r.line(0, h, x + 3 * u, h, 23 * u, yellow);
    r.line(x - 14 * u, y + 14 * u, x - 20 * u, y - 12 * u, 5 * u, orange);
    for (const a of [-2, -1, 0, 1, 2])
      r.line(x - 20 * u, y - 12 * u, x + (-20 + Math.sin(a) * 17) * u, y - (12 + Math.cos(a) * 13) * u, 6 * u, green);
    for (const i of [0, 1, 2]) r.line(x + (5 + i * 12) * u, y + 9 * u, x + (12 + i * 12) * u, y + 6 * u, 3 * u, white);
  } else {
    r.poly([x - 42 * u, y + 7 * u, x - 10 * u, y - 29 * u, x + 22 * u, y + 7 * u], blue);
    r.poly([x - 22 * u, y - 15 * u, x - 10 * u, y - 29 * u, x + 2 * u, y - 15 * u], white);
    for (const t of [-7, 4, 14]) r.poly([x + 6 * u, y + t * u, x + 20 * u, y + (t - 22) * u, x + 34 * u, y + t * u], leaf);
  }
}
