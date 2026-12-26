export type LevelId = 'facile' | 'moyen' | 'difficile';
export type PlayMode = 'libre' | 'jour';
export type FeatureIndex = 0 | 1 | 2 | 3;
export type ValueIndex = 0 | 1 | 2;
export type Trio = readonly [number, number, number];

export interface LevelConfig {
  readonly code: 'f' | 'm' | 'd';
  readonly features: 3 | 4;
  readonly deckSize: 27 | 81;
  readonly traySize: 9 | 12;
  readonly target: 6 | 8 | 10;
  readonly maxInitTrios: number;
}

export const LEVELS: Readonly<Record<LevelId, LevelConfig>> = {
  facile: { code: 'f', features: 3, deckSize: 27, traySize: 9, target: 6, maxInitTrios: 12 },
  // In F_3^3 every 12-card subset has at least 4 trios (Fourier bound); 4 is the exact minimum.
  moyen: { code: 'm', features: 3, deckSize: 27, traySize: 12, target: 8, maxInitTrios: 4 },
  difficile: { code: 'd', features: 4, deckSize: 81, traySize: 12, target: 10, maxInitTrios: 4 },
};

export const MAX_HINTS = 3;
export const BASE_POINTS = 100;
export const STREAK_BONUS = 50;
export const MAX_STREAK_STEPS = 5;

export interface Mismatch {
  readonly feature: FeatureIndex;
  readonly majority: ValueIndex;
  readonly odd: ValueIndex;
}

export interface HintState {
  readonly trio: readonly [number, number, number];
  readonly shown: 1 | 2 | 3;
}

export interface SavedRound {
  readonly level: LevelId;
  readonly mode: PlayMode;
  readonly seed: number;
  readonly found: number;
  readonly score: number;
  readonly streak: number;
  readonly hintsLeft: number;
  readonly tray: number[];
  readonly selected: number[];
  readonly hint: HintState | null;
}

export type BestScores = Partial<Record<LevelId, number>>;

export function isLevelId(value: string | undefined): value is LevelId {
  return value === 'facile' || value === 'moyen' || value === 'difficile';
}

export function isPlayMode(value: string | undefined): value is PlayMode {
  return value === 'libre' || value === 'jour';
}

export function mulberry32(seed: number): () => number {
  let a = (seed | 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function todayKey(date = new Date()): number {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

export function dailySeed(level: LevelId, dayKey: number): number {
  const off = level === 'facile' ? 11 : level === 'moyen' ? 23 : 37;
  let h = (dayKey * 31 + off) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  return (h % 0x7ffffffe) + 1;
}

export const shapeOf = (id: number): ValueIndex => (id % 3) as ValueIndex;
export const metalOf = (id: number): ValueIndex => (Math.floor(id / 3) % 3) as ValueIndex;
export const enamelOf = (id: number): ValueIndex => (Math.floor(id / 9) % 3) as ValueIndex;
export const hangerOf = (id: number): ValueIndex => (Math.floor(id / 27) % 3) as ValueIndex;
export const featureOf = (id: number, feature: FeatureIndex): ValueIndex =>
  (feature === 0 ? shapeOf(id) : feature === 1 ? metalOf(id) : feature === 2 ? enamelOf(id) : hangerOf(id));
export const makePendant = (shape: number, metal: number, enamel: number, hanger = 0): number =>
  shape + metal * 3 + enamel * 9 + hanger * 27;

export function isTrio(a: number, b: number, c: number, features: 3 | 4): boolean {
  if (a === b || b === c || a === c) return false;
  for (let f = 0; f < features; f++) {
    const fi = f as FeatureIndex;
    if ((featureOf(a, fi) + featureOf(b, fi) + featureOf(c, fi)) % 3 !== 0) return false;
  }
  return true;
}

export function firstMismatch(a: number, b: number, c: number, features: 3 | 4): Mismatch | null {
  for (let f = 0; f < features; f++) {
    const fi = f as FeatureIndex;
    const va = featureOf(a, fi);
    const vb = featureOf(b, fi);
    const vc = featureOf(c, fi);
    if ((va + vb + vc) % 3 === 0) continue;
    if (va === vb) return { feature: fi, majority: va, odd: vc };
    if (va === vc) return { feature: fi, majority: va, odd: vb };
    return { feature: fi, majority: vb, odd: va };
  }
  return null;
}

export function findTrios(tray: readonly number[], features: 3 | 4): [number, number, number][] {
  const out: [number, number, number][] = [];
  const n = tray.length;
  for (let i = 0; i < n - 2; i++) {
    for (let j = i + 1; j < n - 1; j++) {
      for (let k = j + 1; k < n; k++) {
        if (isTrio(tray[i], tray[j], tray[k], features)) out.push([i, j, k]);
      }
    }
  }
  return out;
}

export const pointsForStreak = (streak: number): number =>
  BASE_POINTS + Math.min(Math.max(0, streak - 1), MAX_STREAK_STEPS) * STREAK_BONUS;

function shuffle<T>(arr: T[], rng: () => number): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

// Balanced 12-point subset of F_3^3 with exactly 4 trios: 4+4+4 across layers.
const BASE_FOUR_TRIO: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [0, 1, 0], [1, 0, 0], [1, 1, 0],
  [1, 1, 1], [1, 2, 1], [2, 1, 1], [2, 2, 1],
  [0, 0, 2], [0, 2, 2], [2, 0, 2], [2, 2, 2],
];
const AXIS_PERMS: readonly (readonly [number, number, number])[] = [
  [0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0],
];

function dealBalancedMoyen(rng: () => number): number[] {
  const shear = rng() < 0.5;
  const perm = AXIS_PERMS[Math.floor(rng() * 6)];
  const b0 = Math.floor(rng() * 3), b1 = Math.floor(rng() * 3), b2 = Math.floor(rng() * 3);
  const s0 = rng() < 0.5 ? 1 : 2, s1 = rng() < 0.5 ? 1 : 2, s2 = rng() < 0.5 ? 1 : 2;
  const bias = [b0, b1, b2];
  const scale = [s0, s1, s2];
  const tray = BASE_FOUR_TRIO.map(([x, y, z]) => {
    const src = [x, y, shear ? (z - x + 3) % 3 : z];
    const c0 = (src[perm[0]] * scale[0] + bias[0]) % 3;
    const c1 = (src[perm[1]] * scale[1] + bias[1]) % 3;
    const c2 = (src[perm[2]] * scale[2] + bias[2]) % 3;
    return makePendant(c0, c1, c2);
  });
  shuffle(tray, rng);
  return tray;
}

export function dealInitialTray(level: LevelId, seed: number): number[] {
  const cfg = LEVELS[level];
  const rng = mulberry32(seed);
  if (level === 'moyen') return dealBalancedMoyen(rng);
  const deck = Array.from({ length: cfg.deckSize }, (_, i) => i);
  for (let attempt = 0; attempt < 48; attempt++) {
    shuffle(deck, rng);
    const tray = deck.slice(0, cfg.traySize);
    const count = findTrios(tray, cfg.features).length;
    if (count >= 1 && count <= cfg.maxInitTrios) return tray;
  }
  const fallback = deck.slice(0, cfg.traySize);
  if (findTrios(fallback, cfg.features).length === 0) {
    const a = fallback[0], b = fallback[1];
    fallback[2] = makePendant(
      (3 - (shapeOf(a) + shapeOf(b)) % 3) % 3,
      (3 - (metalOf(a) + metalOf(b)) % 3) % 3,
      (3 - (enamelOf(a) + enamelOf(b)) % 3) % 3,
      cfg.features === 4 ? (3 - (hangerOf(a) + hangerOf(b)) % 3) % 3 : 0,
    );
  }
  return fallback;
}

export function dealReplacement(
  tray: readonly number[],
  slots: readonly [number, number, number],
  level: LevelId,
  rng: () => number,
): [number, number, number] {
  const cfg = LEVELS[level];
  const onTray = new Set<number>(tray);
  const pool: number[] = [];
  for (let id = 0; id < cfg.deckSize; id++) {
    if (!onTray.has(id)) pool.push(id);
  }
  shuffle(pool, rng);
  const cand = tray.slice();
  let best: [number, number, number] | null = null;
  let bestCount = 999;
  for (let attempt = 0; attempt < 24 && pool.length >= 3; attempt++) {
    const start = (attempt * 3) % (pool.length - 2);
    const pick: [number, number, number] = [pool[start], pool[start + 1], pool[start + 2]];
    if (attempt > 0) {
      const i0 = Math.floor(rng() * pool.length);
      let i1 = Math.floor(rng() * (pool.length - 1));
      if (i1 >= i0) i1++;
      let i2 = Math.floor(rng() * (pool.length - 2));
      const lo = Math.min(i0, i1), hi = Math.max(i0, i1);
      if (i2 >= lo) i2++;
      if (i2 >= hi) i2++;
      pick[0] = pool[i0]; pick[1] = pool[i1]; pick[2] = pool[i2];
    }
    cand[slots[0]] = pick[0]; cand[slots[1]] = pick[1]; cand[slots[2]] = pick[2];
    const count = findTrios(cand, cfg.features).length;
    if (count >= 1) {
      if (level !== 'moyen' && count <= 5) return pick;
      if (count < bestCount) {
        best = pick;
        bestCount = count;
        if (level === 'moyen' && count <= 4) return pick;
      }
    }
  }
  if (best) return best;
  for (let i = 0; i < pool.length - 2; i++) {
    for (let j = i + 1; j < pool.length - 1; j++) {
      for (let k = j + 1; k < pool.length; k++) {
        cand[slots[0]] = pool[i]; cand[slots[1]] = pool[j]; cand[slots[2]] = pool[k];
        if (findTrios(cand, cfg.features).length >= 1) return [pool[i], pool[j], pool[k]];
      }
    }
  }
  return [pool[0], pool[1], pool[2]];
}

export function pickHintTrio(
  tray: readonly number[],
  features: 3 | 4,
  selected: readonly number[],
): [number, number, number] {
  const trios = findTrios(tray, features);
  const trio = (selected.length > 0 && trios.find((t) => selected.every((s) => t.includes(s)))) || trios[0];
  if (selected.length === 0) return trio;
  const out: number[] = [];
  for (const s of trio) if (!selected.includes(s)) out.push(s);
  for (const s of trio) if (selected.includes(s)) out.push(s);
  return [out[0], out[1], out[2]];
}

export interface TutorialSetup {
  readonly tray: number[];
  readonly selected: number[];
  readonly targetSlot: number;
}

export function tutorialSetup(prepared: string | undefined): TutorialSetup {
  if (prepared === 'tut-2') {
    return { tray: [0, 13, 2, 15, 19, 26, 21, 7, 14], selected: [0, 1], targetSlot: 5 };
  }
  if (prepared === 'tut-3') {
    return { tray: [1, 13, 6, 11, 26, 21, 25, 9, 5], selected: [0, 1], targetSlot: 4 };
  }
  if (prepared === 'tut-4') {
    return { tray: dealInitialTray('facile', 1), selected: [], targetSlot: -1 };
  }
  return { tray: [0, 9, 18, 4, 17, 25, 5, 10, 20], selected: [0, 1], targetSlot: 2 };
}

const pad2 = (n: number): string => (n < 10 ? `0${n}` : String(n));

export function encodeSave(s: SavedRound): string {
  const lvl = LEVELS[s.level].code;
  const mode = s.mode === 'jour' ? 'j' : 'l';
  const tray = s.tray.map(pad2).join('');
  const sel = s.selected.join(',');
  const hint = s.hint ? `${s.hint.trio[0]}.${s.hint.trio[1]}.${s.hint.trio[2]}:${s.hint.shown}` : '';
  return ['1', lvl, mode, s.seed.toString(36), String(s.found), String(s.score), String(s.streak), String(s.hintsLeft), tray, sel, hint].join('|');
}

export function decodeSave(text: string | undefined): SavedRound | null {
  if (!text || text.length > 96) return null;
  const parts = text.split('|');
  if (parts.length !== 11 || parts[0] !== '1') return null;
  const level: LevelId | null = parts[1] === 'f' ? 'facile' : parts[1] === 'm' ? 'moyen' : parts[1] === 'd' ? 'difficile' : null;
  const mode: PlayMode | null = parts[2] === 'l' ? 'libre' : parts[2] === 'j' ? 'jour' : null;
  if (!level || !mode) return null;
  const cfg = LEVELS[level];
  if (!/^[0-9a-z]+$/.test(parts[3]) || !/^\d+$/.test(parts[4]) || !/^\d+$/.test(parts[5])) return null;
  if (!/^\d+$/.test(parts[6]) || !/^[0-3]$/.test(parts[7])) return null;
  const seed = parseInt(parts[3], 36);
  const found = Number(parts[4]);
  const score = Number(parts[5]);
  const streak = Number(parts[6]);
  const hintsLeft = Number(parts[7]);
  if (!Number.isSafeInteger(seed) || seed < 1 || seed > 0xffffffff) return null;
  if (found > cfg.target || score > 99999 || streak > cfg.target || hintsLeft > MAX_HINTS) return null;
  const rawTray = parts[8];
  if (rawTray.length !== cfg.traySize * 2 || !/^\d+$/.test(rawTray)) return null;
  const tray: number[] = [];
  const seen = new Set<number>();
  for (let i = 0; i < cfg.traySize; i++) {
    const id = Number(rawTray.slice(i * 2, i * 2 + 2));
    if (id < 0 || id >= cfg.deckSize || seen.has(id)) return null;
    seen.add(id);
    tray.push(id);
  }
  if (findTrios(tray, cfg.features).length < 1) return null;
  const selected: number[] = [];
  if (parts[9] !== '') {
    const selParts = parts[9].split(',');
    if (selParts.length > 2) return null;
    const selSeen = new Set<number>();
    for (const tok of selParts) {
      if (!/^\d{1,2}$/.test(tok)) return null;
      const idx = Number(tok);
      if (idx < 0 || idx >= cfg.traySize || selSeen.has(idx)) return null;
      selSeen.add(idx);
      selected.push(idx);
    }
  }
  let hint: HintState | null = null;
  if (parts[10] !== '') {
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{1,2}):([123])$/.exec(parts[10]);
    if (!m) return null;
    const i0 = Number(m[1]), i1 = Number(m[2]), i2 = Number(m[3]), shown = Number(m[4]) as 1 | 2 | 3;
    if (i0 >= cfg.traySize || i1 >= cfg.traySize || i2 >= cfg.traySize) return null;
    if (!isTrio(tray[i0], tray[i1], tray[i2], cfg.features)) return null;
    hint = { trio: [i0, i1, i2], shown };
  }
  return { level, mode, seed, found, score, streak, hintsLeft, tray, selected, hint };
}

export function decodeProgress(text: string | undefined): BestScores {
  const best: BestScores = {};
  if (!text) return best;
  const parts = text.split('|');
  if (parts.length !== 4 || parts[0] !== '1') return best;
  const keys: readonly LevelId[] = ['facile', 'moyen', 'difficile'];
  keys.forEach((k, i) => {
    const raw = parts[i + 1];
    if (/^\d+$/.test(raw)) {
      const v = Number(raw);
      if (Number.isSafeInteger(v) && v > 0 && v <= 99999) best[k] = v;
    }
  });
  return best;
}

export function encodeProgress(best: BestScores): string {
  const keys: readonly LevelId[] = ['facile', 'moyen', 'difficile'];
  return ['1', ...keys.map((k) => (best[k] && best[k]! > 0 ? String(Math.round(best[k]!)) : ''))].join('|');
}

export function recordBest(progress: string | undefined, level: LevelId, score: number): string {
  const best = decodeProgress(progress);
  const val = Math.max(0, Math.round(score));
  if (val > 0 && (!best[level] || val > best[level]!)) best[level] = val;
  return encodeProgress(best);
}
