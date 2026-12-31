import { formatProgress, isNewerProgress, mergeBridgeProgress, readProgress } from '../core/bridgeProgress';
import { mergeRessortProgress, newerRessortProgress, ressortLegacyProgress } from '../core/ressortProgress';
import { legacySandProgress, mergeSandProgress } from '../core/sandProgress';

const bridges = 'ponts-et-ilots';
const sand = 'bocaux-de-sable';
export const ressort = 'grand-ressort';

/** Only these games changed their progress format after v0.2.173. */
export const hasLevelProgress = (id: string) => id === bridges || id === sand || id === ressort;
export const newerProgress = (id: string, progress?: string) =>
  !!progress && (id === ressort ? newerRessortProgress(progress) : hasLevelProgress(id) && isNewerProgress(progress));

export function legacyProgress(id: string, progress?: string): string | undefined {
  if (!progress) return;
  if (id === ressort) return ressortLegacyProgress(progress);
  if (id === sand) return isNewerProgress(progress) ? undefined : legacySandProgress(progress);
  if (id !== bridges) return progress;
  const bits = readProgress(progress);
  return bits ? formatProgress(bits, 0) : undefined;
}

/** Keeps the union of wins. Where both copies specify a mode, the second one is the latest. */
export function mergeProgress(id: string, first?: string, second?: string): string | undefined {
  if (!first || !second) return first || second;
  if (!hasLevelProgress(id)) return second;
  if (newerProgress(id, second)) return first;
  if (newerProgress(id, first)) return second;
  if (id === ressort) return mergeRessortProgress(first, second);
  return (id === bridges ? mergeBridgeProgress(first, second) : mergeSandProgress(first, second)) || undefined;
}
