import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameOption, Outcome, PitchedEffect } from '../core/contract';
import { readable } from '../gl/readable';
import type { Color, Renderer } from '../gl/types';
import { highwayLayout, PORTRAIT, type Layout } from './layout';
import { APPROACH, highway, LEVELS, type Judgment, type Note, type Press } from './rules';
import { tunes, type Tone } from './scores';
import { texts, type TuneId } from './texts';

export interface Instrument {
  readonly sound: PitchedEffect;
  readonly pedal?: true;
  readonly accent: Color;
  readonly arrange: (tones: readonly Tone[]) => {
    lanes: number;
    notes: readonly Omit<Note, 'at' | 'hold'>[];
    sustain?: true;
  };
  position(layout: Layout, lane: number): number;
  target(layout: Layout, x: number, y: number): number;
  board(r: Renderer, layout: Layout, lights: Lights): void;
  head(r: Renderer, x: number, y: number, note: Note, active: boolean): void;
}

export interface Lights {
  readonly cue: Note | undefined;
  readonly selected: number;
  readonly held: ReadonlyMap<Press, number>;
  readonly judgment: Judgment | undefined;
}

export const ink: Color = [0.04, 0.06, 0.09, 1];
export const paper: Color = [0.97, 0.94, 0.87, 1];
const dim: Color = [0.68, 0.72, 0.75, 1];
const panel: Color = [0.085, 0.115, 0.16, 1];
const margin: Color = [0.058, 0.078, 0.11, 1];
const rail: Color = [0.16, 0.19, 0.23, 1];
const bad: Color = [1, 0.49, 0.43, 1];
const LIFE = 0.55;

export const highwayOptions = (): GameOption[] => [
  { id: 'piece', label: texts.piece, default: 'ode', choices: Object.entries(texts.pieces).map(([value, label]) => ({ value, label })) },
  { id: 'mode', label: texts.mode, default: 'learn', choices: [{ value: 'learn', label: texts.learn }, { value: 'timed', label: texts.play, energy: 'lively' }] },
  { id: 'level', label: texts.level, default: '1', choices: texts.levels.map((label, i) => ({ value: String(i + 1), label })) },
];

export function createHighway(ctx: GameContext, makeInstrument: (tones: readonly Tone[]) => Instrument, finalHoldLimit = Infinity): GameInstance {
  const id = (Object.hasOwn(tunes, ctx.options.piece) ? ctx.options.piece : 'ode') as TuneId;
  const tune = tunes[id];
  const instrument = makeInstrument(tune.tones);
  const chart = instrument.arrange(tune.tones);
  const level = LEVELS[Number(ctx.options.level) - 1] ?? LEVELS[0];
  const secondsPerBeat = 60 / (tune.bpm * level.speed);
  const learn = ctx.options.mode !== 'timed';
  const notes = chart.notes.map((note, i): Note => {
    const tone = tune.tones[i];
    const length = tone.beats * secondsPerBeat;
    const hold = chart.sustain && tone.beats >= 1.5 ? length * 0.76 : 0;
    return { ...note, at: tone.beat * secondsPerBeat, hold: i === chart.notes.length - 1 ? Math.min(hold, finalHoldLimit) : hold };
  });
  let layout = highwayLayout(PORTRAIT);
  let selected = notes[0].lane;
  let keyboard = false;
  let ahead = 0;
  let feedback: { note: Note; result: Judgment; age: number } | undefined;
  let ending = 0;
  const held = new Map<Press, number>();
  const sounding = new Map<Press, { pitch: number; damp: () => void }>();
  const sustained = new Map<number, () => void>();
  let pedal = false;
  const status = signal(texts.pieces[id]);
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const written = signal(true);
  const game = highway(notes, level, learn, (note, result) => {
    feedback = { note, result, age: 0 };
    status.value = result === 'hit' ? texts.hits(game.hits) : result === 'miss' ? texts.misses(game.misses) : texts.wrong;
  }, chart.sustain);

  const liftPedal = () => {
    pedal = false;
    for (const damp of sustained.values()) damp();
    sustained.clear();
  };
  const releaseAll = () => {
    liftPedal();
    for (const { damp } of sounding.values()) damp();
    sounding.clear();
    held.clear();
  };
  const release = (owner: Press, cancelled = false) => {
    held.delete(owner);
    const replacement = game.active
      ? [...held].find(([, lane]) => lane === game.current?.lane)?.[0]
      : undefined;
    const transfer = game.release(owner, cancelled, replacement);
    const voice = sounding.get(owner);
    sounding.delete(owner);
    if (voice) {
      if (transfer !== undefined) {
        sounding.get(transfer)?.damp();
        sounding.set(transfer, voice);
      } else if (pedal && !cancelled) {
        sustained.get(voice.pitch)?.();
        sustained.set(voice.pitch, voice.damp);
      } else voice.damp();
    }
  };
  const press = (lane: number, owner: Press) => {
    if (lane < 0 || held.has(owner)) return;
    held.set(owner, lane);
    const note = game.press(lane, owner);
    if (!note) return;
    if (!ctx.note) {
      ctx.sound?.(instrument.sound, 0, note.pitch);
      return;
    }
    const damp = ctx.note(instrument.sound, note.pitch);
    if (damp) sounding.set(owner, { pitch: note.pitch, damp });
  };

  function hud(r: Renderer, waiting: boolean) {
    const { left, width, sideY, wide } = layout;
    const x = wide ? 12 : 16;
    const barWidth = wide ? left - 28 : width - 24;
    const y = wide ? sideY : 18;
    const size = readable(r, 15);
    const small = readable(r, 13);
    const complete = Math.round((100 * game.index) / notes.length);
    const track = texts.pieces[id];
    const titleSize = wide ? small : readable(r, 21);
    let titleY = y;
    let row = '';
    const titleStyle = { align: 'left', weight: 'title' } as const;
    for (const word of track.split(' ')) {
      const next = row ? `${row} ${word}` : word;
      if (wide && row && r.measureText(next, titleSize, titleStyle) > barWidth) {
        r.text(row, x, titleY, titleSize, paper, titleStyle);
        titleY += titleSize + 2;
        row = word;
      } else row = next;
    }
    r.text(row, x, titleY, titleSize, paper, titleStyle);
    const lineY = titleY + 23;
    r.rect(x, lineY, barWidth, 4, rail, { radius: 2 });
    if (complete) r.rect(x, lineY, barWidth * complete / 100, 4, instrument.accent, { radius: 2 });
    const errors = chart.sustain ? texts.errors(game.misses + game.wrongs) : texts.misses(game.misses);
    const detail = `${texts.hits(game.hits)}  ·  ${errors}`;
    r.text(detail, x, lineY + 19, small, dim, { align: 'left', weight: 'label' });
    if (!wide) r.text(texts.progress(complete), x + barWidth, lineY + 19, small, dim, { align: 'right' });
    if (wide) r.text(texts.progress(complete), x, lineY + 41, small, dim, { align: 'left' });
    const message = game.rejoining ? texts.resumeHold : feedback ? texts[feedback.result] : waiting ? texts.waiting : '';
    if (message) {
      const colour = !game.rejoining && feedback && feedback.result !== 'hit' ? bad : instrument.accent;
      const messageY = wide ? lineY + 69 : layout.top + 22;
      if (!wide) r.rect(r.width / 2 - 108, messageY - 13, 216, 26, ink, { radius: 13 });
      r.text(message, wide ? x : r.width / 2, messageY, size, colour, { align: wide ? 'left' : 'center', weight: 'label' });
    }
  }

  function render(r: Renderer) {
    const { left, width, top, line, bottom } = layout;
    const clock = game.visible(ahead);
    const ready = learn && !chart.sustain && !r.reducedMotion ? game.current && game.current.at - clock <= 0.45 : game.ready;
    const cue = ready || game.active ? game.current : undefined;
    const centre = (lane: number) => instrument.position(layout, lane);
    r.clear(ink);
    r.rect(left, top, width, bottom - top, panel, { radius: 10 });
    r.rect(left, top, width, line - top, rail, { radius: 10, stroke: 1 });
    for (let lane = 0; lane < chart.lanes; lane++) {
      const x = centre(lane);
      r.line(x, top + 2, x, line, cue?.lane === lane ? 2 : 1, rail);
    }
    const travel = line - top - 14;
    let furthest = game.index;
    while (furthest < notes.length && notes[furthest].at - clock <= APPROACH) furthest++;
    for (let i = furthest - 1; i >= game.index; i--) {
      const note = notes[i];
      const delta = note.at - clock;
      const active = i === game.index && game.active;
      const onLine = active || (i === game.index && r.reducedMotion && game.ready);
      const offset = r.reducedMotion ? Math.max(1, Math.ceil(delta / 0.36)) / 6 : Math.max(0, delta) / APPROACH;
      const y = onLine ? line : line - offset * travel;
      if (r.reducedMotion && y < top + 12) continue;
      const x = centre(note.lane);
      if (note.hold) {
        const tail = Math.max(top + 4, line - (delta + note.hold) / APPROACH * travel);
        if (tail < y) r.line(x, tail, x, y, active ? 9 : 6, instrument.accent);
      }
      instrument.head(r, x, y, note, active);
    }
    r.line(left + 2, line, left + width - 2, line, 5, margin);
    r.line(left + 2, line, left + width - 2, line, 2, instrument.accent);
    // Redraw the arriving head above the strike line.
    if (cue && (r.reducedMotion || cue.at <= clock || game.active)) instrument.head(r, centre(cue.lane), line, cue, true);
    instrument.board(r, layout, { cue, selected: keyboard ? selected : -1, held, judgment: feedback?.result });
    if (feedback) {
      const x = centre(feedback.note.lane);
      const colour = feedback.result === 'hit' ? instrument.accent : bad;
      const age = feedback.age / LIFE;
      r.opacity(1 - age);
      r.circle(x, line - 4, r.reducedMotion ? 20 : 12 + age * 24, colour, { stroke: 2 });
      if (!r.reducedMotion) {
        for (let i = 0; i < 8; i++) {
          const angle = i * Math.PI / 7;
          const distance = 12 + age * (34 + i % 3 * 8);
          r.circle(x + distance * Math.cos(angle), line - 6 - distance * Math.sin(angle), 2.8 - age, colour);
        }
      }
      r.opacity(1);
    }
    hud(r, game.waiting);
  }

  return {
    status, score, outcome, written,
    instrument: instrument.sound,
    fit(shape) { layout = highwayLayout(shape); },
    field() {
      const { left, width, top, bottom } = layout;
      return [left, top, left + width, top, left + width, bottom, left, bottom];
    },
    between(seconds) { ahead = seconds; },
    pause() {
      releaseAll();
      game.pause();
    },
    input(event) {
      if (event.type === 'pointer') {
        const owner = event.finger ?? 0;
        if (event.phase === 'down') {
          keyboard = false;
          press(instrument.target(layout, event.x, event.y), owner);
        } else if (event.phase !== 'move') {
          release(owner, event.phase === 'cancel');
        }
      } else if (event.type === 'action') {
        if (event.action === 'primary') {
          if (event.phase === 'down' && !held.has('keys')) {
            keyboard = true;
            press(selected, 'keys');
          } else if (event.phase === 'up') release('keys');
        } else if (event.action === 'secondary') {
          if (instrument.pedal && event.phase === 'down') pedal = true;
          else liftPedal();
        } else if (event.phase === 'down') {
          const direction = event.action === 'left' || event.action === 'up' ? -1 : 1;
          keyboard = true;
          selected = (selected + direction + chart.lanes) % chart.lanes;
        }
      }
    },
    update(dt) {
      game.advance(dt);
      if (feedback) {
        feedback.age += dt;
        if (feedback.age >= LIFE) feedback = undefined;
      }
      if (!game.current && (ending += dt) >= 0.65) {
        outcome.value = {
          result: 'finished',
          score: game.score,
          message: texts.result(game.hits, notes.length, game.wrongs, game.score),
        };
      }
    },
    render,
    dispose: releaseAll,
  };
}
