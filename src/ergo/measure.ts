/** Real font metrics, read from a 2D canvas the way the glyph atlas of the renderer does it: one character at a time. */
import type { Families } from '../gl/atlas';
import type { MeasureText, TextMetrics, Weight } from './shapes';

const REFERENCE = 100;
const segmenter = 'Segmenter' in Intl ? new Intl.Segmenter('fr') : null;
const split = (value: string): string[] =>
  segmenter ? Array.from(segmenter.segment(value), (part) => part.segment) : [...value];

/** The same choice as `fontOf` in src/gl/atlas.ts: this chunk imports nothing but types from the app. */
const fontOf = ({ fontFamily, titleFamily, labelFamily }: Families, weight: Weight) =>
  `${weight === 'bold' || weight === 'label' ? 700 : 400} ${REFERENCE}px ${weight === 'title' ? titleFamily : weight === 'label' ? labelFamily : fontFamily}`;

export function createMeasure(families: Families): MeasureText {
  const context = document.createElement('canvas').getContext('2d')!;
  const known = new Map<string, globalThis.TextMetrics>();
  const measure = (char: string, weight: Weight) => {
    const key = weight + char;
    let metrics = known.get(key);
    if (!metrics) {
      context.font = fontOf(families, weight);
      metrics = context.measureText(char);
      known.set(key, metrics);
    }
    return metrics;
  };

  return (value, weight): TextMetrics => {
    let width = 0;
    let left = Infinity;
    let right = -Infinity;
    let top = -Infinity;
    let bottom = -Infinity;
    for (const char of split(value)) {
      const box = measure(char, weight);
      if (box.actualBoundingBoxLeft + box.actualBoundingBoxRight > 0) { // not a space
        left = Math.min(left, width - box.actualBoundingBoxLeft);
        right = Math.max(right, width + box.actualBoundingBoxRight);
        top = Math.max(top, box.actualBoundingBoxAscent);
        bottom = Math.max(bottom, box.actualBoundingBoxDescent);
      }
      width += box.width;
    }
    if (left > right) left = right = top = bottom = 0;
    const capital = measure('H', weight);
    return {
      width: width / REFERENCE,
      left: left / REFERENCE,
      right: right / REFERENCE,
      top: top / REFERENCE,
      bottom: bottom / REFERENCE,
      cap: capital.actualBoundingBoxAscent / REFERENCE,
      ascent: capital.fontBoundingBoxAscent / REFERENCE,
      descent: capital.fontBoundingBoxDescent / REFERENCE,
    };
  };
}
