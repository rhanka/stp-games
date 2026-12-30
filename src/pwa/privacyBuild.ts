import { readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';
import { CONTACT_EMAIL, privacyPages } from './privacy.ts';

/** Publish standalone HTML, with the same contact setting that enables the catalogue link. */
export function publishPrivacyPages(): Plugin {
  let root: string;
  return {
    name: 'stp-games:privacy-pages',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    async generateBundle() {
      const email = CONTACT_EMAIL.trim();
      for (const { file, contact } of Object.values(privacyPages)) {
        const template = await readFile(`${root}/src/pwa/privacy/${file}`, 'utf8');
        const text = email.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
        const address = encodeURIComponent(email).replace('%40', '@');
        const line = email ? `<p>${contact} · <a href="mailto:${address}">${text}</a></p>` : '';
        this.emitFile({ type: 'asset', fileName: file, source: template.replace('<!-- contact -->', () => line) });
      }
    },
  };
}
