// Reads the PNG screenshots of Chromium, so that the checks see what the player sees.
// Reading the WebGL canvas from the page would not work: its buffer is cleared after each frame.
import { inflateSync } from 'node:zlib';

export interface Pixels {
  width: number;
  height: number;
  /** Bytes per pixel: 3 (RGB) or 4 (RGBA). */
  channels: number;
  data: Uint8Array;
}

/** Decodes an 8-bit, non-interlaced RGB or RGBA image: the only kinds Chromium writes. */
export function decodePng(file: Buffer): Pixels {
  let width = 0;
  let height = 0;
  let channels = 0;
  const compressed: Buffer[] = [];
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at);
    const type = file.toString('latin1', at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      channels = { 2: 3, 6: 4 }[body[9]] ?? 0;
      if (body[8] !== 8 || channels === 0 || body[12] !== 0) throw new Error('Unsupported PNG format');
    } else if (type === 'IDAT') {
      compressed.push(body);
    }
    at += length + 12;
  }

  const raw = inflateSync(Buffer.concat(compressed));
  const stride = width * channels;
  const data = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const source = y * (stride + 1) + 1;
    const row = y * stride;
    for (let i = 0; i < stride; i++) {
      const left = i >= channels ? data[row + i - channels] : 0;
      const up = y > 0 ? data[row + i - stride] : 0;
      const corner = i >= channels && y > 0 ? data[row + i - stride - channels] : 0;
      data[row + i] = raw[source + i] + predict(filter, left, up, corner);
    }
  }
  return { width, height, channels, data };
}

function predict(filter: number, left: number, up: number, corner: number): number {
  if (filter === 0) return 0;
  if (filter === 1) return left;
  if (filter === 2) return up;
  if (filter === 3) return (left + up) >> 1;
  const estimate = left + up - corner;
  const toLeft = Math.abs(estimate - left);
  const toUp = Math.abs(estimate - up);
  const toCorner = Math.abs(estimate - corner);
  if (toLeft <= toUp && toLeft <= toCorner) return left;
  return toUp <= toCorner ? up : corner;
}

/** A part of an image. The area is given in shares of its size, from 0 to 1. */
export function crop({ width, height, channels, data }: Pixels, area: { x: number; y: number; width: number; height: number }): Pixels {
  const left = Math.round(area.x * width);
  const top = Math.round(area.y * height);
  const wide = Math.min(width, Math.round((area.x + area.width) * width)) - left;
  const tall = Math.min(height, Math.round((area.y + area.height) * height)) - top;
  const part = new Uint8Array(wide * tall * channels);
  for (let y = 0; y < tall; y++) {
    const from = ((top + y) * width + left) * channels;
    part.set(data.subarray(from, from + wide * channels), y * wide * channels);
  }
  return { width: wide, height: tall, channels, data: part };
}

/** Leaves out the edge of the canvas, where the focus ring comes and goes. */
const EDGE = 8;

function* inside({ width, height, channels }: Pixels) {
  for (let y = EDGE; y < height - EDGE; y++) {
    for (let x = EDGE; x < width - EDGE; x++) yield (y * width + x) * channels;
  }
}

/** Share of the pixels, from 0 to 1, that do not have the most common colour. 0 is a blank image. */
export function drawnShare(pixels: Pixels): number {
  const { data } = pixels;
  const counts = new Map<number, number>();
  let total = 0;
  let most = 0;
  for (const i of inside(pixels)) {
    const colour = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    const count = (counts.get(colour) ?? 0) + 1;
    counts.set(colour, count);
    most = Math.max(most, count);
    total++;
  }
  return total === 0 ? 0 : 1 - most / total;
}

/** Number of pixels that changed visibly between two images of the same canvas. */
export function changedPixels(a: Pixels, b: Pixels): number {
  if (a.width !== b.width || a.height !== b.height || a.channels !== b.channels) return Infinity;
  const first = a.data;
  const second = b.data;
  let changed = 0;
  for (const i of inside(a)) {
    if (Math.abs(first[i] - second[i]) > 16 ||
        Math.abs(first[i + 1] - second[i + 1]) > 16 ||
        Math.abs(first[i + 2] - second[i + 2]) > 16) changed++;
  }
  return changed;
}
