// Reads the colours of the theme from its style sheet, without a browser. At run time, src/gl/theme.ts asks the browser.
import type { Color, Theme } from '../../gl/types';
import { vividOf } from '../../gl/vivid';

/** The design system writes the first one, the theme the second. */
const LIGHT = ['[data-st-theme="sent-tech"]', ':root'];
const DARK = ':root[data-color-mode="dark"]';

/** The variables of the page in one light. A sheet can have several blocks for it: the last value wins, as in a browser. */
function variablesOf(css: string, dark: boolean): Map<string, string> {
  const values = new Map<string, string>();
  let found = false;
  for (const [, selectors, block] of css.replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
    const names = selectors.split(',').map((selector) => selector.trim());
    const isDark = names.includes(DARK);
    if (!isDark && !names.some((name) => LIGHT.includes(name))) continue;
    if (isDark && !dark) continue;
    found ||= isDark;
    for (const [, name, value] of block.matchAll(/(--st-[\w-]+): ([^;]+);/g)) values.set(name, value);
  }
  if (dark && !found) throw new Error(`No block ${DARK} in the theme`);
  return values;
}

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

/** `css` is all that the page uses for its values: the sheet of the design system, then that of the theme. A name or a colour that cannot be read stops the build. */
export function themeFromCss(css: string, dark: boolean): Theme {
  const values = variablesOf(css, dark);
  const color = (name: string): Color => {
    const value = values.get(`--st-semantic-${name}`);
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
      color('data-category1'), color('data-category8'), color('data-category2'), color('data-category7'),
      color('data-category3'), color('data-category4'), color('data-category5'), color('data-category6'),
    ],
    vivid: vividOf(dark),
    fontFamily: 'sans-serif',
    titleFamily: 'serif',
    labelFamily: 'sans-serif',
  };
}
