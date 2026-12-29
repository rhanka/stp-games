// Writes what the tests hear, for people: AUDIO_FILES=<folder> [AUDIO_ONLY=<id>,<id>] npx vitest run src/audio/worlds/record
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { barsOf } from '@sentropic/sound/score';
import { RATE } from '@sentropic/sound/synthesis';
import { WORLD_IDS } from '.';
import { record } from './render';
import { WORLDS } from './testing';

function wav([left, right]: [Float32Array, Float32Array]): Uint8Array {
  const data = Buffer.alloc(44 + left.length * 4);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + left.length * 4, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(RATE, 24);
  data.writeUInt32LE(RATE * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(left.length * 4, 40);
  left.forEach((value, i) => {
    data.writeInt16LE(Math.round(value * 32767), 44 + i * 4);
    data.writeInt16LE(Math.round(right[i] * 32767), 46 + i * 4);
  });
  return data;
}

const { AUDIO_FILES: folder, AUDIO_ONLY: only } = process.env;
const wanted = only?.split(',');
it.runIf(folder).each(WORLD_IDS.filter((id) => !wanted || wanted.includes(id)))('writes %s', async (id) => {
  const world = WORLDS[id];
  // Forty seconds: the start, a game that gets lively, its last lap, a win.
  writeFileSync(`${folder}/${id}.wav`, wav(await record(id, 40, (second) => (second < 24 ? 0.25 + second / 60 : 1), 35)));
  // Then the whole form in the middle of a game, and the first bars of the next time through it.
  const tension = 0.5;
  const pace = 60 / (world.tempo * (1 + (world.rush ?? 0) * tension));
  const steps = [world.opening, ...world.form].map(({ section }) => ({ name: section, seconds: barsOf(world.sections[section]) * world.beats * pace }));
  const seconds = steps.reduce((sum, step) => sum + step.seconds, 0);
  writeFileSync(`${folder}/${id}.full.wav`, wav(await record(id, Math.ceil(seconds) + 8, () => tension)));
  writeFileSync(`${folder}/${id}.json`, JSON.stringify({ tempo: world.tempo, rush: world.rush, seconds, steps }));
}, 120_000);
