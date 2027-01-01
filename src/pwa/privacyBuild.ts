import { readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';
import type { Language } from '../core/i18n.ts';
import { licencePages } from './licences.ts';
import { CONTACT_EMAIL, PRIVACY_STYLES, privacyPages } from './privacy.ts';

/** Replaces the one place of `from` in `text`. A template that changed stops the build. */
function put(text: string, from: string, to: string): string {
  const parts = text.split(from);
  if (parts.length !== 2) throw new Error(`Expected exactly one ${from} in a privacy page, found ${parts.length - 1}`);
  return parts.join(to);
}

/** A link for the whole site, then one for each app of one game, hidden until the address names this app. */
function perApp(html: string, href: string, hrefOf: (id: string) => string, ids: readonly string[]): string {
  const start = html.indexOf(`<a href="${href}"`);
  const end = html.indexOf('</a>', start) + '</a>'.length;
  if (start < 0) throw new Error(`Expected a link to ${href} in a privacy page`);
  const link = html.slice(start, end);
  const own = ids.map((id) => link.replace(`<a href="${href}"`, () => `<a class="in-${id}" hidden href="${hrefOf(id)}"`));
  return put(html, link, [link.replace('<a ', '<a class="whole-site" '), ...own].join(''));
}

/**
 * The privacy pages and their styles. These pages hold no script: `#app-<id>`, that the settings of an app of one game add
 * to the address, selects the links that stay in this app. `ids` are those of android/games.json: no other one has such links.
 */
export async function buildPrivacyAssets(root: string, ids: readonly string[], contactEmail: string = CONTACT_EMAIL): Promise<ReadonlyMap<string, string>> {
  const email = contactEmail.trim();
  const assets = new Map<string, string>();
  for (const language of ['fr', 'en'] satisfies Language[]) {
    const { file, contact } = privacyPages[language];
    const other = privacyPages[language === 'fr' ? 'en' : 'fr'].file;
    const licences = licencePages[language].file;
    const template = await readFile(`${root}/src/pwa/privacy/${file}`, 'utf8');
    const text = email.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const address = encodeURIComponent(email).replaceAll('%40', '@');
    let html = put(template, '<!-- contact -->', email ? `<p>${contact} · <a href="mailto:${address}">${text}</a></p>` : '');
    html = put(html, '<!-- apps -->', ids.map((id) => `<span id="app-${id}"></span>`).join(''));
    html = perApp(html, `./${other}`, (id) => `./${other}#app-${id}`, ids);
    html = perApp(html, `./${licences}`, (id) => `./${licences}?app=${id}`, ids);
    assets.set(file, html);
  }
  // Each link stands alone in its line: the room above and below makes it 44 px high for a finger, and moves nothing.
  assets.set(PRIVACY_STYLES, 'main a { padding-block: 0.875rem; }\n' + ids.map((id) => `#app-${id}:target ~ main .whole-site { display: none; }\n#app-${id}:target ~ main .in-${id} { display: inline; }\n`).join(''));
  return assets;
}

/** Publish standalone HTML, with the contact line that `CONTACT_EMAIL` gives, if any, and links for each app of one game that `idsOf` names. */
export function publishPrivacyPages(idsOf: (root: string) => readonly string[]): Plugin {
  let root: string;
  return {
    name: 'stp-games:privacy-pages',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    async generateBundle() {
      for (const [fileName, source] of await buildPrivacyAssets(root, idsOf(root))) this.emitFile({ type: 'asset', fileName, source });
    },
  };
}
