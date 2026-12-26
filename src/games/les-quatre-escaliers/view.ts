/** Coastal stone terrace: slate-teal tiles, deep slate cloth, four limestone stair plinths, wanted-rank badges and stock preview. */
import { hex, withAlpha } from '../../gl/color';
import { readable } from '../../gl/readable';
import type { Renderer } from '../../gl/types';
import { rankOf, suitOf } from '../../patience/cards';
import { drawSuit } from '../../patience/figures';
import { rankLabel } from '../../patience/names';
import { BOTTOM, CARD, LEFT, PITCH, type Place, type Plan, TOP } from '../../patience/table';
import type { Look, Scene } from '../../patience/view';
import { FIRST_STAIR, STAIRS, STOCK, WAITS, wantedRank, WASTE } from './rules';

export const C = {
  tile: [hex(0x2c5866), hex(0x264d59)], tileDark: [hex(0x18343e), hex(0x132a33)],
  grout: hex(0x10222a), cloth: hex(0x1e3d4c), border: hex(0x122630),
  stone: hex(0xd9ccb2), stoneShade: hex(0xa8997c), terra: hex(0xa84a2d),
  gold: hex(0xe6bc6a), paper: hex(0xfbf3e0), ink: hex(0x1f1916), red: hex(0x9e1b14),
} as const;

export const WAIT_Y = 106;
export const PLACES: Place[] = [
  ...Array.from({ length: STAIRS }, (_, i): Place => ({
    name: 'stair', x: LEFT + i * PITCH, y: TOP, home: true, rise: 0.05 + i * 0.025,
    mark: (pen, cx, cy, color) => {
      for (let k = 0; k <= i; k++) pen.poly([cx - 10 + k * 5, cy + 8, cx - 5 + k * 5, cy + 8, cx - 5 + k * 5, cy + 4 - k * 4, cx - 10 + k * 5, cy + 4 - k * 4], color);
    },
  })),
  ...Array.from({ length: WAITS }, (_, i): Place => ({
    name: 'wait', x: LEFT + i * (2 * PITCH), y: WAIT_Y, column: true,
    mark: (pen, cx, cy, color) => {
      pen.line(cx - 10, cy + 7, cx + 10, cy + 7, 2.5, color);
      pen.line(cx - 6, cy - 6, cx + 6, cy - 6, 2.5, color);
      pen.line(cx, cy - 6, cx, cy + 7, 2, color);
    },
  })),
  // In the second row, between two waiting piles: at the deal a tap there answers, on a phone in 2D.
  { name: 'stock', x: LEFT + 5 * PITCH, y: WAIT_Y },
  { name: 'waste', x: LEFT + 6 * PITCH, y: TOP },
];

export function drawBadges(r: Renderer, at: (x: number, y: number) => { x: number; y: number }, places: readonly Place[], scene: Scene): void {
  const rankSize = Math.max(readable(r, 12), 16);
  const badgeY = places[FIRST_STAIR].y + CARD.height + 16;
  for (let s = 0; s < STAIRS; s++) {
    const place = places[FIRST_STAIR + s];
    const p = at(place.x + CARD.width / 2, badgeY);
    const next = wantedRank(s, scene.state.piles[FIRST_STAIR + s].length);
    r.rect(p.x - 23, p.y - 12, 46, 24, C.stoneShade, { radius: 5 });
    r.rect(p.x - 21, p.y - 10, 42, 20, next > 0 ? C.paper : C.gold, { radius: 4 });
    for (let k = 0; k <= s; k++) r.rect(p.x - 18 + k * 7, p.y + 7.5, 5, 2.5, C.terra);
    if (next > 0) r.text(rankLabel(next), p.x, p.y - 1, rankSize, C.ink, { weight: 'bold' });
    else {
      r.line(p.x - 7, p.y - 1, p.x - 2, p.y + 4, 2.6, C.cloth);
      r.line(p.x - 2, p.y + 4, p.x + 8, p.y - 6, 2.6, C.cloth);
    }
  }
  const show = scene.level === 0 ? 3 : scene.level === 1 ? 1 : 0;
  if (show === 0) return;
  const stock = scene.state.piles[STOCK];
  const right = places[WASTE].x + CARD.width;
  const previewSize = readable(r, 12);
  for (let k = 0; k < show; k++) {
    const cx = show === 1 ? places[STOCK].x + CARD.width / 2 : right - 22 - (show - 1 - k) * 47;
    const p = at(cx, badgeY);
    const card = stock.at(-1 - k);
    r.rect(p.x - 22, p.y - 12, 44, 24, C.border, { radius: 4 });
    r.rect(p.x - 20, p.y - 10, 40, 20, card === undefined ? C.cloth : C.paper, { radius: 3 });
    if (card === undefined) continue;
    const suit = suitOf(card);
    const ink = suit % 2 === 1 ? C.red : C.ink;
    r.text(rankLabel(rankOf(card)), p.x - 18, p.y, previewSize, ink, { align: 'left', weight: 'bold' });
    drawSuit(r, suit, p.x + 11.5, p.y, 12, ink);
  }
}

const GROUT = withAlpha(C.grout, 0.35);
const point = { x: 0, y: 0 };
const identity = (x: number, y: number) => {
  point.x = x;
  point.y = y;
  return point;
};

function ground2d(r: Renderer, { width, middle, stretch, places }: Plan, _won: number | null, _time: number, scene: Scene): void {
  const { height, theme } = r;
  const tiles = theme.dark ? C.tileDark : C.tile;
  r.clear(tiles[0]);
  for (let y = -160; y < height + 160; y += 34) {
    for (let x = -34; x < width + 34; x += 34) {
      r.rect(x, y, 33, 33, tiles[Math.abs(Math.floor(x / 34) + Math.floor(y / 34)) % 2]);
      r.line(x, y + 33, x + 34, y + 33, 1, GROUT);
    }
  }
  const half = 3.5 * PITCH * stretch + 4;
  r.rect(middle - half + 4, 4, 2 * half, BOTTOM + 1, withAlpha(C.grout, 0.38), { radius: 6 });
  r.rect(middle - half, -2, 2 * half, BOTTOM + 2, C.border, { radius: 5 });
  r.rect(middle - half + 3, 1, 2 * half - 6, BOTTOM - 4, C.cloth, { radius: 4 });
  for (let i = 0; i < 24; i++) {
    const x = middle - half + 10 + (i * (2 * half - 28)) / 23;
    r.line(x, BOTTOM - 9, x + 7, BOTTOM - 9, 1.5, C.gold);
  }
  for (let s = 0; s < STAIRS; s++) {
    const { x, y } = places[FIRST_STAIR + s];
    r.rect(x - 1.5, y - 1.5, CARD.width + 3, CARD.height + 3, C.stoneShade, { radius: 7 });
    r.rect(x + 0.5, y + 0.5, CARD.width - 1, CARD.height - 1, C.stone, { radius: 6 });
  }
  drawBadges(r, identity, places, scene);
}

export const look: Look = {
  cloth: C.cloth,
  line: C.gold,
  back: { ground: C.terra, line: C.gold },
  ground2d,
  stock: STOCK,
};
