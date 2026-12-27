import type { Renderer } from '../../gl/types';
import { BUTTONS } from '../../tiles/layout';
import { drawKeys } from '../../tiles/ui';
import type { Plan } from './layout';
import { capacity, kind, type Move, quantity, type State } from './rules';
import { gold, ink, pattern, sand, white } from './sand';
import { texts } from './texts';

export interface Marks {
  picked: number;
  focus: number;
  held: number;
  guide?: Move;
  blocked: boolean;
  count: number;
  displayed: State;
}

export function hud(r: Renderer, p: Plan, state: State, marks: Marks) {
  const { picked, focus, held, guide, blocked, count } = marks;
  const { layout, spots, layer, radius } = p;
  const button = (i: number) => BUTTONS[i - spots.length] ?? null;
  drawKeys(r, layout, BUTTONS, {
    focus: button(focus), pressed: button(held),
    flat: id => !count && (id === 'undo' || id === 'again'),
    strong: id => blocked ? id === 'undo' : id === 'hint',
  });
  const { head, size } = layout;
  const cx = head.x + head.width / 2, cy = head.y + head.height / 2;
  r.rect(head.x, head.y, head.width, head.height, ink, { radius: 14 });
  r.text(`${texts.count} ${count}`, cx, cy, size, white, { weight: 'label' });
  const source = held >= 0 && held < spots.length && state.jars[held] ? held : picked;
  spots.forEach(({ x, y, area }, i) => {
    const foot = y + area.height - 0.35 * layer;
    const top = foot - (capacity(state, i) + 0.58) * layer;
    const shown = marks.displayed;
    if (i === shown.neck && shown.lock && !shown.jars[i] && !state.jars[i]) {
      // A swatch on a cord in the empty jar, distinct from a layer.
      const k = kind(shown.lock);
      const mid = top + layer * 1.7;
      r.line(x, top, x, mid, 2, gold);
      r.rect(x - radius * 0.75, mid - layer * 0.5, radius * 1.5, layer, sand[k], { radius: 7 });
      pattern((a, b, c, d, w, color) => {
        if (a === c && b === d) r.circle(x + a, mid - b, w / 2, color);
        else r.line(x + a, mid - b, x + c, mid - d, w, color);
      }, k, radius * 0.86, 0, layer);
    }
    const chosen = source === i;
    const possible = source >= 0 && quantity(state, source, i) > 0;
    if (chosen || focus === i || possible) {
      const width = 2.38 * radius + (focus === i ? 8 : 0);
      const frame = (stroke: number, color: typeof ink) =>
        r.rect(x - width / 2, top - 6, width, foot - top + 13, color, { stroke, radius: 10 });
      frame(chosen ? 8 : 5, ink);
      frame(chosen ? 5 : 2, chosen || possible ? gold : white);
      if (possible) r.poly([x - 8, top - 16, x + 8, top - 16, x, top - 6], gold);
      if (chosen) r.circle(x, top - 8, 6, gold);
      if (focus === i) r.line(x - 11, foot + 6, x + 11, foot + 6, 5, white);
    }
  });
  if (guide) {
    const a = spots[guide.from], b = spots[guide.to];
    const y = a.y + a.area.height / 2, end = b.y + b.area.height / 2;
    const angle = Math.atan2(end - y, b.x - a.x);
    for (const [color, d] of [[ink, 10], [gold, 5]] as const) {
      r.line(a.x, y, b.x, end, d, color);
      r.circle(a.x, y, d / 2 + 4, color);
      for (const side of [-0.6, 0.6]) r.line(b.x, end, b.x - 19 * Math.cos(angle + side), end - 19 * Math.sin(angle + side), d, color);
    }
  }
}
