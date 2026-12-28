import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it, vi } from 'vitest';
import { generate } from '../generate-voices.mjs';
import * as catalog from './inventory';

const args = (out: string, cap = '1') => ['--out', out, '--max-usd', cap];
const sample = () => ({ ...catalog, inventory: () => catalog.inventory().filter(({ input }) => input.startsWith('Écris le nom')) });
const temp = () => mkdtemp(join(tmpdir(), 'stp-voice-test-'));
// Fixtures can run with TMPDIR inside the worktree. The real output check is exercised separately.
const outputDirectory = async (out: string) => resolve(out);

it('inventories unique editorial sentences and stable content names for both approved voices', () => {
  const rows = catalog.inventory();
  expect(rows.length).toBeGreaterThan(150);
  expect(new Set(rows.map(({ input }) => input)).size).toBe(rows.length);
  const filenames = rows.flatMap(({ files }) => Object.values(files));
  expect(new Set(filenames).size).toBe(2 * rows.length);
  expect(filenames.every((file) => /^voxtral-mini-tts-3-1-[a-f0-9-]{36}-[a-z0-9]+\.mp3$/.test(file))).toBe(true);
  expect(catalog.inventory()).toEqual(rows);
});

it('ships the complete v1 inventory at immutable URLs and with the published bytes', async () => {
  const bank = join(import.meta.dirname, '../../public/assets/voice/ecris-et-hop/fr/v1');
  const manifest = JSON.parse(await readFile(join(bank, 'manifest.json'), 'utf8'));
  const clips = catalog.inventory();
  expect(manifest).toEqual({
    version: 1, game: catalog.game, locale: catalog.locale, model: catalog.model, voices: catalog.voices,
    servedPath: catalog.servedPath, charactersPerVoice: clips.reduce((sum, clip) => sum + clip.characters, 0), clips,
  });
  const names = ['manifest.json', ...clips.flatMap(({ files }) => Object.values(files))].sort();
  expect((await readdir(bank)).sort()).toEqual(names);

  const sums = await readFile(join(import.meta.dirname, 'v1.sha256'), 'utf8');
  const pinned = new Map(sums.trimEnd().split('\n').map((line) => {
    const [sha256, file] = line.split('  ');
    return [file, sha256];
  }));
  expect([...pinned.keys()].sort()).toEqual(names);
  for (const file of names) {
    expect(file).toMatch(/^[a-zA-Z0-9._~@-]+$/);
    const bytes = await readFile(join(bank, file));
    expect(createHash('sha256').update(bytes).digest('hex'), file).toBe(pinned.get(file));
  }
});

it('quotes before calling, enforces the cap, then resumes with just the missing clip', async () => {
  const directory = await temp();
  const out = join(directory, 'output');
  const envFile = join(directory, 'credentials.txt');
  const seen: unknown[] = [];
  const key = 'fake-test-credential';
  const audio = Uint8Array.from([0x49, 0x44, 0x33]);
  let quote = false;
  let failSecond = true;
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    seen.push({
      quoted: quote, method: req.method, path: req.url, authorized: req.headers.authorization === `Bearer ${key}`,
      body: JSON.parse(Buffer.concat(chunks).toString()),
    });
    if (failSecond && seen.length === 2) {
      res.writeHead(503).end(key);
    } else if (seen.length === 1) {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ audio_data: Buffer.from(audio).toString('base64') }));
    } else {
      res.writeHead(200, { 'content-type': 'audio/mpeg' }).end(audio);
    }
  }).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const address = server.address();
    if (typeof address !== 'object' || !address) throw new Error('Missing local server address.');
    const request = vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
      expect(url).toBe('https://api.mistral.ai/v1/audio/speech');
      return fetch(`http://127.0.0.1:${address.port}${new URL(String(url)).pathname}`, init);
    });
    const log = vi.fn((_line: string) => { quote = true; });
    const options = { request, envFile, log, outputDirectory };
    const one = sample();
    const [row] = one.inventory();
    expect(one.inventory()).toHaveLength(1);
    await generate([...args(out), '--dry-run'], one, options);
    expect(log.mock.calls.flat().join(' ')).toContain('90 billable characters');
    expect(await readdir(directory)).toEqual([]);
    await expect(generate(args(out, '0.0011439'), one, options)).rejects.toThrow('exceeds --max-usd');
    expect(request).not.toHaveBeenCalled();
    await writeFile(envFile, `export MISTRAL_API_KEY="${key}"\n`);
    quote = false;
    await expect(generate(args(out), one, options)).rejects.toThrow(/^Speech request returned HTTP 503\.$/);
    expect(await readdir(out)).toEqual([row.files.julien]);
    failSecond = false;
    quote = false;
    await generate(args(out, '0.000585'), one, options);
    expect(seen).toEqual([catalog.voices.julien, catalog.voices.lea, catalog.voices.lea].map((voice_id) => ({
      quoted: true, method: 'POST', path: '/v1/audio/speech', authorized: true,
      body: { model: catalog.model, voice_id, input: row.input, response_format: 'mp3' },
    })));
    const manifest = JSON.parse(await readFile(join(out, 'manifest.json'), 'utf8'));
    expect(manifest.clips).toEqual([row]);
    expect(manifest.servedPath).toBe('assets/voice/ecris-et-hop/fr/v1');
    expect(await readFile(join(out, row.files.lea))).toEqual(Buffer.from(audio));
    await rm(envFile);
    await generate(args(out, '0'), one, options);
    expect(seen).toHaveLength(3);
    expect(log.mock.calls.flat().join(' ')).not.toContain(key);
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await rm(directory, { recursive: true, force: true });
  }
});

it.each(['clip', 'manifest'] as const)('stops before any request when a %s partial is left over', async (kind) => {
  const directory = await temp();
  const out = join(directory, 'output');
  const envFile = join(directory, 'credentials.txt');
  const one = sample();
  const file = kind === 'clip' ? one.inventory()[0].files.lea : 'manifest.json';
  const partial = join(out, `${file}.partial`);
  const request = vi.fn(async () => new Response('test', { headers: { 'content-type': 'audio/mpeg' } }));
  try {
    await mkdir(out);
    await writeFile(envFile, 'MISTRAL_API_KEY=fake-test-credential\n');
    await writeFile(partial, '');
    await expect(generate(args(out), one, { request, envFile, outputDirectory, log: () => {} })).rejects.toThrow('Leftover partial file');
    expect(request).not.toHaveBeenCalled();
    expect(await readdir(out)).toEqual([`${file}.partial`]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it('rejects output in the checkout even during a dry run', async () => {
  await expect(generate(['--out', join(import.meta.dirname, '../../public', catalog.servedPath), '--dry-run'], catalog)).rejects.toThrow('outside the repository');
});
