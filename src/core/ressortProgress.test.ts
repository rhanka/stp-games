import { expect, it } from 'vitest';
import { mergeRessortProgress, ressortLegacyProgress, ressortR2 } from './ressortProgress';

const encode = (bytes: Buffer) => 'R2.' + bytes.toString('base64');
const decode = (raw: string) => Buffer.from(raw.slice(3), 'base64');
const entry = (steps: number, gears: number) => steps + gears * 2 ** 24;

it('keeps all 192 entries, little-endian times, gear bytes, and the union of flags (d)', () => {
  const a = Buffer.alloc(771), b = Buffer.alloc(771);
  for (let i = 0; i < 192; i++) {
    a.writeUInt32LE(entry(400 + i, i), i * 4);
    b.writeUInt32LE(entry(600 - i, 255 - i), i * 4);
  }
  a.set([0x10, 0x02, 0x40], 768);
  b.set([0x01, 0x04, 0x80], 768);
  const merged = mergeRessortProgress(encode(a), encode(b))!;
  expect(merged).toHaveLength(1031);
  const data = decode(merged);
  for (let i = 0; i < 192; i++) {
    expect(data.readUInt32LE(i * 4)).toBe(entry(Math.min(400 + i, 600 - i), Math.max(i, 255 - i)));
  }
  expect([...data.subarray(768)]).toEqual([0x11, 0x06, 0xc0]);
  const v1 = JSON.stringify({ version: 1, best: { 'etabli/normal': [120, 254] } });
  expect(JSON.parse(ressortLegacyProgress(mergeRessortProgress(merged, v1)!)!).best['etabli/normal']).toEqual([120, 254]);
});

it('salvages valid siblings beside invalid times and rejects malformed binary payloads', () => {
  const bytes = Buffer.alloc(771);
  bytes.writeUInt32LE(entry(0, 99), 0);
  bytes.writeUInt32LE(entry(2_160_001, 99), 4);
  bytes.writeUInt32LE(entry(700, 255), 8);
  const blank = encode(Buffer.alloc(771));
  const merged = decode(mergeRessortProgress(blank, encode(bytes))!);
  expect(merged.readUInt32LE(0)).toBe(0);
  expect(merged.readUInt32LE(4)).toBe(0);
  expect(merged.readUInt32LE(8)).toBe(entry(700, 255));
  for (const corrupt of [blank.slice(0, -1), blank.slice(0, -1) + '=', blank.replace('A', ' '), blank.replace('A', '_')]) {
    expect(ressortR2(corrupt)).toBeUndefined();
    expect(mergeRessortProgress(blank, corrupt)).toBe(blank);
  }
});

it('maps legacy paces and classic ids to their wire offsets and projects only the four classic slots', () => {
  const best = { 'etabli/calme': [11, 1], 'horloge/normal': [22, 2], 'train/vif': [33, 3], 'boite/calme': [44, 4] };
  const raw = JSON.stringify({ version: 1, best: { ...best, 'billet/normal': [7, 9], 'train/vif/extra': [1, 1], 'constructor/calme': [1, 1] } });
  const r2 = ressortR2(raw)!;
  const bytes = decode(r2);
  expect([4, 12, 40, 68, 84].map(offset => bytes.readUInt32LE(offset))).toEqual([
    entry(7, 9), entry(11, 1), entry(22, 2), entry(33, 3), entry(44, 4),
  ]);
  expect(JSON.parse(ressortLegacyProgress(r2)!)).toEqual({ version: 1, best });
});
