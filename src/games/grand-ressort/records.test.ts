import { describe, expect, it } from 'vitest';
import { readLevel } from '../../platform';
import { writeBest } from './kept';
import { CLASSIC_SLOTS, goldThreshold, MANIFEST, PILOT_SLOT, SLOT_COUNT, SLOT_GEARS, SLOT_IDS, slotIndexOf, WORLD_IDS } from './manifest';
import { readAdventureHeader, readAdventureRound, restoreRoundOptions, writeAdventureRound } from './position';
import { isPilotPreview, PILOT_PREVIEW } from './preview';
import {
  emptyRecords, entryIndex, isNewerRecords, isSlotGold, isSlotPunched, isWorldRepaired, MAX_RECORD_STEPS,
  mergeRecords, projectLegacyBest, R2_BYTES, R2_TOTAL_LENGTH, readRecords, RECORD_PACES, recordSlotWin,
  summaryCounts, worldPunches, writeRecordsR2,
} from './records';

describe('manifest', () => {
  it('defines 8 worlds, 64 unique slot ids and exact gear totals (320 in W1, 1860 total)', () => {
    expect(WORLD_IDS).toEqual(['atelier', 'sechoir', 'corderie', 'etain', 'decoupe', 'lanternes', 'toits', 'parterre']);
    expect(MANIFEST).toHaveLength(8);
    expect(SLOT_IDS).toHaveLength(SLOT_COUNT);
    expect(new Set(SLOT_IDS).size).toBe(64);
    expect(MANIFEST[0].gears.reduce((a, b) => a + b, 0)).toBe(320);
    expect(SLOT_GEARS.reduce((a, b) => a + b, 0)).toBe(1860);
    expect(MANIFEST[0].publishedMask).toBe(0b00000001);
    expect(MANIFEST.slice(1).every((w) => w.publishedMask === 0)).toBe(true);
    expect(goldThreshold(PILOT_SLOT)).toBe(8);
  });
});

describe('preview gate', () => {
  it('is off by default, never activates from query parameters, and requires explicit dev/test wiring', () => {
    expect(PILOT_PREVIEW).toBe(false);
    expect(isPilotPreview()).toBe(false);
    expect(isPilotPreview(false)).toBe(false);
    // Even if a URL query contains ?preview=ressort, isPilotPreview() stays false.
    const previousLocation = globalThis.location;
    try {
      Object.defineProperty(globalThis, 'location', { value: { search: '?preview=ressort' }, configurable: true });
      expect(isPilotPreview()).toBe(false);
    } finally {
      if (previousLocation === undefined) delete (globalThis as { location?: Location }).location;
      else Object.defineProperty(globalThis, 'location', { value: previousLocation, configurable: true });
    }
    expect(isPilotPreview(true)).toBe(Boolean(import.meta.env?.DEV));
  });
});

describe('R2 records codec', () => {
  it('encodes all 192 pace records plus 16 shadows and 8 tricks in exactly 1,031 ASCII chars (771 bytes)', () => {
    expect(R2_BYTES).toBe(771);
    expect(R2_TOTAL_LENGTH).toBe(1031);
    const records = emptyRecords();
    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      for (const [p, pace] of RECORD_PACES.entries()) {
        recordSlotWin(records, slot, pace, 300 + slot * 17 + p * 31, SLOT_GEARS[slot]);
      }
    }
    records.shadows = 0xffff;
    records.tricks = 0xff;
    const encoded = writeRecordsR2(records);
    expect(encoded.length).toBe(1031);
    expect(encoded.length).toBeLessThan(2000);
    expect(encoded).toMatch(/^R2\.[A-Za-z0-9+/]{1028}$/);

    const decoded = readRecords(encoded);
    expect(decoded.shadows).toBe(0xffff);
    expect(decoded.tricks).toBe(0xff);
    for (let slot = 0; slot < SLOT_COUNT; slot++) {
      expect(isSlotPunched(decoded, slot)).toBe(true);
      expect(isSlotGold(decoded, slot)).toBe(true);
      for (const [p, pace] of RECORD_PACES.entries()) {
        expect(decoded.entries[entryIndex(slot, pace)]).toEqual({ steps: 300 + slot * 17 + p * 31, gears: SLOT_GEARS[slot] });
      }
    }
    expect(summaryCounts(decoded)).toEqual({ courses: 64, parts: 8, shadows: 16, tricks: 8 });
    for (let w = 1; w <= 8; w++) expect(isWorldRepaired(decoded, w)).toBe(true);
  });

  it('reads v1 JSON records, retains independent min time and max gears, and projects only the 4 classic slots back to v1', () => {
    const v1 = writeBest({ 'etabli/normal': [1500, 18], 'horloge/calme': [1300, 24], 'boite/vif': [4200, 88] });
    const records = readRecords(v1);
    expect(records.entries[entryIndex(CLASSIC_SLOTS.etabli, 'normal')]).toEqual({ steps: 1500, gears: 18 });
    expect(records.entries[entryIndex(CLASSIC_SLOTS.horloge, 'calme')]).toEqual({ steps: 1300, gears: 24 });
    expect(records.entries[entryIndex(CLASSIC_SLOTS.boite, 'vif')]).toEqual({ steps: 4200, gears: 88 });
    expect(worldPunches(records, 1)).toBe(3);

    // Add a pilot win: it must stay out of the v1 projection so v0.2.173 stays clean.
    const win = recordSlotWin(records, PILOT_SLOT, 'normal', 585, 10);
    expect(win).toMatchObject({ wasPunched: false, wasGold: false, isGold: true, isNewBest: false });
    expect(worldPunches(records, 1)).toBe(4);
    expect(isSlotGold(records, PILOT_SLOT)).toBe(true);

    // Faster time with fewer gears keeps independent min time and max gears.
    const win2 = recordSlotWin(records, PILOT_SLOT, 'normal', 540, 6);
    expect(win2).toMatchObject({ wasPunched: true, wasGold: true, isGold: true, isNewBest: true });
    expect(records.entries[entryIndex(PILOT_SLOT, 'normal')]).toEqual({ steps: 540, gears: 10 });

    const projected = JSON.parse(projectLegacyBest(records)) as { version: number; best: Record<string, [number, number]> };
    expect(projected).toEqual({
      version: 1,
      best: { 'etabli/normal': [1500, 18], 'horloge/calme': [1300, 24], 'boite/vif': [4200, 88] },
    });
  });

  it('merges R2 and v1 records by min positive time, max gears and OR flags, and preserves highest newer versions read-only', () => {
    const a = emptyRecords();
    recordSlotWin(a, PILOT_SLOT, 'normal', 730, 11);
    recordSlotWin(a, CLASSIC_SLOTS.etabli, 'normal', 1500, 12);
    a.shadows = 0b0010;
    a.tricks = 0b0001;
    const r2A = writeRecordsR2(a);

    // Older v0.2.173 client wrote a faster etabli time with fewer gears and a new horloge record.
    const oldV1 = writeBest({ 'etabli/normal': [1400, 8], 'horloge/vif': [980, 19] });
    const merged = readRecords(mergeRecords(r2A, oldV1));
    expect(merged.entries[entryIndex(PILOT_SLOT, 'normal')]).toEqual({ steps: 730, gears: 11 });
    expect(merged.entries[entryIndex(CLASSIC_SLOTS.etabli, 'normal')]).toEqual({ steps: 1400, gears: 12 });
    expect(merged.entries[entryIndex(CLASSIC_SLOTS.horloge, 'vif')]).toEqual({ steps: 980, gears: 19 });
    expect(merged.shadows).toBe(0b0010);
    expect(merged.tricks).toBe(0b0001);

    // Higher version stays untouched read-only; between two newer versions, higher version wins (latest on tie).
    const newer = 'R3.futurepayload';
    const evenNewer = 'R4.newerpayload';
    expect(isNewerRecords(newer)).toBe(true);
    expect(mergeRecords(r2A, newer)).toBe(newer);
    expect(mergeRecords(newer, oldV1)).toBe(newer);
    expect(mergeRecords(newer, evenNewer)).toBe(evenNewer);
    expect(mergeRecords(evenNewer, newer)).toBe(evenNewer);
    expect(mergeRecords('R3.older', 'R3.latest')).toBe('R3.latest');
    expect(summaryCounts(readRecords(newer))).toEqual({ courses: 0, parts: 0, shadows: 0, tricks: 0 });
  });

  it('rejects malformed base64 and salvages valid fixed records while dropping impossible entries', () => {
    const good = emptyRecords();
    recordSlotWin(good, PILOT_SLOT, 'calme', 610, 9);
    const validStr = writeRecordsR2(good);
    // Reject truncated, padded, URL-safe, whitespace, non-ASCII.
    for (const bad of ['R2.', validStr.slice(0, -1), `${validStr}A`, `${validStr.slice(0, -1)}=`, validStr.replace('A', '-'), validStr.replace('A', ' '), 'R2.' + 'é'.repeat(1028)]) {
      expect(summaryCounts(readRecords(bad)), bad.slice(0, 16)).toEqual({ courses: 0, parts: 0, shadows: 0, tricks: 0 });
    }

    // Build a valid base64 R2 with one valid entry (slot 0 calme) and three corrupt entries.
    const rawBytes = new Uint8Array(R2_BYTES);
    rawBytes[0] = 610 & 0xff; rawBytes[1] = (610 >> 8) & 0xff; rawBytes[2] = 0; rawBytes[3] = 9;
    rawBytes[7] = 5;
    rawBytes[8] = 500 & 0xff; rawBytes[9] = (500 >> 8) & 0xff; rawBytes[11] = 99;
    const tooBig = MAX_RECORD_STEPS + 1;
    rawBytes[12] = tooBig & 0xff; rawBytes[13] = (tooBig >> 8) & 0xff; rawBytes[14] = (tooBig >> 16) & 0xff; rawBytes[15] = 5;
    const crafted = `R2.${Buffer.from(rawBytes).toString('base64')}`;
    const salvaged = readRecords(crafted);
    expect(salvaged.entries[entryIndex(0, 'calme')]).toEqual({ steps: 610, gears: 9 });
    expect(salvaged.entries[entryIndex(0, 'normal')]).toBeUndefined();
    expect(salvaged.entries[entryIndex(0, 'vif')]).toBeUndefined();
    expect(salvaged.entries[entryIndex(1, 'calme')]).toBeUndefined();
  });
});

describe('adventure v2 position codec & restoreRound', () => {
  const sampleLevel = readLevel({
    id: 'billet',
    rows: [
      'A  *  L  K  *  Z',
      '################',
    ],
    signs: { K: { mark: 'key' } },
  });

  it('round-trips valid v2 positions and rejects corrupted tokens, revisions, unpublished slots, key bits and illegal trick flags', () => {
    const lamp = sampleLevel.marks.findIndex((m) => m.name === 'lamp');
    const piece = sampleLevel.marks.findIndex((m) => m.name === 'piece');
    const key = sampleLevel.marks.findIndex((m) => m.name === 'key');
    const taken = sampleLevel.marks.map((_, i) => i === lamp || i === piece);
    const encoded = writeAdventureRound({
      world: 1, slot: 1, revision: 1, mode: 's', start: 1, end: 1,
      pace: 'normal', phase: 'p', lamp, wound: 0.72, steps: 420, before: 0, got: 0, taken, trick: 0,
    });
    expect(encoded.length).toBeLessThanOrEqual(512);
    expect(readAdventureRound(encoded, sampleLevel, 1, 1, 0b00000001)).toEqual({
      world: 1, slot: 1, revision: 1, mode: 's', start: 1, end: 1,
      pace: 'normal', phase: 'p', lamp, wound: 0.72, steps: 420, before: 0, got: 0, taken, trick: 0,
    });

    // Receipt phase 'e' is valid too.
    const receiptPos = encoded.replace(' normal p ', ' normal e ');
    expect(readAdventureRound(receiptPos, sampleLevel, 1, 1, 0b00000001)?.phase).toBe('e');

    // Invalid variants.
    const withKeyBit = [...taken];
    withKeyBit[key] = true;
    const keyPos = writeAdventureRound({
      world: 1, slot: 1, revision: 1, mode: 's', start: 1, end: 1,
      pace: 'normal', phase: 'p', lamp, wound: 0.5, steps: 100, before: 0, got: 0, taken: withKeyBit, trick: 0,
    });
    const bad = [
      encoded.replace(/^2 /, '3 '), // wrong version
      encoded.replace(' 1 1 1 s ', ' 1 1 2 s '), // wrong revision
      encoded.replace(' 1 1 1 s 1 1 ', ' 1 2 1 s 2 2 '), // unpublished slot
      encoded.replace(' 1 1 1 s 1 1 ', ' 2 1 1 s 1 1 '), // unpublished world
      encoded.replace(' s 1 1 ', ' s 1 2 '), // single with start != end
      encoded.replace(' normal ', ' rapide '), // invalid pace
      encoded.replace(' p ', ' x '), // invalid phase
      encoded.replace(' 72 ', ' 101 '), // wound > 100
      encoded.replace(/ 0$/, ' 1'), // trick=1 on non-.7 slot
      encoded + '0', // extra mark bit
      keyPos, // key bit set
    ];
    for (const text of bad) {
      expect(readAdventureRound(text, sampleLevel, 1, 1, 0b00000001), text).toBeNull();
    }
    expect(readAdventureRound(encoded, sampleLevel, 2, 1, 0b00000001)).toBeNull(); // wrong expected world
    expect(readAdventureRound(encoded, sampleLevel, 1, 2, 0b00000001)).toBeNull(); // wrong expected revision
  });

  it('restores classic v1 and adventure v2 options cleanly while preserving view override', () => {
    const v1Single = '1 horloge calme 2 94 145 0 0 0110000000000000000000000000000';
    const v1Row = '1 horloge calme 2 94 145 2000 18 0110000000000000000000000000000';
    expect(restoreRoundOptions({ allure: 'vif', vue: '2d' }, v1Single, false)).toEqual({ niveau: 'horloge', allure: 'calme', vue: '2d' });
    expect(restoreRoundOptions({ allure: 'vif', vue: '3d' }, v1Row, false)).toEqual({ niveau: 'tout', allure: 'calme', vue: '3d' });
    expect(restoreRoundOptions({ monde: 'sechoir', niveau: 'billet', allure: 'vif', vue: '2d' }, v1Single, true)).toEqual({ monde: 'atelier', niveau: 'horloge', allure: 'calme', vue: '2d' });
    expect(restoreRoundOptions({ niveau: 'tout', allure: 'vif', vue: '2d' }, v1Single, true)).toEqual({ niveau: 'tout', allure: 'calme', vue: '2d' });

    const v2Pilot = '2 1 1 1 s 1 1 vif p 0 80 300 0 0 1000 0';
    expect(readAdventureHeader(v2Pilot)?.pace).toBe('vif');
    expect(restoreRoundOptions({ niveau: 'tout', allure: 'normal', vue: '3d' }, v2Pilot, false)).toEqual({ niveau: 'tout', allure: 'normal', vue: '3d' });
    expect(restoreRoundOptions({ niveau: 'horloge', allure: 'normal', vue: '3d' }, v2Pilot, true)).toEqual({ niveau: 'billet', allure: 'vif', vue: '3d' });
    expect(slotIndexOf(1, 1)).toBe(0);
    expect(slotIndexOf(8, 8)).toBe(63);
    expect(slotIndexOf(0, 1)).toBe(-1);
  });
});
