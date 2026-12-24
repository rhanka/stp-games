/** Over the picture: the lives, the lamps, the thumbs. */
import { withAlpha } from '../../gl/color';
import type { Renderer } from '../../gl/types';
import type { Hands } from './controls';
import { INK } from './flat';
import type { Frame } from './frame';
import { texts } from './texts';
import { LIVES } from './rules';
import type { World } from './world';

const GROUND = withAlpha(INK.paper, 0.72);
const RING = withAlpha(INK.ink, 0.42);
const FAINT = withAlpha(INK.ink, 0.16);
const THUMB = withAlpha(INK.oilskin, 0.75);

/** Where the button of the jump is, in the box. */
export const jumpAt = ({ wide, width, height }: Frame) => (wide ? { x: width - 62, y: height - 62, radius: 34 } : { x: width - 46, y: height - 42, radius: 34 });
const padAt = ({ wide, height }: Frame) => (wide ? { x: 62, y: height - 62 } : { x: 46, y: height - 42 });

export function drawHud(r: Renderer, world: World, frame: Frame, hands: Hands): void {
  const { wide, width, height } = frame;
  const across = LIVES * 20 + world.lit.length * 17 + 26;
  const [x, y] = wide ? [width - across - 12, height - 128] : [width / 2 - across / 2, height - 22];
  r.rect(x, y - 13, across, 26, GROUND, { radius: 13 });
  // Lives: little sou'westers. One that is lost is only an outline.
  for (let i = 0; i < LIVES; i++) {
    const cx = x + 16 + i * 20;
    if (i < world.lives) {
      r.rect(cx - 8, y + 1, 16, 4, INK.oilskin, { radius: 2 });
      r.rect(cx - 5, y - 6, 10, 9, INK.oilskin, { radius: 4 });
    } else r.rect(cx - 7, y - 5, 14, 10, RING, { radius: 4, stroke: 1.5 });
  }
  // Lamps: lit, a full flame; dark, a ring.
  for (let i = 0; i < world.lit.length; i++) {
    const cx = x + 14 + LIVES * 20 + 10 + i * 17;
    if (world.lit[i]) {
      r.circle(cx, y + 1.5, 5, INK.flame);
      r.poly([cx - 4.6, y - 0.5, cx, y - 8.5, cx + 4.6, y - 0.5], INK.flame);
    } else r.circle(cx, y, 5.5, RING, { stroke: 1.6 });
  }

  const jump = jumpAt(frame);
  r.circle(jump.x, jump.y, jump.radius, hands.jumping ? THUMB : FAINT);
  r.circle(jump.x, jump.y, jump.radius, RING, { stroke: 2 });
  r.line(jump.x - 9, jump.y + 1, jump.x, jump.y - 10, 4, INK.ink);
  r.line(jump.x + 9, jump.y + 1, jump.x, jump.y - 10, 4, INK.ink);
  r.text(texts.jump, jump.x, jump.y + 15, 13, INK.ink, { weight: 'label' });

  const { pad } = hands;
  const at = pad ?? { ...padAt(frame), dx: 0, dy: 0 };
  r.circle(at.x, at.y, 34, pad ? withAlpha(INK.paper, 0.35) : FAINT);
  r.circle(at.x, at.y, 34, RING, { stroke: 2 });
  for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) r.poly([at.x + sx * 30, at.y + sy * 30, at.x + sx * 21 + sy * 6, at.y + sy * 21 + sx * 6, at.x + sx * 21 - sy * 6, at.y + sy * 21 - sx * 6], RING);
  if (pad) r.circle(at.x + pad.dx, at.y + pad.dy, 14, THUMB);
}
