import { expect, it } from 'vitest';
import { audit, permissionsOf } from './android-permissions.mjs';

const game = (id, name) => ({ id, package: `ca.senttech.games.${name}` });
const games = [game('flipper', 'flipper'), game('degringolade', 'degringolade'), game('la-barque-coincee', 'labarquecoincee')];

const manifest = (permissions) => `<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="ca.senttech.games.flipper">
    ${permissions.map((name) => `<uses-permission android:name="${name}" />`).join('\n    ')}
</manifest>`;

it('reads the permission names of a merged manifest', () => {
  expect(permissionsOf(manifest([]))).toEqual([]);
  expect(permissionsOf(manifest(['android.permission.INTERNET', 'com.google.android.gms.permission.AD_ID']))).toEqual([
    'android.permission.INTERNET',
    'com.google.android.gms.permission.AD_ID',
  ]);
  expect(permissionsOf('<uses-permission-sdk-23 android:name="android.permission.CAMERA" />')).toEqual(['android.permission.CAMERA']);
});

it('accepts the receiver permission of each app and refuses anything else', () => {
  const files = games.map(({ id, package: name }) => ({
    path: `android/app/build/intermediates/merged_manifests/release/${id}/AndroidManifest.xml`,
    text: manifest([`${name}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`]),
  }));
  expect(audit(files, games)).toEqual([]);
});

it('refuses a permission that was not chosen, and a flavor without a manifest', () => {
  const files = games.map(({ id, package: name }) => ({
    path: `android/app/build/intermediates/merged_manifests/release/${id}/AndroidManifest.xml`,
    text: manifest([`${name}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`, 'com.google.android.gms.permission.AD_ID']),
  }));
  files.pop(); // the last flavor was not built
  const faults = audit(files, games);
  expect(faults.filter((fault) => fault.includes('AD_ID'))).toHaveLength(2);
  expect(faults.some((fault) => fault.includes('la-barque-coincee'))).toBe(true);
});
