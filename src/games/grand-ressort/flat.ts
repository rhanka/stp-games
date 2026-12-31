/** The level in plain shapes, seen from the side. */
import type { Color, Renderer } from '../../gl/types';
import { type Camera, goneOf, isOn, type Level, placeMover, type State, TILE, tileAt } from '../../platform';
import { LATER, type RevealBounds, type WorldPart } from './part';
import { HINT_INSET, insideReveal } from './rules';
import { INK } from './theme';
import type { Thumbs } from './thumbs';
import { GIFT, windersOf, woundOf } from './toy';
import { CAR, isWagon, railsOf } from './train';

/** What is seen: tiles across, and logical units of one tile. */
export interface Window { readonly width: number; readonly height: number; readonly tile: number }

export interface FlatExtra {
  readonly part?: WorldPart;
  readonly bounds?: RevealBounds;
}

const faint = (color: Color, alpha: number): Color => [color[0], color[1], color[2], alpha];
const box = new Float64Array(6);

export function drawFlat(r: Renderer, level: Level, state: State, camera: Camera, { width, height, tile }: Window, extra?: FlatExtra): void {
  const { hero, steps } = state;
  const bounds = extra?.bounds;
  const px = (x: number) => width / 2 + (x - camera.x) * tile;
  const py = (y: number) => height / 2 - (y - camera.y) * tile;
  const rect = (x: number, y: number, w: number, h: number, color: Color, radius = 0) => r.rect(px(x), py(y + h), w * tile, h * tile, color, radius ? { radius: radius * tile } : undefined);
  r.clear(INK.air);
  // Far away, at a third of the speed: what tells how fast one goes.
  for (let i = -2; i < 14; i++) {
    const at = (i * 5 - ((camera.x * 0.35) % 5)) * tile;
    r.rect(at, height * (0.2 + 0.07 * (i & 3)), 3.4 * tile, height, INK.far);
  }
  const [viewLeft, viewRight] = [Math.floor(camera.x - width / tile / 2), Math.ceil(camera.x + width / tile / 2)];
  const left = bounds ? Math.max(viewLeft, Math.floor(bounds[0])) : viewLeft;
  const right = bounds ? Math.min(viewRight, Math.ceil(bounds[1])) : viewRight;
  const [low, high] = [Math.floor(camera.y - height / tile / 2), Math.ceil(camera.y + height / tile / 2)];
  // Rails and wagons before the floors: a train that goes into the ground passes behind it.
  for (const mover of level.movers ?? []) for (const [ax, ay, bx, by] of railsOf(mover)) {
    if (bx > left && ax < right && (!bounds || (bx > bounds[0] && ax < bounds[1]))) {
      const cx0 = bounds ? Math.max(ax, bounds[0]) : ax;
      const cx1 = bounds ? Math.min(bx, bounds[1]) : bx;
      if (cx1 > cx0) r.line(px(cx0), py(ay - 0.06), px(cx1), py(by - 0.06), 0.14 * tile, INK.steel);
    }
  }
  for (const mover of level.movers ?? []) if (isWagon(mover)) { // on its wheels, lit from inside; the engine has a nose and a lamp
    placeMover(mover, steps, box);
    const [x, y, w, h] = box;
    if (!insideReveal(x + w / 2, w / 2, bounds)) continue;
    rect(x, y + h - 1.05, w, 0.85, INK.train, 0.12);
    for (let i = 0; i < (mover.wagon ? 4 : 1); i++) rect(x + 0.3 + i * 0.68, y + h - 0.8, 0.4, 0.4, INK.lamp, 0.06);
    if (!mover.wagon) r.circle(px(x + w), py(y + h - 0.65), 0.22 * tile, INK.lamp);
    for (const at of [0.55, w / 2, w - 0.55]) r.circle(px(x + at), py(y + h - CAR.rail + 0.3), 0.3 * tile, INK.steel);
    rect(x, y + h - 0.2, w, 0.2, INK.stripe, 0.06);
  }
  for (let y = low; y <= high; y++) for (let x = left; x <= right; x++) {
    const kind = x < 0 || x >= level.width ? TILE.solid : tileAt(level, x, Math.max(0, y));
    if (kind & TILE.solid) {
      rect(x, y, 1.02, 1.02, INK.body);
      if (y >= 0 && !(tileAt(level, x, y + 1) & TILE.solid)) {
        const belt = level.belts[y * level.width + x] ?? 0;
        rect(x, y + 0.78, 1.02, 0.24, belt ? INK.belt : INK.edge);
        if (belt) { const along = (((steps / 60) * belt) % 1 + 1) % 1; r.line(px(x + along - 0.12 * Math.sign(belt)), py(y + 0.98), px(x + along), py(y + 0.89), 2.5, INK.white); r.line(px(x + along - 0.12 * Math.sign(belt)), py(y + 0.8), px(x + along), py(y + 0.89), 2.5, INK.white); }
      }
    }
    if (kind & TILE.ledge) rect(x, y + 0.72, 1.02, 0.28, INK.ledge);
    if ((kind & TILE.danger) && insideReveal(x + 0.5, 0.4, bounds, HINT_INSET)) r.poly([px(x + 0.1), py(y), px(x + 0.5), py(y + 0.7), px(x + 0.9), py(y)], INK.danger);
    if ((kind & TILE.spring) && insideReveal(x + 0.5, 0.5, bounds)) { rect(x + 0.1, y, 0.8, 0.8, INK.spring, 0.1); rect(x, y + 0.8, 1, 0.2, INK.white, 0.08); }
  }
  for (const mover of level.movers ?? []) if (!isWagon(mover)) {
    placeMover(mover, goneOf(mover, state), box);
    const [x, y, w, h] = box;
    if (!insideReveal(x + w / 2, w / 2, bounds)) continue;
    if (LATER.file?.flat(r, level, state, mover, box, px, py, tile)) continue;
    if (mover.throws) { // a box that opens: its coil, its lid, an arrow upwards
      for (let at = mover.y + h * 0.6; at < y; at += 0.3) r.line(px(x + 0.4), py(at), px(x + w - 0.4), py(at + 0.15), 0.1 * tile, INK.steel);
      rect(x, y + h - 0.45, w, 0.45, INK.beetle, 0.1);
      r.poly([px(x + w / 2 - 0.3), py(y + h - 0.38), px(x + w / 2), py(y + h - 0.08), px(x + w / 2 + 0.3), py(y + h - 0.38)], INK.white);
    } else if (mover.solid) { // a hammer: its shaft, its body, its striped face
      rect(x + w * 0.38, y + h, w * 0.24, 7, INK.iron);
      rect(x + w * 0.12, y + 0.8, w * 0.76, h - 0.8, INK.steel, 0.1);
      rect(x, y, w, 0.9, INK.danger, 0.1);
      for (let i = 0; i < 3; i++) { const at = x + w * (0.12 + i * 0.3); r.poly([px(at), py(y + 0.08), px(at + 0.25), py(y + 0.08), px(at + 0.55), py(y + 0.82), px(at + 0.3), py(y + 0.82)], INK.stripe); }
    } else { // a floor that carries: a thin plate on a wheel, with the arm that turns it or the rail that it follows
      const [mx, my] = [px(x + w / 2), py(y + h / 2)];
      const [dx, dy] = mover.path?.[0] ?? [0, 0];
      if (mover.turn) r.line(px(mover.x), py(mover.y), mx, my, 0.1 * tile, INK.iron);
      else r.line(px(mover.x + w / 2), py(mover.y + h / 2), px(mover.x + w / 2 + dx), py(mover.y + h / 2 + dy), 0.1 * tile, INK.iron);
      r.circle(mx, my + 0.32 * tile, 0.34 * tile, INK.iron);
      r.circle(mx, my + 0.32 * tile, 0.12 * tile, INK.air);
      rect(x, y, w, h, INK.stripe, 0.12);
      for (const side of [-1, 1]) { const at = x + w / 2 + side * w * 0.3; r.poly([px(at - 0.15 * side), py(y + 0.08), px(at + 0.12 * side), py(y + h / 2), px(at - 0.15 * side), py(y + h - 0.08)], INK.iron); }
    }
  }
  LATER.file?.over(r, level, state, px, py, tile);
  for (const wind of level.winds ?? []) { // a breath: arrows that rise
    if (!insideReveal(wind.x + wind.w / 2, wind.w / 2, bounds)) continue;
    rect(wind.x + 0.4, wind.y - 0.6, wind.w - 0.8, 0.8, INK.beetle, 0.15);
    if (isOn(wind, steps)) for (let i = 0; i < 4; i++) { const [at, up] = [wind.x + wind.w * (0.2 + 0.2 * i), wind.y + 0.6 + ((steps / 30 + i * 1.7) % (wind.h - 1))]; r.poly([px(at - 0.2), py(up), px(at), py(up + 0.35), px(at + 0.2), py(up)], INK.off); }
  }
  for (const { x, y, w, runs } of windersOf(level)) { // a key in the floor, and what is left on it
    if (!insideReveal(x, w / 2, bounds)) continue;
    rect(x - w / 2, y - 0.05, w, 0.2, INK.belt, 0.08);
    r.circle(px(x), py(y - 1.4), 0.75 * tile, INK.brass, { stroke: 0.2 * tile });
    const [turn, left] = [(state.own[runs + 2] - state.own[runs]) / 40, state.own[runs + 2]];
    r.line(px(x - 0.6 * Math.cos(turn)), py(y - 1.4 - 0.6 * Math.sin(turn)), px(x + 0.6 * Math.cos(turn)), py(y - 1.4 + 0.6 * Math.sin(turn)), 0.25 * tile, INK.brass);
    rect(x - 1, y - 2.7, 2, 0.24, INK.eye, 0.1);
    if (left > 0) rect(x - 1, y - 2.7, (2 * left) / GIFT.steps, 0.24, INK.lamp, 0.1);
  }
  extra?.part?.flat?.(r, level, state, px, py, tile, bounds);
  level.marks.forEach(({ name, x, y }, i) => {
    if (!insideReveal(x, 0.4, bounds, HINT_INSET)) return;
    if (name === 'piece' && !state.taken[i]) { r.circle(px(x), py(y + 0.5 + 0.08 * Math.sin(steps / 14 + x)), 0.26 * tile, INK.piece); r.circle(px(x), py(y + 0.5 + 0.08 * Math.sin(steps / 14 + x)), 0.1 * tile, INK.air); }
    if (name === 'lamp') { const lit = state.taken[i]; rect(x - 0.06, y, 0.12, 1.5, INK.off); r.circle(px(x), py(y + 1.7), 0.3 * tile, lit ? INK.lamp : INK.off); if (lit) r.circle(px(x), py(y + 1.7), 1.3 * tile, faint(INK.lamp, 0.3), { halo: true }); }
    if (name === 'key') { rect(x - 0.08, y, 0.16, 0.9, INK.brass); r.circle(px(x - 0.25), py(y + 1.15), 0.28 * tile, INK.brass, { stroke: 0.1 * tile }); r.circle(px(x + 0.25), py(y + 1.15), 0.28 * tile, INK.brass, { stroke: 0.1 * tile }); }
    if (name === 'exit') { rect(x - 0.7, y, 1.4, 2, INK.lamp, 0.2); rect(x - 0.5, y, 1, 1.75, INK.air, 0.15); }
  });
  for (const thing of state.things) {
    if (!insideReveal(thing.x, thing.w / 2, bounds, HINT_INSET)) continue;
    rect(thing.x - thing.w / 2, thing.y, thing.w, thing.h, INK.beetle, 0.3);
    r.circle(px(thing.x + thing.side * 0.3), py(thing.y + 0.45), 0.09 * tile, INK.white);
  }
  if (state.down === 0 || steps % 8 < 4) {
    // Stretched by the speed of the jump, flat on the ground.
    const tall = hero.h * (1 + Math.max(-0.12, Math.min(0.14, hero.vy * 0.008)));
    const turn = steps / 12;
    r.line(px(hero.x - hero.face * 0.35), py(hero.y + 0.6), px(hero.x - hero.face * 0.62), py(hero.y + 0.6), 0.12 * tile, INK.brass);
    const wing = 0.3 * Math.abs(Math.cos(turn));
    r.line(px(hero.x - hero.face * 0.62), py(hero.y + 0.6 - wing), px(hero.x - hero.face * 0.62), py(hero.y + 0.6 + wing), 0.16 * tile, INK.brass);
    rect(hero.x - 0.34, hero.y, 0.68, tall * 0.62, INK.coat, 0.14);
    rect(hero.x - 0.38, hero.y + tall * 0.5, 0.76, tall * 0.5, INK.face, 0.2);
    r.circle(px(hero.x + hero.face * 0.18), py(hero.y + tall * 0.75), 0.08 * tile, INK.air);
  }
  // Wide proscenium wings: paper flats and distant workshop lights outside the portrait reveal interval.
  if (bounds) {
    const leftEdge = Math.max(0, px(bounds[0]));
    const rightEdge = Math.min(width, px(bounds[1]));
    if (leftEdge > 1) {
      r.rect(0, 0, leftEdge, height, INK.farther);
      r.rect(Math.max(0, leftEdge - 5), 0, 5, height, INK.brass);
      r.rect(leftEdge * 0.32, height * 0.24, Math.min(18, leftEdge * 0.25), 24, faint(INK.window, 0.65), { radius: 3 });
    }
    if (width - rightEdge > 1) {
      const rw = width - rightEdge;
      r.rect(rightEdge, 0, rw, height, INK.farther);
      r.rect(rightEdge, 0, 5, height, INK.brass);
      r.rect(rightEdge + rw * 0.48, height * 0.28, Math.min(18, rw * 0.25), 24, faint(INK.window, 0.65), { radius: 3 });
    }
  }
}

/** The spring of the toy, by its length. The key in its back says the same by its pace. */
export function drawWound(r: Renderer, x: number, y: number, width: number, height: number, state: State): void {
  const wound = woundOf(state);
  const edge = height * 0.22;
  r.rect(x, y, width, height, faint(INK.eye, 0.9), { radius: height / 2 });
  r.rect(x + edge, y + edge, Math.max(height - 2 * edge, (width - 2 * edge) * wound), height - 2 * edge, wound < 0.25 ? INK.danger : INK.piece, { radius: height / 2 - edge });
}

/** The pad under the thumb. Before the first run and the first jump, a finger of light shows the gesture instead of a word; `part` goes from 0 to 1. */
export function drawThumbs(r: Renderer, thumbs: Thumbs, { width, height }: Window, run: boolean, jump: boolean, part: number): void {
  const { pad, travel } = thumbs;
  const y = height * 0.8;
  if (run && !pad) {
    const [x, along] = [width * 0.24, Math.min(1, part * 1.8)];
    r.circle(x, y, travel, faint(INK.white, 0.3), { stroke: 2 });
    r.poly([x + travel * 1.5, y - 8, x + travel * 1.5 + 11, y, x + travel * 1.5, y + 8], faint(INK.white, 0.9));
    r.circle(x + travel * along, y, travel * 0.42, faint(INK.white, 0.85 * (1 - part * part)));
  }
  if (jump) {
    const x = width * 0.76;
    r.circle(x, y, travel * (0.42 + 0.6 * part), faint(INK.white, 0.8 * (1 - part)), { stroke: 3 });
    r.circle(x, y, travel * (part < 0.35 ? 0.36 : 0.44), faint(INK.white, 0.8));
    r.poly([x - 8, y - travel * 1.4, x, y - travel * 1.4 - 11, x + 8, y - travel * 1.4], faint(INK.white, 0.9));
  }
  if (!pad) return;
  r.circle(pad.x, pad.y, travel, faint(INK.white, 0.16));
  r.circle(pad.x, pad.y, travel, faint(INK.white, 0.5), { stroke: 2 });
  r.circle(pad.x + pad.pull * travel, pad.y, travel * 0.42, faint(INK.white, 0.6));
}
