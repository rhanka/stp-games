import { expect, test } from '@playwright/test';
import { LONGEST_FRAME, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { upright } from './layout';
import {
  type Controls,
  type CraftState,
  createLandableSector,
  daySeedOf,
  DT,
  initCraft,
  pilotControls,
  SECTOR_COUNT,
  stepSector,
} from './rules';

interface ControlChange {
  readonly t: number;
  readonly turn: -1 | 0 | 1;
  readonly thrust: boolean;
}

/** Pre-computes the exact control schedule produced by the deterministic PD pilot. */
function planSectorTouches(seed: number, sIdx: number): ControlChange[] {
  const sector = createLandableSector(seed, 'facile', sIdx);
  const craft: CraftState = initCraft(
    { x: 0, y: 0, vx: 0, vy: 0, theta: 0, fuel: 100, time: 0, pickupTaken: false },
    sector,
  );
  const ctrl: Controls = { turn: 0, thrust: 0 };
  const changes: ControlChange[] = [];
  let lastTurn: -1 | 0 | 1 = 0;
  let lastThrust = false;
  let res: ReturnType<typeof stepSector> = { kind: 'fly', pickedUp: false };
  for (let step = 0; step < 3600 && res.kind === 'fly'; step++) {
    pilotControls(craft, sector, ctrl);
    const wantThrust = ctrl.thrust > 0;
    if (ctrl.turn !== lastTurn || wantThrust !== lastThrust) {
      changes.push({ t: step * DT, turn: ctrl.turn, thrust: wantThrust });
      lastTurn = ctrl.turn;
      lastThrust = wantThrust;
    }
    res = stepSector(craft, sector, ctrl, DT);
  }
  changes.push({ t: craft.time, turn: 0, thrust: false });
  return changes;
}

/** Lands all three daily craters using real two-finger CDP touch holds synced to requestAnimationFrame. */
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
    left: pt(upright.buttons.left.x + upright.buttons.left.width * 0.5, upright.buttons.left.y + upright.buttons.left.height * 0.5),
    right: pt(upright.buttons.right.x + upright.buttons.right.width * 0.5, upright.buttons.right.y + upright.buttons.right.height * 0.5),
    thrust: pt(upright.buttons.thrust.x + upright.buttons.thrust.width * 0.5, upright.buttons.thrust.y + upright.buttons.thrust.height * 0.5),
  };

  const cdp = await page.context().newCDPSession(page);
  const seed = daySeedOf(Date.now());

  const sendTouches = async (turn: -1 | 0 | 1, thrust: boolean) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const touchPoints: { x: number; y: number; id: number }[] = [];
    if (turn === 1) touchPoints.push({ ...btnCenters.left, id: 1 });
    else if (turn === -1) touchPoints.push({ ...btnCenters.right, id: 2 });
    if (thrust) touchPoints.push({ ...btnCenters.thrust, id: 3 });
    if (touchPoints.length > 0) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
    }
  };

  const waitGameSeconds = (seconds: number) =>
    page.evaluate(
      ([target, maxDt]) =>
        new Promise<void>((done) => {
          let played = 0;
          let last = performance.now();
          requestAnimationFrame(function tick(now) {
            played += Math.min(Math.max(0, (now - last) / 1000), maxDt);
            last = now;
            if (played >= target || document.querySelector('.end')) done();
            else requestAnimationFrame(tick);
          });
        }),
      [seconds, LONGEST_FRAME],
    );

  for (let sIdx = 0; sIdx < SECTOR_COUNT; sIdx++) {
    await expect(page.locator('.status')).toContainText(`Secteur ${sIdx + 1}/${SECTOR_COUNT}`, { timeout: 10_000 });
    const schedule = planSectorTouches(seed, sIdx);
    let prevT = 0;
    for (const ev of schedule) {
      const waitS = ev.t - prevT;
      if (waitS > 0) await waitGameSeconds(waitS);
      if (await page.locator('.end').isVisible()) break;
      await sendTouches(ev.turn, ev.thrust);
      prevT = ev.t;
    }
    await sendTouches(0, false);
  }

  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.end')).toContainText('étoile');
};

export default play;
