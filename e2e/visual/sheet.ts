// Turns the records of the visual QA into one static page and one table for the summary of the run. Pure: see make-sheet.ts.
import { type GameShape, PARALLEL, runSeconds } from '../cost.ts';
import { split } from '../selection.ts';
import { type GameRecord, type Picture, type Screen, type Sequence, STATES } from './record.ts';

/** What the ergonomics checker found in one game: the part of GameSummary (src/ergo/summary.ts) that the sheet shows. */
export interface ErgonomicsGame {
  game: string;
  view: Sequence['view'];
  /** Number of frames checked in each state. */
  frames: Record<string, number>;
  defects: { kind: string; text: string; detail: string; states: string[]; modes: string[]; known: string | null }[];
  notCovered: string[];
  /** Kinds of known defects that the run did not see. */
  unseen: string[];
}

/** e2e-output/ergonomics.json, written by e2e/ergonomics-reporter.ts in each job. */
export interface ErgonomicsReport {
  blocking: boolean;
  /** Kinds of defects that only ask for a look. */
  toReview: string[];
  games: ErgonomicsGame[];
  /** Games whose check was cut before its report, with the reason. */
  missing: { game: string; view: Sequence['view']; status: string }[];
}

/** One report for the whole run, or null when no job has one. */
export function mergeReports(reports: readonly ErgonomicsReport[]): ErgonomicsReport | null {
  if (reports.length === 0) return null;
  return {
    blocking: reports.some((report) => report.blocking),
    toReview: [...new Set(reports.flatMap((report) => report.toReview))],
    games: reports.flatMap((report) => report.games).sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1)),
    missing: reports.flatMap((report) => report.missing),
  };
}

/** Picture of the checker with its boxes, next to those of the game. */
export const ergonomicsPicture = (view: Sequence['view']) => (view ? `ergonomics-${view.toLowerCase()}.png` : 'ergonomics.png');

/** Duration of one parallel job, written by the workflow. */
export interface Timing {
  shard: number;
  games: number;
  /** Longest time that its tests should take, in seconds: see e2e/cost.ts. */
  planned: number;
  /** Seconds spent before the first test, then in the whole job. */
  setup: number;
  total: number;
}

/** A test that is not green, written by e2e/red-reporter.ts in each job. */
export interface RedTest {
  /** Null for a test of the shell. */
  game: string | null;
  test: string;
  status: string;
}

export interface SheetInput {
  red: RedTest[];
  records: GameRecord[];
  /** Null when no ergonomics report was found. */
  ergonomics: ErgonomicsReport | null;
  /** Keys of the sequences that have a picture of the ergonomics checker. */
  ergonomicsPictures: string[];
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
  'Frames per second, phone / desktop', 'Longest frame, phone / desktop (ms)', 'Finished by touch', 'Finished by keyboard', 'Layout defects',
];

export const keyOf = ({ game, view }: Sequence) => (view ? `${game}/${view}` : game);

function sequencesOf({ records, expected }: Pick<SheetInput, 'records' | 'expected'>): [string, Sequence][] {
  const all = new Map([...expected, ...records].map(({ game, view }) => [keyOf({ game, view }), { game, view }]));
  return [...all].sort(([a], [b]) => (a < b ? -1 : 1));
}

const reportOf = ({ ergonomics }: SheetInput, sequence: Sequence) => ergonomics?.games.find((own) => keyOf(own) === keyOf(sequence));

/** New and known defects, then what only asks for a look. */
function countsOf({ ergonomics }: SheetInput, { defects }: ErgonomicsGame): string {
  const certain = defects.filter(({ kind }) => !ergonomics?.toReview.includes(kind));
  const fresh = certain.filter(({ known }) => known === null).length;
  return `${fresh} new, ${certain.length - fresh} known, ${defects.length - certain.length} to review`;
}

/** Why a game has no report of the checker. */
function noReport({ ergonomics }: SheetInput, sequence: Sequence): string {
  const cut = ergonomics?.missing.find((entry) => keyOf(entry) === keyOf(sequence));
  return cut ? `no report: the check was ${cut.status}` : 'no report in this run';
}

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
        checked ? countsOf(input, checked) : noReport(input, { game, view }),
      ],
      remarks: [
        ...SCREENS.filter((screen) => !own.some((record) => record.screen === screen)).map((screen) => `${titles[screen]}: no record`),
        ...own.flatMap((record) => remarks(record, rates.get(record.screen) ?? null).map((text) => `${titles[record.screen]}: ${text}`)),
      ],
    };
  });
}

/** Compares the jobs with their plan, and gives the time of a run of `games` games at this pace. Null without timings. */
export function project(timings: Timing[], games: number): { slowest: Timing; pace: number; jobs: number; minutes: number } | null {
  const paceOf = ({ planned, setup, total }: Timing) => (total - setup) / planned;
  const useful = timings.filter((timing) => timing.planned > 0 && timing.total > timing.setup);
  if (useful.length === 0) return null;
  // The job that keeps its plan worst decides, not the average one.
  const slowest = useful.reduce((worst, timing) => (paceOf(timing) > paceOf(worst) ? timing : worst));
  const jobs = split(Array.from({ length: games }, (_, i): GameShape => ({ id: `game-${i}`, views: 1, script: false })));
  return { slowest, pace: paceOf(slowest), jobs: jobs.length, minutes: runSeconds(jobs, paceOf(slowest)) / 60 };
}

function projection(timings: Timing[]): string {
  const seen = project(timings, 200);
  if (!seen) return 'No job duration was recorded.';
  const { shard, planned, setup, total } = seen.slowest;
  return `Slowest job against its plan: number ${shard}, ${Math.round(total - setup)} s of tests for ${planned} s planned at most (${percent(seen.pace)}). `
    + (seen.pace > 1 ? 'It went past its plan: when other runs do too, raise the costs in e2e/cost.ts. ' : '')
    + `At this pace, 200 games with one view take ${Math.ceil(seen.minutes)} minutes in ${seen.jobs} jobs, ${PARALLEL} at a time.`;
}

/** Says first how much of the run is missing: a slow film never fails its job. */
function coverage({ records, expected }: SheetInput): string {
  const total = sequencesOf({ records, expected }).length * SCREENS.length;
  const whole = records.filter(({ notCovered }) => notCovered.length === 0).length;
  if (total === 0) return 'No film in this run: only the games whose own files change are filmed.';
  return whole === total ? `All the ${total} films are complete.` : `${total - whole} of ${total} films are missing or partial: each game says what is not covered.`;
}

/** First in the summary: the games to look at, each with its failed tests. */
function alarm(red: readonly RedTest[], cell: (text: string) => string): string[] {
  if (red.length === 0) return [];
  const names = [...new Set(red.map(({ game }) => game ?? 'the shell'))].sort();
  return [
    `## Red: ${names.map(cell).join(', ')}`, '',
    ...names.map((name) => `- **${cell(name)}**: ${red.filter(({ game }) => (game ?? 'the shell') === name).map(({ test, status }) => cell(`${test} (${status})`)).join('; ')}`), '',
  ];
}

export function toMarkdown(input: SheetInput): string {
  const cell = (text: string) => text.replace(/[|\r\n]/g, ' ').replace(/[<>]/g, '');
  const all = rows(input);
  const lines = [
    ...alarm(input.red, cell),
    '## Visual QA', '',
    'Report only. Pictures and grid: artifact `visual-qa`, file `index.html`. Grid and severity levels: docs/VISUAL_QA.md.', '',
    coverage(input), '', projection(input.timings), '',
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
<figcaption><b>${escape(picture.state)}</b>, ${escape(picture.mode)} <i class="mark" style="width:${mark.toFixed(1)}px;height:${mark.toFixed(1)}px" title="44 CSS px at this scale"></i>
<br>Status: ${picture.status ? `<q>${escape(picture.status)}</q>` : '–'}${picture.over ? `<br>Over: <q>${escape(picture.over)}</q>` : ''}<br><small>Played: ${escape(actions)}</small></figcaption></figure>`;
}

function strip(record: GameRecord): string {
  const ordered = [...record.pictures].sort((a, b) => STATES.indexOf(a.state) - STATES.indexOf(b.state));
  const groups = (['light', 'dark'] as const).map((mode) => ordered.filter((picture) => picture.mode === mode)).filter((group) => group.length > 0);
  return `<h3>${titles[record.screen]} (${escape(record.viewport.width)} x ${escape(record.viewport.height)})</h3>
${groups.map((group) => `<div class="strip">${group.map((picture) => figure(record, picture)).join('\n')}</div>`).join('\n')}`;
}

function ergonomicsBlock(input: SheetInput, sequence: Sequence): string {
  const title = 'Layout defects, from the <a href="ergonomics.json">ergonomics checker</a>';
  const entry = reportOf(input, sequence);
  if (!entry) return `<p>${title}: ${escape(noReport(input, sequence))}.</p>`;
  const items = entry.defects.map(({ kind, text, detail, states, modes, known }) =>
    `<li>${escape(kind)}${input.ergonomics?.toReview.includes(kind) ? ' (to review)' : known === null ? ' (new)' : ' (known)'}: <q>${escape(text)}</q> ${escape(detail)} <small>${escape([...states, ...modes].join(', '))}</small></li>`);
  const missing = entry.notCovered.map((part) => `<li>not covered: ${escape(part)}</li>`);
  const unseen = entry.unseen.map((kind) => `<li>known, not seen in this run: ${escape(kind)}</li>`);
  const list = items.length + unseen.length + missing.length > 0 ? `<ul>${[...items, ...unseen, ...missing].join('')}</ul>` : '';
  const file = `pictures/${encodeURIComponent(sequence.game)}/${ergonomicsPicture(sequence.view)}`;
  const picture = input.ergonomicsPictures.includes(keyOf(sequence))
    ? `<figure style="width:${SHOWN.small}px"><a href="${file}"><img src="${file}" width="${SHOWN.small}" loading="lazy" alt="${escape(`${sequence.game}, boxes of the ergonomics checker`)}"></a>
<figcaption>Boxes of the checker: red for a defect, amber to review, blue for the other texts.</figcaption></figure>`
    : '';
  return `<details${items.length > 0 ? ' open' : ''}><summary>${title}: ${countsOf(input, entry)}</summary>${list}${picture}</details>`;
}

export function toHtml(input: SheetInput): string {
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
<p>${input.records.length} sequences of ${new Set(all.map((row) => row.game)).size} games. <b>${escape(coverage(input))}</b> ${escape(projection(input.timings))}</p>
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
