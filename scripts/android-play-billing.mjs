// The workflow runs each Android app's billing proofs using the app ids in games.json.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { GAMES_FILE, readGames } from './android-games.mjs';

/**
 * @param {ReadonlyArray<{ id: string }>} games
 * @param {(path: string) => boolean} [exists]
 */
export function billingProofs(games, exists = existsSync) {
  const proofs = games.flatMap(({ id }) => {
    const assets = `scripts/android-${id}-assets.mjs`;
    const browser = `scripts/android-${id}-browser.mjs`;
    const hasAssets = exists(assets);
    const hasBrowser = exists(browser);
    assert.equal(hasAssets, hasBrowser, `${id} needs both a billing asset proof and a browser proof`);
    return hasAssets ? [{ assets, browser }] : [];
  });
  assert.ok(proofs.length, 'No Play billing proofs found for the Android apps');
  return proofs;
}

if (process.argv[1] === import.meta.filename) {
  const [, , proof, mode] = process.argv;
  assert.ok(proof === 'assets' || proof === 'browser', 'Expected billing proof assets or browser');
  assert.ok(mode === 'on' || mode === 'off', 'Expected billing mode on or off');
  const { games } = readGames(readFileSync(GAMES_FILE, 'utf8'));
  for (const paths of billingProofs(games)) {
    execFileSync(process.execPath, [paths[proof], mode], { stdio: 'inherit' });
  }
}
