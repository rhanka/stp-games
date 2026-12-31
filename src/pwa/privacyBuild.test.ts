import { resolve } from 'node:path';
import { expect, it } from 'vitest';
import { appIds } from '../shell/build/apps';
import { licencePages } from './licences';
import { PRIVACY_STYLES, privacyPages } from './privacy';
import { buildPrivacyAssets } from './privacyBuild';

const root = resolve(import.meta.dirname, '../..');
const ids = appIds(root);

it('keeps an app of one game in its links, without a script, and leaves the other links as they are', async () => {
  expect(ids).toContain('flipper');
  const assets = await buildPrivacyAssets(root, ids);
  const css = assets.get(PRIVACY_STYLES)!;
  for (const [language, other] of [['fr', 'en'], ['en', 'fr']] as const) {
    const html = assets.get(privacyPages[language].file)!;
    expect(html).not.toMatch(/<script|<style|\s(?:style|on\w+)=/i);
    expect(html).toContain(`<link rel="stylesheet" href="./${PRIVACY_STYLES}">`);
    const links = [...html.matchAll(/<a class="([^"]+)"( hidden)? href="([^"]+)"/g)].map(([, name, hidden, href]) => ({ name, hidden: Boolean(hidden), href }));
    const page = `./${privacyPages[other].file}`;
    const licences = `./${licencePages[language].file}`;
    expect(links).toEqual([
      { name: 'whole-site', hidden: false, href: page },
      ...ids.map((id) => ({ name: `in-${id}`, hidden: true, href: `${page}#app-${id}` })),
      { name: 'whole-site', hidden: false, href: licences },
      ...ids.map((id) => ({ name: `in-${id}`, hidden: true, href: `${licences}?app=${id}` })),
    ]);
    // The marks come before <main>, where the styles look for them.
    for (const id of ids) expect(html.split('<main>')[0]).toContain(`<span id="app-${id}"></span>`);
  }
  for (const id of ids) {
    expect(css).toContain(`#app-${id}:target ~ main .whole-site { display: none; }`);
    expect(css).toContain(`#app-${id}:target ~ main .in-${id} { display: inline; }`);
  }
  expect(css).toContain('main a { padding-block: 0.875rem; }');
  expect(css.match(/:target/g)).toHaveLength(ids.length * 2);
});

it('writes the contact only when there is one', async () => {
  const { file, contact } = privacyPages.en;
  expect((await buildPrivacyAssets(root, ids, 'a&b@example.org')).get(file)).toContain(`<p>${contact} · <a href="mailto:a%26b@example.org">a&amp;b@example.org</a></p>`);
  expect((await buildPrivacyAssets(root, ids, ' ')).get(file)).not.toContain('mailto:');
});
