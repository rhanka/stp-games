/**
 * Pure durable records codec for Le Grand Ressort (`R2.` + canonical base64 of 771 bytes, plus v1 JSON compatibility).
 * Zero DOM, shell or level-row dependencies: ready for foundation dual-storage handoff alongside `manifest.ts`.
 */
import { CLASSIC_SLOTS, type ClassicId, goldThreshold, PILOT_ID, PILOT_SLOT, SLOT_COUNT, SLOT_GEARS, SLOTS_PER_WORLD, WORLDS_COUNT } from './manifest';

export const RECORD_PACES = ['calme', 'normal', 'vif'] as const;
export type RecordPace = (typeof RECORD_PACES)[number];

/** Maximum accepted step counter (10 hours at 60 Hz), matching v1. */
export const MAX_RECORD_STEPS = 60 * 60 * 60 * 10;

const R2_PREFIX = 'R2.';
/** 64 slots * 3 paces * 4 bytes + 2 shadow bytes + 1 trick byte = 771 bytes. */
export const R2_BYTES = SLOT_COUNT * RECORD_PACES.length * 4 + 3;
/** 771 / 3 * 4 = 1028 canonical base64 characters without padding. */
export const R2_BASE64_LENGTH = (R2_BYTES / 3) * 4;
/** 3-char prefix + 1028-char payload = 1031 ASCII characters, inside the 2,000-char storage guard. */
export const R2_TOTAL_LENGTH = R2_PREFIX.length + R2_BASE64_LENGTH;

export interface SlotRecord {
  readonly steps: number;
  readonly gears: number;
}

export interface Records {
  /** Indexed by `slotIndex * 3 + paceIndex` (0..191). Absent entries are undefined. */
  readonly entries: (SlotRecord | undefined)[];
  /** 16-bit bitmask of collected silhouettes (low bit first in world then .3/.5 order). */
  shadows: number;
  /** 8-bit bitmask of completed tricks (low bit first in world order). */
  tricks: number;
}

export const entryIndex = (slotIndex: number, pace: RecordPace): number => slotIndex * RECORD_PACES.length + RECORD_PACES.indexOf(pace);

export const emptyRecords = (): Records => ({ entries: Array<SlotRecord | undefined>(SLOT_COUNT * RECORD_PACES.length).fill(undefined), shadows: 0, tricks: 0 });

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const B64_LOOKUP = new Int16Array(128).fill(-1);
for (let i = 0; i < B64.length; i++) B64_LOOKUP[B64.charCodeAt(i)] = i;

function encodeBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + B64[n & 63];
  }
  return out;
}

function decodeBase64(text: string): Uint8Array | null {
  if (text.length !== R2_BASE64_LENGTH) return null;
  const out = new Uint8Array(R2_BYTES);
  for (let i = 0, j = 0; i < text.length; i += 4, j += 3) {
    const c0 = text.charCodeAt(i);
    const c1 = text.charCodeAt(i + 1);
    const c2 = text.charCodeAt(i + 2);
    const c3 = text.charCodeAt(i + 3);
    if (c0 >= 128 || c1 >= 128 || c2 >= 128 || c3 >= 128) return null;
    const v0 = B64_LOOKUP[c0];
    const v1 = B64_LOOKUP[c1];
    const v2 = B64_LOOKUP[c2];
    const v3 = B64_LOOKUP[c3];
    if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return null;
    const n = (v0 << 18) | (v1 << 12) | (v2 << 6) | v3;
    out[j] = (n >> 16) & 0xff;
    out[j + 1] = (n >> 8) & 0xff;
    out[j + 2] = n & 0xff;
  }
  return out;
}

const recordsVersion = (raw: string | undefined): number => {
  if (!raw) return 0;
  const match = /^R(\d+)\./.exec(raw);
  return match ? Number(match[1]) : 0;
};

/** True when a stored progress string comes from a newer R-format version (R3., R4., ...). */
export const isNewerRecords = (raw: string | undefined): boolean => recordsVersion(raw) > 2;

/** True when the raw progress string uses the R2. binary record representation. */
export const isR2Progress = (raw: string | undefined): boolean => typeof raw === 'string' && raw.startsWith(R2_PREFIX);

const LEGACY_KEYS: readonly [ClassicId, number][] = Object.entries(CLASSIC_SLOTS) as [ClassicId, number][];
const V1_SLOTS: Readonly<Record<string, number>> = { ...CLASSIC_SLOTS, [PILOT_ID]: PILOT_SLOT };

function setBestEntry(records: Records, slotIndex: number, pace: RecordPace, steps: number, gears: number): void {
  const maxGears = SLOT_GEARS[slotIndex];
  if (maxGears === undefined || !Number.isInteger(steps) || !Number.isInteger(gears)) return;
  if (steps < 1 || steps > MAX_RECORD_STEPS || gears < 0 || gears > maxGears) return;
  const at = entryIndex(slotIndex, pace);
  const prev = records.entries[at];
  records.entries[at] = prev ? { steps: Math.min(prev.steps, steps), gears: Math.max(prev.gears, gears) } : { steps, gears };
}

/** Decodes `R2.` records or v1 JSON bests into a unified `Records` table. Salvages valid fixed entries and ignores damaged data. */
export function readRecords(raw: string | undefined): Records {
  const records = emptyRecords();
  if (!raw || isNewerRecords(raw)) return records;
  if (raw.startsWith(R2_PREFIX)) {
    const bytes = decodeBase64(raw.slice(R2_PREFIX.length));
    if (!bytes) return records;
    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      for (let p = 0; p < RECORD_PACES.length; p++) {
        const offset = (slot * RECORD_PACES.length + p) * 4;
        const steps = bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
        const gears = bytes[offset + 3];
        if (steps === 0 && gears === 0) continue;
        setBestEntry(records, slot, RECORD_PACES[p], steps, gears);
      }
    }
    records.shadows = (bytes[768] | (bytes[769] << 8)) & 0xffff;
    records.tricks = bytes[770] & 0xff;
    return records;
  }
  try {
    const data = JSON.parse(raw) as { version?: unknown; best?: unknown };
    if (data?.version !== 1 || typeof data.best !== 'object' || data.best === null) return records;
    for (const [key, value] of Object.entries(data.best).slice(0, 60)) {
      const [id, pace] = key.split('/');
      if (key !== `${id}/${pace}` || !Object.hasOwn(V1_SLOTS, id) || !RECORD_PACES.includes(pace as RecordPace)) continue;
      if (!Array.isArray(value) || value.length !== 2) continue;
      const [steps, gears] = value;
      setBestEntry(records, V1_SLOTS[id], pace as RecordPace, steps, gears);
    }
  } catch {
    // Damaged progress: return empty records.
  }
  return records;
}

/** Encodes a `Records` table into the exact 1,031-character `R2.` ASCII string. */
export function writeRecordsR2(records: Records): string {
  const bytes = new Uint8Array(R2_BYTES);
  for (let slot = 0; slot < SLOT_COUNT; slot++) {
    const cap = SLOT_GEARS[slot];
    for (let p = 0; p < RECORD_PACES.length; p++) {
      const entry = records.entries[slot * RECORD_PACES.length + p];
      if (!entry || entry.steps < 1) continue;
      const steps = Math.min(MAX_RECORD_STEPS, Math.round(entry.steps));
      const gears = Math.min(cap, Math.max(0, Math.round(entry.gears)));
      const offset = (slot * RECORD_PACES.length + p) * 4;
      bytes[offset] = steps & 0xff;
      bytes[offset + 1] = (steps >> 8) & 0xff;
      bytes[offset + 2] = (steps >> 16) & 0xff;
      bytes[offset + 3] = gears & 0xff;
    }
  }
  bytes[768] = records.shadows & 0xff;
  bytes[769] = (records.shadows >> 8) & 0xff;
  bytes[770] = records.tricks & 0xff;
  return R2_PREFIX + encodeBase64(bytes);
}

/** Projects only the four classic courses into the v1 JSON format readable by v0.2.173. Empty string if none exist. */
export function projectLegacyBest(records: Records): string {
  const best: Record<string, readonly [number, number]> = {};
  for (const [id, slot] of LEGACY_KEYS) {
    for (const pace of RECORD_PACES) {
      const entry = records.entries[entryIndex(slot, pace)];
      if (entry) best[`${id}/${pace}`] = [entry.steps, entry.gears];
    }
  }
  return Object.keys(best).length > 0 ? JSON.stringify({ version: 1, best }) : '';
}

/** Updates one slot/pace record in place with independent min time and max gears. */
export function recordSlotWin(records: Records, slotIndex: number, pace: RecordPace, steps: number, gears: number): {
  readonly wasPunched: boolean;
  readonly wasGold: boolean;
  readonly isGold: boolean;
  readonly previousSteps: number;
  readonly isNewBest: boolean;
} {
  const wasPunched = isSlotPunched(records, slotIndex);
  const wasGold = isSlotGold(records, slotIndex);
  const at = entryIndex(slotIndex, pace);
  const prev = records.entries[at];
  const previousSteps = prev?.steps ?? Infinity;
  const clampedSteps = Math.max(1, Math.min(MAX_RECORD_STEPS, Math.round(steps)));
  const clampedGears = Math.max(0, Math.min(SLOT_GEARS[slotIndex] ?? 0, Math.round(gears)));
  setBestEntry(records, slotIndex, pace, clampedSteps, clampedGears);
  const isGold = isSlotGold(records, slotIndex);
  return {
    wasPunched,
    wasGold,
    isGold,
    previousSteps,
    isNewBest: previousSteps < Infinity && clampedSteps < previousSteps,
  };
}

/** Merges two progress strings by min positive time, max gears and OR flags. Preserves unknown newer versions (highest version, latest on tie). */
export function mergeRecords(first: string | undefined, second: string | undefined): string {
  if (!first) return second ?? '';
  if (!second) return first;
  const v1 = recordsVersion(first);
  const v2 = recordsVersion(second);
  if (v1 > 2 || v2 > 2) return v2 >= v1 ? second : first;
  const a = readRecords(first);
  const b = readRecords(second);
  const merged = emptyRecords();
  for (let i = 0; i < merged.entries.length; i++) {
    const ea = a.entries[i];
    const eb = b.entries[i];
    if (ea && eb) merged.entries[i] = { steps: Math.min(ea.steps, eb.steps), gears: Math.max(ea.gears, eb.gears) };
    else merged.entries[i] = ea ?? eb;
  }
  merged.shadows = (a.shadows | b.shadows) & 0xffff;
  merged.tricks = (a.tricks | b.tricks) & 0xff;
  return writeRecordsR2(merged);
}

/** Whether any pace has completed this 0-based slot. */
export function isSlotPunched(records: Records, slotIndex: number): boolean {
  const base = slotIndex * RECORD_PACES.length;
  return records.entries[base] !== undefined || records.entries[base + 1] !== undefined || records.entries[base + 2] !== undefined;
}

/** Whether any single completed run on this 0-based slot earned at least half its gears rounded up. */
export function isSlotGold(records: Records, slotIndex: number): boolean {
  const need = goldThreshold(slotIndex);
  const base = slotIndex * RECORD_PACES.length;
  for (let p = 0; p < RECORD_PACES.length; p++) {
    if ((records.entries[base + p]?.gears ?? 0) >= need) return true;
  }
  return false;
}

/** Number of distinct punched slots (0..8) in a 1-based world. */
export function worldPunches(records: Records, world: number): number {
  const start = (world - 1) * SLOTS_PER_WORLD;
  let count = 0;
  for (let i = 0; i < SLOTS_PER_WORLD; i++) if (isSlotPunched(records, start + i)) count++;
  return count;
}

export const isWorldRepaired = (records: Records, world: number): boolean => worldPunches(records, world) === SLOTS_PER_WORLD;

const popcount = (mask: number): number => {
  let count = 0;
  for (let n = mask >>> 0; n > 0; n &= n - 1) count++;
  return count;
};

export interface SummaryCounts {
  readonly courses: number;
  readonly parts: number;
  readonly shadows: number;
  readonly tricks: number;
}

export function summaryCounts(records: Records): SummaryCounts {
  let courses = 0;
  let parts = 0;
  for (let world = 1; world <= WORLDS_COUNT; world++) {
    const punched = worldPunches(records, world);
    courses += punched;
    if (punched === SLOTS_PER_WORLD) parts++;
  }
  return { courses, parts, shadows: popcount(records.shadows & 0xffff), tricks: popcount(records.tricks & 0xff) };
}

export function hasAnyRecord(records: Records): boolean {
  return records.shadows !== 0 || records.tricks !== 0 || records.entries.some((entry) => entry !== undefined);
}
