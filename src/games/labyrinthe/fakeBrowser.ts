/** For tests only: the page, the canvas and the finger of the browser check, without a browser, around the real game. */
import { deflateSync } from 'node:zlib';
import type { FullRound, PlayFullRound } from '../../../e2e/play';
import type { GameInstance } from '../../core/contract';
import { createFixedStep } from '../../core/loop';
import { createTestContext, STEP, testTheme } from '../../core/testing';
import type { Color, Renderer } from '../../gl/types';
import type { MutableVec3 } from '../../gl3d/types';
import { project } from '../../gl3d/picking';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { Picture } from './eyes';
import module from './index';
import { placeWide } from '../../shell/placeBoard';
import { cellCentre, layoutFor, mazeLayout, UPRIGHT, VIEW, type Layout } from './layout';
import { LEVELS } from './rules';
import { paletteFor } from './view';
import { gardenCamera, LIGHT_HEIGHT } from './view3d';

/** Width of the canvas on the phone of the browser check, in CSS pixels. */
export const WIDTH = 329;
/** The stage of a tablet of 1280 x 800 held flat. */
const FLAT = { width: 1256, height: 776 };

/** `width` in pixels. There is no smoothing of the edges, and no text. */
export function createPainter(width: number, box: Pick<Layout, 'width' | 'height'> = VIEW): Renderer & { picture: Picture } {
  const scale = width / box.width;
  const height = Math.round(box.height * scale);
  const channels = 3;
  const data = new Uint8Array(width * height * channels);

  let ink = 1;

  /** Paints the pixels of a box, in logical units, whose centre is `inside`. */
  const fill = (x0: number, y0: number, x1: number, y1: number, color: Color, inside?: (x: number, y: number) => boolean) => {
    const alpha = color[3] * ink;
    const [r, g, b] = [color[0] * 255, color[1] * 255, color[2] * 255];
    const lastX = Math.min(width - 1, Math.ceil(x1 * scale));
    const lastY = Math.min(height - 1, Math.ceil(y1 * scale));
    for (let py = Math.max(0, Math.floor(y0 * scale)); py <= lastY; py++) {
      const y = (py + 0.5) / scale;
      if (y < y0 || y > y1) continue;
      for (let px = Math.max(0, Math.floor(x0 * scale)); px <= lastX; px++) {
        const x = (px + 0.5) / scale;
        if (x < x0 || x > x1 || (inside && !inside(x, y))) continue;
        const at = (py * width + px) * channels;
        data[at] += (r - data[at]) * alpha;
        data[at + 1] += (g - data[at + 1]) * alpha;
        data[at + 2] += (b - data[at + 2]) * alpha;
      }
    }
  };

  return {
    picture: { width, height, channels, data },
    theme: testTheme,
    width: box.width,
    height: box.height,
    reducedMotion: false,
    opacity(value) {
      ink = value;
    },
    clear: (color = testTheme.background) => fill(0, 0, box.width, box.height, color),
    rect(x, y, w, h, color, { radius = 0, stroke = 0 } = {}) {
      const within = (px: number, py: number, inset: number) => {
        const corner = Math.max(0, radius - inset);
        const dx = Math.max(x + inset + corner - px, px - (x + w - inset - corner), 0);
        const dy = Math.max(y + inset + corner - py, py - (y + h - inset - corner), 0);
        return Math.hypot(dx, dy) <= corner;
      };
      fill(x, y, x + w, y + h, color, radius || stroke ? (px, py) => within(px, py, 0) && !(stroke && within(px, py, stroke)) : undefined);
    },
    circle(cx, cy, radius, color, { stroke = 0 } = {}) {
      const hole = stroke ? radius - stroke : -1;
      fill(cx - radius, cy - radius, cx + radius, cy + radius, color, (x, y) => {
        const distance = Math.hypot(x - cx, y - cy);
        return distance <= radius && distance >= hole;
      });
    },
    line(x1, y1, x2, y2, thickness, color) {
      const half = thickness / 2;
      const [dx, dy] = [x2 - x1, y2 - y1];
      const length = dx * dx + dy * dy || 1;
      fill(Math.min(x1, x2) - half, Math.min(y1, y2) - half, Math.max(x1, x2) + half, Math.max(y1, y2) + half, color, (x, y) => {
        const t = Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / length));
        return Math.hypot(x - x1 - t * dx, y - y1 - t * dy) <= half;
      });
    },
    poly(points, color) {
      const xs = points.filter((_, i) => i % 2 === 0);
      const ys = points.filter((_, i) => i % 2 === 1);
      fill(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), color, (x, y) => {
        let side = 0;
        for (let i = 0; i < xs.length; i++) {
          const j = (i + 1) % xs.length;
          const turn = Math.sign((xs[j] - xs[i]) * (y - ys[i]) - (ys[j] - ys[i]) * (x - xs[i]));
          if (turn !== 0 && side !== 0 && turn !== side) return false;
          side ||= turn;
        }
        return true;
      });
    },
    text() {},
    measureText: (value, size) => value.length * size * 0.55,
  };
}

/** The boxes of the 3D view, the furthest first, with the shades of their sides; the other shapes are discs. */
function paint3d(game: GameInstance, painter: Renderer, reducedMotion: boolean, room: Layout) {
  const camera = gardenCamera(LEVELS.facile.cols, LEVELS.facile.rows, room);
  painter.clear();
  const point: MutableVec3 = [0, 0, 0];
  const shapes = createRecordingRenderer3D({ width: room.width, height: room.height, reducedMotion }).record(game).shapes();
  const top = ({ position, size }: (typeof shapes)[number]) => position[1] + size[1] / 2;
  // What lies flat on the ground comes before all that stands on it.
  const flat = (shape: (typeof shapes)[number]) => top(shape) < 0.05;
  shapes.sort((a, b) => Number(flat(b)) - Number(flat(a)) || (flat(a) ? top(a) - top(b) : a.position[2] - b.position[2] || top(a) - top(b)));
  for (const { shape, position: [x, y, z], size: [w, h, d], up, color } of shapes) {
    const face = (corners: [number, number, number][], light: number) => painter.poly(corners.flatMap(([dx, dy, dz]) => {
      project(camera, x + (dx * w) / 2, y + (dy * h) / 2, z + (dz * d) / 2, point);
      return [point[0], point[1]];
    }), [color[0] * light, color[1] * light, color[2] * light, color[3]]);
    if (shape === 'box') {
      face([[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]], 1);
      face([[-1, 1, 1], [1, 1, 1], [1, -1, 1], [-1, -1, 1]], 0.6);
    } else {
      project(camera, x, y, z, point);
      const [cx, cy] = point;
      // With the scale of its groups: a wing is a unit mesh made smaller.
      project(camera, x + (w * Math.hypot(...up)) / 2, y, z, point);
      const radius = Math.abs(point[0] - cx);
      if (shape !== 'halo') painter.circle(cx, cy, radius, color);
      // It fades to its edge, as in the shader.
      else for (let i = 8; i > 0; i--) painter.circle(cx, cy, (radius * i) / 8, [color[0], color[1], color[2], (color[3] * (2 * (8 - i) + 1)) / 64]);
    }
  }
}

/** The kind of file Chromium writes, not compressed. */
function png({ width, height, channels, data }: Picture): Buffer {
  const chunk = (type: string, body: Uint8Array) => {
    const head = Buffer.alloc(8);
    head.writeUInt32BE(body.length);
    head.write(type, 4, 'latin1');
    return Buffer.concat([head, body, Buffer.alloc(4)]); // decodePng does not read the checksum
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header.set([8, 2], 8);
  const stride = width * channels;
  const rows = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) rows.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  return Buffer.concat([Buffer.alloc(8), chunk('IHDR', header), chunk('IDAT', deflateSync(rows, { level: 0 }))]);
}

/** Milliseconds of each command of the browser, and of a frame of the game. */
export interface Rhythm { query: number; picture: number; touch: number; frame: number }
/**
 * What can go wrong around the game: only the first touch arrives, every touch falls where the first one did, one touch in four
 * is lost, the end is never shown, its panel or the page tells another score, the garden drawn is another one, its lights are never drawn
 * or never go out, the fifth touch is so slow that the round ends before it, or one touch falls on a button that lies over the arrows.
 */
export type Broken = 'unlit' | 'lit' | 'turns' | 'stuck' | 'touches' | 'ends' | 'panel' | 'score' | 'garden' | 'late' | 'beside';

export interface Played {
  rhythm: Rhythm;
  /** The seed of the test. The page has started `earlier` rounds before this one. */
  seed: number;
  earlier?: number;
  /** The view shown, whatever the script chooses. */
  view?: '2d' | '3d';
  /** For a player who asks for less motion, as in the ergonomics checker. */
  reducedMotion?: boolean;
  /** On a tablet held flat, with its wide box. */
  flat?: boolean;
  broken?: Broken;
  /** Which touch falls `beside`. */
  beside?: number;
}

/** Plays one round with `play`. The script reads the time with `Date.now`: `setTime` has to set what it returns. */
export async function playWithout(play: PlayFullRound, { rhythm, seed, earlier = 0, view = '2d', reducedMotion = false, flat = false, broken, beside }: Played, setTime: (ms: number) => void) {
  const { shape } = placeWide(FLAT, VIEW.height);
  const room = flat ? layoutFor(shape) : UPRIGHT;
  /** Of the box, in CSS pixels. */
  const box = { x: 0, y: 0, ...(flat ? FLAT : VIEW) };
  const open = (init: Parameters<typeof createTestContext>[0]) => {
    const made = module.create(createTestContext(init));
    if (flat) made.fit!(shape);
    return made;
  };
  let time = 0;
  setTime(time);
  let game: GameInstance | null = null;
  let touches = 0;
  let first: { x: number; y: number } | null = null;
  let owed = 0;
  const steps = createFixedStep(() => {
    if (!game?.outcome.value) game?.update(STEP);
  });
  /** What the script runs in the page works here for real, with these. */
  let frames: ((now: number) => void)[] = [];
  const heard = new Map<string, ((event: unknown) => void)[]>();
  /** An event of the page, for each one that listens in turn until one stops it. Returns whether it came through. */
  const send = (type: string, init: object) => {
    let through = true;
    const event = { type, cancelable: true, preventDefault() {}, stopImmediatePropagation: () => void (through = false), ...init };
    for (const run of [...(heard.get(type) ?? [])]) if (through) run(event);
    return through;
  };
  const canvas = { localName: 'canvas', textContent: '', contains: (other: unknown) => other === canvas };
  const button = { localName: 'button', textContent: 'Tourner' };
  const panel = { localName: 'section', textContent: 'Gagné !' };
  const ended = () => broken !== 'ends' && !!game?.outcome.value;
  /** What is not here is not in the page. */
  const elements: Partial<Record<string, () => object | null>> = {
    '.score': () => ({ textContent: `Score : ${(game?.score.value ?? 0) + (broken === 'score' && time > 5000 ? 1 : 0)}` }),
    '.end': () => (ended() ? panel : null),
    '.play-ended': () => (ended() ? panel : null),
    '.stage canvas': () => canvas,
    '.stage .board': () => ({ getBoundingClientRect: () => box }),
  };
  const globals = {
    requestAnimationFrame: (run: (now: number) => void) => frames.push(run),
    window: {
      addEventListener: (type: string, run: (event: unknown) => void) => void heard.set(type, [...(heard.get(type) ?? []), run]),
      removeEventListener: (type: string, run: (event: unknown) => void) => void heard.set(type, (heard.get(type) ?? []).filter((one) => one !== run)),
    },
    document: { querySelector: (selector: string) => elements[selector]?.() ?? null },
    performance: { now: () => time },
  };
  const usual = Object.fromEntries(Object.keys(globals).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const [name, value] of Object.entries(globals)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

  /** The time goes by, frame by frame: as in the browser, a slow frame makes the game slower, never jump. */
  const pass = (ms: number) => {
    const until = time + ms;
    for (owed += ms; owed >= rhythm.frame; ) {
      owed -= rhythm.frame;
      setTime((time = until - owed));
      steps.advance(rhythm.frame / 1000);
      const due = frames;
      frames = [];
      for (const run of due) run(time);
    }
    setTime((time = until));
  };
  const painter = createPainter(flat ? FLAT.width / 2 : WIDTH, room);
  const touch = async (x: number, y: number) => {
    // The page takes a touch in the middle of the command.
    pass(rhythm.touch / 2);
    touches++;
    if (broken === 'late' && touches === 5) for (let i = 0; i < 1000 && !ended(); i++) pass(100);
    if (broken === 'touches' && touches % 4 === 0) return;
    const at = { x: x * room.width, y: y * room.height };
    first ??= at;
    const place = broken === 'stuck' ? first : at;
    const target = ended() ? panel : broken === 'beside' && touches === beside ? button : canvas;
    // The shield of e2e/touch.ts, for real, stops what falls beside the canvas, and all that comes after it.
    const [down, , up] = ['pointerdown', 'touchstart', 'pointerup', 'touchend'].map((type) => send(type, { target, clientX: (place.x / room.width) * box.width, clientY: (place.y / room.height) * box.height }));
    if (target === canvas && !game!.outcome.value && !(broken === 'turns' && touches > 1)) {
      if (down) game!.input({ type: 'pointer', phase: 'down', ...place });
      if (up) game!.input({ type: 'pointer', phase: 'up', ...place });
    }
    pass(rhythm.touch / 2);
    send('click', { target: ended() ? panel : target });
  };
  const page = {
    evaluateHandle: async (make: (arg: unknown) => unknown, arg: unknown) => {
      const handle = make(arg);
      pass(rhythm.query);
      return {
        evaluate: async (ask: (made: unknown) => unknown) => {
          pass(rhythm.query / 2);
          const answer = ask(handle);
          pass(rhythm.query / 2);
          return answer;
        },
      };
    },
    locator: () => ({
      boundingBox: async () => box,
      textContent: async () => {
        const { score = 0, message = '' } = game!.outcome.value ?? {};
        return `${message} Score : ${broken === 'panel' ? score + 1 : score}.`;
      },
      screenshot: async () => {
        pass(rhythm.picture / 2);
        const shown = broken === 'garden' ? open({ seed: seed + 1e6, meta: module.meta, options: { vue: view } }) : game!;
        if (view === '3d') paint3d(shown, painter, reducedMotion, room);
        shown.render({ ...painter, reducedMotion });
        if (broken === 'unlit' || broken === 'lit') {
          const { cols, rows } = LEVELS.facile;
          for (let cell = 0; cell < cols * rows; cell++) {
            const [col, row] = [cell % cols, Math.floor(cell / cols)];
            const point: MutableVec3 = [0, 0, 0];
            if (view === '3d') project(gardenCamera(cols, rows, room), col - (cols - 1) / 2, LIGHT_HEIGHT, row - (rows - 1) / 2, point);
            const { x, y } = view === '3d' ? { x: point[0], y: point[1] } : cellCentre(mazeLayout(cols, rows, room), col, row);
            painter.circle(x, y, 13, paletteFor(testTheme)[broken === 'lit' ? 'glow' : 'path']);
          }
        }
        const file = png(painter.picture);
        pass(rhythm.picture / 2);
        return file;
      },
    }),
    getByRole: (_role: string, { name }: { name: string }) => ({
      isVisible: async () => ended() && name === { won: 'Gagné !', lost: 'Pas cette fois', draw: '', finished: '' }[game!.outcome.value!.result],
    }),
    waitForTimeout: async (ms: number) => pass(ms),
    evaluate: async (run: (argument: unknown) => unknown, argument: unknown) => {
      const answer = run(argument);
      // It can wait for a frame.
      pass(Math.max(rhythm.query, 2 * rhythm.frame));
      return answer;
    },
    touchscreen: { tap: (x: number, y: number) => touch((x - box.x) / box.width, (y - box.y) / box.height) },
    keyboard: {
      press: async (code: string) => {
        pass(rhythm.query / 2);
        for (const run of heard.get('keydown') ?? []) run({ code });
        const action = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[code] as 'up';
        for (const phase of ['down', 'up'] as const) game!.input({ type: 'action', action, phase });
        pass(rhythm.query / 2);
      },
    },
  };
  const round: Pick<FullRound, 'choose' | 'start'> & { page: unknown } = {
    page,
    choose: async () => {},
    start: async () => {
      game = open({ seed: seed + earlier, meta: module.meta, options: { niveau: 'facile', vue: view } });
      pass(300);
    },
  };
  let error = '';
  try {
    await play(round as unknown as FullRound);
  } catch (thrown) {
    error = (thrown as Error).message;
  } finally {
    for (const [name, descriptor] of Object.entries(usual)) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete (globalThis as Record<string, unknown>)[name];
    }
  }
  const outcome = (game as GameInstance | null)?.outcome.value;
  return { error, seconds: time / 1000, touches, result: outcome?.result, message: outcome?.message ?? '' };
}
