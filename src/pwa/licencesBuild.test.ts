import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import { LICENCE_TEXT_FILES, licencePages } from './licences';
import { buildLicenceAssets, publishLicences } from './licencesBuild';
import { publish, start, type Files } from './testSite';

const root = resolve(import.meta.dirname, '../..');
/** The most that all of `licences/` may weigh, in compressed bytes: each file is stored at the first visit. */
const LICENCES_LIMIT = 128_000;
const made: string[] = [];
afterAll(() => {
  for (const directory of made) rmSync(directory, { recursive: true, force: true });
});

/** The texts that a browser shows in the blocks of a page, by their heading. As a browser does, without the first line break of `<pre>`. */
const blocksOf = (html: string) => [...html.matchAll(/<summary>(.*?)<\/summary><pre>([^]*?)<\/pre>/g)].map(([, heading, text]) => ({
  heading,
  text: text.replace(/^\n/, '').replaceAll('&quot;', '"').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&'),
}));
const installed = (path: string) => readFileSync(join(root, 'node_modules', path), 'utf8');

/** Each licence file taken from a package, in the order of the page. */
const PACKAGE_TEXTS = [
  'preact/LICENSE', '@preact/signals/LICENSE', '@preact/signals-core/LICENSE',
  '@sentropic/design-system-themes/LICENSE', '@sentropic/design-system-tokens/LICENSE',
  '@sentropic/scene/LICENSE', '@sentropic/scene/LICENSE.STP-GAMES-MIT', '@sentropic/scene/LICENSE.THIRD-PARTY.md',
  '@sentropic/sound/LICENSE', '@sentropic/sound/LICENSE.THIRD-PARTY.md',
];

/** A project with the files that the pages need, whose packages stand where `placeOf` says. */
function project(placeOf: (name: string) => string) {
  const directory = mkdtempSync(join(tmpdir(), 'stp-licences-'));
  made.push(directory);
  const copy = (from: string, to: string) => {
    mkdirSync(dirname(join(directory, to)), { recursive: true });
    cpSync(join(root, from), join(directory, to), { dereference: true });
  };
  for (const file of [...LICENCE_TEXT_FILES.map(([, source]) => source), 'src/shell/fonts/caprasimo-LICENSE.txt', 'src/shell/fonts/gabarito-LICENSE.txt', 'docs/design/fonts/liberation-serif-LICENSE.txt', 'public/music/CREDITS.md']) copy(file, file);
  for (const path of [...PACKAGE_TEXTS, '@sentropic/sound/LICENSE.CC0-1.0', 'vite/LICENSE.md']) {
    const [, name, file] = /^((?:@[^/]+\/)?[^/]+)\/(.+)$/.exec(path)!;
    copy(`node_modules/${path}`, `${placeOf(name)}/${file}`);
    copy(`node_modules/${name}/package.json`, `${placeOf(name)}/package.json`);
  }
  return directory;
}
const flat = (name: string) => `node_modules/${name}`;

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
      expect(html, name).toContain('OpenStreetMap');
      expect(html, name).toContain('ODbL 1.0');
      expect(html, name).toContain('href="../scripts/streets/etoile.json"');
      expect(html, name).toMatch(name === 'fr' ? /etoile\.json"[^>]*>[^<]*connexion requise/i : /etoile\.json"[^>]*>[^<]*internet required/i);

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

  it('shows each package text exactly as its source, and says that Vite’s is the first part of a file', async () => {
    const assets = await buildLicenceAssets(root);
    const vite = installed('vite/LICENSE.md');
    const cut = vite.indexOf('\n# Licenses of bundled dependencies');
    expect(cut).toBeGreaterThan(0);
    for (const [page, viteHeading, omitted] of [
      [licencePages.fr, 'Licence du cœur de Vite (première partie de LICENSE.md)', 'La suite de son fichier LICENSE.md n’est pas reprise ici'],
      [licencePages.en, 'Vite core licence (first part of LICENSE.md)', 'The rest of its LICENSE.md file is left out here'],
    ] as const) {
      const html = assets.get(page.file)!;
      const blocks = blocksOf(html);
      const start = blocks.findIndex(({ text }) => text === installed(PACKAGE_TEXTS[0]));
      const shown = blocks.slice(start, start + PACKAGE_TEXTS.length);
      for (const [index, path] of PACKAGE_TEXTS.entries()) expect(shown[index].text, path).toBe(installed(path));
      expect(blocks[start + PACKAGE_TEXTS.length]).toEqual({ heading: viteHeading, text: vite.slice(0, cut) });
      expect(html).toContain(omitted);
      // The other texts of the page are whole files too.
      for (const path of ['LICENSE', 'LICENSE-APACHE', 'LICENSE-SOUNDS', 'NOTICE', 'public/music/CREDITS.md', 'public/instrument-samples/headroom/LICENSE.txt', 'src/shell/fonts/caprasimo-LICENSE.txt', 'src/shell/fonts/gabarito-LICENSE.txt', 'docs/design/fonts/liberation-serif-LICENSE.txt']) {
        expect(blocks.filter(({ text }) => text === readFileSync(join(root, path), 'utf8')), path).not.toEqual([]);
      }
      expect(blocks.filter(({ text }) => text === installed('@sentropic/sound/LICENSE.CC0-1.0'))).toHaveLength(1);
    }
    // The page gives this text once, for both packages.
    expect(installed('@sentropic/scene/LICENSE.CC0-1.0')).toBe(installed('@sentropic/sound/LICENSE.CC0-1.0'));
  });

  it('finds a package where its real user has it, and stops when a licence is missing', async () => {
    const expected = [...await buildLicenceAssets(root)];
    expect([...await buildLicenceAssets(project(flat))]).toEqual(expected);

    // Each one inside the package that asks for it, with another version at the top, which the site does not use.
    const nested = project((name) => ({
      '@preact/signals-core': 'node_modules/@preact/signals/node_modules/@preact/signals-core',
      '@sentropic/design-system-tokens': 'node_modules/@sentropic/design-system-themes/node_modules/@sentropic/design-system-tokens',
    })[name] ?? flat(name));
    for (const name of ['@preact/signals-core', '@sentropic/design-system-tokens']) {
      mkdirSync(join(nested, flat(name)), { recursive: true });
      cpSync(join(root, 'package.json'), join(nested, flat(name), 'package.json'));
      cpSync(join(root, 'NOTICE'), join(nested, flat(name), 'LICENSE'));
    }
    expect([...await buildLicenceAssets(nested)]).toEqual(expected);

    for (const path of [...PACKAGE_TEXTS, 'vite/LICENSE.md']) {
      const broken = project(flat);
      rmSync(join(broken, 'node_modules', path));
      await expect(buildLicenceAssets(broken), path).rejects.toThrow('ENOENT');
    }
    const without = project(flat);
    rmSync(join(without, flat('@preact/signals-core')), { recursive: true });
    await expect(buildLicenceAssets(without)).rejects.toThrow('@preact/signals-core: not installed');
  });

  it('gives every link of the pages a target of 44 px', async () => {
    const assets = await buildLicenceAssets(root);
    expect(assets.get('licences/licences.css')).toMatch(/\.nav a,\n\.toc a,\n\.file-list a \{[^}]*min-height: 44px;/);
    for (const { file } of Object.values(licencePages)) {
      const html = assets.get(file)!;
      const tall = [...html.matchAll(/<(p|ul) class="(?:nav|toc|file-list)">[^]*?<\/\1>/g)].map(([block]) => block).join('');
      expect(tall.match(/<a /g)!.length, file).toBe(html.match(/<a /g)!.length);
    }
  });

  it('presents CC BY 4.0 as one general text, and the fallback fonts as examples', async () => {
    const assets = await buildLicenceAssets(root);
    const [fr, en] = [assets.get(licencePages.fr.file)!, assets.get(licencePages.en.file)!];
    expect(fr).toContain('texte juridique général, le même pour toutes les œuvres sous cette licence');
    expect(fr).toContain('vaut aussi pour ces trois modèles');
    expect(fr).toContain('(par exemple Inter, Georgia,');
    expect(en).toContain('general legal code, the same for every work under this licence');
    expect(en).toContain('also applies to these three models');
    expect(en).toContain('(such as Inter, Georgia,');
  });

  it('keeps small what the first visit downloads for these pages', async () => {
    const sizes = [...await buildLicenceAssets(root)].map(([, text]) => gzipSync(text).length);
    const total = sizes.reduce((sum, size) => sum + size, 0);
    console.log('licences/*, compressed bytes:', total);
    expect(total).toBeLessThanOrEqual(LICENCES_LIMIT);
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
