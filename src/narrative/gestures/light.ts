/** A light over a dark picture, until each thing has been seen. */
import { spoken } from '../../core/i18n';
import type { Color, Renderer } from '../../gl/types';
import type { Table } from '../game';
import { type Playing, say, type Search } from '../parts';
import { VIEW } from '../picture';
import { lead, startOf } from './lead';

const fr = {
  found: (count: number, all: number) => `Trouvé : ${count} sur ${all}`,
  keys: 'Déplace la lumière avec le doigt ou avec les flèches.',
};
const en: typeof fr = {
  found: (count, all) => `Found: ${count} of ${all}`,
  keys: 'Move the light with your finger or with the arrow keys.',
};
const texts = spoken({ fr, en });

const LIGHT = 34;
const NIGHT = [0.02, 0.03, 0.06, 1] as const;

const RAYS = 40;
const OUT = 420;
/** The dark around a light: soft at its edge, the same everywhere else. */
function drawDark(r: Renderer, x: number, y: number, radius: number, [red, green, blue]: Color, strength = 0.94) {
  const steps = 7;
  const ring = (from: number, to: number, alpha: number) => {
    for (let i = 0; i < RAYS; i++) {
      const [a, b] = [(i / RAYS) * Math.PI * 2, ((i + 1) / RAYS) * Math.PI * 2];
      const at = (angle: number, far: number) => [x + Math.cos(angle) * far, y + Math.sin(angle) * far];
      r.poly([...at(a, from), ...at(a, to), ...at(b, to), ...at(b, from)], [red, green, blue, alpha]);
    }
  };
  for (let i = 0; i < steps; i++) ring(radius * (0.72 + 0.07 * i), radius * (0.79 + 0.07 * i), strength * ((i + 0.5) / steps));
  ring(radius * (0.72 + 0.07 * steps), OUT, strength);
}

export function light(table: Table, gesture: Search): Playing {
  const { finds } = gesture;
  table.light.value = startOf(gesture);
  const moveTo = (x: number, y: number) => lead(table, gesture, x, y, LIGHT * 0.62);
  return {
    moveTo,
    finger({ phase }, x, y) {
      if (phase === 'down' || phase === 'move') moveTo(x, y);
    },
    draw(r) {
      const { x, y } = table.light.peek();
      drawDark(r, x, y, LIGHT, NIGHT);
      for (const index of table.found.peek()) r.circle((finds[index].x / 100) * VIEW.width, (finds[index].y / 100) * VIEW.height, 11, [1, 0.86, 0.5, 0.9], { stroke: 1.5 });
    },
    hint: () => texts.keys,
    told() {
      const { value: found } = table.found;
      return `${texts.found(found.length, finds.length)}${found.length > 0 ? ` : ${found.map((index) => say(finds[index].name)).join(', ')}` : ''}`;
    },
  };
}
