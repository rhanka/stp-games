import { withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { DAY, EVENING } from '../../gl3d/moods';
import { createStageCamera, fitPose } from '../../gl3d/stage';
import type { Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import type { Layout } from './layout';
import type { RoundState, TileAnim } from './rules';
import { PLINTH_SIZE, STONES, stoneMesh } from './stones';

const hex = (value: number): Color => [(value >> 16) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255, 1];
const WOOD = hex(0x6b4226);
const TABLE_DAY = hex(0x8a5b38);
const TABLE_NIGHT = hex(0x472d1f);
const FELT_DAY = hex(0x285648);
const FELT_NIGHT = hex(0x18302c);
const WELL_DAY = hex(0x1c3d33);
const WELL_NIGHT = hex(0x10221e);
export const PLINTH_DAY = hex(0xf6ecd8);
export const PLINTH_NIGHT = hex(0xdfd0b2);
const BRASS = hex(0xd9a84c);
const BOLD = { weight: 'bold' } as const;

const PITCH = 1.08;
const COS_P = Math.cos(PITCH);
const SIN_P = Math.sin(PITCH);
const STRIDE = 1.08;
const STONE_TOP = 0.31;
const DAY_LOOK: SceneLook = { mood: DAY, whole: true, stage: { min: [-4.5, -1, -4.5], max: [4.5, 1.5, 4.5] } };
const NIGHT_LOOK: SceneLook = { mood: EVENING, whole: true, stage: { min: [-4.5, -1, -4.5], max: [4.5, 1.5, 4.5] } };
const haloColors: Color[] = STONES.map((s) => withAlpha(s.crown, 0.35));
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

export function createTray3d(layout: Layout, size: number) {
  const half = (size * STRIDE - 0.08) / 2;
  const edge = half + 0.34;
  const corners: Vec3[] = [
    [-edge, 0, -edge], [edge, 0, -edge], [-edge, 0, edge], [edge, 0, edge],
    [-edge, 0.36, -edge], [edge, 0.36, -edge], [-edge, 0.36, edge], [edge, 0.36, edge],
  ];
  const camera = createStageCamera({ width: layout.width, height: layout.height }, { yaw: 0, pitch: PITCH, lens: 0, scale: 50, x: layout.width / 2, y: layout.height / 2 });
  const pose = { yaw: 0, pitch: PITCH, lens: 0, scale: 50, x: 0, y: 0 };
  fitPose(pose, corners, layout.board, 0.5);
  camera.set(pose);

  const offset = (size - 1) / 2;
  const worldX = (col: number) => (col - offset) * STRIDE;
  const worldZ = (row: number) => (row - offset) * STRIDE;
  const screenX = (col: number) => pose.x + pose.scale * worldX(col);
  const screenY = (row: number, wy = STONE_TOP) => pose.y - pose.scale * (wy * COS_P - worldZ(row) * SIN_P);

  function drawGem(r: Renderer3D, rank: number, wx: number, wz: number, scale: number, mergeGlow: boolean): void {
    const stone = STONES[rank - 1];
    r.shadow(wx, 0.015, wz, 0.94 * scale, 0.94 * scale);
    r.material('enamel');
    r.box(wx, 0.045, wz, PLINTH_SIZE * scale, 0.09, PLINTH_SIZE * scale, r.theme.dark ? PLINTH_NIGHT : PLINTH_DAY, 0.04);
    r.push();
    r.translate(wx, 0.09 + 0.11 * scale, wz);
    r.scale(scale);
    r.rotateX(-Math.PI / 2);
    r.material(rank >= 9 ? 'glass' : 'ceramic');
    r.glow(rank >= 6 ? 0.06 + (rank - 6) * 0.025 : 0);
    r.mesh(stoneMesh(rank), 0, 0, 0, stone.fill);
    r.pop();
    if (mergeGlow && !r.reducedMotion) r.halo(wx, 0.25, wz, 1.35, haloColors[rank - 1]);
  }

  return {
    draw(r: Renderer3D, state: RoundState, anims: readonly TileAnim[] | null, progress: number) {
      const dark = r.theme.dark;
      r.begin(camera, dark ? NIGHT_LOOK : DAY_LOOK);
      r.material('wood');
      r.box(0, -0.35, 0, 40, 0.3, 40, dark ? TABLE_NIGHT : TABLE_DAY, 0);
      r.material('felt');
      r.box(0, -0.1, 0, edge * 2 - 0.1, 0.2, edge * 2 - 0.1, dark ? FELT_NIGHT : FELT_DAY, 0.02);
      r.material('matte');
      const well = dark ? WELL_NIGHT : WELL_DAY;
      for (let row = 0; row < size; row++) {
        const wz = worldZ(row);
        for (let col = 0; col < size; col++) {
          r.box(worldX(col), 0.005, wz, 1, 0.01, 1, well, 0.02);
        }
      }
      r.material('wood');
      const rail = edge - 0.12;
      r.box(0, 0.08, -rail, edge * 2, 0.34, 0.24, WOOD, 0.04);
      r.box(0, 0.08, rail, edge * 2, 0.34, 0.24, WOOD, 0.04);
      r.box(-rail, 0.08, 0, 0.24, 0.34, edge * 2 - 0.24, WOOD, 0.04);
      r.box(rail, 0.08, 0, 0.24, 0.34, edge * 2 - 0.24, WOOD, 0.04);
      r.material('brass');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) r.cylinder(sx * rail, 0.26, sz * rail, 0.06, 0.03, BRASS);

      const t = r.reducedMotion || !anims ? 1 : progress;
      if (!anims || t >= 1) {
        for (let i = 0; i < state.cells.length; i++) {
          const rank = state.cells[i];
          if (!rank) continue;
          drawGem(r, rank, worldX(i % size), worldZ(Math.floor(i / size)), 1, false);
        }
        return;
      }
      const moveE = easeOut(Math.min(1, t / 0.65));
      const pop = t < 0.65 ? 1 : 1 + 0.14 * Math.sin(((t - 0.65) / 0.35) * Math.PI);
      for (const a of anims) {
        if (a.kind === 'spawn' || ((a.kind === 'merge' || a.kind === 'absorbed') && t >= 0.65)) continue;
        const fx = worldX(a.fromCol);
        const fz = worldZ(a.fromRow);
        const tx = worldX(a.toCol);
        const tz = worldZ(a.toRow);
        drawGem(r, a.rank, fx + (tx - fx) * moveE, fz + (tz - fz) * moveE, 1, false);
      }
      for (const a of anims) {
        if (a.kind === 'merge' && t >= 0.65) drawGem(r, a.rank + 1, worldX(a.toCol), worldZ(a.toRow), pop, true);
        if (a.kind === 'spawn' && t >= 0.4) drawGem(r, a.rank, worldX(a.toCol), worldZ(a.toRow), 0.25 + 0.75 * easeOut((t - 0.4) / 0.6), false);
      }
    },
    /** Draws the rank digits straight over each 3D gem with exact alignment. */
    drawLabels(r: Renderer, state: RoundState, anims: readonly TileAnim[] | null, progress: number) {
      const font = Math.max(12, pose.scale * 0.42);
      const t = r.reducedMotion || !anims ? 1 : progress;
      const put = (rank: number, row: number, col: number, scale = 1) => {
        r.text(String(rank), screenX(col), screenY(row), font * (rank >= 10 ? 0.85 : 1) * scale, STONES[rank - 1].ink, BOLD);
      };
      if (!anims || t >= 1) {
        for (let i = 0; i < state.cells.length; i++) if (state.cells[i]) put(state.cells[i], Math.floor(i / size), i % size);
        return;
      }
      const moveE = easeOut(Math.min(1, t / 0.65));
      for (const a of anims) {
        if (a.kind === 'spawn' || ((a.kind === 'merge' || a.kind === 'absorbed') && t >= 0.65)) continue;
        put(a.rank, a.fromRow + (a.toRow - a.fromRow) * moveE, a.fromCol + (a.toCol - a.fromCol) * moveE);
      }
      for (const a of anims) {
        if (a.kind === 'merge' && t >= 0.65) put(a.rank + 1, a.toRow, a.toCol, 1 + 0.14 * Math.sin(((t - 0.65) / 0.35) * Math.PI));
        if (a.kind === 'spawn' && t >= 0.4) put(a.rank, a.toRow, a.toCol, 0.25 + 0.75 * easeOut((t - 0.4) / 0.6));
      }
    },
  };
}
