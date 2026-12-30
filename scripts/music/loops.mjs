// Apache-2.0 for the code. CC BY-NC 4.0 for the per-piece loop and gain data. See SPLIT.md.
// Makes the recorded loops of the pinball tables: public/music/<id>.mp3 and src/audio/recorded-loops.ts.
//
// Usage: node scripts/music/loops.mjs [opus dir]
// Verify shipped MP3s against existing masters without writing: node scripts/music/loops.mjs --verify <master dir>
// The opus dir holds the scores of the compose pipeline (*-v2.mjs) with music-kit at ../../../music-kit,
// as in .h2a/research/compose/flipper/opus. Default: that research folder. Everything is written inside
// this repository: the masters are rendered in .h2a/music-scratch/ (gitignored).
//
// To encode existing masters: node scripts/music/loops.mjs --encode-masters <master dir>
// The MP3 carries musical context on both sides of the loop. Decoder delay and resampling can shift
// the decoded start, so the player locates it with the mono fingerprint written here.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../..', import.meta.url).pathname;
const scratch = join(root, '.h2a/music-scratch');
const verify = process.argv[2] === '--verify';
const useMasters = verify || process.argv[2] === '--encode-masters';
const opus = process.argv[useMasters ? 3 : 2] ?? join(root, '../../research/compose/flipper/opus');
const SR = 44100;
const ROLL = 4096;
const FINGERPRINT_STRIDE = 16;
/** kbit/s of the shipped files; measured against 96k and 128k (decode error below, music-kit/measure.mjs). */
const KBPS = 112;
/** The calibration gain of each piece, measured by src/audio/recorded-levels.test.ts with the package's test
 *  context (AUDIO_MASTERS=.h2a/music-scratch/compose/flipper/opus): the gain that brings the piece, through
 *  the chain of src/audio/recorded.ts, to the level of the fanfare through the engine, both measured the same
 *  way, separately for each piece. */
const GAINS = {
  'ile-au-tresor': 0.4316,
  'neuf-mondes': 0.4359,
  odyssee: 0.4574,
  'tour-du-monde': 0.4754,
  'vingt-mille-lieues': 0.4512,
};

/** The tables with a piece: the id of the table (the id of its music too), the score that renders it, and the
 *  world that plays when the file does not come — the music of the game in look.ts, which must agree. */
const PIECES = [
  ['ile-au-tresor', 'treasure-island-v2', 'fanfare'],
  ['neuf-mondes', 'norse-myths-v2', 'fanfare'],
  ['odyssee', 'odyssey-v2', 'fanfare'],
  ['tour-du-monde', 'eighty-days-v2', 'fanfare'],
  ['vingt-mille-lieues', 'twenty-thousand-leagues-v2', 'fanfare'],
];

const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, { maxBuffer: 1 << 28, ...options });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')}: ${result.stderr}`);
  return { out: result.stdout, err: result.stderr };
};

/** Decodes a file to interleaved f32 stereo at SR, as a browser's decoder would give the samples. */
const decode = (file) => {
  const { out } = run('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '2', '-ar', String(SR), 'pipe:1']);
  return new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + out.length));
};

/** Renders the masters in a scratch copy of the opus folder, so that nothing is written outside the repository. */
function render() {
  rmSync(scratch, { recursive: true, force: true });
  mkdirSync(join(scratch, 'compose/flipper'), { recursive: true });
  cpSync(opus, join(scratch, 'compose/flipper/opus'), { recursive: true });
  cpSync(join(opus, '../../../music-kit'), join(scratch, 'music-kit'), { recursive: true });
  const dir = join(scratch, 'compose/flipper/opus');
  for (const [, score] of PIECES) execFileSync(process.execPath, [`${score}.mjs`, '--wav'], { cwd: dir, stdio: 'pipe' });
  return dir;
}

/** Where the master starts in the decoded buffer, by cross-correlation on the mono mix, and how the loop
 *  seam holds, per channel: the jump from the last looped sample to the first against the largest jump
 *  inside the loop, and the error of the lossy decode against the master. */
function loopPoints(master, decoded) {
  const n = master.length / 2, m = decoded.length / 2;
  const mono = (x, i) => (x[2 * i] + x[2 * i + 1]) / 2;
  const fingerprint = Array.from({ length: 256 }, (_, i) =>
    Math.round(32767 * mono(master, i * FINGERPRINT_STRIDE)));
  let at = 0, best = -Infinity;
  for (let offset = 0; offset <= 2 * ROLL && offset + n <= m; offset++) {
    let dot = 0, power = 0;
    for (let i = 0; i < fingerprint.length; i++) {
      const sample = mono(decoded, offset + i * FINGERPRINT_STRIDE);
      dot += sample * fingerprint[i];
      power += sample ** 2;
    }
    const match = dot / Math.sqrt(power);
    if (match > best) { best = match; at = offset; }
  }
  let dot = 0, pa = 0, pb = 0;
  for (let i = 0; i < n; i += 7) {
    const a = mono(master, i), b = mono(decoded, at + i);
    dot += a * b; pa += a * a; pb += b * b;
  }
  let seam = 0, jump = 0, error = 0, power = 0;
  for (let c = 0; c < 2; c++) {
    seam = Math.max(seam, Math.abs(decoded[2 * at + c] - decoded[2 * (at + n - 1) + c]));
    for (let i = at + 1; i < at + n; i++) jump = Math.max(jump, Math.abs(decoded[2 * i + c] - decoded[2 * (i - 1) + c]));
  }
  for (let i = 0; i < 2 * n; i++) { const e = decoded[2 * at + i] - master[i]; error += e * e; power += master[i] ** 2; }
  return { loopStart: at, loopEnd: at + n, decoded: m, correlation: dot / Math.sqrt(pa * pb), seam, jump, errorDb: 10 * Math.log10(error / power), fingerprint };
}

/** Integrated loudness and true peak of a file, as music-kit/measure.mjs reads them (the report is on stderr). */
function loudness(file) {
  const { err } = run('ffmpeg', ['-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const sum = err.toString().split('Summary').at(-1);
  const num = (key) => Number(new RegExp(`${key}:\\s+(-?[\\d.]+)`).exec(sum)[1]);
  return { lufs: num('I'), peak: num('Peak') };
}

const masters = useMasters ? opus : render();
if (!verify) mkdirSync(join(root, 'public/music'), { recursive: true });
const rows = [];
for (const [id, score, fallback] of PIECES) {
  const master = decode(join(masters, `${score}.wav`));
  const file = join(root, `public/music/${id}.mp3`);
  if (!verify) {
    const roll = ROLL * 2;
    const padded = new Float32Array(master.length + 2 * roll);
    padded.set(master.subarray(-roll));
    padded.set(master, roll);
    padded.set(master.subarray(0, roll), roll + master.length);
    run('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '2', '-i', 'pipe:0',
      '-c:a', 'libmp3lame', '-b:a', `${KBPS}k`, '-write_xing', '0', file], { input: Buffer.from(padded.buffer) });
  }
  const decoded = decode(file);
  const { loopStart, loopEnd, decoded: total, correlation, seam, jump, errorDb, fingerprint } = loopPoints(master, decoded);
  const { lufs, peak } = loudness(file);
  const gain = GAINS[id];
  const data = readFileSync(file);
  const bytes = data.length;
  const integrity = `sha256-${createHash('sha256').update(data).digest('base64')}`;
  console.log(`${id}: ${bytes} B, ${Math.round((bytes * 8) / (total / SR) / 1000)} kbit/s, LUFS ${lufs}, TP ${peak}, loop ${loopStart}..${loopEnd} of ${total} samples, correlation ${correlation.toFixed(4)}, seam ${seam.toFixed(4)} vs jump ${jump.toFixed(4)}, decode error ${errorDb.toFixed(1)} dB, gain ${gain}`);
  if (correlation < 0.99) throw new Error(`${id}: the decoded file does not match its master`);
  if (loopStart < ROLL || total - loopEnd < ROLL) throw new Error(`${id}: insufficient loop context`);
  if (seam > jump * 0.15) throw new Error(`${id}: the loop seam would click`);
  const signature = Array.from({ length: fingerprint.length / 16 }, (_, i) =>
    fingerprint.slice(i * 16, (i + 1) * 16).join(', ')).join(',\n      ');
  rows.push(`  '${id}': { file: 'music/${id}.mp3', master: '${score}.wav', loopStart: ${loopStart}, loopEnd: ${loopEnd}, samples: ${total}, rate: ${SR}, lufs: ${lufs}, gain: ${gain}, integrity: '${integrity}', fallback: '${fallback}', fingerprint: [\n      ${signature},\n    ] },`);
}

const data = `// SPDX-License-Identifier: CC-BY-NC-4.0
// Made by scripts/music/loops.mjs from the masters of the compose pipeline; do not edit by hand.
// loopStart, loopEnd and samples describe the reference decode at rate. At runtime, match the
// mono fingerprint (sampled every ${FINGERPRINT_STRIDE} master frames) and keep the measured loop duration.
export const FINGERPRINT_STRIDE = ${FINGERPRINT_STRIDE};
export const LOOP_ROLL = ${ROLL};

export const RECORDED_LOOPS = {
${rows.join('\n')}
} as const;
`;
const ids = `// Made by scripts/music/loops.mjs. The door needs only the names, before it asks for the player.
export const RECORDED_IDS = [${PIECES.map(([id]) => `'${id}'`).join(', ')}] as const;

export type RecordedId = typeof RECORDED_IDS[number];

export const isRecorded = (id: string): id is RecordedId => (RECORDED_IDS as readonly string[]).includes(id);
`;
const names = join(root, 'src/audio/recorded-ids.ts');
const metadata = join(root, 'src/audio/recorded-loops.ts');
if (verify) {
  if (readFileSync(names, 'utf8') !== ids) throw new Error('Shipped recording IDs differ from the table list');
  if (readFileSync(metadata, 'utf8') !== data) throw new Error('Shipped loop metadata differs from the measurements');
} else {
  writeFileSync(names, ids);
  writeFileSync(metadata, data);
  console.log('wrote src/audio/recorded-{ids,loops}.ts and public/music/', PIECES.map(([id]) => `${id}.mp3`).join(', '));
}
