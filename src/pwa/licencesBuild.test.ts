import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LICENCE_TEXT_FILES, licencePages } from './licences';
import { buildLicenceAssets, publishLicences } from './licencesBuild';
import { publish, start, type Files } from './testSite';

const root = resolve(import.meta.dirname, '../..');

describe('buildLicenceAssets', () => {
  it('emits exact verbatim .txt copies and deterministic bilingual HTML pages', async () => {
    const first = await buildLicenceAssets(root);
    const second = await buildLicenceAssets(root);
    expect([...first.entries()]).toEqual([...second.entries()]);

    const expectedPaths = [
      ...LICENCE_TEXT_FILES.map(([out]) => out),
      'licences/licences.css',
      'licences/back.js',
      licencePages.fr.file,
      licencePages.en.file,
    ].sort();
    expect([...first.keys()].sort()).toEqual(expectedPaths);

    for (const [out, src] of LICENCE_TEXT_FILES) {
      expect(first.get(out), out).toBe(readFileSync(join(root, src), 'utf8'));
    }
    for (const out of first.keys()) {
      expect(out, out).toMatch(/^licences\/[A-Za-z0-9._-]+\.(?:html|css|js|txt)$/);
    }
    expect(createHash('sha256').update(first.get('licences/LICENSE-APACHE.txt')!).digest('hex'))
      .toBe('cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30');
  });

  it('includes French and English chrome, CSP-safe markup, and verbatim third-party notices', async () => {
    const assets = await buildLicenceAssets(root);
    const frHtml = assets.get(licencePages.fr.file)!;
    const enHtml = assets.get(licencePages.en.file)!;

    expect(frHtml).toContain('<html lang="fr">');
    expect(frHtml).toContain('<h1>Licences et avis de tiers</h1>');
    expect(frHtml).toContain('href="./en.html"');
    expect(frHtml).toContain(`id="${licencePages.fr.gamesAnchor}"`);
    expect(frHtml).toContain(`id="${licencePages.fr.noticesAnchor}"`);

    expect(enHtml).toContain('<html lang="en">');
    expect(enHtml).toContain('<h1>Licences and third-party notices</h1>');
    expect(enHtml).toContain('href="./fr.html"');
    expect(enHtml).toContain(`id="${licencePages.en.gamesAnchor}"`);
    expect(enHtml).toContain(`id="${licencePages.en.noticesAnchor}"`);

    for (const [name, html] of [['fr', frHtml], ['en', enHtml]] as const) {
      // Strict CSP: no inline script, no inline style, no event handler attributes, and no external links.
      expect(html, name).not.toMatch(/<style|\s(style|on\w+)=|<script(?![^>]*\ssrc="\.\/back\.js")/i);
      expect(html, name).not.toMatch(/href="https?:/i);

      // All exact shipped runtime package copyrights and versions from node_modules.
      for (const expected of [
        'preact</code> 11.3.0',
        'Copyright (c) 2015-present Jason Miller',
        '@preact/signals</code> 2.12.0',
        '@preact/signals-core</code> 1.15.0',
        'Copyright (c) 2022-present Preact Team',
        '@sentropic/design-system-themes</code> 0.23.0',
        '@sentropic/design-system-tokens</code> 0.23.0',
        'Copyright (c) 2026 Sentropic',
        '@sentropic/scene</code> 0.1.1',
        '@sentropic/sound</code> 0.1.2',
        'Copyright (c) 2026 stp-games contributors',
        'vite</code> 8.4.5',
        'Copyright (c) 2019-present, VoidZero Inc. and Vite contributors',
        'rolldown</code> 1.5.1',
        'Copyright (c) 2024-present VoidZero Inc. &amp; Contributors',
        // Fonts and glyph outlines (SIL OFL 1.1)
        'Copyright 2023 The Caprasimo Project Authors',
        'Copyright 2023 The Gabarito Project Authors',
        'Digitized data copyright (c) 2010 Google Corporation with Reserved Font Arimo, Tinos and Cousine.',
        'Copyright (c) 2012 Red Hat, Inc. with Reserved Font Name Liberation.',
        'SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007',
        // Tone mapper & PRNG
        'Copyright 2024 The Khronos Group, Inc.',
        'Mulberry32',
        'CC0 1.0 Universal',
        // Music, sound banks, instrument recordings, Paris data, cars & voices
        'VSCO 2 CE',
        'World Percussion',
        '../music/CREDITS.md',
        'Headroom Piano',
        'GuitarSet',
        'Geoff’s Guitar DI',
        'Creative Commons Attribution 4.0 International Public License',
        'Creative Commons Attribution-NonCommercial 4.0 International Public',
        'IGN, BD TOPO®',
        'vinish.dev',
        'voxtral-mini-tts-3-1',
        'LICENSE-APACHE.txt',
        'CC-BY-4.0.txt',
        'NOTICE.txt',
        'SPLIT.txt',
      ]) {
        expect(html, `${name}: ${expected}`).toContain(expected);
      }
    }
  });

  it('emits every asset via the Vite plugin and caches them offline in the service worker', async () => {
    const plugin = publishLicences();
    const emitted: Files = {};
    const configResolved = plugin.configResolved as (config: { root: string }) => void;
    const generateBundle = plugin.generateBundle as (this: { emitFile(file: { type: 'asset'; fileName: string; source: string }): void }) => Promise<void>;
    configResolved({ root });
    await generateBundle.call({
      emitFile(file) {
        emitted[file.fileName] = file.source;
      },
    });
    expect(Object.keys(emitted).sort()).toContain(licencePages.fr.file);
    expect(Object.keys(emitted).sort()).toContain(licencePages.en.file);

    const base = 'https://family.example/stp-games/';
    const build: Files = {
      'index.html': '<script src="./assets/index-1.js">',
      'manifest.webmanifest': '{}',
      'assets/index-1.js': 'one',
      'music/CREDITS.md': readFileSync(join(root, 'public/music/CREDITS.md'), 'utf8'),
      ...emitted,
    };
    const site = await publish(build);
    const list: [string, string][] = JSON.parse(/const FILES = (\[.*?\n\]);/s.exec(site['sw.js'])![1]);
    const listedPaths = list.map(([path]) => path);
    for (const file of Object.keys(emitted)) {
      expect(listedPaths, file).toContain(`./${file}`);
    }

    const worker = start(site, base);
    await worker.run('install');
    worker.fetch.mockRejectedValue(new Error('offline'));

    expect(await worker.request(`${base}${licencePages.fr.file}`, { mode: 'navigate' })).toBe(emitted[licencePages.fr.file]);
    expect(await worker.request(`${base}${licencePages.fr.file}?app=flipper`, { mode: 'navigate' })).toBe(emitted[licencePages.fr.file]);
    expect(await worker.request(`${base}${licencePages.en.file}`, { mode: 'navigate' })).toBe(emitted[licencePages.en.file]);
    expect(await worker.request(`${base}licences/NOTICE.txt`)).toBe(emitted['licences/NOTICE.txt']);
    expect(await worker.request(`${base}licences/CC-BY-4.0.txt`)).toBe(emitted['licences/CC-BY-4.0.txt']);
    expect(await worker.request(`${base}licences/licences.css`)).toBe(emitted['licences/licences.css']);
    expect(await worker.request(`${base}licences/back.js`)).toBe(emitted['licences/back.js']);
    expect(await worker.request(`${base}music/CREDITS.md`)).toBe(build['music/CREDITS.md']);
  });

  it('keeps solo app navigation inside the app and ignores invalid ?app values in back.js', async () => {
    const assets = await buildLicenceAssets(root);
    const code = assets.get('licences/back.js')!;
    const run = (search: string) => {
      const attrs = new Map<string, Map<string, string>>([
        ['back-link', new Map([['href', '../']])],
        ['lang-link', new Map([['href', './en.html']])],
      ]);
      const back = {
        dataset: { soloLabel: '← Retour aux réglages' },
        textContent: '← Retour aux jeux',
        getAttribute: (k: string) => attrs.get('back-link')!.get(k) ?? null,
        setAttribute: (k: string, v: string) => { attrs.get('back-link')!.set(k, v); },
      };
      const lang = {
        getAttribute: (k: string) => attrs.get('lang-link')!.get(k) ?? null,
        setAttribute: (k: string, v: string) => { attrs.get('lang-link')!.set(k, v); },
      };
      const doc = { getElementById: (id: string) => (id === 'back-link' ? back : id === 'lang-link' ? lang : null) };
      new Function('location', 'document', code)({ search }, doc);
      return { backHref: back.getAttribute('href'), backText: back.textContent, langHref: lang.getAttribute('href') };
    };

    expect(run('')).toEqual({ backHref: '../', backText: '← Retour aux jeux', langHref: './en.html' });
    expect(run('?app=flipper')).toEqual({ backHref: '../?app=flipper#/parents', backText: '← Retour aux réglages', langHref: './en.html?app=flipper' });
    expect(run('?app=../evil')).toEqual({ backHref: '../', backText: '← Retour aux jeux', langHref: './en.html' });
  });
});
