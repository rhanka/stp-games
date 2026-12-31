// The publisher's contact address of the privacy pages, read from src/pwa/privacy.ts. The signing
// workflow refuses while it is empty: the store listings need a privacy policy URL with a contact,
// and the pages and their links stay hidden without one. Run from anywhere: node scripts/android-contact.mjs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');

/** The contact address written in src/pwa/privacy.ts, or null when it is empty or absent. */
export function contactOf(text) {
  const match = text.match(/CONTACT_EMAIL\s*=\s*'([^']*)'/);
  return match && match[1].trim() ? match[1].trim() : null;
}

if (process.argv[1] === import.meta.filename) {
  const contact = contactOf(readFileSync(join(root, 'src/pwa/privacy.ts'), 'utf8'));
  if (contact === null) {
    console.error("CONTACT_EMAIL is empty in src/pwa/privacy.ts: set the publisher's contact address before signing.");
    console.error('The privacy pages and their links stay hidden without it, and the store listings need the policy URL.');
    process.exit(1);
  }
  console.log(`privacy contact: ${contact}`);
}
