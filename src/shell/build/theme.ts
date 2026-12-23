// Reads the colours of the theme from its style sheet, without a browser. At run time, src/gl/theme.ts asks the browser.
import type { Color, Theme } from '../../gl/types';

const DARK = ':root[data-color-mode="dark"] {';

function parseColor(value: string): Color {
  const hex = /^#([0-9a-f]{6})$/i.exec(value);
  if (hex) return [0, 2, 4].map((at) => parseInt(hex[1].slice(at, at + 2), 16) / 255).concat(1) as unknown as Color;
  const oklch = /^oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)$/.exec(value);
  if (!oklch) throw new Error(`Unknown colour in the theme: ${value}`);
  // https://www.w3.org/TR/css-color-4/#color-conversion-code
  const [lightness, chroma, hue] = [Number(oklch[1]) / 100, Number(oklch[2]), (Number(oklch[3]) * Math.PI) / 180];
  const [a, b] = [chroma * Math.cos(hue), chroma * Math.sin(hue)];
  const l = (lightness + 0.3963377773761749 * a + 0.2158037573099136 * b) ** 3;
  const m = (lightness - 0.1055613458156586 * a - 0.0638541728258133 * b) ** 3;
  const s = (lightness - 0.0894841775298119 * a - 1.2914855480194092 * b) ** 3;
  const linear = [
    4.0767416360759574 * l - 3.3077115392580616 * m + 0.2309699031821044 * s,
    -1.2684379732850317 * l + 2.6097573492876887 * m - 0.3413193760026573 * s,
    -0.0041960761386756 * l - 0.7034186179359362 * m + 1.7076146940746117 * s,
  ];
  // Clipped and in steps of 1/255, as a canvas gives them.
  const channel = (value: number) => {
    const encoded = value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(Math.max(encoded, 0), 1) * 255) / 255;
  };
  return [channel(linear[0]), channel(linear[1]), channel(linear[2]), 1];
}

/** `css` is the style sheet that the page uses. A name or a colour that cannot be read stops the build. */
export function themeFromCss(css: string, dark: boolean): Theme {
  const start = dark ? css.indexOf(DARK) : 0;
  if (start < 0) throw new Error(`No block ${DARK} in the theme`);
  const color = (name: string): Color => {
    const value = new RegExp(`--st-semantic-${name}: ([^;]+);`).exec(css.slice(start))?.[1];
    if (value === undefined) throw new Error(`No colour ${name} in the theme`);
    return parseColor(value);
  };
  return {
    dark,
    background: color('surface-default'),
    surface: color('surface-subtle'),
    raised: color('surface-raised'),
    inverse: color('surface-inverse'),
    text: color('text-primary'),
    textSecondary: color('text-secondary'),
    textMuted: color('text-muted'),
    textInverse: color('text-inverse'),
    border: color('border-subtle'),
    borderStrong: color('border-strong'),
    accent: color('action-primary'),
    accentText: color('action-primaryText'),
    success: color('feedback-success'),
    warning: color('feedback-warning'),
    error: color('feedback-error'),
    info: color('feedback-info'),
    pieces: [
      color('data-category1'), color('data-category2'), color('data-category3'), color('data-category4'),
      color('data-category5'), color('data-category6'), color('data-category7'), color('data-category8'),
    ],
    fontFamily: 'sans-serif',
    titleFamily: 'serif',
    labelFamily: 'sans-serif',
  };
}
