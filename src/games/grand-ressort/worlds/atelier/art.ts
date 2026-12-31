/**
 * Lot 1 pilot visuals in 2D and 3D: recessed floor socket with teeth, dashed power conduit under the floor,
 * and Bobinuit (simple original rolled-paper snail) riding the far edge of the lift behind the contact plane.
 * Uses only palette colours from `theme.ts`.
 */
import type { Color, Renderer } from '../../../../gl/types';
import type { Renderer3D } from '../../../../gl3d/types';
import { goneOf, type Level, placeMover, type State } from '../../../../platform';
import type { RevealBounds } from '../../worldPart';
import { INK } from '../../theme';
import { GIFT, givesTo, windersOf } from '../../toy';
import { DEEP } from '../../workshop';

const box = new Float64Array(6);
const faint = (color: Color, alpha: number): Color => [color[0], color[1], color[2], alpha];
const visible = (x: number, pad: number, bounds?: RevealBounds): boolean => !bounds || (x + pad >= bounds[0] && x - pad <= bounds[1]);

/** Draws the dashed power conduit and Bobinuit paper-spiral snail in 2D, behind the hero. */
export function drawAtelierFlat(
  r: Renderer, level: Level, state: State, px: (x: number) => number, py: (y: number) => number, tile: number, bounds?: RevealBounds,
): void {
  const winders = windersOf(level);
  for (const winder of winders) {
    const { x, y, w, runs } = winder;
    const left = state.own[runs + 2] ?? 0;
    const fill = Math.min(1, left / GIFT.steps);
    const giving = givesTo(state, winder) && state.own[0] > 0;
    if (visible(x, w / 2 + 0.5, bounds)) {
      // Recessed flat socket teeth distinguishing it from the standing twin-loop K.
      r.rect(px(x - w / 2), py(y + 0.08), w * tile, 0.22 * tile, INK.eye, { radius: 0.05 * tile });
      for (let i = 0; i < 5; i++) {
        const tx = x - w / 2 + 0.25 + i * ((w - 0.5) / 4);
        r.rect(px(tx - 0.1), py(y + (giving ? 0.08 : 0.16)), 0.2 * tile, 0.14 * tile, giving ? INK.lamp : INK.belt, { radius: 0.03 * tile });
      }
    }
    const lift = (level.movers ?? []).find((m) => m.runs === runs);
    if (!lift) continue;
    placeMover(lift, goneOf(lift, state), box);
    const [lx, ly, lw, lh] = [box[0], box[1], box[2], box[3]];
    // Dashed conduit under the floor linking socket centre to the lift rail.
    const fromX = x;
    const toX = lx + lw / 2;
    const conduitY = y - 0.55;
    const dashes = 8;
    const litCount = Math.ceil(fill * dashes);
    for (let i = 0; i < dashes; i++) {
      const a = fromX + ((toX - fromX) * i) / dashes;
      const b = fromX + ((toX - fromX) * (i + 0.62)) / dashes;
      if (!visible((a + b) / 2, 0.4, bounds)) continue;
      r.line(px(a), py(conduitY), px(b), py(conduitY), 0.13 * tile, i < litCount ? INK.lamp : INK.off);
    }
    // Simple original rolled-paper snail (Bobinuit) on a tray at the far edge of the lift.
    const sx = lx + lw - 0.72;
    const sy = ly + lh;
    if (!visible(sx, 0.8, bounds)) continue;
    const rise = Math.max(0, Math.min(1, (ly - lift.y) / 4));
    // Teal ticket carriage.
    r.rect(px(sx - 0.48), py(sy + 0.28), 0.96 * tile, 0.28 * tile, INK.train, { radius: 0.09 * tile });
    r.rect(px(sx - 0.42), py(sy + 0.08), 0.84 * tile, 0.08 * tile, INK.brass, { radius: 0.03 * tile });
    // Perforated ticket tail unrolling behind the spiral.
    r.rect(px(sx - 0.66), py(sy + 0.46), 0.34 * tile, 0.16 * tile, INK.face, { radius: 0.03 * tile });
    for (let k = 0; k < 2; k++) r.circle(px(sx - 0.58 + k * 0.12), py(sy + 0.38), 0.03 * tile, INK.eye);
    // Stepped paper spiral shell.
    r.circle(px(sx - 0.06), py(sy + 0.62), 0.36 * tile, INK.face);
    r.circle(px(sx - 0.06), py(sy + 0.62), 0.25 * tile, INK.sand, { stroke: 0.05 * tile });
    r.circle(px(sx - 0.06), py(sy + 0.62), 0.12 * tile, INK.eye, { stroke: 0.04 * tile });
    // Two unequal brass feelers and bead pupils tilting upward as the lift rises.
    const tilt = 0.12 + rise * 0.25;
    r.line(px(sx + 0.28), py(sy + 0.26), px(sx + 0.48), py(sy + 0.68 + tilt), 0.05 * tile, INK.brass);
    r.line(px(sx + 0.34), py(sy + 0.26), px(sx + 0.58), py(sy + 0.52 + tilt * 0.6), 0.05 * tile, INK.brass);
    r.circle(px(sx + 0.48), py(sy + 0.68 + tilt), 0.065 * tile, INK.eye);
    r.circle(px(sx + 0.58), py(sy + 0.52 + tilt * 0.6), 0.055 * tile, INK.eye);
  }
}

/** Draws the recessed floor socket, filling conduit and Bobinuit paper-spiral snail in 3D behind the contact plane. */
export function drawAtelierSolid(
  r: Renderer3D, level: Level, state: State, eye: number, half: number, bounds?: RevealBounds,
): void {
  for (const winder of windersOf(level)) {
    const { x, y, w, runs } = winder;
    const left = state.own[runs + 2] ?? 0;
    const fill = Math.min(1, left / GIFT.steps);
    const giving = givesTo(state, winder) && state.own[0] > 0;
    if (Math.abs(x - eye) < half + 3 && visible(x, w / 2 + 0.5, bounds)) {
      // Recessed flat floor socket with brass surround and glowing teeth (distinct from standing K).
      r.push();
      r.translate(x, y, 0);
      r.push();
      r.material('brass');
      r.box(0, giving ? 0.01 : 0.06, 0, w, 0.12, DEEP * 1.75, INK.brass, 0.04);
      r.pop();
      r.push();
      r.material('enamel');
      r.glow(giving ? 0.85 : 0.3);
      for (let i = 0; i < 5; i++) {
        const tx = -w / 2 + 0.35 + i * ((w - 0.7) / 4);
        r.box(tx, giving ? 0.07 : 0.12, 0, 0.22, 0.08, DEEP * 1.25, giving ? INK.lamp : INK.belt, 0.02);
      }
      r.pop();
      // Front charge gauge under the socket.
      r.push();
      r.box(0, -1.25, DEEP + 0.08, 2.2, 0.24, 0.08, INK.eye, 0.03);
      if (fill > 0) {
        r.glow(0.8);
        r.box(-1.05 + fill * 1.05, -1.25, DEEP + 0.12, Math.max(0.12, 2.1 * fill), 0.16, 0.06, INK.lamp, 0.02);
      }
      r.pop();
      if (giving) r.halo(0, 0.2, 0.6, 3.8, faint(INK.lamp, 0.38));
      r.pop();
    }
    const lift = (level.movers ?? []).find((m) => m.runs === runs);
    if (!lift) continue;
    placeMover(lift, goneOf(lift, state), box);
    const [lx, ly, lw, lh] = [box[0], box[1], box[2], box[3]];
    // Dashed brass/lit conduit along the workbench face connecting socket to lift.
    const fromX = x;
    const toX = lx + lw / 2;
    const dashes = 8;
    const litCount = Math.ceil(fill * dashes);
    for (let i = 0; i < dashes; i++) {
      const mx = fromX + ((toX - fromX) * (i + 0.35)) / dashes;
      if (Math.abs(mx - eye) > half + 2 || !visible(mx, 0.4, bounds)) continue;
      const lit = i < litCount;
      r.push();
      r.glow(lit ? 0.85 : 0.08);
      r.box(mx, y - 0.55, DEEP + 0.1, ((toX - fromX) / dashes) * 0.58, 0.13, 0.08, lit ? INK.lamp : INK.off, 0.02);
      r.pop();
    }
    // Simple original rolled-paper snail (Bobinuit) riding a tray at the far edge behind the contact plane (z < 0).
    const sx = lx + lw - 0.72;
    const sy = ly + lh;
    if (Math.abs(sx - eye) > half + 3 || !visible(sx, 0.9, bounds)) continue;
    const rise = Math.max(0, Math.min(1, (ly - lift.y) / 4));
    const zBack = -DEEP * 0.58;
    r.push();
    r.translate(sx, sy, zBack);
    // Brass rear tray tab.
    r.push();
    r.material('brass');
    r.box(0, 0.04, 0, 1.05, 0.08, 0.65, INK.brass, 0.02);
    r.pop();
    // Teal carriage.
    r.push();
    r.material('enamel');
    r.box(0.05, 0.2, 0, 0.92, 0.24, 0.5, INK.train, 0.07);
    r.pop();
    // Stepped paper spiral (two coaxial rolled ticket discs + loose tail).
    r.push();
    r.material('matte');
    r.translate(-0.08, 0.58, 0);
    r.rotateX(Math.PI / 2);
    r.cylinder(0, 0, 0, 0.36, 0.34, INK.pearl);
    r.cylinder(0, 0, 0, 0.23, 0.4, INK.sand);
    r.cylinder(0, 0, 0, 0.11, 0.44, INK.eye);
    r.pop();
    // Perforated loose ticket edge behind shell.
    r.push();
    r.material('matte');
    r.box(-0.5, 0.38, 0, 0.36, 0.14, 0.3, INK.face, 0.02);
    r.pop();
    // Unequal brass feelers and bead pupils turning up slightly with the lift.
    const nod = 0.12 + rise * 0.25;
    r.push();
    r.material('brass');
    r.push();
    r.translate(0.36, 0.32, 0.1);
    r.rotateZ(-0.35 + nod);
    r.cylinder(0, 0.2, 0, 0.03, 0.44, INK.brass);
    r.sphere(0, 0.44, 0, 0.06, INK.eye);
    r.pop();
    r.push();
    r.translate(0.4, 0.3, -0.1);
    r.rotateZ(-0.55 + nod * 0.6);
    r.cylinder(0, 0.15, 0, 0.03, 0.32, INK.brass);
    r.sphere(0, 0.33, 0, 0.055, INK.eye);
    r.pop();
    r.pop();
    r.pop();
  }
}
