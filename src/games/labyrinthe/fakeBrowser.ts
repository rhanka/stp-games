/** For tests only: the page, the canvas and the finger of the browser check, without a browser, around the real game. */
import { deflateSync } from 'node:zlib';
import { LONGEST_FRAME } from '../../../e2e/pace';
import type { FullRound, PlayFullRound } from '../../../e2e/play';
import { RoundEnded } from '../../../e2e/touch';
import type { GameInstance } from '../../core/contract';
import { createFixedStep } from '../../core/loop';
import { createTestContext, STEP, testTheme } from '../../core/testing';
import type { Color, Renderer } from '../../gl/types';
import type { Picture } from './eyes';
import module from './index';
import { VIEW } from './layout';

/** Width of the canvas on the phone of the browser check, in CSS pixels. */
export const WIDTH = 329;

/** `width` in pixels. There is no smoothing of the edges, and no text. */
export function createPainter(width: number): Renderer & { picture: Picture } {
  const scale = width / VIEW.width;
  const height = Math.round(VIEW.height * scale);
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
    ...VIEW,
    reducedMotion: false,
    opacity(value) {
      ink = value;
    },
    clear: (color = testTheme.background) => fill(0, 0, VIEW.width, VIEW.height, color),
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
 * is lost, the end is never shown, its panel tells another score, or the fifth touch is so slow that the round ends before it.
 */
export type Broken = 'turns' | 'stuck' | 'touches' | 'ends' | 'score' | 'late';

/** Plays one round with `play`. The script reads the time with `Date.now`: `setTime` has to set what it returns. */
export async function playWithout(play: PlayFullRound, rhythm: Rhythm, seed: number, setTime: (ms: number) => void, broken?: Broken) {
  let time = 0;
  setTime(time);
  let game: GameInstance | null = null;
  let touches = 0;
  let first: { x: number; y: number } | null = null;
  let owed = 0;
  const steps = createFixedStep(() => {
    if (!game?.outcome.value) game?.update(STEP);
  });
  /** Seconds that the frames gave to the game. */
  let played = 0;
  /** The time goes by, frame by frame: as in the browser, a slow frame makes the game slower, never jump. */
  const pass = (ms: number) => {
    setTime((time += ms));
    for (owed += ms; owed >= rhythm.frame; owed -= rhythm.frame) {
      steps.advance(rhythm.frame / 1000);
      played += Math.min(rhythm.frame / 1000, LONGEST_FRAME);
    }
  };
  const ended = () => broken !== 'ends' && !!game?.outcome.value;
  const painter = createPainter(WIDTH);
  const page = {
    evaluateHandle: async () => {
      const from = played;
      return {
        evaluate: async () => {
          pass(rhythm.query);
          return played - from;
        },
      };
    },
    locator: (selector: string) => ({
      isVisible: async () => {
        pass(rhythm.query);
        return selector === '.end' && ended();
      },
      textContent: async () => {
        const { score = 0, message = '' } = game!.outcome.value ?? {};
        if (selector === '.score') return `Score : ${game!.score!.value}`;
        return `${message} Score : ${broken === 'score' ? score + 1 : score}.`;
      },
      screenshot: async () => {
        pass(rhythm.picture / 2);
        game!.render(painter);
        const file = png(painter.picture);
        pass(rhythm.picture / 2);
        return file;
      },
    }),
    getByRole: (_role: string, { name }: { name: string }) => ({
      isVisible: async () => ended() && name === { won: 'Gagné', lost: 'Perdu', draw: '', finished: '' }[game!.outcome.value!.result],
    }),
    waitForTimeout: async (ms: number) => pass(ms),
  };
  const choices: string[] = [];
  const round: Pick<FullRound, 'choose' | 'start' | 'tap'> & { page: unknown } = {
    page,
    choose: async (label) => void choices.push(label),
    start: async () => {
      const options = { niveau: choices.includes('Facile') ? 'facile' : 'moyen', vue: choices.includes('2D') ? '2d' : '3d' };
      game = module.create(createTestContext({ seed, meta: module.meta, options }));
      pass(300);
    },
    tap: async (x, y) => {
      // The page takes a touch in the middle of the command: what comes before finds the canvas, what comes after checks the shield.
      pass(rhythm.touch / 2);
      touches++;
      if (broken === 'late' && touches === 5) for (let i = 0; i < 1000 && !ended(); i++) pass(100);
      // As the driver does.
      if (ended()) throw new RoundEnded();
      if (broken === 'turns' && touches > 1) return;
      if (broken === 'touches' && touches % 4 === 0) return;
      if (game!.outcome.value) return;
      const at = { x: x * VIEW.width, y: y * VIEW.height };
      first ??= at;
      const place = broken === 'stuck' ? first : at;
      game!.input({ type: 'pointer', phase: 'down', ...place });
      game!.input({ type: 'pointer', phase: 'up', ...place });
      pass(rhythm.touch / 2);
    },
  };
  let error = '';
  try {
    await play(round as unknown as FullRound);
  } catch (thrown) {
    error = (thrown as Error).message;
  }
  const outcome = (game as GameInstance | null)?.outcome.value;
  return { error, seconds: time / 1000, touches, result: outcome?.result, message: outcome?.message ?? '' };
}
