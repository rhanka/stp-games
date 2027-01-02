import { readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Plugin } from 'vite';
import type { Language } from '../core/i18n.ts';
import { LICENCE_TEXT_FILES, licencePages } from './licences.ts';

interface PackageNotice {
  readonly name: string;
  readonly version: string;
  readonly license: string;
  readonly role: Record<Language, string>;
  readonly files: readonly { readonly heading: Record<Language, string>; readonly text: string }[];
}

interface BuiltMaterials {
  readonly texts: ReadonlyMap<string, string>;
  readonly packages: readonly PackageNotice[];
  readonly caprasimo: string;
  readonly gabarito: string;
  readonly liberation: string;
  readonly cc0: string;
  readonly flipperCredits: string;
}

const escapeHtml = (value: string): string => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

/** The browser drops one line break after `<pre>`: the one written here, so that the text shown is exactly the given one. */
const detailBlock = (summary: string, text: string): string =>
  `<details><summary>${escapeHtml(summary)}</summary><pre>\n${escapeHtml(text)}</pre></details>`;

const LICENCES_CSS = `/* Standalone offline styles for licences/fr.html and licences/en.html. */
:root {
  color-scheme: light dark;
  --bg: #fffaf0;
  --surface: #f4ead7;
  --border: #cbb99a;
  --text: #22170e;
  --muted: #5a4635;
  --link: #0b5394;
}

@media (prefers-color-scheme: dark) {
  :root {
    --bg: #17120e;
    --surface: #241c15;
    --border: #4a3a2b;
    --text: #f7efe2;
    --muted: #c8b6a2;
    --link: #8cc8ff;
  }
}

* {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  line-height: 1.55;
}

main {
  max-width: 50rem;
  margin: 0 auto;
  padding: 1.25rem 1rem 3rem;
  overflow-wrap: anywhere;
}

h1 {
  margin: 0.75rem 0 0.5rem;
  font-size: 1.65rem;
  line-height: 1.25;
}

h2 {
  margin: 2rem 0 0.75rem;
  padding-top: 1rem;
  border-top: 1px solid var(--border);
  font-size: 1.25rem;
  line-height: 1.3;
}

h3 {
  margin: 1.25rem 0 0.5rem;
  font-size: 1.05rem;
  line-height: 1.35;
}

p,
ul {
  margin: 0.5rem 0 0.75rem;
}

ul {
  padding-inline-start: 1.35rem;
}

li {
  margin: 0.25rem 0;
}

a {
  color: var(--link);
}

.nav {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin: 0;
}

.nav a,
.toc a,
.file-list a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}

.toc {
  display: flex;
  flex-wrap: wrap;
  gap: 0 1rem;
  padding: 0;
  list-style: none;
}

.note {
  padding: 0.75rem 0.9rem;
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  background: var(--surface);
  color: var(--muted);
}

.meta {
  color: var(--muted);
  font-size: 0.9375rem;
}

code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.9em;
  overflow-wrap: anywhere;
}

details {
  margin: 0.6rem 0 1rem;
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  background: var(--surface);
}

summary {
  display: flex;
  align-items: center;
  min-height: 44px;
  padding: 0.5rem 0.85rem;
  font-weight: 600;
  cursor: pointer;
}

pre {
  margin: 0;
  padding: 0.85rem;
  border-top: 1px solid var(--border);
  overflow-x: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.8125rem;
  line-height: 1.45;
}
`;

/** Keeps single-game `?app=<id>` visits inside their app when returning or switching language. */
const BACK_JS = `const app = new URLSearchParams(location.search).get('app');
if (app && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(app)) {
  const back = document.getElementById('back-link');
  if (back) {
    back.setAttribute('href', '../?app=' + app + '#/parents');
    if (back.dataset.soloLabel) back.textContent = back.dataset.soloLabel;
  }
  const lang = document.getElementById('lang-link');
  if (lang) {
    const href = lang.getAttribute('href');
    if (href) lang.setAttribute('href', href + '?app=' + app);
  }
}
`;

interface PackageSpec {
  readonly name: string;
  /** The package whose code asks for this one. Without it, the project itself does. */
  readonly from?: string;
  readonly role: Record<Language, string>;
  readonly extras?: readonly { readonly file: string; readonly heading: Record<Language, string> }[];
  /** Where the licence stands when it is only the first part of a longer file, and the heading that says so. */
  readonly firstPart?: { readonly file: string; readonly before: string; readonly heading: Record<Language, string> };
}

const THIRD_PARTY = {
  file: 'LICENSE.THIRD-PARTY.md',
  heading: { fr: 'Avis de tiers du paquet (LICENSE.THIRD-PARTY.md)', en: 'Third-party notices of the package (LICENSE.THIRD-PARTY.md)' },
};

const RUNTIME_PACKAGES: readonly PackageSpec[] = [
  {
    name: 'preact',
    role: {
      fr: 'Bibliothèque d’interface web (importée par les écrans de l’application et des jeux).',
      en: 'Web UI library (imported by the app shell and game screens).',
    },
  },
  {
    name: '@preact/signals',
    role: {
      fr: 'Signaux réactifs pour l’interface et l’état des parties (importé par src/).',
      en: 'Reactive signals for UI and round state (imported across src/).',
    },
  },
  {
    name: '@preact/signals-core',
    from: '@preact/signals',
    role: {
      fr: 'Dépendance transitive d’exécution de @preact/signals, intégrée au bundle web.',
      en: 'Transitive runtime dependency of @preact/signals, bundled in the web build.',
    },
  },
  {
    name: '@sentropic/design-system-themes',
    role: {
      fr: 'Feuille de thème CSS sent-tech.css importée par src/start.ts (élaguée aux variables utilisées lors du build).',
      en: 'sent-tech.css theme stylesheet imported by src/start.ts (pruned to used CSS variables at build time).',
    },
  },
  {
    name: '@sentropic/design-system-tokens',
    from: '@sentropic/design-system-themes',
    role: {
      fr: 'Déclaré dans package.json et dépendance de @sentropic/design-system-themes ; non importé directement par src/ (ses valeurs CSS proviennent de sent-tech.css).',
      en: 'Declared in package.json and a dependency of @sentropic/design-system-themes; not directly imported by src/ (CSS values come through sent-tech.css).',
    },
  },
  {
    name: '@sentropic/scene',
    role: {
      fr: 'Moteur 2D/3D (importé par src/gl/ et src/gl3d/). Inclut la courbe Khronos PBR Neutral (Apache-2.0) et conserve l’avis MIT d’origine ; vite.config.ts remplace son import ./random.js par src/core/random.ts.',
      en: '2D/3D rendering library (imported by src/gl/ and src/gl3d/). Includes the Khronos PBR Neutral curve (Apache-2.0) and retains its original MIT notice; vite.config.ts redirects its ./random.js import to src/core/random.ts.',
    },
    extras: [
      {
        file: 'LICENSE.STP-GAMES-MIT',
        heading: { fr: 'Avis MIT d’origine conservé (LICENSE.STP-GAMES-MIT)', en: 'Retained original MIT notice (LICENSE.STP-GAMES-MIT)' },
      },
      THIRD_PARTY,
    ],
  },
  {
    name: '@sentropic/sound',
    role: {
      fr: 'Moteur audio et synthèse sonore (importé par src/audio/). Inclut Mulberry32 sous CC0-1.0 dans dist/random.js (importé par dist/synthesis.js).',
      en: 'Audio and synthesis engine (imported by src/audio/). Includes Mulberry32 under CC0-1.0 in dist/random.js (imported by dist/synthesis.js).',
    },
    extras: [THIRD_PARTY],
  },
  {
    name: 'vite',
    role: {
      fr: 'Outil qui fabrique le site. Il y ajoute son propre code de chargement (__vitePreload), couvert par la licence du cœur de Vite ci-dessous. La suite de son fichier LICENSE.md n’est pas reprise ici : elle donne les licences des bibliothèques incluses dans l’outil Vite lui-même, et non celle de ce code de chargement.',
      en: 'Tool that builds the site. It adds its own loading code (__vitePreload), covered by the Vite core licence below. The rest of its LICENSE.md file is left out here: it gives the licences of the libraries bundled in the Vite tool itself, not the licence of this loading code.',
    },
    firstPart: {
      file: 'LICENSE.md',
      before: '\n# Licenses of bundled dependencies',
      heading: { fr: 'Licence du cœur de Vite (première partie de LICENSE.md)', en: 'Vite core licence (first part of LICENSE.md)' },
    },
  },
];

/**
 * The folder of a package as Node finds it from the folder that asks for it: the nearest `node_modules`, going up from its real place.
 * By hand, because the `exports` of these packages hide their package.json. Throws when the package is not installed.
 */
async function packageFolder(name: string, from: string): Promise<string> {
  const start = await realpath(from);
  for (let directory = start; ; directory = dirname(directory)) {
    const folder = join(directory, 'node_modules', name);
    try {
      await readFile(join(folder, 'package.json'));
      return await realpath(folder);
    } catch (error) {
      if (!['ENOENT', 'ENOTDIR'].includes((error as NodeJS.ErrnoException).code ?? '')) throw error;
    }
    if (dirname(directory) === directory) throw new Error(`${name}: not installed for ${start}, so its licence cannot be read`);
  }
}

async function readMaterials(root: string): Promise<BuiltMaterials> {
  const read = (rel: string) => readFile(join(root, rel), 'utf8');
  const texts = new Map<string, string>(
    await Promise.all(LICENCE_TEXT_FILES.map(async ([out, src]) => [out, await read(src)] as const)),
  );
  const packages: PackageNotice[] = await Promise.all(RUNTIME_PACKAGES.map(async (spec) => {
    const base = await packageFolder(spec.name, spec.from ? await packageFolder(spec.from, root) : root);
    const manifest = JSON.parse(await readFile(join(base, 'package.json'), 'utf8')) as { name: string; version: string; license: string };
    const licenseName = spec.firstPart?.file ?? 'LICENSE';
    let mainText = await readFile(join(base, licenseName), 'utf8');
    if (spec.firstPart) {
      const cut = mainText.indexOf(spec.firstPart.before);
      if (cut <= 0) throw new Error(`Expected ${spec.firstPart.before.trim()} in ${spec.name}/${licenseName}`);
      mainText = mainText.slice(0, cut);
    }
    const files: { heading: Record<Language, string>; text: string }[] = [
      {
        heading: spec.firstPart?.heading ?? {
          fr: `Texte exact (${manifest.name} ${manifest.version} · ${licenseName})`,
          en: `Exact licence text (${manifest.name} ${manifest.version} · ${licenseName})`,
        },
        text: mainText,
      },
    ];
    for (const extra of spec.extras ?? []) {
      files.push({ heading: extra.heading, text: await readFile(join(base, extra.file), 'utf8') });
    }
    return { name: manifest.name, version: manifest.version, license: manifest.license, role: spec.role, files };
  }));
  const [caprasimo, gabarito, liberation, cc0, flipperCredits] = await Promise.all([
    read('src/shell/fonts/caprasimo-LICENSE.txt'),
    read('src/shell/fonts/gabarito-LICENSE.txt'),
    read('docs/design/fonts/liberation-serif-LICENSE.txt'),
    readFile(join(await packageFolder('@sentropic/sound', root), 'LICENSE.CC0-1.0'), 'utf8'),
    read('public/music/CREDITS.md'),
  ]);
  return { texts, packages, caprasimo, gabarito, liberation, cc0, flipperCredits };
}

function renderHtml(language: Language, materials: BuiltMaterials): string {
  const fr = language === 'fr';
  const page = licencePages[language];
  const other = fr ? { href: './en.html', lang: 'en', label: 'English' } : { href: './fr.html', lang: 'fr', label: 'Français' };
  const ids = fr
    ? { games: page.gamesAnchor, notices: page.noticesAnchor, packages: 'paquets', fonts: 'polices', rendering: 'rendu', audio: 'audio', paris: 'paris', models: 'modeles', texts: 'textes' }
    : { games: page.gamesAnchor, notices: page.noticesAnchor, packages: 'packages', fonts: 'fonts', rendering: 'rendering', audio: 'audio', paris: 'paris', models: 'models', texts: 'full-texts' };
  const gamesFile = fr ? 'LICENCE-JEUX.fr.txt' : 'LICENSE-GAMES.txt';
  const gamesText = materials.texts.get(`licences/${gamesFile}`)!;
  const mapText = materials.texts.get('licences/LICENSE.txt')!;
  const apacheText = materials.texts.get('licences/LICENSE-APACHE.txt')!;
  const soundsText = materials.texts.get('licences/LICENSE-SOUNDS.txt')!;
  const ccByText = materials.texts.get('licences/CC-BY-4.0.txt')!;
  const noticeText = materials.texts.get('licences/NOTICE.txt')!;

  const packageItems = materials.packages.map((pkg) => `
      <h3><code>${escapeHtml(pkg.name)}</code> ${escapeHtml(pkg.version)} — ${escapeHtml(pkg.license)}</h3>
      <p>${escapeHtml(pkg.role[language])}</p>
      ${pkg.files.map((entry) => detailBlock(entry.heading[language], entry.text)).join('\n      ')}`).join('\n');

  const rawLinks = [
    ['LICENSE.txt', fr ? 'Carte des licences (LICENSE)' : 'Licence map (LICENSE)'],
    ['LICENCE-JEUX.fr.txt', fr ? 'Licence de jeu gratuit STP Games 1.0 (français)' : 'STP Games Free Play Licence 1.0 (French)'],
    ['LICENSE-GAMES.txt', fr ? 'STP Games Free Play Licence 1.0 (anglais)' : 'STP Games Free Play Licence 1.0 (English)'],
    ['LICENSE-APACHE.txt', fr ? 'Apache License, Version 2.0 (LICENSE-APACHE)' : 'Apache License, Version 2.0 (LICENSE-APACHE)'],
    ['LICENSE-SOUNDS.txt', fr ? 'CC BY-NC 4.0 — sons, musiques et décors de Paris (LICENSE-SOUNDS)' : 'CC BY-NC 4.0 — sounds, music and Paris scenery (LICENSE-SOUNDS)'],
    ['CC-BY-4.0.txt', fr ? 'CC BY 4.0 — texte juridique général, le même pour toutes les œuvres sous cette licence (CC-BY-4.0)' : 'CC BY 4.0 — general legal code, the same for every work under this licence (CC-BY-4.0)'],
    ['NOTICE.txt', fr ? 'Avis complets et mentions de tiers (NOTICE)' : 'Complete notices and third-party attributions (NOTICE)'],
    ['SPLIT.txt', fr ? 'Inventaire des fichiers par licence (SPLIT.md)' : 'File-by-file licence inventory (SPLIT.md)'],
    ['../music/CREDITS.md', fr ? 'Crédits des musiques et banques de sons du flipper (music/CREDITS.md)' : 'Pinball music and sound-bank credits (music/CREDITS.md)'],
  ].map(([href, label]) => `<li><a href="${href}">${escapeHtml(label)}</a></li>`).join('\n      ');

  return `<!doctype html>
<html lang="${language}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>${escapeHtml(fr ? 'Licences et avis de tiers · Jeux en famille' : 'Licences and third-party notices · Family games')}</title>
  <link rel="stylesheet" href="./licences.css">
  <script src="./back.js" defer></script>
</head>
<body>
  <main>
    <p class="nav">
      <a id="back-link" href="../" data-solo-label="${escapeHtml(fr ? '← Retour aux réglages' : '← Back to settings')}">${escapeHtml(fr ? '← Retour aux jeux' : '← Back to games')}</a>
      <a id="lang-link" href="${other.href}" lang="${other.lang}" hreflang="${other.lang}">${other.label}</a>
    </p>
    <h1>${escapeHtml(fr ? 'Licences et avis de tiers' : 'Licences and third-party notices')}</h1>
    <p class="meta">${escapeHtml(fr
      ? 'Jeux en famille (STP Games) · Copyright (c) 2026 16987231 Canada Inc. pour les éléments appartenant à la société. Cette page et les fichiers texte liés sont conservés hors ligne avec l’application.'
      : 'Family games (STP Games) · Copyright (c) 2026 16987231 Canada Inc. for company-owned material. This page and the linked text files are stored offline with the app.')}</p>
    <ul class="toc">
      <li><a href="#${ids.games}">${escapeHtml(fr ? 'Licences STP Games' : 'STP Games licences')}</a></li>
      <li><a href="#${ids.notices}">${escapeHtml(fr ? 'Avis de tiers' : 'Third-party notices')}</a></li>
      <li><a href="#${ids.packages}">${escapeHtml(fr ? 'Paquets d’exécution' : 'Runtime packages')}</a></li>
      <li><a href="#${ids.fonts}">${escapeHtml(fr ? 'Polices et contours' : 'Fonts and outlines')}</a></li>
      <li><a href="#${ids.rendering}">${escapeHtml(fr ? 'Rendu et hasard' : 'Tone mapping & PRNG')}</a></li>
      <li><a href="#${ids.audio}">${escapeHtml(fr ? 'Musiques et sons' : 'Music and sounds')}</a></li>
      <li><a href="#${ids.paris}">${escapeHtml(fr ? 'Carte de Paris' : 'Paris map')}</a></li>
      <li><a href="#${ids.models}">${escapeHtml(fr ? 'Voitures 3D et voix' : '3D cars & voices')}</a></li>
      <li><a href="#${ids.texts}">${escapeHtml(fr ? 'Fichiers texte complets' : 'Full text files')}</a></li>
    </ul>

    <h2 id="${ids.games}">${escapeHtml(fr ? '1. Licences STP Games' : '1. STP Games licences')}</h2>
    <p>${escapeHtml(fr
      ? 'Cette version réunit trois licences pour les éléments de 16987231 Canada Inc. : le moteur réutilisable sous Apache 2.0 (LICENSE-APACHE), les sons, musiques et décors de Paris sous CC BY-NC 4.0 (LICENSE-SOUNDS, avec permission expresse d’usage dans le cadre du jeu gratuit permis), et les jeux sous la Licence de jeu gratuit STP Games 1.0 (LICENCE-JEUX.fr.md / LICENSE-GAMES). Les versions jusqu’à la 0.2.194 incluse ont été publiées sous MIT à la racine du dépôt.'
      : 'This release combines three licences for material owned by 16987231 Canada Inc.: the reusable engine under Apache 2.0 (LICENSE-APACHE), sounds, music and Paris scenery under CC BY-NC 4.0 (LICENSE-SOUNDS, with an express free-play permission under the games licence), and the games under the STP Games Free Play Licence 1.0 (LICENSE-GAMES / LICENCE-JEUX.fr.md). Versions up to and including 0.2.194 were published under MIT at the repository root.')}</p>
    ${detailBlock(fr ? 'Lire la Licence de jeu gratuit STP Games 1.0 (LICENCE-JEUX.fr.md)' : 'Read the STP Games Free Play Licence 1.0 (LICENSE-GAMES)', gamesText)}
    ${detailBlock(fr ? 'Lire la carte des licences (LICENSE)' : 'Read the licence map (LICENSE)', mapText)}
    ${detailBlock(fr ? 'Lire Apache License, Version 2.0 (LICENSE-APACHE)' : 'Read Apache License, Version 2.0 (LICENSE-APACHE)', apacheText)}

    <h2 id="${ids.notices}">${escapeHtml(fr ? '2. Composants et contenus tiers embarqués dans l’application web' : '2. Third-party components and assets shipped in the web build')}</h2>
    <p>${escapeHtml(fr
      ? 'Les textes de licence ci-dessous sont recopiés tels quels depuis les paquets installés et les fichiers du dépôt, sans réécriture. Quand une partie seulement d’un fichier est reprise, son titre le dit. Les éléments dont la provenance ou le texte juridique complet n’est pas présent dans le dépôt sont signalés explicitement.'
      : 'The licence texts below are copied verbatim from the installed packages and repository files, never rewritten. When only part of a file is copied, its heading says so. Items whose provenance or full legal text is not present in the repository are stated explicitly.')}</p>

    <h2 id="${ids.packages}">${escapeHtml(fr ? '2.1 Paquets d’exécution et assistants de build' : '2.1 Runtime packages and build helpers')}</h2>
${packageItems}

    <h2 id="${ids.fonts}">${escapeHtml(fr ? '2.2 Polices et contours de glyphes (SIL OFL 1.1)' : '2.2 Fonts and glyph outlines (SIL OFL 1.1)')}</h2>
    <p>${escapeHtml(fr
      ? 'L’application embarque des sous-ensembles WOFF2 français/anglais de Caprasimo et Gabarito (chargés par index.html et src/shell/theme/games.css), des contours de glyphes extraits de Gabarito 700 (src/games/paires/letters.ts et src/patience/letters.ts) et des contours de rangs extraits de Liberation Serif Bold, rétrécis pour les cartes (src/patience/realFaces.ts). Les noms de polices de repli dans les feuilles CSS (par exemple Inter, Georgia, Noto Serif, Trebuchet MS ou Noto Sans) désignent des polices système uniquement : aucun fichier de police correspondant n’est distribué.'
      : 'The web build ships French/English WOFF2 subsets of Caprasimo and Gabarito (loaded by index.html and src/shell/theme/games.css), extracted glyph outlines from Gabarito 700 (src/games/paires/letters.ts and src/patience/letters.ts), and narrowed rank outlines from Liberation Serif Bold (src/patience/realFaces.ts). Fallback font names in CSS (such as Inter, Georgia, Noto Serif, Trebuchet MS and Noto Sans) are system fallback names only; no font files for them are shipped.')}</p>
    <h3>Caprasimo (<code>caprasimo-fr-en.woff2</code>, Version 1.001)</h3>
    <p><code>Copyright 2023 The Caprasimo Project Authors (https://github.com/docrepair-fonts/caprasimo-fonts).</code></p>
    ${detailBlock(fr ? 'Texte exact SIL OFL 1.1 — Caprasimo (caprasimo-LICENSE.txt)' : 'Exact SIL OFL 1.1 text — Caprasimo (caprasimo-LICENSE.txt)', materials.caprasimo)}

    <h3>Gabarito 700 / Bold (<code>gabarito-700-fr-en.woff2</code>, Version 1.000 ; <code>src/games/paires/letters.ts</code>, <code>src/patience/letters.ts</code>)</h3>
    <p><code>Copyright 2023 The Gabarito Project Authors (https://github.com/naipefoundry/gabarito)</code></p>
    ${detailBlock(fr ? 'Texte exact SIL OFL 1.1 — Gabarito (gabarito-LICENSE.txt)' : 'Exact SIL OFL 1.1 text — Gabarito (gabarito-LICENSE.txt)', materials.gabarito)}

    <h3>Liberation Serif Bold (<code>src/patience/realFaces.ts</code>)</h3>
    <p><code>Digitized data copyright (c) 2010 Google Corporation with Reserved Font Arimo, Tinos and Cousine.</code><br><code>Copyright (c) 2012 Red Hat, Inc. with Reserved Font Name Liberation.</code></p>
    ${detailBlock(fr ? 'Texte exact SIL OFL 1.1 — Liberation Serif (liberation-serif-LICENSE.txt)' : 'Exact SIL OFL 1.1 text — Liberation Serif (liberation-serif-LICENSE.txt)', materials.liberation)}

    <h2 id="${ids.rendering}">${escapeHtml(fr ? '2.3 Courbe de tonalité et générateur aléatoire' : '2.3 Tone mapper and random number generator')}</h2>
    <h3>Khronos PBR Neutral Tone Mapper — Apache-2.0</h3>
    <p>${escapeHtml(fr
      ? 'Copyright 2024 The Khronos Group, Inc. — Sous licence Apache 2.0 (voir LICENSE-APACHE ci-dessus). Adapté dans src/gl3d/shaders.ts et dans le paquet @sentropic/scene 0.1.1 (dist/moods.js, dist/shaders.js) avec gestion d’exposition et de saturation. Source amont : https://github.com/KhronosGroup/ToneMapping (le fichier amont pbrNeutral.glsl n’est pas copié tel quel dans ce dépôt ; la mention suit LICENSE.THIRD-PARTY.md et PROVENANCE.md de @sentropic/scene).'
      : 'Copyright 2024 The Khronos Group, Inc. — Licensed under Apache 2.0 (see LICENSE-APACHE above). Adapted in src/gl3d/shaders.ts and in @sentropic/scene 0.1.1 (dist/moods.js, dist/shaders.js) with scene-specific exposure and saturation handling. Upstream source: https://github.com/KhronosGroup/ToneMapping (the upstream pbrNeutral.glsl file is not vendored in this repository; attribution follows @sentropic/scene’s LICENSE.THIRD-PARTY.md and PROVENANCE.md).')}</p>

    <h3>Mulberry32 (Tommy Ettinger, 2017) — CC0 1.0 Universal</h3>
    <p>${escapeHtml(fr
      ? 'Générateur pseudo-aléatoire placé dans le domaine public sous CC0 1.0, utilisé dans src/core/random.ts, dans @sentropic/sound 0.1.2 (dist/random.js) et dans des copies locales au sein de jeux. Source : https://gist.github.com/tommyettinger/46a874533244883189143505d203312c'
      : 'Pseudo-random number generator dedicated under CC0 1.0, used in src/core/random.ts, in @sentropic/sound 0.1.2 (dist/random.js), and in local copies inside games. Source: https://gist.github.com/tommyettinger/46a874533244883189143505d203312c')}</p>
    ${detailBlock(fr ? 'Texte exact CC0 1.0 Universal (LICENSE.CC0-1.0, identique dans @sentropic/sound et @sentropic/scene)' : 'Exact CC0 1.0 Universal text (LICENSE.CC0-1.0, identical in @sentropic/sound and @sentropic/scene)', materials.cc0)}

    <h2 id="${ids.audio}">${escapeHtml(fr ? '2.4 Musiques, banques de sons et enregistrements d’instruments' : '2.4 Music, sound banks and instrument recordings')}</h2>
    <h3>${escapeHtml(fr ? 'Musiques du flipper (5 MP3 dans public/music/) — CC BY-NC 4.0 et banques CC0 1.0' : 'Flipper music (5 MP3s in public/music/) — CC BY-NC 4.0 with CC0 1.0 sample banks')}</h3>
    <p>${escapeHtml(fr
      ? 'Les cinq enregistrements originaux du flipper sont sous licence CC BY-NC 4.0 (LICENSE-SOUNDS), avec permission de jeu gratuit. Ils emploient 13 banques d’échantillons sous CC0 1.0 (Versilian Studios VSCO 2 CE et VCSL, Virtuosity Drums, Karoryfer Emily Guitar, Legato Vocal Tutorial, 272 Merry Orks, Ganjo, Cithara Barbarica, Body Percussion, FreePats Button Accordion HN, Spanish Classical Guitar, Electric Bass YR, World Percussion), détaillées dans music/CREDITS.md (les dépôts amont des banques ne sont pas vendus ni recopiés dans ce dépôt ; les crédits proviennent de public/music/CREDITS.md).'
      : 'The five original Flipper MP3 recordings are under CC BY-NC 4.0 (LICENSE-SOUNDS), with free-play permission. They use 13 CC0 1.0 sample banks (Versilian Studios VSCO 2 CE and VCSL, Virtuosity Drums, Karoryfer Emily Guitar, Legato Vocal Tutorial, 272 Merry Orks, Ganjo, Cithara Barbarica, Body Percussion, FreePats Button Accordion HN, Spanish Classical Guitar, Electric Bass YR, World Percussion), detailed in music/CREDITS.md (the upstream sample repositories are not vendored in this repository; credits rely on public/music/CREDITS.md).')}</p>
    <p class="file-list"><a href="../music/CREDITS.md">${escapeHtml(fr ? 'Ouvrir music/CREDITS.md (hors ligne)' : 'Open music/CREDITS.md (offline)')}</a></p>
    ${detailBlock(fr ? 'Contenu exact de public/music/CREDITS.md' : 'Exact contents of public/music/CREDITS.md', materials.flipperCredits)}
    ${detailBlock(fr ? 'Texte exact CC BY-NC 4.0 (LICENSE-SOUNDS)' : 'Exact CC BY-NC 4.0 text (LICENSE-SOUNDS)', soundsText)}

    <h3>${escapeHtml(fr ? 'Enregistrements d’instruments (public/instrument-samples/) — CC BY 4.0' : 'Instrument recordings (public/instrument-samples/) — CC BY 4.0')}</h3>
    <ul>
      <li><strong>Headroom Piano</strong> (${escapeHtml(fr ? 'Pluie de touches' : 'Ivory Rain')}) — ${escapeHtml(fr
        ? 'enregistrements de Bengt Nilsson, mappage SFZ de kinwie, CC BY 4.0 (mixés, raccourcis, ajustés, fondus et encodés en FLAC/MP3). Source : https://github.com/sfzinstruments/BengtNilsson.HeadroomPiano/tree/2a7df3f7252227a3484202c1d61bc1bfe352a971'
        : 'piano recordings by Bengt Nilsson, original SFZ mapping by kinwie, CC BY 4.0 (mixed, trimmed, level-adjusted, faded and encoded to FLAC/MP3). Source: https://github.com/sfzinstruments/BengtNilsson.HeadroomPiano/tree/2a7df3f7252227a3484202c1d61bc1bfe352a971')}</li>
      <li><strong>GuitarSet</strong> (${escapeHtml(fr ? 'Cordes d’ambre' : 'Amber Strings')}) — ${escapeHtml(fr
        ? 'enregistrements de guitare acoustique par Qingyang Xi, Rachel M. Bittner, Johan Pauwels, Xuzhou Ye et Juan P. Bello, CC BY 4.0 (notes isolées, réaccordées, ajustées et encodées en FLAC/MP3). Source : https://doi.org/10.5281/zenodo.3371780'
        : 'acoustic guitar recordings by Qingyang Xi, Rachel M. Bittner, Johan Pauwels, Xuzhou Ye and Juan P. Bello, CC BY 4.0 (single-note excerpts isolated, retuned, level-adjusted and encoded to FLAC/MP3). Source: https://doi.org/10.5281/zenodo.3371780')}</li>
      <li><strong>Geoff’s Guitar DI</strong> (${escapeHtml(fr ? 'Cordes d’ambre' : 'Amber Strings')}) — ${escapeHtml(fr
        ? 'par Geoffrey Waggott, copyright 2026, CC BY 4.0 (enregistrements bridge DI raccourcis, ajustés, fondus et encodés en FLAC/MP3 ; attribution levée pour la musique rendue, requise pour les enregistrements redistribués et modifiés). Source : https://github.com/gwaggott/geoffs-guitar-di/releases/tag/v1.0'
        : 'by Geoffrey Waggott, copyright 2026, CC BY 4.0 (medium-picked bridge DI recordings trimmed, level-adjusted, faded and encoded to FLAC/MP3; attribution waived for rendered music, required for redistributed and edited recordings). Source: https://github.com/gwaggott/geoffs-guitar-di/releases/tag/v1.0')}</li>
      <li><strong>${escapeHtml(fr ? 'Thèmes classiques (domaine public)' : 'Classical compositions (public domain)')}</strong> — ${escapeHtml(fr
        ? 'œuvres de Ludwig van Beethoven, Wolfgang Amadeus Mozart, Antonín Dvořák, Johannes Brahms, Christian Petzold et Robert Schumann (éditions historiques de 1894 ou antérieures, détaillées dans src/note-highway/PROVENANCE.md ; transcriptions et arrangements de la société sous CC BY-NC 4.0).'
        : 'works by Ludwig van Beethoven, Wolfgang Amadeus Mozart, Antonín Dvořák, Johannes Brahms, Christian Petzold and Robert Schumann (historical editions from 1894 or earlier, documented in src/note-highway/PROVENANCE.md; company transcriptions and guitar arrangements under CC BY-NC 4.0).')}</li>
    </ul>
    ${detailBlock(fr ? 'Texte juridique général CC BY 4.0 (CC-BY-4.0.txt)' : 'General CC BY 4.0 legal code (CC-BY-4.0.txt)', ccByText)}

    <h2 id="${ids.paris}">${escapeHtml(fr ? '2.5 Données géographiques de Paris' : '2.5 Paris geographic data')}</h2>
    <p>${fr ? 'L’Étoile · © les contributeurs d’OpenStreetMap' : 'Étoile · © OpenStreetMap contributors'} · ODbL 1.0 · openstreetmap.org/copyright</p>
    <p class="file-list"><a href="../scripts/streets/etoile.json" download>${fr ? 'Télécharger la carte adaptée de l’Étoile (JSON, connexion requise)' : 'Download the adapted Étoile map (JSON, internet required)'}</a></p>
    <p>${escapeHtml(fr
      ? 'Source : IGN, BD TOPO®, 15 septembre 2026, Licence Ouverte 2.0. Données modifiées, parcours adapté (utilisées dans Gomme brûlée et ses variantes de Paris).'
      : 'Source: IGN, BD TOPO®, 15 September 2026, Open Licence 2.0. Data changed, route adapted (used in Burnt Rubber and its Paris variants).')}</p>
    <p class="note">${escapeHtml(fr
      ? 'Le texte juridique intégral de la Licence Ouverte 2.0 n’est pas inclus localement dans ce dépôt. Référence en ligne : https://github.com/etalab/licence-ouverte/blob/master/LO.md'
      : 'The full legal text of Open Licence 2.0 / Licence Ouverte 2.0 is not included locally in this repository. Online reference: https://github.com/etalab/licence-ouverte/blob/master/LO.md')}</p>

    <h2 id="${ids.models}">${escapeHtml(fr ? '2.6 Modèles 3D de voitures et voix synthétiques enregistrées' : '2.6 3D car models and recorded synthetic voices')}</h2>
    <h3>${escapeHtml(fr ? 'Sillage de minuit — prototypes (public/race-cars/v3/) — CC BY 4.0' : 'Midnight Wake — prototype cars (public/race-cars/v3/) — CC BY 4.0')}</h3>
    <p>${escapeHtml(fr
      ? 'Le texte juridique général CC BY 4.0, placé plus haut avec les enregistrements d’instruments, vaut aussi pour ces trois modèles. Il ne nomme aucune œuvre : les auteurs et les changements sont indiqués ici.'
      : 'The general CC BY 4.0 legal code, given above with the instrument recordings, also applies to these three models. It names no work: the authors and the changes are given here.')}</p>
    <ul>
      <li><strong>Goblin</strong> — ${escapeHtml(fr
        ? '« Fictional supercar - V12 Goblin » par ollitei (modèle modifié, aussi à l’origine de l’illustration box-quai-sillage.webp et de src/games/quai-sillage/box.ts). Source : https://sketchfab.com/3d-models/fictional-supercar-v12-goblin-0a20e49ad5774d778567cb5c3f345786'
        : '“Fictional supercar - V12 Goblin” by ollitei (modified model, also basis of box-quai-sillage.webp and src/games/quai-sillage/box.ts). Source: https://sketchfab.com/3d-models/fictional-supercar-v12-goblin-0a20e49ad5774d778567cb5c3f345786')}</li>
      <li><strong>Selva</strong> — ${escapeHtml(fr
        ? '« Selva Hypercar concept by Max Hordin 2019 » par Max Hordin (modèle modifié). Source : https://sketchfab.com/3d-models/selva-hypercar-concept-by-max-hordin-2019-e426a6e57b364b3fa6c29775c72cac05'
        : '“Selva Hypercar concept by Max Hordin 2019” by Max Hordin (modified model). Source: https://sketchfab.com/3d-models/selva-hypercar-concept-by-max-hordin-2019-e426a6e57b364b3fa6c29775c72cac05')}</li>
      <li><strong>Vacum GT</strong> — ${escapeHtml(fr
        ? '« vacum gt » par MZdesignart (modèle modifié). Source : https://sketchfab.com/3d-models/vacum-gt-2b4231d8c4bf405893e3f7385e69e9be'
        : '“vacum gt” by MZdesignart (modified model). Source: https://sketchfab.com/3d-models/vacum-gt-2b4231d8c4bf405893e3f7385e69e9be')}</li>
    </ul>

    <h3>${escapeHtml(fr ? 'Sillage de minuit — voitures de route (source non vérifiée)' : 'Midnight Wake — road cars (source not verified)')}</h3>
    <p class="note">${escapeHtml(fr
      ? 'Ternik (« Hot Hatchback »), Orvane (« Sport Sedan »), Cadrin GT (« Grand Tourer »), Sorell (« Executive Sedan ») et Ioneve (« Electric Fastback ») proviennent de vinish.dev (https://vinish.dev/free-3d-models/realistic-cars), qui déclare CC BY 4.0. L’identité de l’éditeur et l’origine de la géométrie restent non vérifiées. Ces cinq adaptations sont exclues des trois licences STP Games.'
      : 'Ternik (“Hot Hatchback”), Orvane (“Sport Sedan”), Cadrin GT (“Grand Tourer”), Sorell (“Executive Sedan”) and Ioneve (“Electric Fastback”) come from vinish.dev (https://vinish.dev/free-3d-models/realistic-cars), which declares CC BY 4.0. The publisher’s identity and the origin of the geometry remain unverified. These five adaptations are excluded from all three STP Games licences.')}</p>

    <h3>${escapeHtml(fr ? 'Écris, et hop ! — voix synthétiques Julien et Léa (source non vérifiée)' : 'Écris, et hop ! — Julien and Léa synthetic voices (source not verified)')}</h3>
    <p class="note">${escapeHtml(fr
      ? 'Les 476 extraits français (.mp3) dans public/assets/voice/ecris-et-hop/fr/v1/ sont des voix de synthèse générées avec l’API voxtral-mini-tts-3-1 de Mistral AI (le fichier manifest.json relève de la licence des jeux). L’origine des voix de catalogue, le consentement des personnes enregistrées et les droits de redistribution en fichiers séparés restent non vérifiés ; les conditions de Mistral ne sont pas incluses localement (https://legal.mistral.ai/terms/commercial-terms-of-service/ et https://legal.mistral.ai/terms/usage-policy/). Les fichiers .mp3 sont exclus des trois licences STP Games.'
      : 'The 476 French .mp3 clips in public/assets/voice/ecris-et-hop/fr/v1/ are synthetic voices generated with Mistral AI’s voxtral-mini-tts-3-1 speech API (manifest.json is under the games licence). The origin of the preset voices, speaker consents and third-party rights to redistribute the clips as separate files remain unverified; Mistral’s terms are not bundled locally (https://legal.mistral.ai/terms/commercial-terms-of-service/ and https://legal.mistral.ai/terms/usage-policy/). The .mp3 files are excluded from all three STP Games licences.')}</p>

    <h2 id="${ids.texts}">${escapeHtml(fr ? '3. Fichiers texte complets (hors ligne)' : '3. Complete text files (offline)')}</h2>
    <p>${escapeHtml(fr
      ? 'Chaque fichier ci-dessous est inclus tel quel dans le dossier licences/ et conservé hors ligne par le service worker.'
      : 'Each file below is included verbatim in the licences/ directory and cached offline by the service worker.')}</p>
    <ul class="file-list">
      ${rawLinks}
    </ul>
    ${detailBlock(fr ? 'Lire NOTICE complet (NOTICE.txt)' : 'Read complete NOTICE (NOTICE.txt)', noticeText)}
  </main>
</body>
</html>
`;
}

/** Builds every file emitted under `licences/` from the repository and installed packages, deterministically. */
export async function buildLicenceAssets(root: string): Promise<ReadonlyMap<string, string>> {
  const materials = await readMaterials(root);
  const assets = new Map<string, string>(materials.texts);
  assets.set('licences/licences.css', LICENCES_CSS);
  assets.set('licences/back.js', BACK_JS);
  assets.set(licencePages.fr.file, renderHtml('fr', materials));
  assets.set(licencePages.en.file, renderHtml('en', materials));
  return assets;
}

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

/** Emits `licences/*` into `dist/` before the service worker lists offline files, and serves them in dev mode. */
export function publishLicences(): Plugin {
  let root = '';
  return {
    name: 'stp-games:licences',
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url ?? '').split('?')[0].replace(/^\/+/, '');
        if (!pathname.startsWith('licences/')) return next();
        try {
          const assets = await buildLicenceAssets(root);
          const body = assets.get(pathname);
          if (body === undefined) return next();
          const ext = pathname.slice(pathname.lastIndexOf('.'));
          res.statusCode = 200;
          res.setHeader('Content-Type', CONTENT_TYPES[ext] ?? 'text/plain; charset=utf-8');
          res.end(body);
        } catch (error) {
          next(error);
        }
      });
    },
    async generateBundle() {
      const assets = await buildLicenceAssets(root);
      for (const [fileName, source] of assets) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}
