import { hex, withAlpha } from '../../gl/color';
import { drawButton, drawUndo, inkOf, type ButtonLook } from '../../gl/ivory';
import { roundOf } from '../../gl/options';
import { readable } from '../../gl/readable';
import type { Color, RectOptions, Renderer, TextOptions } from '../../gl/types';
import { type ControlId, type Layout, worldToScreenX, worldToScreenY } from './layout';
import {
  type CarState,
  LEVEL_GUIDE_LENGTH,
  nearestObstacleDistance,
  type Obstacle,
  QUAY_HALF_D,
  QUAY_HALF_W,
  type StageDef,
  VEHICLES,
} from './rules';
import { texts } from './texts';

export const PALETTE = {
  waterDay: hex(0x1f4f6b),
  waterNight: hex(0x0f2436),
  quayDay: hex(0x525d68),
  quayAltDay: hex(0x49535e),
  quayNight: hex(0x2f3944),
  quayAltNight: hex(0x27303a),
  copingDay: hex(0x7e858c),
  copingNight: hex(0x4d5661),
  kerbDay: hex(0x6c737a),
  kerbNight: hex(0x434b54),
  iron: hex(0x222932),
  brass: hex(0xd4a64a),
  brassSoft: withAlpha(hex(0xe8be62), 0.72),
  chalk: hex(0xefeae0),
  chalkSoft: withAlpha(hex(0xefeae0), 0.5),
  vermilion: hex(0xd63626),
  vermilionDeep: hex(0x8e1e15),
  glass: hex(0x1a2836),
  tire: hex(0x1a1e24),
  parked: [hex(0x2f6573), hex(0xa97d3b), hex(0x5c3c57)] as readonly Color[],
  parkedRoof: [hex(0x417c8a), hex(0xc29650), hex(0x75516f)] as readonly Color[],
  emerald: hex(0x4cb071),
  emeraldSoft: withAlpha(hex(0x4cb071), 0.25),
  amber: hex(0xffab24),
  brake: hex(0xff2c22),
  reverseLight: hex(0xf6faff),
  headLight: hex(0xfff4d0),
  panelDay: withAlpha(hex(0x162433), 0.92),
  panelNight: withAlpha(hex(0x0e1824), 0.92),
  inkLight: hex(0xf4f0e8),
  shadow: withAlpha(hex(0x0b1218), 0.36),
  ghost: withAlpha(hex(0xe8be62), 0.42),
};

const TXT_CENTER: TextOptions = { align: 'center', baseline: 'middle', weight: 'bold' };
const TXT_LABEL: TextOptions = { align: 'center', baseline: 'middle', weight: 'label' };
const TXT_LEFT: TextOptions = { align: 'left', baseline: 'middle', weight: 'label' };
const TXT_RIGHT: TextOptions = { align: 'right', baseline: 'middle', weight: 'label' };
const PANEL_OPT: RectOptions = { radius: 8 };
const BORDER_OPT: RectOptions = { radius: 8, stroke: 2 };
interface MutRectOpt {
  radius: number;
  rotation: number;
  stroke?: number;
}

const CAR_OPT_BODY: RectOptions = { radius: 4 };
const STROKE_BERTH: RectOptions = { radius: 4, stroke: 2.5 };
const GLINT_DAY = withAlpha(PALETTE.chalk, 0.14);
const GLINT_DARK = withAlpha(PALETTE.chalk, 0.08);
const SLAB_DAY = withAlpha(PALETTE.iron, 0.2);
const SLAB_DARK = withAlpha(PALETTE.iron, 0.35);
const CIRCLE_STROKE_2: NonNullable<Parameters<Renderer['circle']>[4]> = { stroke: 2 };
const CIRCLE_STROKE_3: NonNullable<Parameters<Renderer['circle']>[4]> = { stroke: 3 };
const KERB_SHADOW_OPT = roundOf(3);
const GUIDE_COLORS: readonly Color[] = Array.from({ length: 8 }, (_, i) => withAlpha(PALETTE.brass, 0.72 * (1 - i / 10)));
const bumpColor: [number, number, number, number] = [PALETTE.amber[0], PALETTE.amber[1], PALETTE.amber[2], 1];
const berthFill: [number, number, number, number] = [PALETTE.emerald[0], PALETTE.emerald[1], PALETTE.emerald[2], 0.25];
const berthRotOpt: MutRectOpt = { radius: 4, rotation: 0 };
const berthStrokeOpt: MutRectOpt = { radius: 4, rotation: 0, stroke: 2.5 };
const R2_0: RectOptions = { radius: 2, rotation: 0 };
const R2_90: RectOptions = { radius: 2, rotation: Math.PI / 2 };
const R3_0: RectOptions = { radius: 3, rotation: 0 };
const R3_90: RectOptions = { radius: 3, rotation: Math.PI / 2 };
const R5_0: RectOptions = { radius: 5, rotation: 0 };
const R5_90: RectOptions = { radius: 5, rotation: Math.PI / 2 };
const playerWheelOpts: readonly MutRectOpt[] = [
  { radius: 2, rotation: 0 }, { radius: 2, rotation: 0 }, { radius: 2, rotation: 0 }, { radius: 2, rotation: 0 },
];
const ghostWheelOpts: readonly MutRectOpt[] = [
  { radius: 2, rotation: 0 }, { radius: 2, rotation: 0 }, { radius: 2, rotation: 0 }, { radius: 2, rotation: 0 },
];
const playerShadowOpt: MutRectOpt = { radius: 6, rotation: 0 };
const playerBodyOpt: MutRectOpt = { radius: 6, rotation: 0 };
const playerStrokeOpt: MutRectOpt = { radius: 6, rotation: 0, stroke: 2 };
const ghostBodyOpt: MutRectOpt = { radius: 6, rotation: 0 };
const ghostStrokeOpt: MutRectOpt = { radius: 6, rotation: 0, stroke: 2 };
const playerGlassOpt: MutRectOpt = { radius: 4, rotation: 0 };
const playerRoofOpt: MutRectOpt = { radius: 3, rotation: 0 };
const playerHeadLampOpts: readonly MutRectOpt[] = [{ radius: 1.5, rotation: 0 }, { radius: 1.5, rotation: 0 }];
const playerRearLampOpts: readonly MutRectOpt[] = [{ radius: 1.5, rotation: 0 }, { radius: 1.5, rotation: 0 }];

export interface DrawState {
  layout: Layout;
  stage: StageDef;
  car: CarState;
  canUndo: boolean;
  showHint: boolean;
  focused: ControlId | null;
  pressed: ControlId | null;
  hudText: string;
  gearText: string;
  movesText: string;
  scrapesText: string;
  lockGlow: number;
  time: number;
}

const cobbleLines: { a: number; b: number; vertical: boolean }[] = [];
for (let x = -6; x <= 6; x += 2) cobbleLines.push({ a: x, b: 0, vertical: true });
for (let z = -4; z <= 4; z += 2) cobbleLines.push({ a: 0, b: z, vertical: false });

export function drawOverlay(r: Renderer, state: DrawState, is2d: boolean): void {
  if (is2d) drawScene2d(r, state);
  drawHudAndControls(r, state);
}

function drawScene2d(r: Renderer, state: DrawState): void {
  const { layout, stage, car, showHint, lockGlow, time } = state;
  const dark = r.theme.dark;
  const sc = layout.worldScale;

  r.clear(dark ? PALETTE.waterNight : PALETTE.waterDay);

  // Water glints (outside quay slab)
  const glintColor = dark ? GLINT_DARK : GLINT_DAY;
  for (let i = 0; i < 16; i++) {
    const y = (i + 0.5) * (layout.height / 16);
    const x = ((i * 73) % 100) * (layout.width / 100);
    r.line(x, y, x + 26, y, 2, glintColor);
  }

  // Quay coping & granite apron
  const qx = worldToScreenX(layout, -QUAY_HALF_W - 0.5);
  const qz = worldToScreenY(layout, -QUAY_HALF_D - 0.5);
  const qw = (QUAY_HALF_W + 0.5) * 2 * sc;
  const qh = (QUAY_HALF_D + 0.5) * 2 * sc;
  r.rect(qx + 3, qz + 4, qw, qh, PALETTE.shadow, PANEL_OPT);
  r.rect(qx, qz, qw, qh, dark ? PALETTE.copingNight : PALETTE.copingDay, PANEL_OPT);

  const ix = worldToScreenX(layout, -QUAY_HALF_W);
  const iz = worldToScreenY(layout, -QUAY_HALF_D);
  const iw = QUAY_HALF_W * 2 * sc;
  const ih = QUAY_HALF_D * 2 * sc;
  r.rect(ix, iz, iw, ih, dark ? PALETTE.quayNight : PALETTE.quayDay);

  // Granite slab grid lines
  const slabLine = dark ? SLAB_DARK : SLAB_DAY;
  for (let i = 0; i < cobbleLines.length; i++) {
    const g = cobbleLines[i];
    if (g.vertical) {
      const lx = worldToScreenX(layout, g.a);
      r.line(lx, iz, lx, iz + ih, 1.2, slabLine);
    } else {
      const ly = worldToScreenY(layout, g.b);
      r.line(ix, ly, ix + iw, ly, 1.2, slabLine);
    }
  }

  // Berth markings
  drawBerth2d(r, layout, stage, lockGlow);

  // Guide arcs (Facile: 4.2 m, Moyen: 1.8 m, Difficile: 0)
  const guideLen = LEVEL_GUIDE_LENGTH[stage.level];
  if (guideLen > 0) drawGuideArcs2d(r, layout, stage, car, guideLen);

  // Hint ghost car
  if (showHint) {
    drawVehicle2d(r, layout, stage.vehicle, stage.hint.x, stage.hint.z, stage.hint.theta, stage.hint.delta, PALETTE.ghost, PALETTE.ghost, false, false, false, true);
  }

  // Obstacles
  for (let i = 0; i < stage.obstacles.length; i++) {
    const obs = stage.obstacles[i];
    if (obs.kind !== 'wall') drawObstacle2d(r, layout, obs, dark);
  }

  // Player sculpted coupé
  const braking = car.heldDrive === 0 && car.pulseTicks === 0 && Math.abs(car.v) > 0.05;
  const reversing = car.v < -0.05 || car.heldDrive < 0 || car.pulseDir < 0;
  const turning = Math.abs(car.delta) > 0.14 && Math.floor(time * 3) % 2 === 0;
  drawVehicle2d(r, layout, stage.vehicle, car.x, car.z, car.theta, car.delta, PALETTE.vermilion, PALETTE.vermilionDeep, braking, reversing, turning, false);

  // Proximity sonar rings on bumpers
  const near = nearestObstacleDistance(car, stage);
  if (near < 1.1) {
    const spec = VEHICLES[stage.vehicle];
    const ct = Math.cos(car.theta), st = Math.sin(car.theta);
    const fx = worldToScreenX(layout, car.x + (reversing ? -spec.rearOverhang - 0.18 : spec.wheelbase + spec.frontOverhang + 0.18) * ct);
    const fz = worldToScreenY(layout, car.z + (reversing ? -spec.rearOverhang - 0.18 : spec.wheelbase + spec.frontOverhang + 0.18) * st);
    const c = near < 0.45 ? PALETTE.amber : PALETTE.brassSoft;
    r.circle(fx, fz, Math.max(4, (1.15 - near) * sc * 0.42), c, CIRCLE_STROKE_2);
  }

  // Bump chevron flash
  if (car.bumpFlash > 0) {
    const bx = worldToScreenX(layout, car.bumpX);
    const bz = worldToScreenY(layout, car.bumpZ);
    bumpColor[3] = car.bumpFlash;
    r.circle(bx, bz, (0.35 + (1 - car.bumpFlash) * 0.45) * sc, bumpColor, CIRCLE_STROKE_3);
  }
}

function drawBerth2d(r: Renderer, layout: Layout, stage: StageDef, lockGlow: number): void {
  const { berth } = stage;
  const sc = layout.worldScale;
  const cx = worldToScreenX(layout, berth.cx);
  const cz = worldToScreenY(layout, berth.cz);
  const w = berth.length * sc;
  const h = berth.width * sc;
  let fill: Color = PALETTE.emeraldSoft;
  if (lockGlow > 0) {
    berthFill[3] = 0.2 + lockGlow * 0.25;
    fill = berthFill;
  }
  const lineCol = lockGlow > 0 ? PALETTE.emerald : PALETTE.chalk;
  berthRotOpt.rotation = berth.theta;
  berthStrokeOpt.rotation = berth.theta;
  r.rect(cx - w / 2, cz - h / 2, w, h, fill, berthRotOpt);
  r.rect(cx - w / 2, cz - h / 2, w, h, lineCol, berthStrokeOpt);

  // Direction chevron inside berth
  const bc = Math.cos(berth.theta), bs = Math.sin(berth.theta);
  const ax = cx + bc * sc * 0.65;
  const az = cz + bs * sc * 0.65;
  const bx = cx - bc * sc * 0.2;
  const bz = cz - bs * sc * 0.2;
  const px = -bs * sc * 0.48;
  const pz = bc * sc * 0.48;
  r.line(bx + px, bz + pz, ax, az, 2.5, lineCol);
  r.line(bx - px, bz - pz, ax, az, 2.5, lineCol);
  if (berth.orientation === 'any') {
    const rx = cx - bc * sc * 0.65;
    const rz = cz - bs * sc * 0.65;
    const mx = cx + bc * sc * 0.2;
    const mz = cz + bs * sc * 0.2;
    r.line(mx + px, mz + pz, rx, rz, 2.2, PALETTE.chalkSoft);
    r.line(mx - px, mz - pz, rx, rz, 2.2, PALETTE.chalkSoft);
  }
}

function drawGuideArcs2d(r: Renderer, layout: Layout, stage: StageDef, car: CarState, guideLen: number): void {
  const spec = VEHICLES[stage.vehicle];
  const dir = car.v < -0.05 || car.heldDrive < 0 || car.pulseDir < 0 ? -1 : 1;
  const steps = 8;
  const ds = (guideLen / steps) * dir;
  const trackHalf = spec.halfWidth - 0.14;
  let x = car.x, z = car.z, th = car.theta;
  const k = Math.tan(car.delta) / spec.wheelbase;
  for (let i = 0; i < steps; i++) {
    const ct0 = Math.cos(th), st0 = Math.sin(th);
    const nx = x + ds * ct0;
    const nz = z + ds * st0;
    const nth = th + ds * k;
    const ct1 = Math.cos(nth), st1 = Math.sin(nth);
    const col = GUIDE_COLORS[i];
    for (let s = -1; s <= 1; s += 2) {
      const z0 = s * trackHalf;
      r.line(
        worldToScreenX(layout, x - z0 * st0),
        worldToScreenY(layout, z + z0 * ct0),
        worldToScreenX(layout, nx - z0 * st1),
        worldToScreenY(layout, nz + z0 * ct1),
        2.2,
        col,
      );
    }
    x = nx;
    z = nz;
    th = nth;
  }
}

function drawObstacle2d(r: Renderer, layout: Layout, obs: Obstacle, dark: boolean): void {
  const sc = layout.worldScale;
  if (obs.kind === 'bollard') {
    const bx = worldToScreenX(layout, obs.x);
    const bz = worldToScreenY(layout, obs.z);
    const rad = obs.radius * sc;
    r.circle(bx + 2, bz + 2, rad * 1.15, PALETTE.shadow);
    r.circle(bx, bz, rad * 1.08, PALETTE.iron);
    r.circle(bx, bz, rad * 0.62, PALETTE.brass);
    return;
  }
  const cx = worldToScreenX(layout, obs.cx);
  const cz = worldToScreenY(layout, obs.cz);
  const w = obs.length * sc;
  const h = obs.width * sc;
  if (obs.kind === 'kerb') {
    const opt3 = obs.theta === 0 ? R3_0 : obs.theta === Math.PI / 2 ? R3_90 : { radius: 3, rotation: obs.theta };
    const opt2 = obs.theta === 0 ? R2_0 : obs.theta === Math.PI / 2 ? R2_90 : { radius: 2, rotation: obs.theta };
    r.rect(cx - w / 2 + 2, cz - h / 2 + 2, w, h, PALETTE.shadow, KERB_SHADOW_OPT);
    r.rect(cx - w / 2, cz - h / 2, w, h, dark ? PALETTE.kerbNight : PALETTE.kerbDay, opt3);
    r.rect(cx - w / 2 + 2, cz - h / 2 + 2, w - 4, h - 4, dark ? PALETTE.copingNight : PALETTE.copingDay, opt2);
    return;
  }
  if (obs.kind === 'car') {
    const body = PALETTE.parked[obs.tint % PALETTE.parked.length];
    const roof = PALETTE.parkedRoof[obs.tint % PALETTE.parkedRoof.length];
    const opt5 = obs.theta === 0 ? R5_0 : obs.theta === Math.PI / 2 ? R5_90 : { radius: 5, rotation: obs.theta };
    const opt3 = obs.theta === 0 ? R3_0 : obs.theta === Math.PI / 2 ? R3_90 : { radius: 3, rotation: obs.theta };
    const opt2 = obs.theta === 0 ? R2_0 : obs.theta === Math.PI / 2 ? R2_90 : { radius: 2, rotation: obs.theta };
    r.rect(cx - w / 2 + 2, cz - h / 2 + 3, w, h, PALETTE.shadow, opt5);
    r.rect(cx - w / 2, cz - h / 2, w, h, body, opt5);
    r.rect(cx - w * 0.24, cz - h * 0.36, w * 0.48, h * 0.72, PALETTE.glass, opt3);
    r.rect(cx - w * 0.14, cz - h * 0.28, w * 0.28, h * 0.56, roof, opt2);
  }
}

function drawVehicle2d(
  r: Renderer,
  layout: Layout,
  vehicleId: StageDef['vehicle'],
  x: number,
  z: number,
  theta: number,
  delta: number,
  bodyCol: Color,
  deepCol: Color,
  braking: boolean,
  reversing: boolean,
  turning: boolean,
  ghost: boolean,
): void {
  const spec = VEHICLES[vehicleId];
  const sc = layout.worldScale;
  const ct = Math.cos(theta), st = Math.sin(theta);
  const cx = worldToScreenX(layout, x + spec.centerOffset * ct);
  const cz = worldToScreenY(layout, z + spec.centerOffset * st);
  const w = spec.halfLength * 2 * sc;
  const h = spec.halfWidth * 2 * sc;

  // Turning wheels
  const wheelW = 0.62 * sc;
  const wheelH = 0.22 * sc;
  const trackHalf = spec.halfWidth - 0.1;
  const wheelOpts = ghost ? ghostWheelOpts : playerWheelOpts;
  let wi = 0;
  for (let axle = 0; axle < 2; axle++) {
    const ax = axle === 0 ? 0 : spec.wheelbase;
    const rot = axle === 0 ? theta : theta + delta;
    for (let side = -1; side <= 1; side += 2) {
      const sz = side * trackHalf;
      const wx = worldToScreenX(layout, x + ax * ct - sz * st);
      const wz = worldToScreenY(layout, z + ax * st + sz * ct);
      const wOpt = wheelOpts[wi++];
      wOpt.rotation = rot;
      r.rect(wx - wheelW / 2, wz - wheelH / 2, wheelW, wheelH, ghost ? PALETTE.ghost : PALETTE.tire, wOpt);
    }
  }

  if (ghost) {
    ghostBodyOpt.rotation = theta;
    ghostStrokeOpt.rotation = theta;
    r.rect(cx - w / 2, cz - h / 2, w, h, bodyCol, ghostBodyOpt);
    r.rect(cx - w / 2, cz - h / 2, w, h, deepCol, ghostStrokeOpt);
    return;
  }

  playerShadowOpt.rotation = theta;
  playerBodyOpt.rotation = theta;
  playerStrokeOpt.rotation = theta;
  r.rect(cx - w / 2 + 2.5, cz - h / 2 + 3.5, w, h, PALETTE.shadow, playerShadowOpt);
  r.rect(cx - w / 2, cz - h / 2, w, h, bodyCol, playerBodyOpt);
  r.rect(cx - w / 2, cz - h / 2, w, h, deepCol, playerStrokeOpt);

  // Windscreen & fastback cabin
  const gx = worldToScreenX(layout, x + (spec.centerOffset - 0.1) * ct);
  const gz = worldToScreenY(layout, z + (spec.centerOffset - 0.1) * st);
  playerGlassOpt.rotation = theta;
  r.rect(gx - w * 0.28, gz - h * 0.37, w * 0.56, h * 0.74, PALETTE.glass, playerGlassOpt);
  const rx = worldToScreenX(layout, x + (spec.centerOffset - 0.18) * ct);
  const rz = worldToScreenY(layout, z + (spec.centerOffset - 0.18) * st);
  playerRoofOpt.rotation = theta;
  r.rect(rx - w * 0.14, rz - h * 0.3, w * 0.28, h * 0.6, bodyCol, playerRoofOpt);

  // Front headlights, rear brake / reverse lamps, turn indicators
  const frontX = spec.wheelbase + spec.frontOverhang - 0.08;
  const rearX = -spec.rearOverhang + 0.08;
  const lampW = 0.22 * sc;
  const lampH = 0.34 * sc;
  let li = 0;
  for (let side = -1; side <= 1; side += 2) {
    const sz = side * (spec.halfWidth - 0.26);
    const hx = worldToScreenX(layout, x + frontX * ct - sz * st);
    const hz = worldToScreenY(layout, z + frontX * st + sz * ct);
    const hOpt = playerHeadLampOpts[li];
    hOpt.rotation = theta;
    r.rect(hx - lampW / 2, hz - lampH / 2, lampW, lampH, PALETTE.headLight, hOpt);
    const bx = worldToScreenX(layout, x + rearX * ct - sz * st);
    const bz = worldToScreenY(layout, z + rearX * st + sz * ct);
    const rearCol = reversing ? PALETTE.reverseLight : braking ? PALETTE.brake : PALETTE.vermilionDeep;
    const rOpt = playerRearLampOpts[li++];
    rOpt.rotation = theta;
    r.rect(bx - lampW / 2, bz - lampH / 2, lampW, lampH, rearCol, rOpt);
    if (turning && ((delta < 0 && side < 0) || (delta > 0 && side > 0))) {
      r.circle(hx, hz, lampW * 0.65, PALETTE.amber);
      r.circle(bx, bz, lampW * 0.55, PALETTE.amber);
    }
  }
}

function drawHudAndControls(r: Renderer, state: DrawState): void {
  const { layout, canUndo, focused, pressed } = state;
  const { buttons } = layout;
  const dark = r.theme.dark;
  const panelCol = dark ? PALETTE.panelNight : PALETTE.panelDay;
  const fs = readable(r, 12.5, 12.2);
  const fsBig = readable(r, 14, 12.2);

  // Compact HUD pill (top strip on upright, bottom-center above utility buttons on wide)
  if (layout.wide) {
    const pw = Math.min(280, Math.max(210, layout.width - 460));
    const px = layout.width / 2 - pw / 2;
    const py = layout.hudY - 14;
    r.rect(px, py, pw, 30, panelCol, PANEL_OPT);
    r.rect(px, py, pw, 30, PALETTE.brassSoft, BORDER_OPT);
    r.text(state.movesText, px + 10, py + 15, fs, PALETTE.inkLight, TXT_LEFT);
    r.text(state.gearText, layout.width / 2, py + 15, fsBig, PALETTE.brass, TXT_CENTER);
    r.text(state.scrapesText, px + pw - 10, py + 15, fs, PALETTE.inkLight, TXT_RIGHT);
  } else {
    const px = 10;
    const py = 12;
    const pw = layout.width - 20;
    r.rect(px, py, pw, 36, panelCol, PANEL_OPT);
    r.rect(px, py, pw, 36, PALETTE.brassSoft, BORDER_OPT);
    r.text(state.movesText, px + 12, py + 18, fs, PALETTE.inkLight, TXT_LEFT);
    r.text(state.gearText, layout.width / 2, py + 18, fsBig, PALETTE.brass, TXT_CENTER);
    r.text(state.scrapesText, px + pw - 12, py + 18, fs, PALETTE.inkLight, TXT_RIGHT);
  }

  // Utility row: mandatory shared drawUndo + Hint + Reset
  const undoLook: ButtonLook = canUndo ? 'ready' : 'flat';
  drawUndo(r, buttons.undo, undoLook, pressed === 'undo', focused === 'undo', readable(r, 13, 12.2), 10);

  const hintLook: ButtonLook = state.showHint ? 'strong' : 'ready';
  const hintMid = drawButton(r, buttons.hint, hintLook, pressed === 'hint', focused === 'hint', 10);
  r.text(texts.buttons.hint, buttons.hint.x + buttons.hint.width / 2, hintMid, readable(r, 13, 12.2), inkOf(r.theme, hintLook), TXT_CENTER);

  const resetMid = drawButton(r, buttons.reset, 'ready', pressed === 'reset', focused === 'reset', 10);
  r.text(texts.buttons.reset, buttons.reset.x + buttons.reset.width / 2, resetMid, readable(r, 13, 12.2), inkOf(r.theme, 'ready'), TXT_CENTER);

  // Large thumb drive/steer buttons (>= 56 CSS px)
  drawThumbButton(r, buttons.left, 'left', texts.buttons.left, pressed === 'left', focused === 'left', state.car.targetDelta < -0.05);
  drawThumbButton(r, buttons.right, 'right', texts.buttons.right, pressed === 'right', focused === 'right', state.car.targetDelta > 0.05);
  drawThumbButton(r, buttons.reverse, 'reverse', texts.buttons.reverse, pressed === 'reverse', focused === 'reverse', state.car.pulseDir < 0 || state.car.heldDrive < 0);
  drawThumbButton(r, buttons.forward, 'forward', texts.buttons.forward, pressed === 'forward', focused === 'forward', state.car.pulseDir > 0 || state.car.heldDrive > 0);

  // Keep CAR_OPT_BODY / STROKE_BERTH unused warnings clear — none referenced.
  void CAR_OPT_BODY;
  void STROKE_BERTH;
}

function drawThumbButton(
  r: Renderer,
  box: Layout['buttons'][ControlId],
  kind: 'left' | 'right' | 'reverse' | 'forward',
  label: string,
  pressed: boolean,
  focused: boolean,
  active: boolean,
): void {
  const look: ButtonLook = active ? 'strong' : 'ready';
  const mid = drawButton(r, box, look, pressed, focused, 14);
  const ink = inkOf(r.theme, look);
  const cx = box.x + box.width / 2;
  const cy = mid - 9;
  const s = 11;
  if (kind === 'left') {
    r.line(cx + s, cy - s * 0.7, cx - s * 0.6, cy, 4, ink);
    r.line(cx - s * 0.6, cy, cx + s, cy + s * 0.7, 4, ink);
  } else if (kind === 'right') {
    r.line(cx - s, cy - s * 0.7, cx + s * 0.6, cy, 4, ink);
    r.line(cx + s * 0.6, cy, cx - s, cy + s * 0.7, 4, ink);
  } else if (kind === 'forward') {
    r.line(cx - s * 0.8, cy + s * 0.5, cx, cy - s * 0.6, 4, ink);
    r.line(cx, cy - s * 0.6, cx + s * 0.8, cy + s * 0.5, 4, ink);
  } else {
    r.line(cx - s * 0.8, cy - s * 0.5, cx, cy + s * 0.6, 4, ink);
    r.line(cx, cy + s * 0.6, cx + s * 0.8, cy - s * 0.5, 4, ink);
  }
  r.text(label, cx, mid + 15, readable(r, 12.5, 12.2), ink, TXT_LABEL);
}
