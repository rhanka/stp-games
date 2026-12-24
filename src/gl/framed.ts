import type { CircleOptions, Color, RectOptions, Renderer, TextOptions } from './types';

/** Where a drawing of `width` x `height` units lies in a larger box, and how much larger it is there. */
export interface Place {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly top: number;
  readonly zoom: number;
}

const HAIR = 0.01;

/**
 * Draws in a part of a larger box: what a game has laid out for its upright box keeps its own units there. A plain rectangle over the whole
 * width of the drawing goes on to both sides of the box, as `GLRenderer.rect` does on a larger canvas. Keep one object: it allocates nothing.
 */
export class Framed implements Renderer {
  width = 0;
  height = 0;
  private under!: Renderer;
  private left = 0;
  private top = 0;
  private zoom = 1;
  private readonly box: { radius?: number; rotation?: number; stroke?: number } = {};
  private readonly ring: { stroke?: number; halo?: true } = {};
  private readonly points: number[] = [];

  /** Call it at each frame, before the drawing. */
  on(under: Renderer, { width, height, left, top, zoom }: Place): this {
    Object.assign(this, { under, width, height, left, top, zoom });
    return this;
  }

  get theme() { return this.under.theme; }
  get reducedMotion() { return this.under.reducedMotion; }
  get pixels() { return (this.under.pixels ?? 1) * this.zoom; }

  opacity(value: number) { this.under.opacity(value); }
  clear(color?: Color) { this.under.clear(color); }

  rect(x: number, y: number, width: number, height: number, color: Color, options?: RectOptions) {
    const { under, zoom, box } = this;
    const [toY, tall] = [this.top + y * zoom, height * zoom];
    if (!options) {
      if (x <= 0 && x + width >= this.width) {
        // Down to the foot of the box, but for a hair, and no lower: `GLRenderer.rect` then takes it for the ground, and carries it on to the edges of the screen.
        const left = under.height - toY;
        under.rect(0, toY, under.width, left > 0 && tall > left - HAIR ? left + HAIR : tall, color);
      }
      else under.rect(this.left + x * zoom, toY, width * zoom, tall, color);
      return;
    }
    box.radius = (options.radius ?? 0) * zoom;
    box.stroke = (options.stroke ?? 0) * zoom;
    box.rotation = options.rotation ?? 0;
    under.rect(this.left + x * zoom, toY, width * zoom, tall, color, box);
  }

  circle(cx: number, cy: number, radius: number, color: Color, options?: CircleOptions) {
    const { zoom, ring } = this;
    ring.stroke = (options?.stroke ?? 0) * zoom;
    ring.halo = options?.halo;
    this.under.circle(this.left + cx * zoom, this.top + cy * zoom, radius * zoom, color, ring);
  }

  line(x1: number, y1: number, x2: number, y2: number, width: number, color: Color) {
    const { left, top, zoom } = this;
    this.under.line(left + x1 * zoom, top + y1 * zoom, left + x2 * zoom, top + y2 * zoom, width * zoom, color);
  }

  poly(points: readonly number[], color: Color) {
    const { points: moved, left, top, zoom } = this;
    moved.length = points.length;
    for (let i = 0; i < points.length; i++) moved[i] = (i % 2 ? top : left) + points[i] * zoom;
    this.under.poly(moved, color);
  }

  text(value: string, x: number, y: number, size: number, color: Color, options?: TextOptions) {
    this.under.text(value, this.left + x * this.zoom, this.top + y * this.zoom, size * this.zoom, color, options);
  }

  measureText(value: string, size: number, options?: Pick<TextOptions, 'weight'>) {
    return this.under.measureText(value, size * this.zoom, options) / this.zoom;
  }
}
