import type { Color, Theme } from './types';
import { vividOf } from './vivid';

/**
 * Resolves the design system CSS variables to numbers. The browser does the parsing,
 * because the theme uses oklch() and color-mix().
 */
export function readTheme(dark: boolean): Theme {
  const probe = document.createElement('span');
  probe.hidden = true;
  document.body.append(probe);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true })!;

  const color = (name: string): Color => {
    probe.style.color = `var(--st-semantic-${name})`;
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = getComputedStyle(probe).color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return [r / 255, g / 255, b / 255, a / 255];
  };

  const family = (name: string): string => {
    probe.style.fontFamily = `var(--st-${name})`;
    return getComputedStyle(probe).fontFamily;
  };
  const part = (piece: string) => (name: string) => color(`game-${piece}-${name}`);
  const [ivory, brass] = [part('ivory'), part('brass')];
  const theme: Theme = {
    dark,
    // The house has its own in ivory.ts, and asks nothing here.
    ...(document.documentElement.dataset.age && {
      pageButtons: {
        ivory: { light: ivory('light'), dark: ivory('dark'), edge: ivory('edge'), ring: ivory('ring'), text: ivory('text') },
        brass: { light: brass('light'), dark: brass('dark'), edge: brass('edge'), text: brass('text') },
        radius: 6,
      },
    }),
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
    // Blue, orange, red, teal, green, yellow, purple, pink: the theme has its own order.
    pieces: [
      color('data-category1'), color('data-category8'), color('data-category2'), color('data-category7'),
      color('data-category3'), color('data-category4'), color('data-category5'), color('data-category6'),
    ],
    vivid: vividOf(dark),
    fontFamily: family('font-sans'),
    titleFamily: family('semantic-game-font-display'),
    labelFamily: family('semantic-game-font-label'),
  };
  probe.remove();
  return theme;
}
