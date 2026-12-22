// Turns the records of the visual QA into one static page and one table for the summary of the run. Pure: see make-sheet.ts.
import { type GameRecord, type Picture, type Screen, type Sequence, STATES } from './record.ts';

/** Part of e2e-output/ergonomics.json that the sheet shows. The checker belongs to the ergonomics lane. */
export interface ErgonomicsGame {
  game: string;
  defects?: { kind?: string; text?: string; detail?: string; states?: string[] }[];
  notCovered?: string[];
}

/** Duration of one parallel job, written by the workflow. */
export interface Timing {
  shard: number;
  games: number;
  /** Seconds spent before the first test, then in the whole job. */
  setup: number;
  total: number;
}

export interface SheetInput {
  records: GameRecord[];
  /** Null when no ergonomics report was found. */
  ergonomics: ErgonomicsGame[] | null;
  /** Games that were asked for, with each of their views: one without a record is reported as missing. */
  expected: Sequence[];
  timings: Timing[];
}

const SCREENS: Screen[] = ['phone', 'desktop', 'small'];

/** Values from which a measure is pointed at for the reviewer. They start a look, they are not a verdict: see docs/VISUAL_QA.md. */
export const LIMITS = {
  reactionMs: 300,
  withoutEffect: 0.5,
  /** On the common phone. */
  playArea: 0.4,
  target: 44,
  /** Compared with the median of the other games on the same screen: the runner draws in software. */
  slower: 0.5,
  longestFrameMs: 250,
};

const escape = (text: unknown) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const percent = (share: number) => `${Math.round(share * 100)} %`;
const titles: Record<Screen, string> = {
  phone: 'Phone, by touch',
  desktop: 'Desktop, by keyboard',
  small: 'Smallest screen, by touch',
};

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/** Median frame rate of each screen over the whole run. */
function usualRates(records: GameRecord[]): Map<Screen, number | null> {
  return new Map(SCREENS.map((screen) => [
    screen,
    median(records.flatMap((record) => (record.screen === screen && record.measures.frames ? [record.measures.frames.perSecond] : []))),
  ]));
}

/** What to look at first in one record, in plain words. */
export function remarks({ measures, screen, notCovered }: GameRecord, usualRate: number | null): string[] {
  const { reactions, playArea, target, frames, finish } = measures;
  const found: string[] = [];
  if (reactions?.worst != null && reactions.worst > LIMITS.reactionMs) found.push(`slowest visible reaction ${Math.round(reactions.worst)} ms`);
  if (reactions && reactions.judged > 0 && reactions.without / reactions.judged > LIMITS.withoutEffect) {
    found.push(`${reactions.without} of ${reactions.judged} inputs without effect: ${reactions.labels.join('; ')}`);
  }
  if (screen === 'phone' && playArea !== undefined && playArea < LIMITS.playArea) found.push(`play area only ${percent(playArea)} of the screen`);
  if (screen !== 'desktop' && target && target.size < LIMITS.target - 0.5) {
    found.push(`touch target of ${Math.round(target.size)} px: “${target.name}” (${target.state})`);
  }
  if (frames && usualRate !== null && frames.perSecond < usualRate * LIMITS.slower) {
    found.push(`${Math.round(frames.perSecond)} frames per second, usually ${Math.round(usualRate)} in this run`);
  }
  if (frames && frames.longest > LIMITS.longestFrameMs) found.push(`frame of ${Math.round(frames.longest)} ms`);
  if (finish && !finish.reached) found.push('end of the round not reached: not verified');
  // The end not reached is already told by the measure.
  return [...found, ...notCovered.filter((part) => !(part.startsWith('end: ') && finish && !finish.reached)).map((part) => `not covered: ${part}`)];
}

/** One row per game, or per view when it has two: phone and desktop side by side. */
interface Row extends Sequence {
  /** Anchor of the section. */
  key: string;
  title: string;
  cells: string[];
  remarks: string[];
}

export const COLUMNS = [
  'Reaction, touch / keys (median, ms)', 'Without effect, touch / keys', 'Play area, phone / smallest', 'Smallest target (px)',
  'Frames per second, phone / desktop', 'Longest frame, phone / desktop (ms)', 'Finished by touch', 'Finished by keyboard', 'Text checker',
];

const keyOf = ({ game, view }: Sequence) => (view ? `${game}/${view}` : game);

function sequencesOf({ records, expected }: SheetInput): [string, Sequence][] {
  const all = new Map([...expected, ...records].map(({ game, view }) => [keyOf({ game, view }), { game, view }]));
  return [...all].sort(([a], [b]) => (a < b ? -1 : 1));
}

/** The text checker plays the default view of a game, which is never the 3D one. */
const reportOf = ({ ergonomics }: SheetInput, { game, view }: Sequence) =>
  view === '3D' ? undefined : ergonomics?.find((entry) => entry.game === game);

function rows(input: SheetInput): Row[] {
  const rates = usualRates(input.records);
  return sequencesOf(input).map(([key, { game, view }]) => {
    const own = input.records.filter((record) => keyOf(record) === key);
    const on = (screen: Screen) => own.find((record) => record.screen === screen)?.measures;
    const [phone, desktop, small] = SCREENS.map(on);
    const pair = <T>(a: T | undefined | null, b: T | undefined | null, show: (value: T) => string) =>
      [a, b].map((value) => (value === undefined || value === null ? '–' : show(value))).join(' / ');
    const without = (measures: GameRecord['measures'] | undefined) =>
      measures?.reactions && `${measures.reactions.without} of ${measures.reactions.judged}`
        + (measures.reactions.unknown ? ` (+${measures.reactions.unknown} unknown)` : '');
    const finished = (measures: GameRecord['measures'] | undefined) => {
      const finish = measures?.finish;
      if (!finish) return 'not covered';
      return finish.reached ? `yes, ${finish.by === 'script' ? 'script' : 'blindly'}, ${Math.round(finish.seconds)} s` : 'not verified';
    };
    const targets = [phone, small].flatMap((measures) => (measures?.target ? [measures.target.size] : []));
    const checked = reportOf(input, { game, view });
    const title = input.records.find((record) => record.game === game)?.title ?? game;
    return {
      key,
      game,
      view,
      title: view ? `${title}, ${view}` : title,
      cells: [
        pair(phone?.reactions?.median, desktop?.reactions?.median, (ms) => String(Math.round(ms))),
        pair(without(phone), without(desktop), String),
        pair(phone?.playArea, small?.playArea, percent),
        targets.length > 0 ? String(Math.round(Math.min(...targets))) : '–',
        pair(phone?.frames?.perSecond, desktop?.frames?.perSecond, (value) => String(Math.round(value))),
        pair(phone?.frames?.longest, desktop?.frames?.longest, (value) => String(Math.round(value))),
        finished(phone),
        finished(desktop),
        checked ? `${checked.defects?.length ?? 0} reported` : view === '3D' ? 'not covered' : 'no report',
      ],
      remarks: [
        ...SCREENS.filter((screen) => !own.some((record) => record.screen === screen)).map((screen) => `${titles[screen]}: no record`),
        ...own.flatMap((record) => remarks(record, rates.get(record.screen) ?? null).map((text) => `${titles[record.screen]}: ${text}`)),
      ],
    };
  });
}

/** Time that a run of `games` games would take with the costs seen in this one. Null without timings. */
export function project(timings: Timing[], games: number, maxShards: number): { minutes: number; perGame: number; setup: number } | null {
  const useful = timings.filter((timing) => timing.games > 0 && timing.total > timing.setup);
  if (useful.length === 0) return null;
  // The slowest job decides, not the average one.
  const perGame = Math.max(...useful.map(({ total, setup, games: own }) => (total - setup) / own));
  const setup = Math.max(...useful.map((timing) => timing.setup));
  return { minutes: (setup + perGame * Math.ceil(games / maxShards)) / 60, perGame, setup };
}

function projection(timings: Timing[], maxShards: number): string {
  const seen = project(timings, 200, maxShards);
  if (!seen) return 'No job duration was recorded.';
  return `Slowest job: ${Math.round(seen.setup)} s of installation, then ${Math.round(seen.perGame)} s per game. `
    + `At this pace, 200 games in ${maxShards} jobs take ${seen.minutes.toFixed(1)} minutes, without the first and the last job.`;
}

export function toMarkdown(input: SheetInput, maxShards: number): string {
  const cell = (text: string) => text.replace(/[|\r\n]/g, ' ').replace(/[<>]/g, '');
  const all = rows(input);
  const lines = [
    '## Visual QA', '',
    'Report only. Pictures and grid: artifact `visual-qa`, file `index.html`. Grid and severity levels: docs/VISUAL_QA.md.', '',
    projection(input.timings, maxShards), '',
    `| Game | ${COLUMNS.join(' | ')} |`, `| --- |${' --- |'.repeat(COLUMNS.length)}`,
    ...all.map((row) => `| ${[row.title, ...row.cells].map(cell).join(' | ')} |`), '',
    ...all.filter((row) => row.remarks.length > 0).flatMap((row) => [`- **${cell(row.title)}**`, ...row.remarks.map((text) => `  - ${cell(text)}`)]),
  ];
  return `${lines.join('\n')}\n`;
}

/** The five questions of docs/VISUAL_QA.md. */
export const QUESTIONS = [
  'Is the goal understood in five seconds, from “start” alone?',
  'Is it clear what can be touched?',
  'Is anything hidden, cut or too small?',
  'Is the end clear: that it is over, and with what result?',
  'Does it look finished?',
];

/** Displayed width of a picture, in px. */
const SHOWN: Record<Screen, number> = { phone: 260, desktop: 480, small: 240 };

function figure(record: GameRecord, picture: Picture): string {
  const shown = Math.min(SHOWN[record.screen], picture.width);
  const file = `pictures/${encodeURIComponent(record.game)}/${encodeURIComponent(picture.file)}`;
  // Pictures of one state share the same actions: they are written once, under the light one.
  const actions = picture.mode === 'light' ? picture.actions.join(' · ') || 'none' : 'same as in light';
  const mark = (44 * shown) / picture.width;
  return `<figure style="width:${shown}px"><a href="${file}"><img src="${file}" width="${shown}" loading="lazy" alt="${escape([record.title, record.view, picture.state, picture.mode].filter(Boolean).join(', '))}"></a>
<figcaption><b>${escape(picture.state)}</b>, ${picture.mode} <i class="mark" style="width:${mark.toFixed(1)}px;height:${mark.toFixed(1)}px" title="44 CSS px at this scale"></i>
<br>Status: ${picture.status ? `<q>${escape(picture.status)}</q>` : '–'}${picture.over ? `<br>Over: <q>${escape(picture.over)}</q>` : ''}<br><small>Played: ${escape(actions)}</small></figcaption></figure>`;
}

function strip(record: GameRecord): string {
  const ordered = [...record.pictures].sort((a, b) => STATES.indexOf(a.state) - STATES.indexOf(b.state));
  const groups = (['light', 'dark'] as const).map((mode) => ordered.filter((picture) => picture.mode === mode)).filter((group) => group.length > 0);
  return `<h3>${titles[record.screen]} (${record.viewport.width} x ${record.viewport.height})</h3>
${groups.map((group) => `<div class="strip">${group.map((picture) => figure(record, picture)).join('\n')}</div>`).join('\n')}`;
}

function ergonomicsBlock(input: SheetInput, sequence: Sequence): string {
  if (sequence.view === '3D') return '<p>Overlapping and cut texts: the checker does not cover the 3D view.</p>';
  const entry = reportOf(input, sequence);
  if (!entry) return '<p>Overlapping and cut texts: no report in this run.</p>';
  const items = (entry.defects ?? []).map(({ kind, text, detail, states }) =>
    `<li>${escape(kind ?? 'defect')}: <q>${escape(text ?? '')}</q> ${escape(detail ?? '')} <small>${escape((states ?? []).join(', '))}</small></li>`);
  const missing = (entry.notCovered ?? []).map((part) => `<li>not covered: ${escape(part)}</li>`);
  return `<p>Overlapping and cut texts, from the ergonomics checker: ${items.length} reported.</p>${items.length + missing.length > 0 ? `<ul>${[...items, ...missing].join('')}</ul>` : ''}`;
}

export function toHtml(input: SheetInput, maxShards: number): string {
  const all = rows(input);
  const header = `<tr><th>Game</th>${COLUMNS.map((name) => `<th>${escape(name)}</th>`).join('')}<th>To look at</th></tr>`;
  const table = all.map((row) =>
    `<tr><th><a href="#${escape(row.key)}">${escape(row.title)}</a></th>${row.cells.map((cell) => `<td>${escape(cell)}</td>`).join('')}<td>${row.remarks.length || ''}</td></tr>`);
  const sections = all.map((row) => {
    const records = SCREENS.flatMap((screen) => input.records.filter((record) => keyOf(record) === row.key && record.screen === screen));
    return `<section id="${escape(row.key)}"><h2>${escape(row.title)} <small>${escape(row.game)}</small></h2>
${row.remarks.length > 0 ? `<ul class="remarks">${row.remarks.map((text) => `<li>${escape(text)}</li>`).join('')}</ul>` : '<p>No remark from the measures.</p>'}
${ergonomicsBlock(input, row)}
${records.map(strip).join('\n')}</section>`;
  });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Visual QA</title>
<style>
:root { color-scheme: light dark; }
body { margin: 1rem; font: 15px/1.4 system-ui, sans-serif; }
table { border-collapse: collapse; font-size: 13px; }
th, td { border: 1px solid #8886; padding: .3rem .5rem; text-align: left; vertical-align: top; }
.scroll { overflow-x: auto; }
section { border-top: 2px solid #888; margin-top: 2rem; content-visibility: auto; contain-intrinsic-size: auto 2600px; }
.strip { display: flex; gap: 1rem; overflow-x: auto; align-items: flex-start; padding-bottom: 1rem; }
figure { flex: none; margin: 0; }
img { display: block; max-width: 100%; height: auto; border: 1px solid #8886; }
figcaption { font-size: 12px; overflow-wrap: anywhere; }
.mark { display: inline-block; border: 2px solid #d33; vertical-align: middle; box-sizing: border-box; }
.remarks { font-weight: 600; }
</style></head><body>
<h1>Visual QA</h1>
<p>${input.records.length} sequences of ${new Set(all.map((row) => row.game)).size} games. ${escape(projection(input.timings, maxShards))}</p>
<p>The red square is a finger, 44 CSS px at the scale of each picture. Targets drawn in the canvas are not measured: compare them with it.
A dark picture is taken just after the light one, so a game that moves by itself has moved a little. “Not verified” means that no end was
reached by a player who knows nothing of the game, not that there is none.</p>
<ol>${QUESTIONS.map((question) => `<li>${escape(question)}</li>`).join('')}</ol>
<p>Severity levels and what blocks a merge: docs/VISUAL_QA.md.</p>
<div class="scroll"><table>${header}
${table.join('\n')}</table></div>
${sections.join('\n')}
</body></html>
`;
}
