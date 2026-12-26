import { expect, test } from '@playwright/test';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { upright } from './layout';

interface FrameSample {
  readonly t: number;
  readonly status: string;
  readonly ended: boolean;
  readonly craft: {
    readonly x: number;
    readonly y: number;
    readonly theta: number;
    readonly scale: number;
  } | null;
  readonly pad: {
    readonly x: number;
    readonly y: number;
    readonly w: number;
  } | null;
  readonly padDir: -1 | 0 | 1;
  readonly rockClear: number;
  readonly vyBad: boolean;
  readonly tiltBad: boolean;
}

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/**
 * Lands all three daily craters in closed loop using only the rendered canvas
 * and live status text — no seed, no precomputed schedule, and no frame clock.
 */
const play: PlayFullRound = async ({ choose, start, page }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('Facile');
  await choose('Du jour');
  await choose('2D');
  await start();

  const canvasBox = await page.locator('.stage canvas').first().boundingBox();
  if (!canvasBox) throw new Error('no canvas');
  const pt = (x: number, y: number) => ({
    x: canvasBox.x + (x / upright.width) * canvasBox.width,
    y: canvasBox.y + (y / upright.height) * canvasBox.height,
  });
  const btnCenters = {
    left: pt(
      upright.buttons.left.x + upright.buttons.left.width * 0.5,
      upright.buttons.left.y + upright.buttons.left.height * 0.5,
    ),
    right: pt(
      upright.buttons.right.x + upright.buttons.right.width * 0.5,
      upright.buttons.right.y + upright.buttons.right.height * 0.5,
    ),
    thrust: pt(
      upright.buttons.thrust.x + upright.buttons.thrust.width * 0.5,
      upright.buttons.thrust.y + upright.buttons.thrust.height * 0.5,
    ),
  };

  const cdp = await page.context().newCDPSession(page);
  let curTurn: -1 | 0 | 1 = 0;
  let curThrust = false;

  const setTouches = async (turn: -1 | 0 | 1, thrust: boolean) => {
    if (turn === curTurn && thrust === curThrust) return;
    curTurn = turn;
    curThrust = thrust;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const touchPoints: { x: number; y: number; id: number }[] = [];
    if (turn === 1) touchPoints.push({ ...btnCenters.left, id: 1 });
    else if (turn === -1) touchPoints.push({ ...btnCenters.right, id: 2 });
    if (thrust) touchPoints.push({ ...btnCenters.thrust, id: 3 });
    if (touchPoints.length > 0) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
    }
  };

  const readFrame = (): Promise<FrameSample | null> =>
    page.evaluate(
      ([W, H, playBottom, hudY, hudH, hudX, hudW]) =>
        new Promise<FrameSample | null>((resolve) => {
          requestAnimationFrame(() => {
            const status = document.querySelector('.status')?.textContent ?? '';
            const ended = Boolean(document.querySelector('.end'));
            const canvas = document.querySelector('.stage canvas') as HTMLCanvasElement | null;
            if (!canvas) {
              resolve(null);
              return;
            }
            const off = document.createElement('canvas');
            off.width = W;
            off.height = H;
            const ctx = off.getContext('2d', { willReadFrequently: true });
            if (!ctx) {
              resolve(null);
              return;
            }
            ctx.drawImage(canvas, 0, 0, W, H);
            const data = ctx.getImageData(0, 0, W, H).data;

            // Skip blank WebGL buffers if read before swap.
            let alphaSum = 0;
            for (let y = 10; y < H; y += 60) {
              alphaSum += data[(y * W + Math.floor(W * 0.5)) * 4 + 3];
            }
            if (alphaSum === 0) {
              resolve(null);
              return;
            }

            const skyIdx = (12 * W + 12) * 4;
            const dark = data[skyIdx] < 12;

            // Locate the right half of the descent stage (PAL.foil: 0xd19b30).
            const cell = 8;
            const cols = Math.ceil(W / cell);
            const rows = Math.ceil(playBottom / cell);
            const grid = new Uint16Array(cols * rows);
            for (let y = 0; y < playBottom; y++) {
              for (let x = 0; x < W; x++) {
                const i = (y * W + x) * 4;
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];
                if (r >= 186 && r <= 232 && g >= 134 && g <= 176 && b >= 26 && b <= 74) {
                  grid[Math.floor(y / cell) * cols + Math.floor(x / cell)]++;
                }
              }
            }
            let bestCount = 0;
            let bestGx = -1;
            let bestGy = -1;
            for (let gy = 0; gy < rows; gy++) {
              for (let gx = 0; gx < cols; gx++) {
                let sum = 0;
                for (let dy = -1; dy <= 1; dy++) {
                  const ny = gy + dy;
                  if (ny < 0 || ny >= rows) continue;
                  for (let dx = -1; dx <= 1; dx++) {
                    const nx = gx + dx;
                    if (nx < 0 || nx >= cols) continue;
                    sum += grid[ny * cols + nx];
                  }
                }
                if (sum > bestCount) {
                  bestCount = sum;
                  bestGx = gx;
                  bestGy = gy;
                }
              }
            }

            let craft: FrameSample['craft'] = null;
            if (bestCount >= 6) {
              const x0 = Math.max(0, (bestGx - 1) * cell);
              const x1 = Math.min(W - 1, (bestGx + 2) * cell);
              const y0 = Math.max(0, (bestGy - 1) * cell);
              const y1 = Math.min(playBottom - 1, (bestGy + 2) * cell);
              let sx = 0;
              let sy = 0;
              let n = 0;
              for (let y = y0; y <= y1; y++) {
                for (let x = x0; x <= x1; x++) {
                  const i = (y * W + x) * 4;
                  const r = data[i];
                  const g = data[i + 1];
                  const b = data[i + 2];
                  if (r >= 186 && r <= 232 && g >= 134 && g <= 176 && b >= 26 && b <= 74) {
                    sx += x;
                    sy += y;
                    n++;
                  }
                }
              }
              if (n > 0) {
                const rfx = sx / n;
                const rfy = sy / n;
                // Locate the cabin trapezoid (PAL.cabin: 0xc7d0da) directly above the body.
                const cx0 = Math.max(0, Math.floor(rfx - 42));
                const cx1 = Math.min(W - 1, Math.ceil(rfx + 32));
                const cy0 = Math.max(0, Math.floor(rfy - 46));
                const cy1 = Math.min(playBottom - 1, Math.ceil(rfy + 2));
                let csx = 0;
                let csy = 0;
                let cn = 0;
                for (let y = cy0; y <= cy1; y++) {
                  for (let x = cx0; x <= cx1; x++) {
                    const i = (y * W + x) * 4;
                    if (
                      Math.abs(data[i] - 199) <= 22 &&
                      Math.abs(data[i + 1] - 208) <= 22 &&
                      Math.abs(data[i + 2] - 218) <= 22
                    ) {
                      csx += x;
                      csy += y;
                      cn++;
                    }
                  }
                }
                if (cn >= 6) {
                  const cbx = csx / cn;
                  const cby = csy / cn;
                  const vx = cbx - rfx;
                  const vy = -(cby - rfy);
                  const dist = Math.hypot(vx, vy);
                  if (dist >= 4 && dist <= 60) {
                    const scale = dist / Math.hypot(0.68, 1.22);
                    const theta = Math.atan2(-vx, vy) - Math.atan2(0.68, 1.22);
                    craft = {
                      x: cbx + 1.22 * Math.sin(theta) * scale,
                      y: cby + 1.22 * Math.cos(theta) * scale,
                      theta,
                      scale,
                    };
                  }
                }
              }
            }

            // Locate the horizontal pad bar (PAL.padRingOk 0xe8fbff or PAL.padRingWarn 0xffcc54).
            let bestPadLen = 0;
            let bestPadX = 0;
            let bestPadY = 0;
            for (let y = 0; y < playBottom; y++) {
              let runStart = -1;
              let lastHit = -1;
              let hits = 0;
              for (let x = 0; x < W; x++) {
                const i = (y * W + x) * 4;
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];
                const ok = b > 235 && g > 230 && r > 205 && b - r >= 12;
                const warn = r > 235 && g > 180 && g < 228 && b > 55 && b < 115;
                if (ok || warn) {
                  if (runStart < 0) runStart = x;
                  lastHit = x;
                  hits++;
                } else if (runStart >= 0 && x - lastHit > 18) {
                  const len = lastHit - runStart + 1;
                  if (hits >= 22 && len > bestPadLen) {
                    bestPadLen = len;
                    bestPadX = (runStart + lastHit) * 0.5;
                    bestPadY = y;
                  }
                  runStart = -1;
                  hits = 0;
                }
              }
              if (runStart >= 0) {
                const len = lastHit - runStart + 1;
                if (hits >= 22 && len > bestPadLen) {
                  bestPadLen = len;
                  bestPadX = (runStart + lastHit) * 0.5;
                  bestPadY = y;
                }
              }
            }
            const pad = bestPadLen >= 28 ? { x: bestPadX, y: bestPadY, w: bestPadLen } : null;

            // Off-screen pad direction pill (fallback to live status text).
            let padDir: -1 | 0 | 1 = 0;
            if (!pad) {
              const pr = dark ? 19 : 245;
              const pg = dark ? 27 : 239;
              const pb = dark ? 41 : 224;
              const pillMatch = (x: number, y: number) => {
                const i = (y * W + x) * 4;
                return (
                  Math.abs(data[i] - pr) <= 14 &&
                  Math.abs(data[i + 1] - pg) <= 14 &&
                  Math.abs(data[i + 2] - pb) <= 14
                );
              };
              let leftRun = 0;
              let rightRun = 0;
              for (let y = 128; y < playBottom - 6; y++) {
                if (pillMatch(14, y)) leftRun++;
                if (pillMatch(W - 14, y)) rightRun++;
              }
              if (leftRun >= 18 && leftRun > rightRun) padDir = -1;
              else if (rightRun >= 18 && rightRun > leftRun) padDir = 1;
              else if (/gauche|left/i.test(status)) padDir = -1;
              else if (/droite|right/i.test(status)) padDir = 1;
            }

            // Estimate vertical ground clearance below the craft along the rock top rim.
            let rockClear = 40;
            if (craft) {
              const rr = dark ? 113 : 154;
              const rg = dark ? 125 : 166;
              const rb = dark ? 146 : 182;
              const cx = clamp(Math.round(craft.x), 0, W - 1);
              const startY = clamp(Math.round(craft.y + 2.4 * craft.scale), 0, playBottom - 1);
              for (let y = startY; y < playBottom; y++) {
                const i = (y * W + cx) * 4;
                if (
                  Math.abs(data[i] - rr) <= 18 &&
                  Math.abs(data[i + 1] - rg) <= 18 &&
                  Math.abs(data[i + 2] - rb) <= 18
                ) {
                  rockClear = (y - craft.y) / craft.scale - 2.4;
                  break;
                }
              }
            }

            // Read red warning state from HUD fall (cell 1) and tilt (cell 3) gauges.
            const cellW = hudW / 4;
            const gy0 = Math.floor(hudY + 24 + (hudH - 24) * 0.5);
            const gy1 = Math.min(H - 1, Math.ceil(hudY + hudH - 2));
            const hasBad = (cellIdx: number): boolean => {
              const x0 = Math.max(0, Math.floor(hudX + cellW * cellIdx + 4));
              const x1 = Math.min(W - 1, Math.ceil(hudX + cellW * (cellIdx + 1) - 4));
              let count = 0;
              for (let y = gy0; y <= gy1; y++) {
                for (let x = x0; x <= x1; x++) {
                  const i = (y * W + x) * 4;
                  if (data[i] > data[i + 1] + 55 && data[i] > data[i + 2] + 55) {
                    count++;
                    if (count >= 6) return true;
                  }
                }
              }
              return false;
            };

            resolve({
              t: performance.now() / 1000,
              status,
              ended,
              craft,
              pad,
              padDir,
              rockClear,
              vyBad: hasBad(1),
              tiltBad: hasBad(3),
            });
          });
        }),
      [
        upright.width,
        upright.height,
        upright.playArea.height,
        upright.hud.y,
        upright.hud.height,
        upright.hud.x,
        upright.hud.width,
      ] as const,
    );

  let prevT: number | null = null;
  let prevDx: number | null = null;
  let prevH: number | null = null;
  let vx = 0;
  let vy = 0;

  try {
    const deadline = Date.now() + TEST_LIMIT - 10_000;
    while (Date.now() < deadline) {
      const sample = await readFrame();
      if (!sample) continue;
      if (sample.ended) break;

      if (!sample.craft) {
        prevT = null;
        prevDx = null;
        prevH = null;
        await setTouches(0, false);
        continue;
      }

      const { craft, pad } = sample;
      if (pad) {
        const dx = (pad.x - craft.x) / craft.scale;
        const h = (pad.y - craft.y) / craft.scale - 2.4;

        if (prevT !== null && prevDx !== null && prevH !== null) {
          const dt = sample.t - prevT;
          if (Math.abs(dx - prevDx) > 8 || Math.abs(h - prevH) > 8) {
            vx = 0;
            vy = 0;
            prevT = sample.t;
            prevDx = dx;
            prevH = h;
          } else if (dt >= 0.02 && dt <= 0.5) {
            const rawVx = clamp(-(dx - prevDx) / dt, -20, 20);
            const rawVy = clamp((h - prevH) / dt, -20, 20);
            vx = vx * 0.55 + rawVx * 0.45;
            vy = vy * 0.55 + rawVy * 0.45;
            prevT = sample.t;
            prevDx = dx;
            prevH = h;
          }
        } else {
          prevT = sample.t;
          prevDx = dx;
          prevH = h;
          vx = 0;
          vy = 0;
        }

        const padHalf = Math.max(4, (pad.w / craft.scale) * 0.5);
        const overPad = Math.abs(dx) < Math.max(0.8, padHalf - 2.1);
        const vxTarget =
          h > 10
            ? clamp(dx * 0.36, -5.0, 5.0)
            : h > 4
              ? clamp(dx * 0.48, -2.8, 2.8)
              : clamp(dx * 0.6, -1.2, 1.2);

        let vyTarget: number;
        if (!overPad && sample.rockClear < 11) {
          vyTarget = 2.0;
        } else if (h > 14) {
          vyTarget = !overPad && Math.abs(dx) > 10 ? -0.4 : -Math.min(3.6, 1.2 + Math.sqrt(h) * 0.55);
        } else if (h > 5) {
          vyTarget = overPad ? -(1.0 + h * 0.14) : Math.abs(dx) > 2.5 ? 0.5 : -1.0;
        } else {
          const driftBad = Math.abs(vx) > 0.75 || !overPad || Math.abs(craft.theta) > 0.1;
          vyTarget = driftBad && h < 4.0 ? 0.9 : -0.9;
        }

        const axCmd = clamp((vxTarget - vx) * 0.95, -2.5, 2.5);
        const ayCmd = Math.max(0.25, (vyTarget - vy) * 2.0 + 1.45);
        const finalTouch = h < 4.0 && overPad && Math.abs(vx) <= 0.75;
        const maxAngle = finalTouch ? 0.04 : 0.52;
        const thetaCmd =
          finalTouch && h < 2.2 && Math.abs(vx) <= 0.45
            ? 0
            : clamp(Math.atan2(-axCmd, ayCmd), -maxAngle, maxAngle);

        const angErr = thetaCmd - craft.theta;
        const wantTurn: -1 | 0 | 1 = angErr > 0.03 ? 1 : angErr < -0.03 ? -1 : 0;
        const needBrake = vy < -1.0 && (vy * vy) / (2 * 2.8) > Math.max(0, h - 0.6) * 0.75;
        const needClimb = vy < vyTarget - 0.16;
        const needSide =
          Math.abs(vx - vxTarget) > 0.9 &&
          Math.abs(thetaCmd) > 0.12 &&
          Math.cos(craft.theta - thetaCmd) > 0.68 &&
          vy < vyTarget + 1.6 &&
          h > 5;
        const gentle =
          h < 0.35 &&
          overPad &&
          Math.abs(vy) <= 1.2 &&
          Math.abs(vx) <= 0.7 &&
          Math.abs(craft.theta) <= 0.08;
        const wantThrust = !gentle && (needBrake || needClimb || needSide);

        await setTouches(wantTurn, wantThrust);
      } else {
        prevT = null;
        prevDx = null;
        prevH = null;
        let thetaCmd = sample.padDir < 0 ? 0.12 : sample.padDir > 0 ? -0.12 : 0;
        if (sample.tiltBad && Math.abs(craft.theta) > 0.12) thetaCmd = 0;
        const angErr = thetaCmd - craft.theta;
        const wantTurn: -1 | 0 | 1 = angErr > 0.03 ? 1 : angErr < -0.03 ? -1 : 0;
        const wantThrust = sample.vyBad || sample.rockClear < 10;
        await setTouches(wantTurn, wantThrust);
      }
    }
  } finally {
    await setTouches(0, false);
  }

  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.end')).toContainText('étoile');
};

export default play;
