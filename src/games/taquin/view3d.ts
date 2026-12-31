// 3D renderer for Taquin. Bakes the fixed tray and each tile's clipped face art into still models to stay well under the draw call budget.
import type { Color } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { DAY, EVENING } from '../../gl3d/moods';
import type { StageCamera } from '../../gl3d/stage';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { ensureMesh, tileArt } from './art';
import { TILE_H, TRAY_PAD } from './layout';
import type { PicId } from './rules';
import { BRASS, tilePos, type ViewState } from './view';

const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const TABLE_DAY = hex(0x8a5837), TABLE_DARK = hex(0x3a2418);
const RAIL_DAY = hex(0x633b22), RAIL_DARK = hex(0x4a2c1a);
const WELL_DAY = hex(0x361f12), WELL_DARK = hex(0x1f120b);
const WOOD_TILE_DAY = hex(0xe6c897), WOOD_TILE_DARK = hex(0x523624);
const LOOK_DAY: SceneLook = { mood: DAY, whole: true, background: hex(0xcfc4b4), ambient: 0.52, stage: { min: [-4.2, -0.4, -4.2], max: [4.2, 1.2, 4.2] } };
const LOOK_DARK: SceneLook = { mood: EVENING, whole: true, background: hex(0x2b1c17), ambient: 0.4, stage: { min: [-4.2, -0.4, -4.2], max: [4.2, 1.2, 4.2] } };
const TILE_W = 0.92;
const TILE_NAMES = Array.from({ length: 25 }, (_, i) => `tile-${i}`);
const pt: [number, number] = [0, 0];
let shadowTick = 0;

/** Pre-warms 3D meshes for the active picture and board size outside the frame loop. */
export function warmMeshes(pic: PicId, n: number): void {
  const art = tileArt(pic, n);
  for (let v = 1; v < n * n; v++) for (const sh of art[v]) if (!sh.rect) ensureMesh(sh, TILE_W);
}

export function createDraw3d() {
  const day = { ...LOOK_DAY, shadows: 0 }, night = { ...LOOK_DARK, shadows: 0 };
  const cast: number[] = [];
  return (r3: Renderer3D, camera: StageCamera, s: ViewState) => {
    const art = tileArt(s.pic, s.n), anim = r3.reducedMotion ? null : s.anim;
    if (s.mode === 'image') {
      // Compare the actual positions, including intermediate frames of a slide.
      let moved = false;
      for (let i = 0; i < s.board.length; i++) {
        const v = s.board[i];
        if (!v || !art[v].length) continue;
        tilePos(i, s.n, v, anim, pt);
        const x = pt[0] + 0.5 - s.n / 2, z = pt[1] + 0.5 - s.n / 2;
        if (cast[2 * v] === x && cast[2 * v + 1] === z) continue;
        cast[2 * v] = x;
        cast[2 * v + 1] = z;
        moved = true;
      }
      if (moved) day.shadows = night.shadows = ++shadowTick;
    }
    draw3d(r3, camera, s, r3.theme.dark ? night : day, art, anim);
  };
}

// Draw calls per frame (1 view, upright & wide): tray (1) + tile bodies (1) + shadows (1) + faces (n²-1 in image mode) => nombres: 3, 3x3: 11, 4x4: 18, 5x5: 27.
function draw3d(r3: Renderer3D, camera: StageCamera, s: ViewState, look: SceneLook, art: ReturnType<typeof tileArt>, p: ViewState['anim']): void {
  const dark = r3.theme.dark, n = s.n, half = n / 2 + TRAY_PAD, span = half * 2, rail = TRAY_PAD;
  r3.begin(camera, look);

  // Bake the fixed table, well and four rails into one still model (1 draw call, cached shadows).
  r3.still('tray', bake, (sc) => {
    sc.material('wood', 1);
    sc.box(0, -0.14, 0, 22, 0.2, 22, dark ? TABLE_DARK : TABLE_DAY, 0);
    sc.material('varnish', 2);
    sc.glow(0);
    sc.box(0, -0.02, 0, span, 0.08, span, dark ? WELL_DARK : WELL_DAY, 0.03);
    sc.box(0, 0.1, -half + rail / 2, span, 0.24, rail, dark ? RAIL_DARK : RAIL_DAY, 0.03);
    sc.box(0, 0.1, half - rail / 2, span, 0.24, rail, dark ? RAIL_DARK : RAIL_DAY, 0.03);
    sc.box(-half + rail / 2, 0.1, 0, rail, 0.24, span - 2 * rail, dark ? RAIL_DARK : RAIL_DAY, 0.03);
    sc.box(half - rail / 2, 0.1, 0, rail, 0.24, span - 2 * rail, dark ? RAIL_DARK : RAIL_DAY, 0.03);
  }, `${n}:${dark ? 1 : 0}`);

  const tileCol = dark ? WOOD_TILE_DARK : WOOD_TILE_DAY;

  // All tile bodies in one roundedBox batch.
  r3.material('varnish', 2);
  r3.glow(0);
  for (let i = 0; i < s.board.length; i++) {
    const v = s.board[i];
    if (!v || s.hintTile === i) continue;
    tilePos(i, n, v, p, pt);
    r3.box(pt[0] + 0.5 - n / 2, TILE_H / 2, pt[1] + 0.5 - n / 2, TILE_W, TILE_H, TILE_W, tileCol, 0.03);
  }
  if (s.hintTile >= 0 && s.board[s.hintTile]) {
    tilePos(s.hintTile, n, s.board[s.hintTile], p, pt);
    r3.glow(0.35);
    r3.box(pt[0] + 0.5 - n / 2, TILE_H / 2, pt[1] + 0.5 - n / 2, TILE_W, TILE_H, TILE_W, BRASS, 0.03);
    r3.glow(0);
  }

  // Soft contact shadows under all moving tiles in one shadow batch.
  for (let i = 0; i < s.board.length; i++) {
    const v = s.board[i];
    if (!v) continue;
    tilePos(i, n, v, p, pt);
    r3.shadow(pt[0] + 0.5 - n / 2, 0.022, pt[1] + 0.5 - n / 2, TILE_W + 0.06, TILE_W + 0.06);
  }
  if (s.mode !== 'image') return;

  // Bake each tile's clipped face art (rects and polygons) into one still model per tile.
  const faceKey = `${s.pic}:${n}`;
  for (let i = 0; i < s.board.length; i++) {
    const v = s.board[i];
    if (!v) continue;
    const shapes = art[v];
    if (!shapes.length) continue;
    tilePos(i, n, v, p, pt);
    r3.push();
    r3.translate(pt[0] + 0.5 - n / 2, 0, pt[1] + 0.5 - n / 2);
    r3.still(TILE_NAMES[v], bake, (sc) => {
      sc.material('matte');
      for (let k = 0; k < shapes.length; k++) {
        const sh = shapes[k];
        const ly = TILE_H + 0.002 + k * 0.0018;
        if (sh.rect) {
          const [rx, ry, rw, rh] = sh.rect;
          sc.box((rx + rw / 2 - 0.5) * TILE_W, ly, (ry + rh / 2 - 0.5) * TILE_W, rw * TILE_W, 0.004, rh * TILE_W, sh.color, 0);
        } else {
          sc.push();
          sc.translate(0, ly, 0);
          sc.rotateX(-Math.PI / 2);
          sc.mesh(ensureMesh(sh, TILE_W), 0, 0, 0, sh.color);
          sc.pop();
        }
      }
    }, faceKey);
    r3.pop();
  }
}
