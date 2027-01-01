/** Metrics close to a common sans-serif font, for unit tests: node has no fonts. Positions are not those of the screen. */
import type { MeasureText } from './shapes';
import { isWide } from '../core/words';

export const approximate: MeasureText = (value, weight) => {
  const chars = [...value];
  const advance = (char: string) => (isWide(char) ? 1 : /[ .,:;'’!|ilj]/.test(char) ? 0.28 : /[mwMW]/.test(char) ? 0.85 : 0.56) * (weight === 'normal' ? 1 : 1.06);
  const width = chars.reduce((sum, char) => sum + advance(char), 0);
  return {
    width, left: 0.05, right: width - 0.05,
    top: 0.72, bottom: /[gjpqyç,;]/.test(value) ? 0.2 : 0.01,
    cap: 0.72, ascent: 0.95, descent: 0.25,
  };
};
