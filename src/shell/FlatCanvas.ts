import type { BoxOnCanvas, GLRendererInit } from '../gl/renderer';
import type { CircleOptions, Color, RectOptions, Renderer, TextOptions, Theme } from '../gl/types';

const css = ([r, g, b, a]: Color) => `rgba(${r * 255},${g * 255},${b * 255},${a})`;

/** The small drawings of a showcase and its flat round on devices without WebGL2. */
export class FlatCanvas implements Renderer {
  private ctx: CanvasRenderingContext2D;
  theme: Theme;
  width: number;
  height: number;
  reducedMotion: boolean;
  pixels = 1;
  level = undefined;

  constructor(canvas: HTMLCanvasElement, init: Pick<GLRendererInit, 'theme' | 'view' | 'reducedMotion'>) {
    this.ctx = canvas.getContext('2d')!;
    this.theme = init.theme;
    this.width = init.view.width;
    this.height = init.view.height;
    this.reducedMotion = init.reducedMotion;
  }
  setView({ width, height }: { width: number; height: number }) {
    this.width = width;
    this.height = height;
  }
  resize(w: number, h: number, ratio: number, box?: BoxOnCanvas) {
    const { canvas } = this.ctx;
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    this.pixels = (box?.width ?? w) / this.width;
    const scale = this.pixels * ratio;
    this.ctx.setTransform(scale, 0, 0, scale, (box?.x ?? 0) * ratio, (box?.y ?? 0) * ratio);
  }
  ready() {
    return true;
  }
  newRound() {}
  setFree() {}
  setImage() {}
  dispose() {}
  frame(draw: (r: Renderer) => void) {
    this.opacity(1);
    draw(this);
  }
  opacity(value: number) {
    this.ctx.globalAlpha = value;
  }
  clear(color = this.theme.background) {
    this.ctx.fillStyle = css(color);
    this.ctx.fillRect(0, 0, this.width, this.height);
  }
  private paint(color: Color, stroke = 0) {
    const c = this.ctx;
    if (stroke) {
      c.strokeStyle = css(color);
      c.lineWidth = stroke;
      c.lineCap = 'round';
      c.stroke();
    } else {
      c.fillStyle = css(color);
      c.fill();
    }
  }
  rect(x: number, y: number, w: number, h: number, color: Color, { rotation = 0, radius = 0, stroke = 0 }: RectOptions = {}) {
    const c = this.ctx;
    c.save();
    c.translate(x + w / 2, y + h / 2);
    c.rotate(rotation);
    c.beginPath();
    c.roundRect((stroke - w) / 2, (stroke - h) / 2, w - stroke, h - stroke, radius);
    this.paint(color, stroke);
    c.restore();
  }
  circle(x: number, y: number, r: number, color: Color, { stroke = 0 }: CircleOptions = {}) {
    this.ctx.beginPath();
    this.ctx.arc(x, y, Math.max(0, r - stroke / 2), 0, Math.PI * 2);
    this.paint(color, stroke);
  }
  line(x: number, y: number, u: number, v: number, width: number, color: Color) {
    this.ctx.beginPath();
    this.ctx.moveTo(x, y);
    this.ctx.lineTo(u, v);
    this.paint(color, width);
  }
  poly(points: readonly number[], color: Color) {
    const c = this.ctx;
    c.beginPath();
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    c.closePath();
    this.paint(color);
    // The shared edges of the triangles of a plate must cover the background, even at half a pixel.
    if (points.length === 6 && color[3] === 1) this.paint(color, 0.45);
  }
  measureText(value: string, size: number, { weight }: TextOptions = {}) {
    const family = weight === 'title' ? this.theme.titleFamily : weight === 'label' ? this.theme.labelFamily : this.theme.fontFamily;
    this.ctx.font = `${weight === 'bold' || weight === 'label' ? 700 : 400} ${size}px ${family}`;
    return this.ctx.measureText(value).width;
  }
  text(value: string, x: number, y: number, size: number, color: Color, options: TextOptions = {}) {
    this.measureText(value, size, options);
    this.ctx.textAlign = options.align ?? 'center';
    this.ctx.textBaseline = options.baseline ?? 'middle';
    this.ctx.fillStyle = css(color);
    this.ctx.fillText(value, x, y);
  }
}
