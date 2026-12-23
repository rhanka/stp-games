import type { TextOptions, Theme } from './types';

type Weight = NonNullable<TextOptions['weight']>;
export type Families = Pick<Theme, 'fontFamily' | 'titleFamily' | 'labelFamily'>;

/** The CSS font of a weight. The title font has one weight, 400: bold, the browser would thicken it. */
export const fontOf = (families: Families, weight: Weight, size: number): string =>
  `${weight === 'bold' || weight === 'label' ? 700 : 400} ${size}px ${families[weight === 'title' ? 'titleFamily' : weight === 'label' ? 'labelFamily' : 'fontFamily']}`;

export interface Slot { x: number; y: number }

/** Places boxes on shelves in a square. Returns null when there is no room left. */
export function createShelfPacker(size: number) {
  let x = 0;
  let y = 0;
  let shelf = 0;
  return {
    place(width: number, height: number): Slot | null {
      if (width > size || height > size) return null;
      if (x + width > size) {
        x = 0;
        y += shelf;
        shelf = 0;
      }
      if (y + height > size) return null;
      const slot = { x, y };
      x += width;
      shelf = Math.max(shelf, height);
      return slot;
    },
    clear() {
      x = y = shelf = 0;
    },
  };
}

/** Raster sizes are quantised so that a growing text does not fill the atlas. */
export function rasterSize(devicePixels: number): number {
  const step = devicePixels <= 32 ? 1 : devicePixels <= 64 ? 2 : 4;
  return Math.min(256, Math.max(4, Math.ceil(devicePixels / step) * step));
}

export interface Glyph {
  /** Texture coordinates, 0..1. */
  u0: number; v0: number; u1: number; v1: number;
  /** Offset from the pen position to the top left corner, and size, in raster pixels. */
  left: number; top: number; width: number; height: number;
}

const ATLAS = 1024;
const SCRATCH = 512;
const REFERENCE = 100;

const segmenter = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('fr') : null;
const split = (value: string): string[] =>
  segmenter ? Array.from(segmenter.segment(value), (part) => part.segment) : [...value];

/** Glyphs drawn from the fonts of the system and of the theme with a 2D canvas, then uploaded on demand to one texture. */
export class GlyphAtlas {
  readonly texture: WebGLTexture;
  private readonly gl: WebGL2RenderingContext;
  private readonly context: CanvasRenderingContext2D;
  private readonly packer = createShelfPacker(ATLAS);
  private readonly glyphs = new Map<string, Glyph | null>();
  private readonly advances = new Map<string, number>();
  private readonly verticals = new Map<Weight, { cap: number; ascent: number; descent: number }>();
  private families: Families;
  /** A font of the theme that comes later than the first text: what was drawn without it is forgotten. */
  private stale = false;
  private readonly onFonts = () => void (this.stale = true);

  constructor(gl: WebGL2RenderingContext, families: Families) {
    this.gl = gl;
    this.families = families;
    document.fonts?.addEventListener('loadingdone', this.onFonts);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SCRATCH;
    this.context = canvas.getContext('2d', { willReadFrequently: true })!;
    this.context.fillStyle = '#fff';
    this.texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    for (const [name, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ]) gl.texParameteri(gl.TEXTURE_2D, name, value);
    this.clear();
  }

  /** Before a frame. Returns true when the texts have to be drawn again, even the same ones. */
  setFamilies(families: Families): boolean {
    const same = (['fontFamily', 'titleFamily', 'labelFamily'] as const).every((name) => families[name] === this.families[name]);
    this.families = families;
    if (same && !this.stale) return false;
    this.stale = false;
    this.advances.clear();
    this.verticals.clear();
    this.clear();
    return true;
  }

  dispose() {
    document.fonts?.removeEventListener('loadingdone', this.onFonts);
    this.gl.deleteTexture(this.texture);
  }

  /** Forgets every glyph. Pending quads must be drawn first. */
  clear() {
    this.glyphs.clear();
    this.packer.clear();
    const { gl } = this;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, ATLAS, ATLAS, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  }

  /** Characters with their advance for a font size of 1. */
  layout(value: string, weight: Weight): { char: string; advance: number }[] {
    return split(value).map((char) => {
      const key = weight + char;
      let advance = this.advances.get(key);
      if (advance === undefined) {
        this.setFont(REFERENCE, weight);
        advance = this.context.measureText(char).width / REFERENCE;
        this.advances.set(key, advance);
      }
      return { char, advance };
    });
  }

  /** Heights for a font size of 1. */
  vertical(weight: Weight) {
    let metrics = this.verticals.get(weight);
    if (!metrics) {
      this.setFont(REFERENCE, weight);
      const box = this.context.measureText('H');
      metrics = {
        cap: box.actualBoundingBoxAscent / REFERENCE,
        ascent: box.fontBoundingBoxAscent / REFERENCE,
        descent: box.fontBoundingBoxDescent / REFERENCE,
      };
      this.verticals.set(weight, metrics);
    }
    return metrics;
  }

  /** Null for a blank glyph, 'full' when the atlas must be cleared before trying again. */
  glyph(char: string, size: number, weight: Weight): Glyph | null | 'full' {
    const key = `${weight}${size}|${char}`;
    const known = this.glyphs.get(key);
    if (known !== undefined) return known;

    const { context, gl } = this;
    this.setFont(size, weight);
    const box = context.measureText(char);
    const left = Math.ceil(box.actualBoundingBoxLeft) + 1;
    const top = Math.ceil(box.actualBoundingBoxAscent) + 1;
    const width = Math.min(SCRATCH, left + Math.ceil(box.actualBoundingBoxRight) + 1);
    const height = Math.min(SCRATCH, top + Math.ceil(box.actualBoundingBoxDescent) + 1);
    if (width <= 2 || height <= 2) {
      this.glyphs.set(key, null);
      return null;
    }
    const slot = this.packer.place(width, height);
    if (!slot) return 'full';
    context.clearRect(0, 0, width, height);
    context.fillText(char, left, top);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, slot.x, slot.y, gl.RGBA, gl.UNSIGNED_BYTE, context.getImageData(0, 0, width, height));
    const glyph: Glyph = {
      u0: slot.x / ATLAS, v0: slot.y / ATLAS, u1: (slot.x + width) / ATLAS, v1: (slot.y + height) / ATLAS,
      left: -left, top: -top, width, height,
    };
    this.glyphs.set(key, glyph);
    return glyph;
  }

  private setFont(size: number, weight: Weight) {
    this.context.font = fontOf(this.families, weight, size);
  }
}
