import { tokensOf } from '../../core/canvasWords';
/** What is flat in both views: the notes of the tune, and what is said. Then the flat view of the same playground. */
import { tied } from '../../core/words';
import { mix, withAlpha } from '../../gl/color';
import { readable } from '../../gl/readable';
import type { Color, Renderer } from '../../gl/types';
import { BOLD, outline, ring, rounded } from '../../gl3d/toys/options';
import { createRoomOf, PAINTED, type Room } from '../../gl3d/toys/paints';
import { drawPaper, drawStar } from '../../gl3d/toys/table';
import { drawFlatToy } from '../../gl3d/toys/toy';
import { COATS, type Friend, FRIEND_NAMES, FRIENDS, TONES } from './art';
import type { Places } from './layout';
import { notesOf } from './rules';
import { comingOf, enteringOf, HOLDER, isGlad, isMoment, isSignal, jumpersOf, jumpOf, ROPE_POINTS, ropeOf, type Shown, shownTurn, sizeOf, standOf } from './scene';
import { texts } from './texts';
import { PHRASE, TUNES } from './tunes';

const roomOf2D = createRoomOf();
const INK = PAINTED.ink.face;
const RIM = PAINTED.white.face;

/** Cuts a sentence into lines of at most this width. */
function cutIn(r: Pick<Renderer, 'measureText'>, text: string, size: number, width: number): string[] {
  const lines = [''];
  for (const [word, join] of tokensOf(tied(text))) {
    const longer = lines.at(-1) === '' ? word : `${lines.at(-1)}${join}${word}`;
    if (lines.at(-1) !== '' && r.measureText(longer, size, BOLD) > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}
/** In the largest letters that fit on the paper. */
export function layWords(r: Pick<Renderer, 'measureText' | 'pixels'>, text: string, { paper, letters }: Pick<Places, 'paper' | 'letters'>): { lines: string[]; size: number } {
  // Twelve pixels of the screen at least, however small the phone.
  const least = readable(r, 12);
  for (let size = Math.max(letters, least); ; size = Math.max(least, size - 0.5)) {
    const lines = cutIn(r, text, size, paper.width - 24);
    if (lines.length * size * 1.3 <= paper.height - 6 || size <= least) return { lines, size };
  }
}

/** Of a note: its middle on the score. The five lines are three of its ten steps apart, as on paper. */
export function noteAt({ score }: Pick<Places, 'score'>, index: number, note: number): { x: number; y: number } {
  const wide = (score.width - 24) / PHRASE;
  const [low, high] = [score.y + score.height - 30, score.y + 24];
  return { x: score.x + 12 + (index + 0.5) * wide, y: low - (note / 10) * (low - high) };
}

const NOTE = 9.5;
/** The phrase that is played now, and under it one bead for each phrase of the tune. */
function drawScore(r: Renderer, room: Room, { state, places, time, played }: Shown): void {
  const { score } = places;
  const notes = notesOf(state.level, Math.min(state.tune, TUNES.length - 1));
  const done = state.step === 'sung' || state.step === 'done';
  const at = done ? notes.length : state.note;
  const phrase = Math.min(Math.floor(at / PHRASE), notes.length / PHRASE - 1);
  drawPaper(r, room, score.x, score.y, score.width, score.height, 14);
  for (let i = 0; i < 5; i++) {
    const y = noteAt(places, 0, i * 2.5).y;
    r.rect(score.x + 10, y - 0.6, score.width - 20, 1.2, withAlpha(TONES.paperLine, 0.4));
  }
  for (let i = 0; i < PHRASE; i++) {
    const index = phrase * PHRASE + i;
    const { x, y } = noteAt(places, i, notes[index]);
    const [past, now] = [index < at, index === at];
    // The one that was just played jumps with the friends.
    const up = index === at - 1 && !r.reducedMotion ? Math.max(0, 1 - (time - played) / 0.3) * 5 : 0;
    r.rect(x + NOTE - 3, y - 19 - up, 2.6, 19, INK, rounded(1));
    if (now) r.circle(x, y, NOTE + 5, INK, ring(2.4));
    r.circle(x, y - up, NOTE, INK);
    r.circle(x, y - up, NOTE - 2.2, past ? TONES.note : RIM);
    // Not by the colour alone: a note that was played is full, with its light.
    if (past) r.circle(x - 2.6, y - up - 2.6, 2, RIM);
  }
  const count = notes.length / PHRASE;
  for (let i = 0; i < count; i++) {
    const x = score.x + score.width / 2 + (i - (count - 1) / 2) * 18;
    const y = score.y + score.height - 10;
    r.circle(x, y, 5, INK);
    r.circle(x, y, 3.4, i < Math.floor(at / PHRASE) ? TONES.note : room.paper);
  }
}

/** With reduced motion, an arc of beads fills from over the heads to the feet: full, it is time to jump. */
const BEADS = 9;
function drawArc(r: Renderer, { state, places: { x, ground, unit } }: Shown): void {
  if (state.step !== 'turn') return;
  const full = comingOf(state) * BEADS;
  for (let i = 0; i < BEADS; i++) {
    const angle = Math.PI * (i / (BEADS - 1));
    const [cx, cy] = [x + Math.sin(angle) * 1.62 * unit, ground - (0.98 + Math.cos(angle) * 0.92) * unit];
    r.circle(cx, cy, 6.5, INK);
    r.circle(cx, cy, 4.8, i < full ? TONES.note : RIM);
  }
}

export type DrawOver = (r: Renderer) => void;
/** Over the playground, in both views. */
export function createOver(shown: Shown): DrawOver {
  let [told, wide, at]: [string, number, Places | null] = ['', 0, null];
  let words = { lines: [''], size: 16 };
  return (r) => {
    const room = roomOf2D(r.theme);
    const { places, state } = shown;
    const { paper } = places;
    const now = r.measureText(texts.start, 14);
    if (told !== shown.text || now !== wide || at !== places) {
      [told, wide, at] = [shown.text, now, places];
      words = layWords(r, told, places);
    }
    if (r.reducedMotion) drawArc(r, shown);
    drawScore(r, room, shown);
    drawPaper(r, room, paper.x, paper.y, paper.width, paper.height, 14);
    const { lines, size } = words;
    for (let i = 0; i < lines.length; i++) r.text(lines[i], paper.x + paper.width / 2, paper.y + paper.height / 2 + (i - (lines.length - 1) / 2) * size * 1.3, size, room.ink, BOLD);
    if (state.step !== 'sung' && state.step !== 'done') return;
    const stars = state.stars.at(-1) ?? 0;
    for (let i = 0; i < stars; i++) drawStar(r, room, places.x + (i - (stars - 1) / 2) * 56, places.score.y + places.score.height + 30, 24);
  };
}

// The flat view ------------------------------------------------------------------------------------------------------

/** How much further down the screen a metre towards the player is, for one that goes up. */
const DEEP = 0.3;
const OUT = 30;
const SHADE: Color = [0.16, 0.1, 0.05, 0.24];
const pose = { scale: 1, wide: 1, tall: 1 };

function drawFriend(r: Renderer, places: Places, name: Friend, glad: boolean, x: number, y: number, z: number, size: number): void {
  const { unit } = places;
  const [cx, foot] = [places.x + x * unit, places.ground + z * DEEP * unit];
  r.rect(cx - 0.4 * size * unit, foot - 4, 0.8 * size * unit, 8, SHADE, rounded(4));
  pose.scale = size * unit;
  drawFlatToy(r, FRIENDS[name][glad ? 1 : 0], COATS, cx, foot - y * unit, pose);
}
function drawRope(r: Renderer, { places: { x, ground, unit } }: Shown, points: Float32Array): void {
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i < ROPE_POINTS; i++) {
      const [a, b] = [i * 3, i * 3 + 3];
      const color = layer === 0 ? TONES.ropeDark : TONES.rope;
      r.line(
        x + points[a] * unit, ground - (points[a + 1] - points[a + 2] * DEEP) * unit, x + points[b] * unit, ground - (points[b + 1] - points[b + 2] * DEEP) * unit,
        layer === 0 ? 7 : 3.4, color,
      );
    }
  }
}

function drawPlace(r: Renderer, places: Places): void {
  const { dark } = r.theme;
  const { x, ground, unit } = places;
  const night = (color: Color) => (dark ? mix(color, TONES.skyNightHigh, 0.42) : color);
  const [left, wide] = [-OUT, r.width + 2 * OUT];
  const line = ground - 1.15 * unit;
  r.clear(dark ? TONES.skyNightHigh : TONES.skyHigh);
  for (let i = 0; i < 6; i++) r.rect(left, line - (6 - i) * 0.34 * unit, wide, (6 - i) * 0.34 * unit + 2, mix(dark ? TONES.skyNightHigh : TONES.skyHigh, dark ? TONES.skyNight : TONES.sky, (i + 1) / 6));
  // The houses, then the fence.
  const step = 1.15 * unit;
  for (let i = Math.floor((left - x) / step); x + i * step < r.width + OUT; i++) {
    const [at, tall] = [x + i * step, (0.95 + (((i % 3) + 3) % 3) * 0.28) * unit];
    const kind = ((i % 3) + 3) % 3;
    r.poly([at - 0.06 * unit, line - tall, at + step / 2, line - tall - 0.42 * unit, at + step + 0.02 * unit, line - tall], night(kind === 1 ? TONES.roof2 : TONES.roof));
    r.rect(at, line - tall, step - 2, tall, night(kind === 0 ? TONES.wall : kind === 1 ? TONES.wall2 : TONES.wall3));
    for (let w = 0; w < 2; w++) r.rect(at + (0.2 + w * 0.48) * unit, line - tall + 0.2 * unit, 0.24 * unit, 0.3 * unit, dark ? TONES.window : mix(TONES.window, RIM, 0.5), rounded(3));
  }
  r.rect(left, line, wide, r.height + OUT - line, night(TONES.grassFar));
  for (let i = Math.floor((left - x) / 17); x + i * 17 < r.width + OUT; i++) r.rect(x + i * 17, line - 13, 11, 24, night(TONES.fence), rounded(4));
  r.rect(left, line - 5, wide, 4, night(TONES.fence));
  r.rect(left, line + 0.32 * unit, wide, r.height, night(TONES.grass));
  r.rect(x - 2.36 * unit, ground - 0.42 * unit, 4.72 * unit, 0.98 * unit, night(TONES.courtEdge), rounded(16));
  r.rect(x - 2.36 * unit + 4, ground - 0.42 * unit + 4, 4.72 * unit - 8, 0.98 * unit - 8, night(TONES.court), rounded(13));
}
/** The mat says when to jump: it lights, and its edge gets thick. */
function drawMat(r: Renderer, { places: { x, ground, unit }, state }: Shown): void {
  const lit = isMoment(state);
  const [left, top, wide, tall] = [x - 1.52 * unit, ground - 0.17 * unit, 3.04 * unit, 0.42 * unit];
  r.rect(left, top + 3, wide, tall, SHADE, rounded(10));
  r.rect(left, top, wide, tall, lit ? TONES.matLit : TONES.mat, rounded(10));
  r.rect(left, top, wide, tall, lit ? TONES.matRim : TONES.matEdge, outline(10, lit ? 4.5 : 2));
}

export function createView2D(shown: Shown): DrawOver {
  const over = createOver(shown);
  return (r) => {
    const { places, state } = shown;
    const still = r.reducedMotion;
    drawPlace(r, places);
    drawMat(r, shown);
    const signal = isSignal(shown);
    for (let side = 0; side < 2; side++) drawFriend(r, places, FRIEND_NAMES[side], signal, (side * 2 - 1) * HOLDER, 0, 0, sizeOf(1));
    const points = ropeOf(shownTurn(state, still));
    const behind = points[(ROPE_POINTS / 2) * 3 + 2] < 0;
    if (behind) drawRope(r, shown, points);
    const count = jumpersOf(state);
    const [glad, jump] = [isGlad(shown), jumpOf(shown, still)];
    for (let layer = 0; layer < 2; layer++) {
      for (let i = 0; i < count; i++) {
        const { x, z } = standOf(i, count);
        if ((z > 0) !== (layer === 1)) continue;
        const come = i === count - 1 && count > 1 ? enteringOf(shown, still) : 1;
        drawFriend(r, places, FRIEND_NAMES[i + 2], glad, x + (1 - come) * 2.6, come < 1 ? Math.abs(Math.sin(come * 9)) * 0.2 : jump, z, sizeOf(count));
      }
    }
    if (!behind) drawRope(r, shown, points);
    over(r);
  };
}
