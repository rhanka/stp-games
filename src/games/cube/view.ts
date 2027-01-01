import { tokensOf } from '../../core/canvasWords';
/** What both views share, then the flat one: the six faces laid open, the words and the buttons, drawn in 2D over the scene too. */
import { type Color, type Renderer, type Theme } from '../../gl/types';
import { mix, withAlpha } from '../../gl/color';
import { drawButton, inkOf } from '../../gl/ivory';
import { tied } from '../../core/words';
import { type Box, type Layout, NET, NET_SIZE } from './layout';
import { type Cube, FRAMES, inLayers, type Move, PLACES, rotated, type Vec } from './rules';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
/** Lacquers: plum, coral, amber, ivory, sky and teal, as far from one another in light as in hue. By number of colour: see rules.ts. */
export const LACQUERS: readonly Color[] = [0x6b2f80, 0xdb4b3c, 0xf0a92c, 0xf5ecd8, 0x79b8ec, 0x0f7f78].map(hex);
/** The sign of a colour, engraved: darker on a light one, lighter on a dark one. */
const inkOn = (color: Color, amount: number): Color => mix(color, color[0] + color[1] + color[2] > 1.62 ? [0.07, 0.06, 0.1, 1] : [1, 0.97, 0.9, 1], amount);
export const QUIET = LACQUERS.map((color) => inkOn(color, 0.24));
export const STRONG = LACQUERS.map((color) => inkOn(color, 0.86));
export const BODY = hex(0x1b1f2a);

export type Look = 'ready' | 'flat' | 'strong';
export interface Button { readonly id: string; readonly label: string; readonly look: Look; readonly box: Box }

/** All that is drawn. The game writes it, the views read it. */
export interface Shown {
  cube: Cube;
  /** Layers on their way: how far they are, in radians counterclockwise, from the place where the state already has them. */
  spin: { move: Pick<Move, 'axis' | 'layers'>; angle: number; held: boolean } | null;
  strong: boolean;
  /** Small cubes to look at. The others go dark. */
  lit: ((at: Vec) => boolean) | null;
  arrow: Move | null;
  /** The layer that the arrow keys have chosen. */
  chosen: Pick<Move, 'axis' | 'layers'> | null;
  buttons: readonly Button[];
  focus: string | null;
  pressed: string | null;
  /** A lesson: its name, how far it is, its sentences and the turns that are left. On a wide box, what is said in any round, under the clock. */
  told: { readonly name: string; readonly part: number; readonly lines: readonly string[]; readonly series: readonly string[]; readonly wrong: boolean } | null;
  clock: { readonly time: string; readonly turns: string; readonly best: string } | null;
  /** 0 to 1 during the joy of the end, else -1. */
  joy: number;
  time: number;
}

/** Where a place is on the screen, whatever the view: for a finger, and for the arrows drawn over it. */
export interface Eye {
  /** The place under a finger and the point touched on its face, from the middle of the cube, or null. */
  pick(x: number, y: number): { place: number; point: Vec } | null;
  /** The screen place of a point of a face. */
  spot(face: number, point: Vec, out: { x: number; y: number }): void;
  /** Units of the screen for a side of the cube. */
  readonly side: number;
  readonly middle: { readonly x: number; readonly y: number };
  /** Around the place of the cube, x and y in turn: `field` of the contract. */
  outline(): number[];
}

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** The six faces laid open in a box, four faces wide and three high. */
export function netOf(box: Box) {
  const cell = Math.min(box.width / NET_SIZE.width, box.height / NET_SIZE.height);
  const gap = cell * 0.2;
  const face = 3 * cell + gap;
  const [left, top] = [box.x + (box.width - 4 * face + gap) / 2, box.y + (box.height - 3 * face + gap) / 2];
  return { cell, corner: (index: number) => ({ x: left + NET[index][0] * face, y: top + NET[index][1] * face }) };
}

export function flatEye(box: () => Box): Eye {
  return {
    pick(x, y) {
      const { cell, corner } = netOf(box());
      for (let face = 0; face < 6; face++) {
        const at = corner(face);
        const [u, v] = [(x - at.x) / cell, (y - at.y) / cell];
        if (u < 0 || v < 0 || u >= 3 || v >= 3) continue;
        const { normal, across, down } = FRAMES[face];
        const point = [0, 1, 2].map((i) => normal[i] * 1.5 + across[i] * (u - 1.5) + down[i] * (v - 1.5)) as unknown as Vec;
        return { place: face * 9 + Math.floor(v) * 3 + Math.floor(u), point };
      }
      return null;
    },
    spot(face, point, out) {
      const { cell, corner } = netOf(box());
      const at = corner(face);
      out.x = at.x + (dot(point, FRAMES[face].across) + 1.5) * cell;
      out.y = at.y + (dot(point, FRAMES[face].down) + 1.5) * cell;
    },
    get side() { return netOf(box()).cell * 3; },
    get middle() {
      const { cell, corner } = netOf(box());
      const { x, y } = corner(2);
      return { x: x + 1.5 * cell, y: y + 1.5 * cell };
    },
    // From the upper face to the back one, the lower one and the left one: a finger that slides between them turns the whole cube.
    outline() {
      const { cell, corner } = netOf(box());
      return ([[0, 0, 0], [0, 3, 0], [5, 3, 0], [5, 3, 3], [3, 3, 3], [3, 0, 3], [4, 0, 3], [4, 0, 0]] as const).flatMap(([face, across, down]) => {
        const { x, y } = corner(face);
        return [x + across * cell, y + down * cell];
      });
    },
  };
}

/** The sign of a colour, in 2D: the same six as on the solid cube. */
function drawSign(r: Renderer, sign: number, x: number, y: number, s: number, ink: Color) {
  if (sign === 0) r.circle(x, y, s, ink);
  else if (sign === 1) r.poly([x, y - s * 1.1, x + s * 1.1, y + s * 0.8, x - s * 1.1, y + s * 0.8], ink);
  else if (sign === 2) r.poly([x, y - s * 1.2, x + s * 1.2, y, x, y + s * 1.2, x - s * 1.2, y], ink);
  else if (sign === 3) r.circle(x, y, s * 1.1, ink, { stroke: s * 0.42 });
  else if (sign === 4) r.rect(x - s * 1.2, y - s * 0.36, s * 2.4, s * 0.72, ink, { radius: s * 0.3 });
  else {
    r.rect(x - s * 1.1, y - s * 0.32, s * 2.2, s * 0.64, ink, { radius: s * 0.2 });
    r.rect(x - s * 0.32, y - s * 1.1, s * 0.64, s * 2.2, ink, { radius: s * 0.2 });
  }
}

const DARK: Color = BODY;
export function drawNet(r: Renderer, box: Box, s: Shown, small = false) {
  const { cell, corner } = netOf(box);
  const round = { radius: cell * 0.2 };
  const signs = s.strong ? STRONG : QUIET;
  for (let face = 0; face < 6; face++) {
    const { x, y } = corner(face);
    const edge = cell * 0.09;
    r.rect(x - edge, y - edge, 3 * cell + 2 * edge, 3 * cell + 2 * edge, DARK, { radius: cell * 0.3 });
    for (let i = 0; i < 9; i++) {
      const place = face * 9 + i;
      const color = s.cube[place];
      const { at } = PLACES[place];
      const dim = s.lit !== null && !s.lit(at);
      const [left, top] = [x + (i % 3) * cell + cell * 0.06, y + Math.floor(i / 3) * cell + cell * 0.06];
      r.rect(left, top, cell * 0.88, cell * 0.88, dim ? mix(LACQUERS[color], DARK, 0.66) : LACQUERS[color], round);
      if (!small && !dim) drawSign(r, color, left + cell * 0.44, top + cell * 0.44, cell * (s.strong ? 0.2 : 0.17), signs[color]);
      const moving = !small && s.spin !== null && inLayers(at, s.spin.move.axis, s.spin.move.layers) && s.spin.held;
      const chosen = !small && s.chosen !== null && inLayers(at, s.chosen.axis, s.chosen.layers);
      if (moving || chosen) r.rect(left, top, cell * 0.88, cell * 0.88, r.theme.dark ? [1, 1, 1, 1] : [0.05, 0.05, 0.1, 1], { radius: cell * 0.2, stroke: Math.max(1.5, cell * 0.07) });
    }
  }
}

const SHOWN_FACES = [0, 1, 2] as const;
const from = { x: 0, y: 0 };
const to = { x: 0, y: 0 };
/** An arrow along the row to turn, on each face where it is seen: a dark line under a light one, so that it shows on any colour. */
export function drawArrow(r: Renderer, eye: Eye, move: Move, time: number) {
  const back = move.quarters === 3;
  const beat = r.reducedMotion ? 1 : 0.5 + 0.5 * Math.cos(time * 4);
  const wide = eye.side * 0.034;
  for (const face of SHOWN_FACES) {
    const { normal } = FRAMES[face];
    if (normal[move.axis] !== 0) continue;
    // A row in the middle of the layers that turn, along the way of the turn.
    const level = move.layers === 7 || move.layers === 2 ? 0 : move.layers === 4 ? 1 : -1;
    const unit = [0, 0, 0].map((_, i) => (i === move.axis ? 1 : 0)) as unknown as Vec;
    const way = rotatedAgainst(unit, normal, back);
    const at = (along: number): Vec => [0, 1, 2].map((i) => normal[i] * 1.5 + unit[i] * level + way[i] * along) as unknown as Vec;
    eye.spot(face, at(-1.12), from);
    eye.spot(face, at(1 + 0.12 * beat), to);
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const [ux, uy] = [(to.x - from.x) / length, (to.y - from.y) / length];
    const head = eye.side * 0.1;
    for (const [width, color] of [[wide * 2.1, [0.05, 0.05, 0.09, 1]], [wide, [1, 1, 1, 1]]] as const) {
      r.line(from.x, from.y, to.x, to.y, width, color);
      for (const side of [1, -1]) r.line(to.x, to.y, to.x - head * (ux + side * uy * 0.8), to.y - head * (uy - side * ux * 0.8), width, color);
    }
  }
}
/** The way that a point of a face goes when the layer turns counterclockwise, or back. */
const rotatedAgainst = (unit: Vec, normal: Vec, back: boolean): Vec => rotated(normal, unit.findIndex(Boolean) as Move['axis'], back ? 3 : 1);

type Weight = 'bold' | 'label' | 'title';
export function wrapped(r: Pick<Renderer, 'measureText'>, text: string, size: number, width: number, weight: Weight): string[] {
  return tokensOf(tied(text)).reduce<string[]>((lines, [word, join]) => {
    const longer = `${lines[lines.length - 1]}${join}${word}`;
    if (lines.length > 0 && r.measureText(longer, size, { weight }) <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
    return lines;
  }, []);
}

const ground = (theme: Theme): Color => withAlpha(theme.raised, 0.95);
/** The size asked for, or the one that holds in `width`. */
const fitting = (r: Renderer, text: string, size: number, width: number, weight: Weight) => size * Math.min(1, width / Math.max(1, r.measureText(text, size, { weight })));

/** No smaller than this in a column, in logical units: a word that is too long is then cut by nothing, and a test says that there is none. */
const LEAST = 9;
function drawTold(r: Renderer, layout: Pick<Layout, 'panel' | 'wide' | 'low' | 'size'>, told: NonNullable<Shown['told']>, names: readonly string[]) {
  const { theme } = r;
  const { panel, wide } = layout;
  const { x, width } = panel;
  const margin = wide ? 9 : 12;
  const inner = width - 2 * margin;
  // The capsule of a wide screen says which lesson it is: the part has the line of the name, or a place beside its dots on a phone.
  const title = !wide || layout.low ? '' : told.part >= 0 ? names[told.part] : told.name;
  const laid = (size: number) => {
    const lines = told.lines.flatMap((line, i) => wrapped(r, line, size, inner, 'label').map((text) => ({ text, first: i === 0 })));
    const step = size * 1.24;
    const top = told.part >= 0 ? size * 1.3 : 0;
    const titles = title ? wrapped(r, title, size, inner, 'title') : [];
    const head = wide ? titles.length * size * 1.2 + top : size * 1.45;
    const chips = told.series.length > 0 ? size * 1.9 : 0;
    return { size, titles, lines, step, top, head, chips, height: wide ? 16 + head + lines.length * step + chips : panel.height };
  };
  // The largest letters whose lines have room in the column, each measured with the weight that it is written in.
  let set = laid(layout.size);
  const isOver = (text: string, weight: Weight) => r.measureText(text, set.size, { weight }) > inner;
  while (wide && set.size > LEAST && (set.height > panel.height || set.titles.some((text) => isOver(text, 'title')) || set.lines.some(({ text }) => isOver(text, 'label')))) set = laid(set.size - 0.5);
  const { size, titles, lines, step, top, head, chips, height } = set;
  r.rect(x, panel.y, width, height, ground(theme), { radius: 14 });
  r.rect(x, panel.y, width, height, told.wrong ? theme.error : theme.border, { radius: 14, stroke: told.wrong ? 2.5 : 1.5 });
  // The five parts of a lesson, the ones that are done full.
  const [dotX, dotY] = [x + margin + 5, panel.y + 6 + size * 0.7];
  for (let i = 0; i < 5 && told.part >= 0; i++) {
    if (i <= told.part) r.circle(dotX + i * 13, dotY, 4.5, i < told.part ? theme.success : theme.accent);
    else r.circle(dotX + i * 13, dotY, 4.5, theme.borderStrong, { stroke: 1.5 });
  }
  if (told.part >= 0 && !title) r.text(names[told.part], dotX + 66, dotY, wide ? fitting(r, names[told.part], size * 0.9, inner - 66, 'label') : Math.max(13, size * 0.82), theme.textSecondary, { align: 'left', weight: 'label' });
  titles.forEach((text, i) => r.text(text, x + margin, panel.y + 6 + size * (0.7 + 1.2 * i) + (top * 12) / 13, size, theme.text, { align: 'left', weight: 'title' }));
  lines.forEach(({ text, first }, i) => r.text(text, x + margin, panel.y + 10 + head + (i + 0.45) * step, size, first ? theme.text : theme.textSecondary, { align: 'left', weight: 'label' }));
  if (chips === 0) return;
  // What is left of the series, the next turn in front: under the words, or beside the name of the part when they take three lines.
  const chip = size * 1.85;
  const isBeside = !wide && lines.length > 2;
  const from = isBeside ? 150 : 0;
  const most = Math.floor((inner - from) / (chip + 3));
  const y = isBeside ? panel.y + 3 : panel.y + height - size * 1.75 - 5;
  const row = told.series.length > most ? told.series.slice(0, most - 1) : told.series;
  row.forEach((name, i) => {
    const left = x + margin + from + i * (chip + 3);
    r.rect(left, y, chip, size * 1.6, i === 0 ? theme.accent : theme.surface, { radius: 6 });
    r.text(name, left + chip / 2, y + size * 0.8, size * 0.88, i === 0 ? theme.accentText : theme.text, { weight: 'label' });
  });
  if (row.length < told.series.length) r.text(`+${told.series.length - row.length}`, x + margin + from + row.length * (chip + 3) + chip / 2, y + size * 0.8, size * 0.88, theme.textSecondary, { weight: 'label' });
}

/** Returns its height: a message goes under it on a wide box. */
function drawClock(r: Renderer, { panel, wide, low, clock }: Layout, { time, turns, best }: NonNullable<Shown['clock']>): number {
  const { theme } = r;
  const { x, y, width } = clock ?? panel;
  // One under the other in a narrow column. Over a message on a phone on its side, there is only a row.
  const isRow = low && !clock;
  const bests = !wide || !best ? [] : isRow ? [best] : wrapped(r, best, low ? 19 : 15, width - 24, 'label');
  const height = !wide ? panel.height : isRow ? (best ? 62 : 42) : 68 + bests.length * 20;
  r.rect(x, y, width, height, ground(theme), { radius: 14 });
  r.rect(x, y, width, height, theme.border, { radius: 14, stroke: 1.5 });
  if (wide) {
    const inner = width - 24;
    const write = (text: string, size: number, middle: number, most = inner, color = theme.text) =>
      text && r.text(text, x + 12, y + middle, fitting(r, text, size, most, 'label'), color, { align: 'left', weight: 'label' });
    write(time, 30, isRow ? 22 : 24, isRow ? inner * 0.5 : inner);
    if (isRow) r.text(turns, x + width - 12, y + 22, fitting(r, turns, 22, inner * 0.46, 'label'), theme.text, { align: 'right', weight: 'label' });
    else write(turns, low ? 21 : 17, 51);
    bests.forEach((text, i) => write(text, low ? 19 : 15, (isRow ? 48 : 74) + i * 20, inner, theme.textSecondary));
    return height;
  }
  const middle = y + height / 2 + 1;
  r.text(time, x + 14, middle, 22, theme.text, { align: 'left', weight: 'label' });
  r.text(best, x + width / 2, middle, 14, theme.textSecondary, { weight: 'label' });
  r.text(turns, x + width - 14, middle, 16, theme.text, { align: 'right', weight: 'label' });
  return height;
}

/** All that lies over the scene, and beside it. */
export function drawOver(r: Renderer, s: Shown, layout: Layout, eye: Eye, names: readonly string[]) {
  if (s.arrow && !s.spin) drawArrow(r, eye, s.arrow, s.time);
  const { panel } = layout;
  const height = s.clock ? drawClock(r, layout, s.clock) + 6 : 0;
  const under = layout.clock ? 0 : height;
  if (s.told) drawTold(r, { ...layout, panel: { ...panel, y: panel.y + under, height: panel.height - under } }, s.told, names);
  if (layout.net) {
    r.rect(layout.net.x - 6, layout.net.y - 4, layout.net.width + 12, layout.net.height + 8, ground(r.theme), { radius: 14 });
    drawNet(r, layout.net, s, true);
  }
  for (const { id, label, look, box } of s.buttons) {
    const isTurn = id.startsWith('turn:');
    const size = (layout.wide ? Math.min(26, box.height * 0.32) : 15) * (isTurn ? 1.15 : 1);
    r.text(label, box.x + box.width / 2, drawButton(r, box, look, s.pressed === id, s.focus === id, isTurn ? 12 : 16), layout.wide ? fitting(r, label, size, box.width - 14, 'label') : size, inkOf(r.theme, look), { weight: 'label' });
  }
}

/** The whole game without a scene. */
export function drawFlat(r: Renderer, s: Shown, layout: Layout, eye: Eye, names: readonly string[]) {
  r.clear();
  drawNet(r, layout.cube, s);
  drawOver(r, s, layout, eye, names);
}
