// Draws the PNG icons from public/icons/icon.svg with Node alone: `npm run icons`.
// It understands only what that file uses: <rect> with rx, <circle>, <polygon>, and #rrggbb fills.
import { readFileSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const directory = new URL('../public/icons/', import.meta.url);
const VIEW = 512;

/** `square` fills the whole image: the system cuts maskable and iOS icons to its own shape. */
const outputs = [
  { file: 'icon-48.png', size: 48 },
  { file: 'icon-192.png', size: 192 },
  { file: 'icon-512.png', size: 512 },
  { file: 'maskable-192.png', size: 192, square: true },
  { file: 'maskable-512.png', size: 512, square: true },
  { file: 'apple-touch-icon.png', size: 180, square: true },
];

function insidePolygon(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function parseShapes(svg) {
  const elements = [...svg.replace(/<!--.*?-->/gs, '').matchAll(/<([a-z]+)([^>]*?)\/?>/g)];
  return elements.filter(([, name]) => name !== 'svg').map(([, name, source]) => {
    const attributes = Object.fromEntries([...source.matchAll(/([a-z]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]));
    const number = (key) => Number(attributes[key] ?? 0);
    if (!/^#[0-9a-f]{6}$/i.test(attributes.fill)) throw new Error(`<${name}>: a #rrggbb fill is required`);
    const color = [1, 3, 5].map((at) => parseInt(attributes.fill.slice(at, at + 2), 16));
    if (name === 'circle') {
      const [cx, cy, r] = [number('cx'), number('cy'), number('r')];
      return { color, contains: (x, y) => Math.hypot(x - cx, y - cy) <= r };
    }
    if (name === 'rect') {
      const [halfWidth, halfHeight] = [number('width') / 2, number('height') / 2];
      const [cx, cy] = [number('x') + halfWidth, number('y') + halfHeight];
      const contains = (x, y, radius = number('rx')) => {
        const dx = Math.abs(x - cx) - halfWidth + radius;
        const dy = Math.abs(y - cy) - halfHeight + radius;
        return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) <= radius;
      };
      return { color, contains };
    }
    if (name === 'polygon') {
      const points = attributes.points.trim().split(/\s+/).map((point) => point.split(',').map(Number));
      return { color, contains: (x, y) => insidePolygon(points, x, y) };
    }
    throw new Error(`<${name}> is not supported`);
  });
}

function draw([background, ...shapes], size, square) {
  const samples = Math.max(4, Math.ceil(1024 / size));
  const pixels = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const sum = [0, 0, 0];
      let covered = 0;
      for (let s = 0; s < samples * samples; s++) {
        const x = ((px + ((s % samples) + 0.5) / samples) * VIEW) / size;
        const y = ((py + (Math.floor(s / samples) + 0.5) / samples) * VIEW) / size;
        const shape = shapes.findLast((candidate) => candidate.contains(x, y))
          ?? (square || background.contains(x, y) ? background : null);
        if (!shape) continue;
        covered++;
        shape.color.forEach((value, channel) => (sum[channel] += value));
      }
      if (covered === 0) continue;
      const at = (py * size + px) * 4;
      sum.forEach((value, channel) => (pixels[at + channel] = Math.round(value / covered)));
      pixels[at + 3] = Math.round((covered / samples ** 2) * 255);
    }
  }
  return pixels;
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const result = Buffer.alloc(body.length + 8);
  result.writeUInt32BE(data.length, 0);
  body.copy(result, 4);
  result.writeUInt32BE(crc32(body), body.length + 4);
  return result;
}

function encodePng(pixels, size) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6], 8); // 8 bits per channel, RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1)); // each row starts with filter 0
  for (let y = 0; y < size; y++) pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([
    Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const shapes = parseShapes(readFileSync(new URL('icon.svg', directory), 'utf8'));
for (const { file, size, square = false } of outputs) {
  const png = encodePng(draw(shapes, size, square), size);
  writeFileSync(new URL(file, directory), png);
  console.log(`${file}: ${size} x ${size}, ${png.length} bytes`);
}
