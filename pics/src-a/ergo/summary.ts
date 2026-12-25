/** Gathers the defects of many frames into one report for the browser job. Pure. */
import { type Defect, type DefectKind, TO_REVIEW } from './check';

/** Defects that the owner knows, by game and by kind, with a few words: see `known` in src/games/<id>/checks.json. */
export type KnownDefects = Readonly<Record<string, Partial<Record<DefectKind, string>>>>;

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
  /** What is known of it, or null for a new defect. */
  known: string | null;
}

export interface GameSummary {
  game: string;
  /** The view played, or null for a game with a single one. */
  view: '2D' | '3D' | null;
  /** Number of frames checked in each state. */
  frames: Record<string, number>;
  /** What could not be checked, and why. */
  notCovered: string[];
  defects: GameDefect[];
  /** Kinds listed as known for this game that this run did not see: repaired, or out of its reach. */
  unseen: DefectKind[];
}

export const isCertain = ({ kind }: { kind: DefectKind }): boolean => !TO_REVIEW.has(kind);

const include = (list: string[], value: string) => {
  if (!list.includes(value)) list.push(value);
};

/** The same text with other digits counts as the same defect; the first frame gives its position. Certain defects come first. */
export function summarise(
  game: string, observations: readonly Observation[], notCovered: string[] = [],
  { view = null, known: list = {} }: { view?: GameSummary['view']; known?: KnownDefects } = {},
): GameSummary {
  const listed = list[game] ?? {};
  const frames: Record<string, number> = {};
  const found = new Map<string, GameDefect>();
  for (const { state, mode, defects } of observations) {
    frames[state] = (frames[state] ?? 0) + 1;
    const inFrame = new Set<string>();
    for (const defect of defects) {
      const key = `${defect.kind}|${defect.kind === 'shape-contrast' ? defect.text : defect.text.replace(/\d+/g, '0')}`;
      const known = found.get(key) ?? { ...defect, states: [], modes: [], frames: 0, known: listed[defect.kind] ?? null };
      found.set(key, known);
      include(known.states, state);
      include(known.modes, mode);
      if (!inFrame.has(key)) known.frames++;
      inFrame.add(key);
    }
  }
  const rank = (defect: GameDefect) => (isCertain(defect) ? 0 : 2) + (defect.known === null ? 0 : 1);
  const defects = [...found.values()].sort((a, b) => rank(a) - rank(b));
  const unseen = (Object.keys(listed) as DefectKind[]).filter((kind) => !defects.some((defect) => defect.kind === kind));
  return { game, view, frames, notCovered, defects, unseen };
}

export const isNew = (defect: GameDefect): boolean => isCertain(defect) && defect.known === null;
export const nameOf = ({ game, view }: Pick<GameSummary, 'game' | 'view'>): string => (view ? `${game}, ${view}` : game);

const ROWS = { certain: 25, review: 5 };
/** Text of a game inside a table cell of GitHub-flavoured Markdown. */
const cell = (text: string) => text.replace(/\s+/g, ' ').replace(/[\\`*_~|<>[\]#]/g, '\\$&');

export function toMarkdown(games: readonly GameSummary[], blocking: boolean): string {
  const sorted = [...games].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const lines = [
    '', '## Ergonomics', '',
    blocking ? 'A new defect fails the build; a known one or an entry to review does not.' : 'Report only: nothing here fails the build.',
    'Lengths are in CSS px at 360 x 640, positions in logical units. The rules are in docs/ERGONOMICS.md, the known defects of a game in its checks.json.', '',
    '| Game | New | Known | To review | Known, not seen | Frames checked | Not covered |', '| --- | ---: | ---: | ---: | --- | --- | --- |',
    ...sorted.map((summary) => {
      const { defects, frames, notCovered, unseen } = summary;
      const certain = defects.filter(isCertain).length;
      const fresh = defects.filter(isNew).length;
      const states = Object.entries(frames).map(([state, count]) => `${state} ${count}`).join(', ');
      return `| ${cell(nameOf(summary))} | ${fresh} | ${certain - fresh} | ${defects.length - certain} | ${unseen.join(', ')} | ${cell(states)} | ${cell(notCovered.join('; '))} |`;
    }),
  ];
  for (const summary of sorted) {
    const { defects } = summary;
    if (defects.length === 0) continue;
    const certain = defects.filter(isCertain);
    const review = defects.filter((defect) => !isCertain(defect));
    const shown = [...certain.slice(0, ROWS.certain), ...review.slice(0, ROWS.review)];
    lines.push('', `### ${cell(nameOf(summary))}`, '', '| Kind | Text | Position | Measure | States | Modes |', '| --- | --- | --- | --- | --- | --- |');
    for (const { kind, text, x, y, detail, states, modes, known } of shown) {
      const label = `${kind}${TO_REVIEW.has(kind) ? ' (to review)' : known === null ? ' (new)' : ' (known)'}`;
      lines.push(`| ${label} | ${cell(text)} | ${x}, ${y} | ${cell(detail)} | ${cell(states.join(', '))} | ${modes.join(', ')} |`);
    }
    if (shown.length < defects.length) lines.push('', `${defects.length - shown.length} more in the JSON artifact.`);
  }
  return `${lines.join('\n')}\n`;
}
