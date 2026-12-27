import { readable } from '../../gl/readable';
import type { Color } from '../../gl/types';
import type { Layout } from '../../note-highway/layout';
import { ink, paper, type Instrument } from '../../note-highway/round';
import type { Tone } from '../../note-highway/scores';
import { noteName } from '../../note-highway/texts';

const accidentals = new Set([1, 3, 6, 8, 10]);
const black = (pitch: number) => accidentals.has(pitch % 12);
const aqua: Color = [0.39, 0.94, 0.82, 1];
const deep: Color = [0.12, 0.18, 0.25, 1];
const keyEdge: Color = [0.68, 0.70, 0.72, 1];
const focus: Color = [0.29, 0.55, 0.97, 1];

export function piano(tones: readonly Tone[]): Instrument {
  const written = new Map(tones.map(({ pitch, accidental }) => [pitch, accidental]));
  const lowest = Math.min(...written.keys());
  const highest = Math.max(...written.keys());
  const first = black(lowest) ? lowest - 1 : lowest;
  const last = black(highest) ? highest + 1 : highest;
  const keys = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const whites = keys.filter((pitch) => !black(pitch));
  const blacks = keys.filter(black);
  const whiteOf = (pitch: number) => whites.findIndex((p) => p >= pitch);
  const step = (layout: Layout) => layout.width / whites.length;
  const centre = (layout: Layout, pitch: number) => {
    const i = whiteOf(pitch);
    const size = step(layout);
    if (!black(pitch)) return layout.left + (i + 0.5) * size;
    return layout.left + i * size;
  };
  const blackWidth = (layout: Layout) => Math.min(62, step(layout) * 0.66);

  return {
    sound: 'piano-note',
    pedal: true,
    accent: aqua,
    arrange: () => ({
      lanes: keys.length,
      notes: tones.map(({ pitch, accidental }) => ({ pitch, lane: pitch - first, label: noteName(pitch, accidental) })),
    }),
    position: (layout, lane) => centre(layout, keys[lane]),
    target(layout, x, y) {
      if (x < layout.left || x >= layout.left + layout.width || y < layout.line || y > layout.bottom) return -1;
      if (y < layout.line + 52) {
        const nearby = blacks.find((p) => Math.abs(centre(layout, p) - x) < blackWidth(layout) / 2);
        if (nearby !== undefined) return keys.indexOf(nearby);
      }
      return keys.indexOf(whites[Math.floor((x - layout.left) / step(layout))]);
    },
    board(r, layout, { cue, selected, held }) {
      const top = layout.line + 3;
      const playing = [...held.values()];
      for (const pitch of [...whites, ...blacks]) {
        const lane = keys.indexOf(pitch);
        const dark = black(pitch);
        const x = centre(layout, pitch);
        const width = dark ? blackWidth(layout) : step(layout) - 2;
        const height = dark ? 49 : layout.bottom - top;
        const light = cue?.lane === lane || playing.includes(lane);
        const left = x - width / 2;
        r.rect(left, top, width, height, dark ? ink : keyEdge, { radius: 5 });
        r.rect(left + 1, top, width - 2, height - 5, light ? aqua : dark ? deep : paper, { radius: 4 });
        if (light || selected === lane) {
          r.rect(left + 4, top + 4, width - 8, height - 12, selected === lane ? focus : ink, { radius: 3, stroke: 2 });
        }
        const labelY = top + height - (dark ? 18 : 24);
        const label = noteName(pitch, written.get(pitch));
        const style = { weight: 'label' } as const;
        const size = readable(r, 15);
        const labelWidth = r.measureText(label, size, style);
        r.text(label, x, labelY, size * Math.min(1, (width - 2) / labelWidth), dark && !light ? paper : ink, style);
        if (light) r.poly([x - 5, labelY - 13, x + 5, labelY - 13, x, labelY - 20], ink);
      }
    },
    head(r, x, y, note, active) {
      r.circle(x, y, 16, ink);
      r.circle(x, y, 13.5, aqua);
      if (active) r.circle(x, y, 16, paper, { stroke: 2 });
      r.text(note.label, x, y, readable(r, 13), ink, { weight: 'label' });
    },
  };
}
