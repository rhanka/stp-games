/**
 * The page of the path: stones that wind through the worlds, each with what it gives, and under them the three missions of now.
 * The hero stands on the last stone it has reached; the pebbles towards the next one fill up as it plays.
 */
import type { Renderer, Theme } from '../../gl/types';
import { approach, createPerspectiveCamera } from '../../gl3d/camera';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { drawModel, type Model, paint } from './art/model';
import { build, type Look } from './art/twin';
import type { Gifts } from './gifts';
import { type Layout, MISSION_HEIGHT, MISSION_ROWS, sceneIn, STRIP, UPRIGHT, VIEW } from './layout';
import { isDone, missionOf, SHOWN } from './missions';
import { PATH, PRINTS, stepsDone } from './path';
import { drawBar, drawFocus, drawPiece, drawTable, LABEL_LEFT, LABEL_RIGHT, piecesOf, TITLE } from './pieces';
import type { Progress } from './progress';
import { nameOf, type Texts } from './texts';
import { createTones, type Tones } from './tones';
import { PATH_WORLD_IDS } from './worlds/ids';
import { knownWorld, knownWorlds } from './worlds/known';

/** Metres between two stones. */
const STEP = 1.25;
/** Stones drawn on each side of the middle of the picture. */
const REACH = 4;
const PEBBLES = 4;
const placeX = (step: number) => step * STEP;
const placeZ = (step: number) => Math.sin(step * 0.95) * 0.42;
/** World of a stone. */
const worldAt = (step: number) => Math.min(PATH_WORLD_IDS.length - 1, Math.max(0, Math.floor((step / PATH.length) * PATH_WORLD_IDS.length)));

const RING = { stroke: 2.5 };
const THIN = { stroke: 1.5 };
const LEFT = { align: 'left' } as const;

/** Two feet, for the footprints. */
export function drawPrint(r: Renderer, x: number, y: number, color: Theme['text']): void {
  r.circle(x - 3.4, y + 2.4, 2.9, color);
  r.circle(x - 4.6, y - 2.4, 1.5, color);
  r.circle(x + 3.6, y - 0.6, 2.9, color);
  r.circle(x + 2.6, y - 5.4, 1.5, color);
}

export interface PathPage {
  fit(layout: Layout): void;
  /** Place of the mission that the keys have reached, or -1. */
  focus: number;
  /** Reads the missions again after a change. */
  refresh(): void;
  update(dt: number): void;
  draw3d(r3: Renderer3D, drawHero: (r3: Renderer3D, size: number) => void): void;
  drawFlat(r: Renderer, clock: number, drawHero: (x: number, y: number, cube: number) => void): void;
  /** Card and missions, over both views. */
  drawOver(r: Renderer): void;
}

export function createPathPage(look: Look, texts: Texts, progress: () => Progress, gifts: Gifts): PathPage {
  const { prints } = progress();
  const done = stepsDone(prints);
  const before = done > 0 ? PATH[done - 1].at : 0;
  const next = done < PATH.length ? PATH[done] : null;
  const share = next ? (prints - before) / (next.at - before) : 1;
  const title = next ? `${texts.kinds[next.reward.type]} : ${nameOf(texts, next.reward)}` : texts.pathDone;
  const line = texts.step(Math.min(done + 1, PATH.length), PATH.length);
  const left = next ? texts.left(next.at - prints) : '';
  const middle = Math.min(PATH.length - 2, done + 0.6);
  let clock = 0;
  let at = Math.max(-0.5, middle - 2.5);
  const cameraFor = (layout: Layout) => createPerspectiveCamera(layout, { area: sceneIn(layout, STRIP), target: [0, 0.32, 0], distance: 5.4, pitch: 0.6, fov: 0.42 });
  let camera = cameraFor(UPRIGHT);
  /** More of them on each side, in a wide box: the way goes on to its edges. */
  let more = 0;
  let theme: Theme | null = null;
  /** Those that the page was painted with: the others can come while it is shown. */
  let painted = knownWorlds();
  let tones: Tones[] = [];
  let scene: SceneLook = {};
  /** Three things of each world, along the way. */
  let decor: Model[][] = [];
  let rows: { name: string; count: string; share: number; done: boolean }[] = [];
  const gain = `+${PRINTS.mission}`;
  const refresh = () => {
    const { missions } = progress();
    rows = missions.active.map((id) => {
      const goal = missionOf(id)?.goal ?? 1;
      const count = missions.counts[id] ?? 0;
      return { name: texts.missions[id], count: `${count}/${goal}`, share: count / goal, done: isDone(missions, id) };
    });
  };
  refresh();

  const useTheme = (now: Theme) => {
    theme = now;
    painted = knownWorlds();
    const worlds = PATH_WORLD_IDS.map(knownWorld);
    gifts.forget();
    tones = worlds.map((data) => createTones(data, now, look === 'pixels'));
    decor = worlds.map((data, i) => [data.blocks[1], data.blocks[2], data.blocks[3]].map((prop) => {
      const model = build(prop, look);
      paint(model, tones[i].colorOf);
      return model;
    }));
    const { light } = worlds[worldAt(done)];
    scene = { background: tones[worldAt(done)].sky, light: light.sun, ambient: light.ambient, shadow: tones[worldAt(done)].shadow, sharp: look === 'pixels', whole: more > 0 };
  };

  const page: PathPage = {
    focus: -1,
    refresh,
    fit(layout) {
      camera = cameraFor(layout);
      more = layout.wide ? Math.ceil(layout.camp.left / layout.camp.zoom / 66) + 1 : 0;
      theme = null;
    },
    update(dt) {
      clock += dt;
      at = approach(at, middle, 3, dt);
    },
    draw3d(r3, drawHero) {
      if (theme !== r3.theme || painted !== knownWorlds()) useTheme(r3.theme);
      const still = r3.reducedMotion;
      const eye = still ? middle : at;
      camera.moveTo(placeX(eye), 0.32, 0);
      r3.begin(camera, scene);
      const first = Math.floor(eye) - REACH - more;
      for (let step = first; step <= first + (REACH + more) * 2 + 1; step++) {
        const x = placeX(step);
        const { ground, bank } = tones[worldAt(step)];
        const { base, other } = ground.meadow;
        r3.box(x, -0.1, 0, STEP, 0.2, 3.1, base);
        r3.box(x, -0.35, 0, STEP, 0.3, 3.1, bank);
        r3.box(x, 0.002, step % 2 === 0 ? -0.9 : 0.9, STEP * 0.5, 0.006, 0.8, other);
        r3.box(x, -0.28, 2.3, STEP, 0.02, 1.5, ground.stream.base);
        r3.box(x, -0.28, -3.3, STEP, 0.02, 3.5, ground.stream.base);
        const thing = decor[worldAt(step)][((step % 3) + 3) % 3];
        r3.shadow(x + STEP * 0.5, 0.012, -1.02, 0.7, 0.6);
        r3.push();
        r3.translate(x + STEP * 0.45, 0, -1.08);
        r3.scale(0.78);
        drawModel(r3, thing);
        r3.pop();
        if (step < -1 || step >= PATH.length) continue;
        const z = placeZ(step);
        const open = step < done;
        const stone = step === done ? piecesOf(r3.theme).gold : open ? tones[worldAt(step)].specks.star : ground.path.base;
        r3.cylinder(x, 0.03, z, 0.46, 0.06, ground.path.side);
        r3.cylinder(x, 0.065, z, 0.38, 0.05, stone);
        // Pebbles towards the next stone.
        if (step + 1 < PATH.length) {
          for (let i = 1; i <= PEBBLES; i++) {
            const t = 0.3 + (0.4 * (i - 1)) / (PEBBLES - 1);
            const full = step + 1 < done || (step + 1 === done && i <= Math.floor(share * (PEBBLES + 0.001)));
            r3.cylinder(x + STEP * t, 0.02, placeZ(step) + (placeZ(step + 1) - placeZ(step)) * t + (i % 2 === 0 ? 0.06 : -0.06), 0.055, 0.04, full ? piecesOf(r3.theme).gold : ground.path.side);
          }
        }
        r3.push();
        r3.translate(x, 0.09, z);
        if (step === done - 1) {
          drawHero(r3, 0.62);
        } else if (step >= 0) {
          // The next one floats a little, so that the eye finds it.
          if (step === done) r3.translate(0, still ? 0.05 : 0.07 + Math.sin(clock * 2.4) * 0.04, 0);
          gifts.draw3d(r3, step, open || step === done, step === done && !still ? -0.9 + Math.sin(clock * 0.8) * 0.5 : -0.9, still ? 0 : clock);
        }
        r3.pop();
      }
    },
    drawFlat(r, now, drawHero) {
      if (theme !== r.theme || painted !== knownWorlds()) useTheme(r.theme);
      const eye = r.reducedMotion ? middle : at;
      const first = Math.floor(eye) - 3 - more;
      const last = first + 7 + 2 * more;
      const wide = 66;
      for (let step = first; step <= last; step++) {
        const x = VIEW.width / 2 + (step - eye) * wide;
        r.rect(x - wide / 2, STRIP.y, wide + 1, STRIP.height, tones[worldAt(step)].ground.meadow.base);
      }
      for (let step = Math.max(-1, first); step <= Math.min(PATH.length - 1, last); step++) {
        const x = VIEW.width / 2 + (step - eye) * wide;
        const y = STRIP.y + 88 + Math.sin(step * 0.95) * 11;
        const { ground, specks } = tones[worldAt(step)];
        const open = step < done;
        if (step + 1 < PATH.length) {
          const ahead = STRIP.y + 88 + Math.sin((step + 1) * 0.95) * 11;
          for (let i = 1; i <= PEBBLES; i++) {
            const t = 0.32 + (0.36 * (i - 1)) / (PEBBLES - 1);
            const full = step + 1 < done || (step + 1 === done && i <= Math.floor(share * (PEBBLES + 0.001)));
            r.circle(x + wide * t, y + (ahead - y) * t, 3, full ? piecesOf(r.theme).gold : ground.path.side);
          }
        }
        r.circle(x, y, 20, ground.path.side);
        r.circle(x, y, 16.5, step === done ? piecesOf(r.theme).gold : open ? specks.star : ground.path.base);
        if (step === done - 1) drawHero(x, y + 5, 5);
        else if (step >= 0) gifts.draw(r, step, open || step === done, x, y + 5, 4.4, r.reducedMotion ? 0 : now);
      }
    },
    drawOver(r) {
      const pieces = piecesOf(r.theme);
      r.text(title, VIEW.width / 2, 30, r.measureText(title, 20, TITLE) > VIEW.width - 60 ? 16 : 20, pieces.text, TITLE);
      r.text(line, 36, 54, 14.5, pieces.soft, LEFT);
      if (next) {
        r.text(left, VIEW.width - 54, 54, 15, pieces.text, LABEL_RIGHT);
        drawPrint(r, VIEW.width - 42, 54, pieces.text);
      }
      drawBar(r, 36, 68, VIEW.width - 72, share);
      drawTable(r, STRIP.y + STRIP.height, VIEW.width, VIEW.height);
      for (let place = 0; place < SHOWN; place++) {
        const box = MISSION_ROWS[place];
        const { x, y, width } = box;
        const row = rows[place];
        if (place === page.focus) drawFocus(r, box);
        const middle = drawPiece(r, box, 'ivory', false, 3, 11);
        r.text(row.name, x + 12, y + 13.5, 14.5, pieces.text, LEFT);
        drawBar(r, x + 12, y + 26.5, 150, row.share, row.done);
        r.text(row.count, x + 170, y + 30.5, 14, pieces.text, LABEL_LEFT);
        r.text(gain, x + 246, y + 30.5, 14, pieces.soft, LABEL_RIGHT);
        drawPrint(r, x + 257, y + 31.5, pieces.soft);
        const cx = x + width - 25;
        if (row.done) {
          r.circle(cx, middle, 13, pieces.success);
          r.line(cx - 6, middle, cx - 1.5, middle + 5, 3, pieces.line);
          r.line(cx - 1.5, middle + 5, cx + 6.5, middle - 5, 3, pieces.line);
        } else {
          // Another one: a counter of its own, with a ring and the head of an arrow.
          r.circle(cx, middle + 2, 16, pieces.edge);
          r.circle(cx, middle - 1, 16, pieces.plain);
          r.circle(cx, middle - 1, 16, pieces.ring, THIN);
          r.circle(cx, middle - 1, 8, pieces.text, RING);
          r.rect(cx + 2, middle - 11, 8, 7, pieces.plain);
          r.poly(HEADS[place], pieces.text);
        }
      }
    },
  };
  return page;
}

const HEADS = MISSION_ROWS.map(({ x, y, width }) => {
  const cx = x + width - 25;
  const cy = y + (MISSION_HEIGHT - 6) / 2 - 1;
  return [cx + 0.5, cy - 12, cx + 0.5, cy - 3, cx + 7, cy - 7.5];
});
