// Times the frames of a round on a tablet held flat, at each level of quality of the 3D view. The browser draws in software: every pixel costs, as on a weak tablet.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { keyOf } from '../../src/gl3d/fluidMeter';
import { QUALITY_KEY } from '../../src/gl3d/quality';
import { SCALED_STEPS } from '../../src/gl3d/scaled';
import { ids, viewsOf } from '../catalogue';
import { Driver } from '../driver';
import { test } from '../fixtures';

const OUTPUT = join('.h2a/shots/wide', process.env.WIDE_NAME ?? 'now');
/** Those that are timed, after those that are not: the shaders and the pictures of the scene come in the first ones. */
const [FRAMES, BEFORE] = [40, 15];

/** WIDE_STEP=0: all the pixels of the best level, for a renderer that has steps. */
const HIGH = Number(process.env.WIDE_STEP ?? 1);

test.use({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, hasTouch: true, isMobile: true });

for (const id of ids) {
  for (const view of viewsOf(id)) {
    const name = view ? `${id}-${view.toLowerCase()}` : id;
    const solid = view?.toLowerCase() === '3d';
    for (const level of solid ? ['plain', 'low', 'medium', 'high'] as const : ['plain'] as const) {
      test(`cost:${name}-${level}`, async ({ page }) => {
        await page.addInitScript((kept) => {
          for (const [key, value] of kept) localStorage.setItem(key, value);
          // The page is told that its frames come at 60 per second, by both of its clocks. The level stays the one that is asked for, and the round is the same however long they take.
          const ask = window.requestAnimationFrame.bind(window);
          const clock = performance.now.bind(performance);
          let [real, told] = [0, clock()];
          performance.now = () => told;
          window.requestAnimationFrame = (run) => ask((now) => {
            if (now !== real) [real, told] = [now, told + 1000 / 60];
            run(told);
          });
          const draws: { scene: number; flat: number; gl: WebGL2RenderingContext | null } = { scene: 0, flat: 0, gl: null };
          const { drawElementsInstanced, drawArrays } = WebGL2RenderingContext.prototype;
          WebGL2RenderingContext.prototype.drawElementsInstanced = function (...args) { draws.scene++; drawElementsInstanced.apply(this, args); };
          WebGL2RenderingContext.prototype.drawArrays = function (...args) { draws.flat++; draws.gl = this; drawArrays.apply(this, args); };
          Object.assign(window, { draws, clock });
        }, [
          [QUALITY_KEY, JSON.stringify({ level, since: Date.now(), last: null, best: null, falls: 0, wait: 0, held: 0 })],
          // A game with steps of its own: the first one of the level, but at high, where a slow device is at the second one.
          [keyOf(id), JSON.stringify({ step: level === 'high' ? HIGH : SCALED_STEPS.findIndex((step) => step.level === level), wait: 99, next: 1, room: false })],
        ]);
        const driver = new Driver(page, 'phone', id, view);
        await page.goto(`./#/jeu/${id}`);
        if (view) await driver.choose(view);
        await driver.start();
        const found = await page.evaluate(([frames, before, scene]) => new Promise<{ times: number[]; canvas: number[]; draws: number[] }>((resolve) => {
          const { draws, clock } = window as unknown as { draws: { scene: number; flat: number; gl: WebGL2RenderingContext | null }; clock(): number };
          const pixel = new Uint8Array(4);
          const kind = scene ? 'scene' : 'flat';
          const times: number[] = [];
          let [last, seen, drawn, solids, flats] = [0, 0, draws[kind], 0, 0];
          requestAnimationFrame(function tick() {
            const { gl } = draws;
            gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // waits for the picture: the page alone would go on without it
            const now = clock();
            if (draws[kind] > drawn) seen++; // a frame that shows the game
            drawn = draws[kind];
            if (seen === before) [solids, flats] = [draws.scene, draws.flat];
            if (seen > before) times.push(now - last);
            last = now;
            if (times.length < frames) return void requestAnimationFrame(tick);
            const { width, height } = document.querySelector('canvas')!;
            resolve({ times, canvas: [width, height], draws: [draws.scene - solids, draws.flat - flats].map((count) => Math.round(count / frames)) });
          });
        }), [FRAMES, BEFORE, solid] as const);
        const sorted = found.times.sort((a, b) => a - b);
        const round = (value: number) => +value.toFixed(1);
        mkdirSync(OUTPUT, { recursive: true });
        writeFileSync(join(OUTPUT, `cost-${name}-${level}.json`), JSON.stringify({
          canvas: found.canvas, draws: found.draws, mean: round(sorted.reduce((sum, time) => sum + time, 0) / sorted.length), fast: round(sorted[Math.floor(sorted.length / 10)]), median: round(sorted[sorted.length >> 1]), slow: round(sorted[Math.floor(sorted.length * 0.9)]),
        }));
      });
    }
  }
}
