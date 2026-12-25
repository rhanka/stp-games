/** The look for grown-ups: thin linen cards on green baize, under one lamp, with their box beside them. The cards are those of src/patience/realCards3d.ts, for every patience. */
import { pushCard } from '../../../gl3d/cards/card';
import {
  drawBlank, drawCloth, drawHidden, drawInk, drawOpen, drawPack, drawPlace, drawShade, drawTurning, REAL_SHAPE, underLamp,
} from '../../../patience/realCards3d';
import { LIGHTS } from '../../../patience/salon';
import { rankLabel } from '../names';
import { rankOf, SUITS, suitOf } from '../rules';
import type { Skin } from '../view3d';

const [DAY, EVENING] = [underLamp(LIGHTS.day), underLamp(LIGHTS.evening)];

const lampe: Skin = {
  shape: REAL_SHAPE,
  shelf: { tilt: 0, foot: 0 },
  pitch: (56 * Math.PI) / 180,
  converge: 0.955,
  upright: { left: -6, pitch: 54, tableau: 82, bottom: 446, open: 32, hidden: { most: 13, least: 7.6 }, beside: 24.4 },
  wide: { bottom: 428, hidden: { most: 13, least: 3 }, read: 21 },
  margin: { x: -14, y: -22 },
  aside: 82.5,
  lookOf(look, dark) {
    const mood = dark ? EVENING : DAY;
    return { ...look, set: 'solitaire-lampe', mood, backdrop: mood.backdrop, lamp: undefined };
  },
  models: { blank: drawBlank, hidden: drawHidden, open: drawOpen, turning: drawTurning },
  ink: (r3, card, part, left) => drawInk(r3, rankOf(card), suitOf(card), rankLabel(rankOf(card)), part === 'strip' ? left : 99, part === 'side'),
  under(r3, { x, y, z, spin }) {
    if (y > 0.45) return;
    r3.push();
    r3.translate(x, 0, z);
    r3.rotateY(spin);
    drawShade(r3);
    r3.pop();
  },
  table(r3, slots) {
    drawCloth(r3, 36, 19);
    slots.forEach(({ pose }, i) => {
      pushCard(r3, { ...pose, y: 0.003 });
      drawPlace(r3, i >= 2 && i < 6 ? SUITS[i - 2] : null);
      r3.pop();
    });
    // On a small phone held flat the columns go apart, and leave no side for the box.
    if (slots[1].pose.x - slots[0].pose.x > 54.5 / 48) return;
    r3.push();
    r3.translate(-5.6, 0, 0.9);
    r3.rotateY(0.32);
    drawPack(r3);
    r3.pop();
  },
};

export default lampe;
