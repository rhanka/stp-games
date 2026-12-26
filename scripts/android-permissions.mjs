// Prints the permissions of the built Android package and refuses any that we did not choose.
import { globSync, readFileSync } from 'node:fs';

// Made by androidx.core for the package itself: no other application can hold it.
const allowed = new Set(['ca.senttech.games.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION']);

const files = globSync('android/app/build/intermediates/merged_manifest{,s}/release/**/AndroidManifest.xml');
if (files.length === 0) {
  console.error('The merged manifest of the release is not found.');
  process.exit(1);
}
let refused = 0;
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  const names = [...text.matchAll(/<uses-permission(?:-sdk-23)?\b[^>]*?android:name="([^"]+)"/g)].map((m) => m[1]);
  console.log(`${file}: ${names.length ? names.join(', ') : 'no permission'}`);
  for (const name of names) {
    if (allowed.has(name)) continue;
    console.error(`Permission not chosen: ${name}`);
    refused++;
  }
}
process.exit(refused ? 1 : 0);
