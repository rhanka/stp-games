// The 2D renderer of a game on a plain array of pixels, for look.mjs.
import { readFont } from './font.mjs';

const FONTS = '/usr/share/fonts/truetype/liberation/LiberationSans-';
const fonts = {};
const fontOf = (weight) => (fonts[weight === 'normal' ? 'Regular' : 'Bold'] ??= readFont(`${FONTS}${weight === 'normal' ? 'Regular' : 'Bold'}.ttf`));
export const measure = (value, size, weight = 'normal') => [...value].reduce((sum, letter) => sum + fontOf(weight)(letter).wide, 0) * size;

/** `out`: red, green and blue from 0 to 1. `unit`: pixels for one unit of the view, whose corner is at `left`, `top` pixels. */
export function createPainter(out, wide, high, { left, top, unit, theme, view }) {
  let shown = 1;
  const put = (x0, y0, x1, y1, color, cover) => {
    const [r, g, b, a] = color;
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(high, Math.ceil(y1)); y++) for (let x = Math.max(0, Math.floor(x0)); x < Math.min(wide, Math.ceil(x1)); x++) {
      const c = cover(x + 0.5, y + 0.5) * a * shown;
      if (c <= 0) continue;
      const at = (y * wide + x) * 3;
      out[at] += (r - out[at]) * c;
      out[at + 1] += (g - out[at + 1]) * c;
      out[at + 2] += (b - out[at + 2]) * c;
    }
  };
  const X = (x) => left + x * unit, Y = (y) => top + y * unit;
  const near = (d) => Math.min(1, Math.max(0, 0.5 - d));
  const fill = (lines, color) => {
    const xs = lines.flat().map(([x]) => x), ys = lines.flat().map(([, y]) => y);
    if (xs.length === 0) return;
    const [x0, x1, y0, y1] = [Math.floor(Math.min(...xs)), Math.ceil(Math.max(...xs)), Math.floor(Math.min(...ys)), Math.ceil(Math.max(...ys))];
    const width = x1 - x0 + 1, cover = new Float32Array(width * (y1 - y0 + 1)), N = 4;
    for (let s = 0; s < (y1 - y0) * N; s++) {
      const y = y0 + (s + 0.5) / N, hits = [];
      for (const line of lines) for (let i = 0; i < line.length; i++) {
        const [ax, ay] = line[i], [bx, by] = line[(i + 1) % line.length];
        if ((ay <= y) !== (by <= y)) hits.push([ax + ((y - ay) / (by - ay)) * (bx - ax), by > ay ? 1 : -1]);
      }
      hits.sort((a, b) => a[0] - b[0]);
      let turn = 0;
      for (let i = 0; i + 1 < hits.length; i++) {
        turn += hits[i][1];
        if (turn === 0) continue;
        const [from, to] = [hits[i][0] - x0, hits[i + 1][0] - x0];
        for (let x = Math.floor(from); x < Math.ceil(to); x++) cover[Math.floor(s / N) * width + x] += Math.max(0, Math.min(to, x + 1) - Math.max(from, x)) / N;
      }
    }
    put(x0, y0, x1, y1, color, (x, y) => cover[(Math.floor(y) - y0) * width + Math.floor(x) - x0]);
  };
  return {
    theme, width: view.width, height: view.height, reducedMotion: false,
    opacity(value) { shown = value; },
    clear(color = theme.background) { put(X(0), Y(0), X(view.width), Y(view.height), color, () => 1); },
    rect(x, y, width, height, color, { radius = 0, rotation = 0, stroke } = {}) {
      const [cx, cy, hw, hh] = [X(x + width / 2), Y(y + height / 2), (width / 2) * unit, (height / 2) * unit];
      const r = Math.min(radius * unit, hw, hh), reach = rotation ? Math.hypot(hw, hh) : 0, [cos, sin] = [Math.cos(rotation), Math.sin(rotation)];
      put(cx - (reach || hw) - 1, cy - (reach || hh) - 1, cx + (reach || hw) + 1, cy + (reach || hh) + 1, color, (px, py) => {
        const [dx, dy] = [px - cx, py - cy];
        const [qx, qy] = [Math.abs(dx * cos + dy * sin) - hw + r, Math.abs(dy * cos - dx * sin) - hh + r];
        const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
        return stroke ? near(d) * near(-d - stroke * unit) : near(d);
      });
    },
    circle(cx, cy, radius, color, { stroke } = {}) {
      const [x, y, r] = [X(cx), Y(cy), radius * unit];
      put(x - r - 1, y - r - 1, x + r + 1, y + r + 1, color, (px, py) => { const d = Math.hypot(px - x, py - y) - r; return stroke ? near(d) * near(-d - stroke * unit) : near(d); });
    },
    line(x1, y1, x2, y2, width, color) {
      const [ax, ay, bx, by, r] = [X(x1), Y(y1), X(x2), Y(y2), (width / 2) * unit], [dx, dy] = [bx - ax, by - ay], long = dx * dx + dy * dy || 1;
      put(Math.min(ax, bx) - r - 1, Math.min(ay, by) - r - 1, Math.max(ax, bx) + r + 1, Math.max(ay, by) + r + 1, color, (px, py) => {
        const t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / long));
        return near(Math.hypot(px - ax - t * dx, py - ay - t * dy) - r);
      });
    },
    poly(points, color) { fill([Array.from({ length: points.length / 2 }, (_, i) => [X(points[2 * i]), Y(points[2 * i + 1])])], color); },
    text(value, x, y, size, color, { align = 'center', baseline = 'middle', weight = 'normal' } = {}) {
      const width = measure(value, size, weight);
      let at = align === 'left' ? x : align === 'right' ? x - width : x - width / 2;
      const foot = baseline === 'middle' ? y + size * 0.35 : baseline === 'top' ? y + size * 0.75 : y;
      const lines = [];
      for (const letter of value) {
        const glyph = fontOf(weight)(letter);
        for (const line of glyph.lines) lines.push(line.map(([gx, gy]) => [X(at + gx * size), Y(foot - gy * size)]));
        at += glyph.wide * size;
      }
      fill(lines, color);
    },
    measureText: (value, size, options) => measure(value, size, options?.weight),
  };
}
