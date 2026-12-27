import { expect, type JSHandle, type Page } from '@playwright/test';
import { LONGEST_FRAME } from '../../../e2e/pace';
import type { PlayFullRound, ShortHold } from '../../../e2e/play';
import { parseSaved, STORAGE_KEY } from '../../shell/saved';
import { type ControlId, upright } from './layout';
import {
  type Controls, createLandableSector, decodeSave, DT, encodeSave, initCraft, LIVES_MAX,
  pilotControls, SECTOR_COUNT, SECTOR_PAUSE, stepSector,
} from './rules';

const STEPS_PER_FRAME = Math.round(LONGEST_FRAME / DT);
const TOUCH_BATCH = 24;
const IDLE: Readonly<Controls> = { turn: 0, thrust: 0 };
type FlightClock = JSHandle<ReturnType<typeof flightClock>>;
interface Maneuver { controls: Readonly<Controls>; steps: number }

/** Hold the browser clock between inputs. Each advance runs the pending callbacks once,
 * with exactly the chosen number of physics steps, even when the runner misses frames. */
function flightClock() {
  const request = window.requestAnimationFrame;
  const cancel = window.cancelAnimationFrame;
  const pending = new Map<number, FrameRequestCallback>();
  let time = performance.now();
  let held = true;
  window.requestAnimationFrame = (callback) => {
    const id = request.call(window, (now) => {
      pending.delete(id);
      callback(held ? time : now);
    });
    pending.set(id, callback);
    return id;
  };
  window.cancelAnimationFrame = (id) => {
    pending.delete(id);
    cancel.call(window, id);
  };
  return {
    advance(milliseconds: number) {
      time += milliseconds;
      for (const id of [...pending.keys()]) {
        const callback = pending.get(id);
        if (!callback) continue;
        window.cancelAnimationFrame(id);
        callback(time);
      }
    },
    restore() {
      held = false;
      pending.clear();
      window.requestAnimationFrame = request;
      window.cancelAnimationFrame = cancel;
    },
  };
}

async function touchControls(page: Page, clock: FlightClock) {
  const pointer = await page.evaluateHandle(({ buttons, width, height }) => {
    const board = document.querySelector('.stage .board');
    const canvas = document.querySelector<HTMLCanvasElement>('.stage canvas');
    if (!board || !canvas) throw new Error('Alunissage has no board or canvas');
    const held = new Set<ControlId>();
    const ids: Record<ControlId, number> = { left: 1, right: 2, thrust: 3 };
    const dispatch = (button: ControlId, down: boolean) => {
      const box = board.getBoundingClientRect();
      const rect = buttons[button];
      const clientX = box.left + (rect.x + rect.width / 2) * box.width / width;
      const clientY = box.top + (rect.y + rect.height / 2) * box.height / height;
      if (down && document.elementFromPoint(clientX, clientY) !== canvas) {
        throw new Error(`The ${button} touch does not reach the Alunissage canvas`);
      }
      canvas.dispatchEvent(new PointerEvent(down ? 'pointerdown' : 'pointerup', {
        bubbles: true, cancelable: true, pointerType: 'touch', pointerId: ids[button],
        isPrimary: held.size === 0, button: 0, buttons: down ? 1 : 0, clientX, clientY,
      }));
    };
    return ({ turn, thrust }: Readonly<Controls>) => {
      const wanted = new Set<ControlId>();
      if (turn) wanted.add(turn > 0 ? 'left' : 'right');
      if (thrust) wanted.add('thrust');
      for (const button of held) {
        if (wanted.has(button)) continue;
        dispatch(button, false);
        held.delete(button);
      }
      for (const button of wanted) {
        if (held.has(button)) continue;
        dispatch(button, true);
        held.add(button);
      }
    };
  }, upright);
  return {
    async fly(maneuvers: readonly Maneuver[]) {
      // Run several inputs and their frames together. A busy browser then spends
      // its time drawing new positions instead of repainting between input calls.
      for (let i = 0; i < maneuvers.length; i += TOUCH_BATCH) {
        await page.evaluate(({ pointer, clock, batch, stepMs }) => {
          for (const { controls, steps } of batch) {
            pointer(controls);
            if (steps) clock.advance(steps * stepMs);
          }
        }, { pointer, clock, batch: maneuvers.slice(i, i + TOUCH_BATCH), stepMs: DT * 1000 });
      }
    },
    async close() {
      try {
        await pointer.evaluate((dispatch, idle) => dispatch(idle), IDLE);
      } finally {
        await pointer.dispose();
      }
    },
  };
}

async function keyboardControls(page: Page, clock: FlightClock) {
  const held = new Set<string>();
  const set = async ({ turn, thrust }: Readonly<Controls>) => {
    const wanted = new Set<string>();
    if (turn) wanted.add(turn > 0 ? 'ArrowLeft' : 'ArrowRight');
    if (thrust) wanted.add('ArrowUp');
    for (const key of held) {
      if (wanted.has(key)) continue;
      await page.keyboard.up(key);
      held.delete(key);
    }
    for (const key of wanted) {
      if (held.has(key)) continue;
      await page.keyboard.down(key);
      held.add(key);
    }
  };
  return {
    async fly(maneuvers: readonly Maneuver[]) {
      for (const { controls, steps } of maneuvers) {
        await set(controls);
        if (steps) await advance(clock, steps);
      }
    },
    close: () => set(IDLE),
  };
}

const advance = (clock: FlightClock, steps: number) => clock.evaluate((clock, ms) => clock.advance(ms), steps * DT * 1000);

const playWith = (controlsFor: typeof touchControls): PlayFullRound => async ({ choose, start, page }) => {
  await choose('Facile');
  await choose('Du jour');
  await choose('2D');
  const clock = await page.evaluateHandle(flightClock);
  const read = async () => {
    const stored = await page.evaluate((key) => localStorage.getItem(key), STORAGE_KEY);
    return parseSaved(stored).alunissage?.round?.position;
  };

  try {
    await start();
    const input = await controlsFor(page, clock);
    try {
      // The first autosave identifies today's actual sector and records the unpowered descent.
      await advance(clock, 0);
      let position = await read();
      for (let frame = 0; !position && frame < 3 / LONGEST_FRAME; frame++) {
        await advance(clock, STEPS_PER_FRAME);
        position = await read();
      }
      let saved = decodeSave(position);
      if (!saved || saved.mode !== 'jour' || saved.sectorIndex !== 0 || saved.time === 0) {
        throw new Error('No flight checkpoint for the first daily sector');
      }

      let score = 0;
      for (let i = 0; i < SECTOR_COUNT; i++) {
        const sector = createLandableSector(saved.seed, saved.diff, i);
        const craft = initCraft({ ...saved }, sector);
        // Replay the coast to recover the precision that the stored position rounds off.
        for (let step = 0; step < Math.round(saved.time / DT); step++) stepSector(craft, sector, IDLE);
        expect(encodeSave({ ...saved, ...craft }), `sector ${i + 1} entry checkpoint`).toBe(position);

        const maneuvers: Maneuver[] = [];
        for (;;) {
          const controls = pilotControls(craft, sector);
          let result = stepSector(craft, sector, controls);
          let steps = 1;
          while (steps < STEPS_PER_FRAME && result.kind === 'fly') {
            result = stepSector(craft, sector, controls);
            steps++;
          }
          if (result.kind === 'crash' || craft.time > 60) {
            throw new Error(`Pilot could not land in sector ${i + 1} at ${craft.time.toFixed(2)} s: ${result.kind === 'crash' ? result.reason : 'time limit'}`);
          }
          maneuvers.push({ controls, steps });
          if (result.kind === 'fly') continue;
          score += result.score;
          break;
        }

        maneuvers.push({ controls: IDLE, steps: 0 });
        await input.fly(maneuvers);
        if (i + 1 === SECTOR_COUNT) break;
        position = await read();
        saved = decodeSave(position);
        expect(saved, `sector ${i + 1} landing checkpoint`).toMatchObject({
          sectorIndex: i + 1, time: 0, lives: LIVES_MAX, score,
        });
        if (!saved) throw new Error('Missing next sector checkpoint');
        // Count the same fixed steps as the game before sending a control to the next sector.
        let elapsed = 0;
        while (elapsed < SECTOR_PAUSE) {
          let steps = 0;
          while (steps < STEPS_PER_FRAME && elapsed < SECTOR_PAUSE) {
            elapsed += DT;
            steps++;
          }
          await advance(clock, steps);
        }
      }
    } finally {
      await input.close();
    }
  } finally {
    await clock.evaluate((clock) => clock.restore());
    await clock.dispose();
  }

  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
  await expect(page.locator('.end')).toContainText('étoile');
};

/** The thruster burns only while a finger holds it through the physics steps. */
const thrust = upright.buttons.thrust;
export const shortHold: ShortHold = {
  x: (thrust.x + thrust.width / 2) / upright.width,
  y: (thrust.y + thrust.height / 2) / upright.height,
};

export default playWith(touchControls);
export const byKeyboard = playWith(keyboardControls);
