/** The creatures in the flat view. Each one has its own outline and its own marks: they are told apart without any colour. */
import { mix, withAlpha } from '../../gl/color';
import type { Renderer } from '../../gl/types';
import { CREATURES, type Palette } from './palette';
import { CLAM } from './rules';

/** Draws a creature whose bubble measures `size` units across, around `x`, `y`. `pose` moves its limbs, from -1 to 1. */
export function drawCreature(r: Renderer, palette: Palette, kind: number, x: number, y: number, size: number, pose = 0, blink = false): void {
  const { body, mark, dark } = CREATURES[kind];
  const u = (value: number) => value * size;
  const dot = (dx: number, dy: number, radius: number, color = mark) => r.circle(x + u(dx), y + u(dy), u(radius), color);
  const line = (ax: number, ay: number, bx: number, by: number, width: number, color = dark) =>
    r.line(x + u(ax), y + u(ay), x + u(bx), y + u(by), u(width), color);
  const box = (dx: number, dy: number, width: number, height: number, radius: number, color = body) =>
    r.rect(x + u(dx - width / 2), y + u(dy - height / 2), u(width), u(height), color, { radius: u(radius) });
  const poly = (points: readonly number[], color = body) => r.poly(points.map((value, i) => (i % 2 ? y : x) + u(value)), color);
  const eyes = (dy: number, apart: number, radius = 0.065) => {
    for (const side of [-1, 1]) {
      if (blink) {
        line(side * apart - radius, dy, side * apart + radius, dy, 0.03, palette.ink);
        continue;
      }
      dot(side * apart, dy, radius, palette.white);
      dot(side * apart, dy + 0.008, radius * 0.6, palette.ink);
    }
  };
  switch (kind) {
    case 0: // crab: wide, two raised claws, eyes on stalks
      for (const side of [-1, 1]) {
        for (const leg of [0.06, 0.14, 0.22]) line(side * 0.16, leg - 0.02, side * 0.33, leg + 0.06, 0.045);
        line(side * 0.18, 0.02, side * 0.3, -0.12 - pose * 0.03, 0.06);
        dot(side * 0.3, -0.19 - pose * 0.03, 0.095, body);
        poly([side * 0.3, -0.16 - pose * 0.03, side * 0.24, -0.31 - pose * 0.03, side * 0.35, -0.31 - pose * 0.03], CREATURES[kind].glass);
        line(side * 0.09, -0.06, side * 0.1, -0.19, 0.04);
      }
      box(0, 0.07, 0.5, 0.3, 0.15);
      for (const spot of [-0.13, 0, 0.13]) dot(spot, 0.14, 0.032);
      eyes(-0.2, 0.1);
      return;
    case 1: { // starfish: five arms with dots
      for (let arm = 0; arm < 5; arm++) {
        const angle = (arm * 2 * Math.PI) / 5 + pose * 0.08;
        const [sin, cos] = [Math.sin(angle), -Math.cos(angle)];
        poly([sin * 0.4, cos * 0.4, cos * 0.17 - sin * 0.02, -sin * 0.17 - cos * 0.02, -cos * 0.17 - sin * 0.02, sin * 0.17 - cos * 0.02]);
        dot(sin * 0.36, cos * 0.36, 0.045, body);
        dot(sin * 0.27, cos * 0.27, 0.034);
      }
      dot(0, 0, 0.19, body);
      eyes(-0.03, 0.085);
      line(-0.05, 0.09, 0.05, 0.09, 0.03);
      return;
    }
    case 2: // jellyfish: a dome and wavy tentacles
      for (const arm of [-0.2, -0.07, 0.07, 0.2]) {
        line(arm, 0.04, arm + pose * 0.04, 0.2, 0.06, mark);
        line(arm + pose * 0.04, 0.2, arm - pose * 0.04, 0.35, 0.05, dark);
      }
      dot(0, -0.08, 0.27, body);
      box(0, 0.05, 0.6, 0.12, 0.06);
      for (const spot of [-0.15, 0, 0.15]) dot(spot, -0.23 + Math.abs(spot) * 0.4, 0.035);
      eyes(-0.05, 0.1);
      return;
    case 3: // fish: seen from the side, a forked tail and stripes
      poly([0.16, 0, 0.38, -0.2 + pose * 0.05, 0.31, 0, 0.38, 0.2 + pose * 0.05], dark);
      poly([-0.08, -0.16, 0.08, -0.34, 0.14, -0.12], dark);
      r.rect(x + u(-0.36), y + u(-0.21), u(0.58), u(0.42), body, { radius: u(0.21) });
      line(-0.03, -0.17, -0.03, 0.17, 0.055, mark);
      line(0.1, -0.13, 0.1, 0.13, 0.05, mark);
      if (blink) line(-0.27, -0.04, -0.13, -0.04, 0.03, palette.ink);
      else {
        dot(-0.2, -0.05, 0.08, palette.white);
        dot(-0.215, -0.045, 0.045, palette.ink);
      }
      return;
    case 4: // turtle: a round shell with plates, four fins and a head
      for (const side of [-1, 1]) {
        line(side * 0.18, -0.1, side * 0.34, -0.17 - pose * 0.05, 0.11, body);
        line(side * 0.16, 0.2, side * 0.27, 0.31 + pose * 0.03, 0.1, body);
      }
      dot(0, -0.25, 0.13, body);
      dot(0, 0.08, 0.27, dark);
      dot(0, 0.08, 0.09);
      for (let plate = 0; plate < 5; plate++) {
        const angle = (plate * 2 * Math.PI) / 5;
        dot(Math.sin(angle) * 0.18, 0.08 - Math.cos(angle) * 0.18, 0.05);
      }
      eyes(-0.27, 0.07, 0.05);
      return;
    case 5: // urchin: a ball of spines with bright tips
      for (let spine = 0; spine < 12; spine++) {
        const angle = (spine * Math.PI) / 6 + pose * 0.06;
        const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
        line(sin * 0.15, cos * 0.15, sin * 0.37, cos * 0.37, 0.045, body);
        dot(sin * 0.38, cos * 0.38, 0.036);
      }
      dot(0, 0, 0.23, body);
      eyes(-0.03, 0.09, 0.075);
      line(-0.04, 0.11, 0.04, 0.11, 0.03, mark);
      return;
    case CLAM: // closed shell with ribs
      dot(0, -0.02, 0.32, body);
      box(0, 0.14, 0.68, 0.2, 0.1, dark);
      box(0, 0.09, 0.66, 0.07, 0.03, mark);
      for (const rib of [-0.2, -0.07, 0.07, 0.2]) line(rib * 0.4, 0.04, rib, -0.23 + Math.abs(rib) * 0.35, 0.035, dark);
  }
}

/** The bubble around it, drawn after the creature. */
export function drawGlass(r: Renderer, palette: Palette, kind: number, x: number, y: number, size: number): void {
  const { rim, film } = CREATURES[kind];
  r.circle(x, y, size * 0.48, film);
  r.circle(x, y, size * 0.48, kind === CLAM ? CREATURES[kind].dark : rim, { stroke: Math.max(1.4, size * 0.055) });
  if (kind === CLAM) return;
  r.rect(x - size * 0.31, y - size * 0.34, size * 0.17, size * 0.08, withAlpha(palette.white, 0.9), { radius: size * 0.04, rotation: -0.75 });
  r.circle(x + size * 0.27, y + size * 0.27, size * 0.045, withAlpha(palette.white, 0.65));
}

export function drawBubble(r: Renderer, palette: Palette, kind: number, x: number, y: number, size: number, pose = 0, blink = false): void {
  if (size <= 1) return;
  const { glass, dark } = CREATURES[kind];
  r.circle(x, y, size * 0.48, kind === CLAM ? withAlpha(mix(dark, palette.white, 0.5), 0.6) : glass);
  drawCreature(r, palette, kind, x, y, size, pose, blink);
  drawGlass(r, palette, kind, x, y, size);
}
