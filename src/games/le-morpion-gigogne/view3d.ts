/** 3D carved slate board with brass grid lines, raised active frames, and large tokens over won grids. */
import { drawSlab } from '../../boards/view3d';
import { columnX, rowZ } from '../../gl3d/board/board';
import type { Renderer3D } from '../../gl3d/types';
import { SIZE } from './rules';
import { ACTIVE_FRAME, BRASS, DARK, GROOVE, LIGHT, SLATE, boardState } from './view';

function drawCross3d(r3: Renderer3D, len: number, thick: number, height: number): void {
  for (const angle of [Math.PI / 4, -Math.PI / 4]) {
    r3.push();
    r3.rotateY(angle);
    r3.box(0, height / 2, 0, len, height, thick, DARK, 0.018);
    r3.pop();
  }
}

function drawRing3d(r3: Renderer3D, radius: number, height: number): void {
  r3.cylinder(0, height * 0.45, 0, radius, height * 0.9, DARK);
  r3.cylinder(0, height * 0.52, 0, radius * 0.86, height, LIGHT);
  r3.cylinder(0, height * 0.56, 0, radius * 0.42, height * 1.05, DARK);
}

export function drawSolidPiece(r3: Renderer3D, piece: number): void {
  r3.push();
  r3.material(piece === 1 ? 'stone' : 'turned', piece);
  if (piece === 1) drawCross3d(r3, 0.72, 0.17, 0.18);
  else drawRing3d(r3, 0.39, 0.18);
  r3.pop();
}

export function drawSolid(r3: Renderer3D, rim: number): void {
  drawSlab(r3, SIZE, rim, SLATE, 'stone');
  r3.push();
  r3.material('matte');
  for (let i = 1; i < 9; i++) {
    const major = i % 3 === 0;
    const pos = i - 4.5;
    const wide = major ? 0.09 : 0.035;
    const h = major ? 0.024 : 0.01;
    const color = major ? BRASS : GROOVE;
    r3.box(pos, h / 2, 0, wide, h, 9, color);
    r3.box(0, h / 2, pos, 9, h, wide, color);
  }
  for (let s = 0; s < 9; s++) {
    const cx = columnX(SIZE, (s % 3) * 3 + 1);
    const cz = rowZ(SIZE, Math.floor(s / 3) * 3 + 1);
    const owner = boardState.subs[s];
    if (owner === 1 || owner === 2) {
      // Positioned above the small pieces' height (0.18) so depth testing renders the large token over them.
      r3.push();
      r3.translate(cx, 0.24, cz);
      r3.material(owner === 1 ? 'stone' : 'turned', s + 2);
      if (owner === 1) drawCross3d(r3, 2.35, 0.44, 0.12);
      else drawRing3d(r3, 1.15, 0.12);
      r3.pop();
    } else if (!boardState.ended && owner === 0 && (boardState.forced === s || boardState.forced === -1)) {
      const thick = boardState.forced === s ? 0.11 : 0.075;
      r3.push();
      r3.glow(0.45);
      for (const side of [-1.46, 1.46]) {
        r3.box(cx, 0.036, cz + side, 2.98, 0.055, thick, ACTIVE_FRAME);
        r3.box(cx + side, 0.036, cz, thick, 0.055, 2.98, ACTIVE_FRAME);
      }
      r3.pop();
    }
  }
  r3.pop();
}
