// SPDX-License-Identifier: Apache-2.0
// Measure the original Headroom rich bank. With an output directory, render shortened notes there.
// Usage: node scripts/music/piano-tails.mjs <source directory> [output directory]
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [source, output] = process.argv.slice(2);
if (!source) throw new Error('Give the original Headroom rich sample directory');
const rate = 44100;
const duration = 8;
const fade = 1.5;
const window = 0.25;

function open(file) {
  const waveform = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ar', String(rate), '-ac', '2', '-f', 'f32le', 'pipe:1'],
    { maxBuffer: 16 * 1024 * 1024 });
  return new Float32Array(waveform.buffer, waveform.byteOffset, waveform.length / 4);
}

function levels(waveform, from) {
  const first = Math.round(from * rate);
  const frames = window * rate;
  return [0, 1].map((channel) => {
    let power = 0;
    let peak = 0;
    for (let frame = first; frame < first + frames; frame++) {
      const sample = waveform[2 * frame + channel];
      power += sample ** 2;
      peak = Math.max(peak, Math.abs(sample));
    }
    return [10 * Math.log10(power / frames), 20 * Math.log10(peak)];
  });
}

/** Compare the last quarter second before the proposed endpoint with the attack, in the louder relative channel. */
function drop(waveform, at = duration) {
  const start = levels(waveform, 0);
  const tail = levels(waveform, at - window);
  return [0, 1].map((meter) => Math.max(...tail.map((channel, index) => channel[meter] - start[index][meter])));
}

if (output) mkdirSync(output, { recursive: true });
let before = 0;
let after = 0;
console.log('| MIDI root | Original RMS Δ at 8 s (dB) | Original peak Δ at 8 s (dB) | Shipped length (s) | Shipped RMS Δ at end (dB) | Shipped peak Δ at end (dB) | Bytes before | Bytes after |');
console.log('| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
for (const name of readdirSync(source).filter((file) => /^\d+\.flac$/.test(file)).sort((a, b) => parseInt(a) - parseInt(b))) {
  const file = join(source, name);
  const samples = open(file);
  const seconds = samples.length / (rate * 2);
  const original = drop(samples);
  const end = original.every((db) => db <= -40) ? duration : duration + fade;
  const bytesBefore = statSync(file).size;

  let result = samples;
  let bytesAfter = bytesBefore;
  if (output) {
    const target = join(output, name);
    if (seconds > end) {
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-af', `atrim=end=${end},afade=t=out:st=${end - fade}:d=${fade}`,
        '-c:a', 'flac', '-sample_fmt', 's16', '-compression_level', '12', target]);
      result = open(target);
      if (result.length !== end * rate * 2) throw new Error(`${name}: unexpected rendered length`);
      if (drop(result, end).some((db) => db > -40)) {
        copyFileSync(file, target);
        result = samples;
      } else {
        const preserved = (end - fade) * rate * 2;
        for (let index = 0; index < preserved; index++) {
          if (result[index] !== samples[index]) throw new Error(`${name}: changed a sample before the fade`);
        }
      }
      bytesAfter = statSync(target).size;
    } else {
      copyFileSync(file, target);
    }
  }
  before += bytesBefore;
  after += bytesAfter;
  const kept = result.length / (rate * 2);
  const tail = drop(result, kept);
  console.log(`| ${parseInt(name)} | ${original[0].toFixed(2)} | ${original[1].toFixed(2)} | ${kept.toFixed(2)} | ${tail[0].toFixed(2)} | ${tail[1].toFixed(2)} | ${bytesBefore} | ${bytesAfter} |`);
}
console.log(`\nRich bank: ${before} → ${after} bytes, saved ${before - after} bytes.`);
