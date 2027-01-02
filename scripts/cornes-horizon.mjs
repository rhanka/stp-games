// Paints the far mountains of « Par les cornes » once, as a strip of picture: node scripts/cornes-horizon.mjs. It needs ffmpeg with libwebp.
import { execFileSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { runnerImport } from 'vite';

// Keep the entire strip within the minimum WebGL2 MAX_TEXTURE_SIZE.
const [width, height] = [2048, 640], output = 'src/games/par-les-cornes/descent/assets/horizon.webp';
const { module } = await runnerImport('./src/games/par-les-cornes/descent/paint.ts', { configFile: false, logLevel: 'warn', root: process.cwd() });
const pixels = module.paintHorizon(width, height);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-threads', '2', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${width}x${height}`, '-i', '-',
  '-c:v', 'libwebp', '-quality', '86', '-compression_level', '6', '-f', 'webp', output], { input: pixels, maxBuffer: 1e9 });
console.log(output, statSync(output).size);
