import { formatNumber } from '../../core/i18n';
import { readable } from '../../gl/readable';
import type { Color } from '../../gl/types';
import type { Layout } from '../../note-highway/layout';
import { ink, paper, type Instrument } from '../../note-highway/round';
import type { Tone } from '../../note-highway/scores';
import { noteName } from '../../note-highway/texts';

export const OPEN = [40, 45, 50, 55, 59, 64] as const; // E2 A2 D3 G3 B3 E4, bass to treble
/** The closing D in the Fifth fits the short acoustic bank even when played early. */
export const FIFTH_END_HOLD = 0.55;
const amber: Color = [1, 0.76, 0.38, 1];
const wood: Color = [0.25, 0.135, 0.105, 1];
const grain: Color = [0.32, 0.18, 0.12, 1];
const wire: Color = [0.61, 0.47, 0.33, 1];
const dark: Color = [0.15, 0.09, 0.085, 1];

export function fretChart(tones: readonly Tone[]) {
  // Move the whole excerpt together into the open position without changing melodic intervals.
  const octave = Math.min(...tones.map(({ pitch }) => pitch)) >= 60 ? 12 : 0;
  return tones.map((tone) => {
    const pitch = tone.pitch - octave;
    const lane = OPEN.findLastIndex((open) => open <= pitch);
    return { pitch, lane, fret: pitch - OPEN[lane] };
  });
}

export function guitar(tones: readonly Tone[], acoustic: boolean): Instrument {
  const chart = fretChart(tones);
  const step = (layout: Layout) => layout.width / OPEN.length;
  const centre = (layout: Layout, lane: number) => layout.left + (lane + 0.5) * step(layout);

  return {
    sound: acoustic ? 'guitar-note' : 'electric-guitar-note',
    accent: amber,
    arrange: () => ({
      lanes: OPEN.length,
      sustain: true,
      notes: chart.map(({ pitch, lane, fret }) => ({ pitch, lane, label: formatNumber(fret) })),
    }),
    position: centre,
    target(layout, x, y) {
      if (x < layout.left || x >= layout.left + layout.width || y < layout.line || y > layout.bottom) return -1;
      return Math.floor((x - layout.left) / step(layout));
    },
    board(r, layout, { cue, selected, held }) {
      const { left, line, width, bottom } = layout;
      const playing = [...held.values()];
      const top = line + 3;
      r.rect(left, top, width, bottom - top, wood, { radius: 5 });
      for (let i = 1; i < 4; i++) {
        const y = top + Math.round(i ** 0.91 * 17);
        r.line(left + 2, y, left + width - 2, y, 4, dark);
        r.line(left + 2, y - 1, left + width - 2, y - 1, 1, wire);
      }
      for (const [lane, pitch] of OPEN.entries()) {
        const x = centre(layout, lane);
        const light = lane === cue?.lane || playing.includes(lane);
        const col = light ? amber : wire;
        const span = step(layout);
        if (light || selected === lane) {
          r.rect(x - span / 2 + 3, top + 2, span - 6, bottom - top - 5, light ? amber : paper, { radius: 6, stroke: 2 });
        }
        r.line(x, top, x, bottom - 1, 5 - lane * 0.5, dark);
        r.line(x, top, x, bottom - 1, 3.8 - lane * 0.43, col);
        if (lane === cue?.lane) {
          r.circle(x, top + 32, 16, ink);
          r.circle(x, top + 32, 15, amber);
          r.text(cue.label, x, top + 32, readable(r, 16), ink, { weight: 'label' });
        }
        r.rect(x - 19, bottom - 37, 38, 29, light ? amber : grain, { radius: 10 });
        r.text(`${OPEN.length - lane} ${noteName(pitch)}`, x, bottom - 22, readable(r, 13), light ? ink : paper, { weight: 'label' });
      }
    },
    head(r, x, y, { label }, active) {
      r.poly([x - 17, y - 9, x - 10, y - 16, x + 10, y - 16, x + 17, y - 9, x + 12, y + 7, x, y + 18, x - 12, y + 7], ink);
      r.poly([x - 14, y - 8, x - 9, y - 13, x + 9, y - 13, x + 14, y - 8, x + 10, y + 6, x, y + 14, x - 10, y + 6], active ? paper : amber);
      r.text(label, x, y - 1, readable(r, 14), ink, { weight: 'label' });
    },
  };
}
