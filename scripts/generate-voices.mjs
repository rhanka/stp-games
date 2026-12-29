import { execFileSync } from 'node:child_process';
import { lstat, mkdir, open, readFile, readdir, realpath, rename, rm } from 'node:fs/promises';
import { register } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';

const root = fileURLToPath(new URL('../', import.meta.url));
const endpoint = 'https://api.mistral.ai/v1/audio/speech';
const microsPerCharacter = 13n;
const microsPerDollar = 1_000_000n;

function budget(value) {
  if (!/^\d+(?:\.\d+)?$/.test(value ?? '')) throw new Error('--max-usd requires a nonnegative decimal amount.');
  const [dollars, fraction = ''] = value.split('.');
  return BigInt(dollars) * microsPerDollar + BigInt(fraction.padEnd(6, '0').slice(0, 6));
}

function dollars(micros) {
  return `${micros / microsPerDollar}.${String(micros % microsPerDollar).padStart(6, '0')}`;
}

async function canonical(path) {
  try {
    return await realpath(path);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    // Resolve existing parents before permitting a new directory.
    const parent = dirname(path);
    return resolve(await canonical(parent), relative(parent, path));
  }
}

async function outsideRepository(out) {
  if (!out) throw new Error('--out requires a directory outside the repository.');
  const path = await canonical(resolve(out));
  const common = execFileSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8' }).trim();
  for (const repo of [await realpath(root), dirname(await realpath(resolve(root, common)))]) {
    const from = relative(repo, path);
    if (from === '' || (from !== '..' && !from.startsWith(`..${sep}`) && !isAbsolute(from))) {
      throw new Error('--out must be outside the repository.');
    }
  }
  return path;
}

async function exists(path) {
  try {
    const file = await lstat(path);
    return file.isFile() && file.size > 0;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return false;
  }
}

async function publish(path, produce) {
  const temporary = `${path}.partial`;
  const file = await open(temporary, 'wx');
  try {
    try {
      await file.writeFile(await produce());
    } finally {
      await file.close();
    }
    await rename(temporary, path);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function audioFor(input, model, voiceId, apiKey, request) {
  let response;
  try {
    response = await request(endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(60_000),
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model, voice_id: voiceId, input, response_format: 'mp3' }),
    });
  } catch {
    throw new Error('Speech request failed.');
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`Speech request returned HTTP ${response.status}.`);
  }
  try {
    const mime = response.headers.get('content-type') ?? '';
    const bytes = mime.includes('json')
      ? Buffer.from((await response.json()).audio_data, 'base64')
      : Buffer.from(await response.arrayBuffer());
    if (bytes.length === 0 || (!mime.includes('json') && !mime.startsWith('audio/') && !mime.startsWith('application/octet-stream'))) {
      throw new Error();
    }
    return bytes;
  } catch {
    throw new Error('Speech response did not contain audio.');
  }
}

/** Production callers use the fixed Mistral endpoint and write outside the repository. */
export async function generate(args, { inventory, model, voices, locale, game, servedPath }, {
  request = fetch, envFile = process.env.MISTRAL_ENV_FILE, log = console.log, outputDirectory = outsideRepository,
} = {}) {
  const { values } = parseArgs({
    args,
    options: { out: { type: 'string' }, 'max-usd': { type: 'string' }, 'dry-run': { type: 'boolean' } },
  });
  const dry = values['dry-run'];
  const max = values['max-usd'] === undefined && dry ? null : budget(values['max-usd']);
  const output = await outputDirectory(values.out);
  const rows = inventory();
  let lock;
  const lockPath = join(output, '.generate-voices.lock');
  if (!dry) {
    await mkdir(output, { recursive: true });
    try {
      lock = await open(lockPath, 'wx');
    } catch (error) {
      if (error.code === 'EEXIST') throw new Error('The output directory is locked by another generation.');
      throw error;
    }
  }
  try {
    const missing = [];
    let characters = 0;
    for (const { input, characters: count, files } of rows) {
      characters += count;
      for (const [voice, file] of Object.entries(files)) {
        const path = join(output, file);
        if (!await exists(path)) missing.push({ input, count, voice, path });
      }
    }
    const pending = missing.reduce((total, { count }) => total + count, 0);
    const estimate = BigInt(pending) * microsPerCharacter;
    log(`${rows.length} French texts · ${characters} characters per voice · ${characters * Object.keys(voices).length} characters for both voices`);
    log(`${missing.length} clips to generate · ${pending} billable characters · USD ${dollars(estimate)} at USD 13 per million characters${dry ? ' · dry run' : ''}`);
    log(`Served directory: ${servedPath}/`);
    if (max !== null && estimate > max) throw new Error(`Estimate exceeds --max-usd (USD ${dollars(max)}).`);
    if (dry) return;
    const manifestPath = join(output, 'manifest.json');
    const leftover = (await readdir(output)).find((file) => file.endsWith('.partial'));
    if (leftover) throw new Error(`Leftover partial file: ${join(output, leftover)}`);
    if (missing.length) {
      let apiKey;
      try {
        apiKey = envFile && parseEnv(await readFile(envFile, 'utf8')).MISTRAL_API_KEY;
      } catch {
        throw new Error('Unable to read credentials from MISTRAL_ENV_FILE.');
      }
      if (!apiKey?.trim()) throw new Error('Set MISTRAL_API_KEY in the file named by MISTRAL_ENV_FILE.');
      for (const { input, voice, path } of missing) {
        await publish(path, () => audioFor(input, model, voices[voice], apiKey, request));
      }
    }
    // The manifest travels with the clips when the flat output is copied into public/<servedPath>.
    const manifest = { version: 1, game, locale, model, voices, servedPath, charactersPerVoice: characters, clips: rows };
    await publish(manifestPath, () => `${JSON.stringify(manifest, null, 2)}\n`);
  } finally {
    if (lock) {
      await lock.close();
      await rm(lockPath);
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    register('./voice/resolve.mjs', import.meta.url);
    await generate(process.argv.slice(2), await import('./voice/inventory.ts'));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
