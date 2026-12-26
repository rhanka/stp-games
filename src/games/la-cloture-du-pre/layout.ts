import type { GameShape, Rect } from '../../core/contract';
import { gridTopo } from './rules';

export const VIEW = { width: 360, height: 556 };
export const WIDE = { height: 360 };
export const BUTTON_IDS = ['undo', 'hint', 'reset'] as const;
export type ButtonId = (typeof BUTTON_IDS)[number];

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly wide: boolean;
  readonly board: Rect;
  readonly tray: Rect;
  readonly buttons: Readonly<Record<ButtonId, Rect>>;
}

export const inside = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;

export function layoutOf(shape: Pick<GameShape, 'width' | 'height' | 'wide' | 'over'>): Layout {
  if (!shape.wide) {
    // 312 / 5 = 62.4 px, 312 / 6 = 52 px, 312 / 7 = 44.57 px; clear below the page status band.
    const side = 312;
    const bx = 24;
    const by = 128;
    const buttons: Record<ButtonId, Rect> = {
      undo: { x: 14, y: 498, width: 100, height: 48 },
      hint: { x: 122, y: 498, width: 100, height: 48 },
      reset: { x: 230, y: 498, width: 116, height: 48 },
    };
    return {
      width: shape.width,
      height: shape.height,
      wide: false,
      board: { x: bx, y: by, width: side, height: side },
      tray: { x: 16, y: 450, width: 328, height: 38 },
      buttons,
    };
  }
  const { width: W, height: H } = shape;
  if (W >= 680) {
    const side = 320;
    // Clear the page message band: 296 CSS px from 1024 px on, 240 at 740.
    const bx = W >= 1024 ? 304 : 248;
    const by = (H - side) / 2;
    const lx = 12;
    const lw = 224;
    const bh = 50;
    const gap = 6;
    const by0 = H - 8 - (3 * bh + 2 * gap);
    const rx = bx + side + 12;
    const rw = Math.max(88, W - rx - 12);
    const trayH = 96;
    const trayY = Math.min(H - 12 - trayH, Math.max(76, shape.over.right + 10));
    const buttons: Record<ButtonId, Rect> = {
      undo: { x: lx, y: by0, width: lw, height: bh },
      hint: { x: lx, y: by0 + bh + gap, width: lw, height: bh },
      reset: { x: lx, y: by0 + 2 * (bh + gap), width: lw, height: bh },
    };
    return {
      width: W,
      height: H,
      wide: true,
      board: { x: bx, y: by, width: side, height: side },
      tray: { x: rx, y: trayY, width: rw, height: trayH },
      buttons,
    };
  }
  if (W >= 620) {
    // 568x320 (W=639, px=0.889) and 1280x720 (W=649.7, px=1.933): keep 44 CSS px buttons below status.
    const side = 336;
    const bx = W - side - 12;
    const by = (H - side) / 2;
    const bh = 49.5;
    const gap = 2;
    const by0 = H - 4 - (3 * bh + 2 * gap);
    const bw = 148;
    const tx = 12 + bw + 8;
    const tw = Math.max(92, bx - tx - 12);
    const buttons: Record<ButtonId, Rect> = {
      undo: { x: 12, y: by0, width: bw, height: bh },
      hint: { x: 12, y: by0 + bh + gap, width: bw, height: bh },
      reset: { x: 12, y: by0 + 2 * (bh + gap), width: bw, height: bh },
    };
    return {
      width: W,
      height: H,
      wide: true,
      board: { x: bx, y: by, width: side, height: side },
      tray: { x: tx, y: by0, width: tw, height: H - 4 - by0 },
      buttons,
    };
  }
  // 1280x800 (W=582.7), 1024x768 (W=483.9), 480x360, 432x360.
  const margin = W >= 540 ? 12 : 10;
  const side = W >= 540 ? 320 : W >= 472 ? 296 : 264;
  const bx = W - side - margin;
  const by = (H - side) / 2;
  const lx = margin;
  const lw = Math.max(128, bx - margin * 2);
  const bh = 48;
  const gap = 4;
  const by0 = H - 6 - (3 * bh + 2 * gap);
  const trayH = 46;
  const trayY = by0 - 8 - trayH;
  const buttons: Record<ButtonId, Rect> = {
    undo: { x: lx, y: by0, width: lw, height: bh },
    hint: { x: lx, y: by0 + bh + gap, width: lw, height: bh },
    reset: { x: lx, y: by0 + 2 * (bh + gap), width: lw, height: bh },
  };
  return {
    width: W,
    height: H,
    wide: true,
    board: { x: bx, y: by, width: side, height: side },
    tray: { x: lx, y: trayY, width: lw, height: trayH },
    buttons,
  };
}

export const upright = layoutOf({ width: VIEW.width, height: VIEW.height, wide: false, over: { left: 0, right: 0 } });

export function cellRect(board: Rect, size: number, cell: number): Rect {
  const u = board.width / size;
  return {
    x: board.x + (cell % size) * u,
    y: board.y + ((cell / size) | 0) * u,
    width: u,
    height: u,
  };
}

export function edgeMidpoint(board: Rect, size: number, edge: number): { x: number; y: number } {
  const info = gridTopo(size).edgeInfo[edge];
  const u = board.width / size;
  return info.horiz
    ? { x: board.x + (info.c + 0.5) * u, y: board.y + info.r * u }
    : { x: board.x + info.c * u, y: board.y + (info.r + 0.5) * u };
}

export function edgeRect(board: Rect, size: number, edge: number): Rect {
  const info = gridTopo(size).edgeInfo[edge];
  const u = board.width / size;
  const thick = Math.max(24, u * 0.48);
  return info.horiz
    ? { x: board.x + info.c * u, y: board.y + info.r * u - thick / 2, width: u, height: thick }
    : { x: board.x + info.c * u - thick / 2, y: board.y + info.r * u, width: thick, height: u };
}

/** Nearest edge within 0.45 of a square, with exact Voronoi boundaries and no gaps between neighbours. */
export function edgeAt(board: Rect, size: number, x: number, y: number): number {
  const u = board.width / size;
  const gx = (x - board.x) / u;
  const gy = (y - board.y) / u;
  const maxDist = 0.45;
  if (gx < -maxDist || gx > size + maxDist || gy < -maxDist || gy > size + maxDist) return -1;
  const topo = gridTopo(size);
  let best = -1;
  let bestDist = maxDist + 1e-9;
  let bestMid = Infinity;
  for (let e = 0; e < topo.numEdges; e++) {
    const info = topo.edgeInfo[e];
    let dist: number;
    let mid: number;
    if (info.horiz) {
      const cx = gx < info.c ? info.c : gx > info.c + 1 ? info.c + 1 : gx;
      const dx = gx - cx;
      const dy = gy - info.r;
      dist = Math.hypot(dx, dy);
      mid = Math.hypot(gx - (info.c + 0.5), dy);
    } else {
      const cy = gy < info.r ? info.r : gy > info.r + 1 ? info.r + 1 : gy;
      const dx = gx - info.c;
      const dy = gy - cy;
      dist = Math.hypot(dx, dy);
      mid = Math.hypot(dx, gy - (info.r + 0.5));
    }
    if (dist < bestDist - 1e-9 || (Math.abs(dist - bestDist) <= 1e-9 && mid < bestMid)) {
      bestDist = dist;
      bestMid = mid;
      best = e;
    }
  }
  return best;
}

export function postAt(board: Rect, size: number, x: number, y: number, radius = 0.36): number {
  const u = board.width / size;
  const gx = (x - board.x) / u;
  const gy = (y - board.y) / u;
  const pr = Math.round(gy);
  const pc = Math.round(gx);
  if (pr < 0 || pr > size || pc < 0 || pc > size) return -1;
  return Math.hypot(gx - pc, gy - pr) <= radius ? pr * (size + 1) + pc : -1;
}

export function nextEdgeCursor(size: number, cur: number, dx: number, dy: number): number {
  const topo = gridTopo(size);
  const ci = topo.edgeInfo[cur];
  const mx0 = ci.horiz ? ci.c + 0.5 : ci.c;
  const my0 = ci.horiz ? ci.r : ci.r + 0.5;
  let best = -1;
  let bestCost = Infinity;
  for (let e = 0; e < topo.numEdges; e++) {
    if (e === cur) continue;
    const ei = topo.edgeInfo[e];
    const vx = (ei.horiz ? ei.c + 0.5 : ei.c) - mx0;
    const vy = (ei.horiz ? ei.r : ei.r + 0.5) - my0;
    const dot = vx * dx + vy * dy;
    if (dot <= 0.05) continue;
    const perp = Math.abs(vx * dy - vy * dx);
    const cost = dot + 1.5 * perp;
    if (cost < bestCost) {
      bestCost = cost;
      best = e;
    }
  }
  return best;
}
