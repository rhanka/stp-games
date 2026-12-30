// Prints the permissions of each built Android package and refuses any that we did not choose.
// Run from anywhere: node scripts/android-permissions.mjs, after the release bundles are built.
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readGames } from './android-games.mjs';

const root = join(import.meta.dirname, '..');

/** The permission names of a merged manifest. */
export function permissionsOf(text) {
  return [...text.matchAll(/<uses-permission(?:-sdk-23)?\b[^>]*?android:name="([^"]+)"/g)].map((match) => match[1]);
}

/**
 * Audits the merged manifests against the packages of games.json. Made by androidx.core for the
 * package itself, the DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION is the only permission we accept,
 * one per app; no other application can hold it. Returns the faults found.
 */
export function audit(files, games) {
  const allowed = new Set(games.map(({ package: name }) => `${name}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`));
  const faults = [];
  const seen = new Set();
  for (const { path, text } of files) {
    const flavor = path.split('/').at(-2);
    seen.add(flavor);
    const names = permissionsOf(text);
    console.log(`${path}: ${names.length ? names.join(', ') : 'no permission'}`);
    for (const name of names) {
      if (!allowed.has(name)) faults.push(`${path}: permission not chosen: ${name}`);
    }
  }
  for (const { id } of games) {
    if (!seen.has(id)) faults.push(`no merged manifest for the flavor ${id}`);
  }
  return faults;
}

if (process.argv[1] === import.meta.filename) {
  const { games } = readGames(readFileSync(join(root, 'android/games.json'), 'utf8'));
  const pattern = join(root, 'android/app/build/intermediates/merged_manifest{,s}/release/**/AndroidManifest.xml');
  const files = globSync(pattern).map((path) => ({ path, text: readFileSync(path, 'utf8') }));
  if (files.length === 0) {
    console.error('The merged manifests of the release are not found.');
    process.exit(1);
  }
  const faults = audit(files, games);
  for (const fault of faults) console.error(fault);
  process.exit(faults.length ? 1 : 0);
}
