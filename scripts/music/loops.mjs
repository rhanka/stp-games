// Makes the recorded loops of the pinball tables: public/music/<id>.mp3 and src/audio/recorded-loops.ts.
//
// Usage: node scripts/music/loops.mjs [opus dir]
// Verify shipped MP3s against existing masters without writing: node scripts/music/loops.mjs --verify <master dir>
// The opus dir holds the scores of the compose pipeline (*-v2.mjs) with music-kit at ../../../music-kit,
// as in .h2a/research/compose/flipper/opus. Default: that research folder. Everything is written inside
// this repository: the masters are rendered in .h2a/music-scratch/ (gitignored).
//
// The format is MP3 at 112 kbit/s WITHOUT a Xing/LAME tag (-write_xing 0). An encoder adds silence
// (measured here: 1105 samples of lead-in, and padding up to the frame end), and browsers trim that
// silence differently when a gapless tag is present, so the decoded buffer would differ between browsers
// and no loop point could be exact in all of them. Without the tag no decoder trims anything: every
// browser decodes the same frames, hence the same samples at the same places. The script decodes the
// shipped file, finds the loop points in that decoded buffer by cross-correlation with the master (never
// assumed from the encoder), and writes them as samples. No-padding formats (FLAC, WAV) were measured and
// do not fit the release archive (docs/MUSIC.md); Vorbis and Opus are not decoded by Safari.
import { createHash } from 'node:crypto';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../..', import.meta.url).pathname;
const scratch = join(root, '.h2a/music-scratch');
const verify = process.argv[2] === '--verify';
const opus = process.argv[verify ? 3 : 2] ?? join(root, '../../research/compose/flipper/opus');
const SR = 44100;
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
  const corr = (off, stride) => {
    let dot = 0, pa = 0, pb = 0;
    for (let i = 0; i < n && off + i < m; i += stride) {
      const a = mono(master, i), b = mono(decoded, off + i);
      dot += a * b; pa += a * a; pb += b * b;
    }
    return dot / Math.sqrt(pa * pb);
  };
  let best = -Infinity, at = 0;
  for (let off = 0; off <= 4096 && off + n <= m; off++) { const c = corr(off, 7); if (c > best) { best = c; at = off; } }
  let fine = -Infinity;
  const coarse = at;
  for (let off = Math.max(0, coarse - 8); off <= coarse + 8 && off + n <= m; off++) { const c = corr(off, 1); if (c > fine) { fine = c; at = off; } }
  let seam = 0, jump = 0, error = 0, power = 0;
  for (let c = 0; c < 2; c++) {
    seam = Math.max(seam, Math.abs(decoded[2 * at + c] - decoded[2 * (at + n - 1) + c]));
    for (let i = at + 1; i < at + n; i++) jump = Math.max(jump, Math.abs(decoded[2 * i + c] - decoded[2 * (i - 1) + c]));
  }
  for (let i = 0; i < 2 * n; i++) { const e = decoded[2 * at + i] - master[i]; error += e * e; power += master[i] ** 2; }
  return { loopStart: at, loopEnd: at + n, decoded: m, correlation: fine, seam, jump, errorDb: 10 * Math.log10(error / power) };
}

/** Integrated loudness and true peak of a file, as music-kit/measure.mjs reads them (the report is on stderr). */
function loudness(file) {
  const { err } = run('ffmpeg', ['-hide_banner', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  const sum = err.toString().split('Summary').at(-1);
  const num = (key) => Number(new RegExp(`${key}:\\s+(-?[\\d.]+)`).exec(sum)[1]);
  return { lufs: num('I'), peak: num('Peak') };
}

const masters = verify ? opus : render();
if (!verify) mkdirSync(join(root, 'public/music'), { recursive: true });
const rows = [];
for (const [id, score, fallback] of PIECES) {
  const master = decode(join(masters, `${score}.wav`));
  const file = join(root, `public/music/${id}.mp3`);
  if (!verify) run('ffmpeg', ['-v', 'error', '-y', '-i', join(masters, `${score}.wav`), '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', `${KBPS}k`, '-write_xing', '0', file]);
  const decoded = decode(file);
  const { loopStart, loopEnd, decoded: total, correlation, seam, jump, errorDb } = loopPoints(master, decoded);
  const { lufs, peak } = loudness(file);
  const gain = GAINS[id];
  const data = readFileSync(file);
  const bytes = data.length;
  const integrity = `sha256-${createHash('sha256').update(data).digest('base64')}`;
  console.log(`${id}: ${bytes} B, ${Math.round((bytes * 8) / (total / SR) / 1000)} kbit/s, LUFS ${lufs}, TP ${peak}, loop ${loopStart}..${loopEnd} of ${total} samples, correlation ${correlation.toFixed(4)}, seam ${seam.toFixed(4)} vs jump ${jump.toFixed(4)}, decode error ${errorDb.toFixed(1)} dB, gain ${gain}`);
  if (correlation < 0.99) throw new Error(`${id}: the decoded file does not match its master`);
  if (seam > jump * 0.5) throw new Error(`${id}: the loop seam would click`);
  rows.push(`  '${id}': { file: 'music/${id}.mp3', master: '${score}.wav', loopStart: ${loopStart}, loopEnd: ${loopEnd}, samples: ${total}, rate: ${SR}, lufs: ${lufs}, gain: ${gain}, integrity: '${integrity}', fallback: '${fallback}' },`);
}

const data = `// Made by scripts/music/loops.mjs from the masters of the compose pipeline; do not edit by hand.
// The files are MP3 without a Xing/LAME tag, so every browser decodes the same samples: the encoder's
// lead-in and tail padding are baked into the frames and sit outside the loop. loopStart and loopEnd are
// samples in that decoded buffer, measured by the script against the master, never assumed from the encoder.
// samples is the whole decoded length, rate its sample rate, master the wav of the compose pipeline it was
// measured against, lufs the integrated loudness of the file, gain the calibration that brings the chain of
// src/audio/recorded.ts to the level of the worlds (src/audio/recorded-levels.test.ts), and fallback the world
// that plays when the file does not come. Integrity identifies the file in the offline cache.
export type RecordedId = keyof typeof RECORDED_LOOPS;

export const isRecorded = (id: string): id is RecordedId => Object.hasOwn(RECORDED_LOOPS, id);

export const RECORDED_LOOPS = {
${rows.join('\n')}
} as const;
`;
const metadata = join(root, 'src/audio/recorded-loops.ts');
if (verify) {
  if (readFileSync(metadata, 'utf8') !== data) throw new Error('Shipped loop metadata differs from the measurements');
} else {
  writeFileSync(metadata, data);
  console.log('wrote src/audio/recorded-loops.ts and public/music/', PIECES.map(([id]) => `${id}.mp3`).join(', '));
}
