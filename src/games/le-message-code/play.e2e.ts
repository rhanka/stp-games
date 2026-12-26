import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { upright, VIEW } from './layout';
import { SENTENCES_FR } from './words';

const GIVEN_COUNT = 5;
const FRENCH_FREQ = 'EASITNRULODCMPVQFBGHJXYZKW'.split('').map((c) => c.charCodeAt(0) - 65);

const toFrac = (x: number, y: number) => ({ x: x / VIEW.width, y: y / VIEW.height });
const NEXT_PT = toFrac(upright.nextBtn.x + upright.nextBtn.width / 2, upright.nextBtn.y + upright.nextBtn.height / 2);
const KEY_PTS = upright.keys.map((k) => toFrac(k.x + k.width / 2, k.y + k.height / 2));

interface Candidate {
  readonly order: readonly number[];
  readonly counts: readonly number[];
  readonly posOf: readonly number[];
}

function buildCandidate(text: string): Candidate {
  const norm = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z]/g, '');
  const order: number[] = [];
  const counts: number[] = [];
  const posOf = new Array<number>(26).fill(-1);
  for (let i = 0; i < norm.length; i++) {
    const ch = norm.charCodeAt(i) - 65;
    const existing = posOf[ch];
    if (existing >= 0) {
      counts[existing]++;
    } else {
      posOf[ch] = order.length;
      order.push(ch);
      counts.push(1);
    }
  }
  return { order, counts, posOf };
}

const CANDIDATES: readonly Candidate[] = SENTENCES_FR.map((entry) => buildCandidate(entry.text));

/** Approximates P(letter is one of the given/locked letters) under count + U(0, 1.4) ranking. */
function lockProbs(counts: readonly number[], idxs: readonly number[], kLeft: number): Map<number, number> {
  const probs = new Map<number, number>();
  const n = idxs.length;
  if (n === 0 || kLeft <= 0) {
    for (const i of idxs) probs.set(i, 0);
    return probs;
  }
  if (kLeft >= n) {
    for (const i of idxs) probs.set(i, 1);
    return probs;
  }
  const slope = 2.5;
  let lo = -1;
  let hi = 20;
  for (let iter = 0; iter < 24; iter++) {
    const mid = (lo + hi) / 2;
    let sum = 0;
    for (const i of idxs) sum += 1 / (1 + Math.exp(-slope * (counts[i] - mid)));
    if (sum > kLeft) lo = mid;
    else hi = mid;
  }
  const t = (lo + hi) / 2;
  for (const i of idxs) probs.set(i, 1 / (1 + Math.exp(-slope * (counts[i] - t))));
  return probs;
}

/** Returns per-letter likelihoods for the currently lit sign if `cand` fits all observations, else null. */
function evalCandidate(
  cand: Candidate,
  seq: readonly number[],
  lockedFound: ReadonlySet<number>,
  triedWrong: ReadonlySet<number>,
): Map<number, number> | null {
  const { order, counts, posOf } = cand;
  for (const l of lockedFound) {
    if (posOf[l] < 0) return null;
  }
  const forced = new Set<number>(lockedFound);
  const seqSet = new Set<number>(seq);
  let prevIdx = -1;
  for (const ch of seq) {
    const idx = posOf[ch];
    if (idx <= prevIdx) return null;
    for (let j = prevIdx + 1; j < idx; j++) forced.add(order[j]);
    prevIdx = idx;
  }
  if (forced.size > GIVEN_COUNT) return null;

  let unforcedAfter = 0;
  for (let j = prevIdx + 1; j < order.length; j++) {
    if (!lockedFound.has(order[j])) unforcedAfter++;
  }
  const kLeft = GIVEN_COUNT - forced.size;
  if (unforcedAfter <= kLeft) return null;

  const allPool: number[] = [];
  for (let j = 0; j < order.length; j++) {
    if (!lockedFound.has(order[j])) allPool.push(j);
  }
  const probs = lockProbs(counts, allPool, GIVEN_COUNT - lockedFound.size);

  let reach = 1;
  for (let j = 0; j <= prevIdx; j++) {
    const ch = order[j];
    if (lockedFound.has(ch)) continue;
    const pLock = probs.get(j) ?? 0;
    reach *= seqSet.has(ch) ? 1 - pLock : pLock;
  }

  const dist = new Map<number, number>();
  let skippedUnforced = 0;
  for (let j = prevIdx + 1; j < order.length; j++) {
    const ch = order[j];
    if (lockedFound.has(ch)) continue;
    const mustStop = skippedUnforced === kLeft;
    const pLock = mustStop ? 0 : (probs.get(j) ?? 0);
    if (!triedWrong.has(ch)) {
      dist.set(ch, reach * (1 - pLock));
    }
    if (mustStop) break;
    reach *= pLock;
    skippedUnforced++;
  }
  return dist.size > 0 ? dist : null;
}

function pickLetter(
  seq: readonly number[],
  lockedFound: ReadonlySet<number>,
  triedWrong: ReadonlySet<number>,
): number {
  const totals = new Float64Array(26);
  let anyCandidate = false;
  for (const cand of CANDIDATES) {
    const dist = evalCandidate(cand, seq, lockedFound, triedWrong);
    if (!dist) continue;
    anyCandidate = true;
    for (const [ch, w] of dist) totals[ch] += w;
  }
  if (anyCandidate) {
    let bestCh = -1;
    let bestW = -1;
    for (let ch = 0; ch < 26; ch++) {
      if (seq.includes(ch) || lockedFound.has(ch) || triedWrong.has(ch)) continue;
      if (totals[ch] > bestW) {
        bestW = totals[ch];
        bestCh = ch;
      }
    }
    if (bestCh >= 0) return bestCh;
  }
  for (const ch of FRENCH_FREQ) {
    if (!seq.includes(ch) && !lockedFound.has(ch) && !triedWrong.has(ch)) return ch;
  }
  return -1;
}

/** Plays a full 3-line Easy French round by touch, narrowing known sentences from live Easy feedback. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.choose('Français');
  await round.start();

  const seq: number[] = [];
  const lockedFound = new Set<number>();
  const triedWrong = new Set<number>();

  await round.untilEnd(async () => {
    const msg = (await round.status.textContent()) ?? '';
    if (msg.includes('déchiffrée')) {
      await round.tap(NEXT_PT.x, NEXT_PT.y);
      const after = (await round.status.textContent()) ?? '';
      if (!after.includes('déchiffrée')) {
        seq.length = 0;
        lockedFound.clear();
        triedWrong.clear();
      }
      return;
    }
    const letter = pickLetter(seq, lockedFound, triedWrong);
    if (letter < 0) {
      triedWrong.clear();
      return;
    }
    const ch = String.fromCharCode(97 + letter);
    await round.tap(KEY_PTS[letter].x, KEY_PTS[letter].y);
    const after = (await round.status.textContent()) ?? '';
    if (after.includes('déchiffrée')) return;
    const rightMatch = /^Oui\s+! Le ([a-z]) /.exec(after);
    if (rightMatch && rightMatch[1] === ch) {
      seq.push(letter);
      triedWrong.clear();
      return;
    }
    const wrongMatch = /^Non, le ([a-z]) /.exec(after);
    if (wrongMatch && wrongMatch[1] === ch) {
      triedWrong.add(letter);
      return;
    }
    const lockedMatch = /^Le ([a-z]) est déjà fixé\./.exec(after);
    if (lockedMatch && lockedMatch[1] === ch) {
      lockedFound.add(letter);
    }
  }, { timeout: 55_000, interval: 60 });

  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  const endText = (await round.page.locator('.end').textContent()) ?? '';
  const hasSentence = SENTENCES_FR.some((entry) => {
    const firstWord = entry.text.split(' ')[0];
    return endText.includes(entry.text) && endText.includes(firstWord);
  });
  if (!hasSentence) throw new Error(`Expected a known French sentence in end message, got: ${endText}`);
}
