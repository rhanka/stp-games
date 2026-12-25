import { expect, it } from 'vitest';
import { RUIN, type Tone } from './theme';

const light = (color: number) => [16, 8, 0].map((shift) => ((color >> shift) & 255) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a: Tone, b: Tone) => { const [low, high] = [light(RUIN.colors[a]), light(RUIN.colors[b])].sort((x, y) => x - y); return (high + 0.05) / (low + 0.05); };

it.each(['deep', 'wall', 'wallShade', 'waterDeep', 'lit'] as const)('all that counts is at 3:1 at least on %s', (ground) => {
  for (const ink of ['stone', 'stoneEdge', 'ledgeWet', 'bronze', 'patina', 'crack', 'coat', 'scarf', 'skin', 'urchin', 'jet', 'waterLine', 'foam', 'lantern', 'ink'] as const) expect(contrast(ink, ground), ink).toBeGreaterThanOrEqual(3);
});
it('the diver and the urchins keep a dark outline that is seen on the stone too', () => {
  for (const tone of ['coat', 'urchin', 'stone'] as const) expect(contrast('outline', tone), tone).toBeGreaterThanOrEqual(7);
});
