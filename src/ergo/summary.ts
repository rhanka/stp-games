/** Gathers the defects of many frames into one report for the browser job. Pure. */
import { type Defect, type DefectKind, TO_REVIEW } from './check';

/** The defects of one frame, with what the player was doing. */
export interface Observation {
  state: string;
  mode: 'light' | 'dark';
  defects: Defect[];
}

export interface GameDefect extends Defect {
  states: string[];
  modes: string[];
  /** Number of frames that show it. */
  frames: number;
}

export interface GameSummary {
  game: string;
  /** Number of frames checked in each state. */
  frames: Record<string, number>;
  /** What could not be checked, and why. */
  notCovered: string[];
  defects: GameDefect[];
}

export const isCertain = ({ kind }: { kind: DefectKind }): boolean => !TO_REVIEW.has(kind);

const include = (list: string[], value: string) => {
  if (!list.includes(value)) list.push(value);
};

/** The same text with other digits counts as the same defect; the first frame gives its position. Certain defects come first. */
export function summarise(game: string, observations: readonly Observation[], notCovered: string[] = []): GameSummary {
  const frames: Record<string, number> = {};
  const found = new Map<string, GameDefect>();
  for (const { state, mode, defects } of observations) {
    frames[state] = (frames[state] ?? 0) + 1;
    const inFrame = new Set<string>();
    for (const defect of defects) {
      const key = `${defect.kind}|${defect.kind === 'shape-contrast' ? defect.text : defect.text.replace(/\d+/g, '0')}`;
      const known = found.get(key) ?? { ...defect, states: [], modes: [], frames: 0 };
      found.set(key, known);
      include(known.states, state);
      include(known.modes, mode);
      if (!inFrame.has(key)) known.frames++;
      inFrame.add(key);
    }
  }
  const defects = [...found.values()].sort((a, b) => Number(isCertain(b)) - Number(isCertain(a)));
  return { game, frames, notCovered, defects };
}

const ROWS = { certain: 25, review: 5 };
/** Text of a game inside a table cell of GitHub-flavoured Markdown. */
const cell = (text: string) => text.replace(/\s+/g, ' ').replace(/[\\`*_~|<>[\]#]/g, '\\$&');

export function toMarkdown(games: readonly GameSummary[], blocking: boolean): string {
  const sorted = [...games].sort((a, b) => a.game.localeCompare(b.game));
  const lines = [
    '', '## Ergonomics', '',
    blocking ? 'A defect fails the build; an entry to review does not.' : 'Report only: nothing here fails the build.',
    'Lengths are in CSS px at 360 x 640, positions in logical units. The rules are in docs/ERGONOMICS.md.', '',
    '| Game | Defects | To review | Frames checked | Not covered |', '| --- | ---: | ---: | --- | --- |',
    ...sorted.map(({ game, defects, frames, notCovered }) => {
      const certain = defects.filter(isCertain).length;
      const states = Object.entries(frames).map(([state, count]) => `${state} ${count}`).join(', ');
      return `| ${cell(game)} | ${certain} | ${defects.length - certain} | ${cell(states)} | ${cell(notCovered.join('; '))} |`;
    }),
  ];
  for (const { game, defects } of sorted) {
    if (defects.length === 0) continue;
    const certain = defects.filter(isCertain);
    const review = defects.filter((defect) => !isCertain(defect));
    const shown = [...certain.slice(0, ROWS.certain), ...review.slice(0, ROWS.review)];
    lines.push('', `### ${cell(game)}`, '', '| Kind | Text | Position | Measure | States | Modes |', '| --- | --- | --- | --- | --- | --- |');
    for (const { kind, text, x, y, detail, states, modes } of shown) {
      const label = TO_REVIEW.has(kind) ? `${kind} (to review)` : kind;
      lines.push(`| ${label} | ${cell(text)} | ${x}, ${y} | ${cell(detail)} | ${cell(states.join(', '))} | ${modes.join(', ')} |`);
    }
    if (shown.length < defects.length) lines.push('', `${defects.length - shown.length} more in the JSON artifact.`);
  }
  return `${lines.join('\n')}\n`;
}
