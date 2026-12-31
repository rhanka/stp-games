import { signal } from '@preact/signals';
import type { SavedRound } from './saved';
import { decode, newer } from './storageData';

export interface SaveFormat {
  readonly merge: (first: string, second: string) => string | undefined;
  readonly legacy: (progress: string) => string | undefined;
  readonly extended: (round: SavedRound) => boolean;
  readonly prefix?: string;
  readonly limit?: number;
  readonly classicRound?: (round: SavedRound) => SavedRound;
  /** A format that needs levels to succeed before saving its classic projection. */
  readonly full?: (progress: string, needsCopy: boolean) => string | undefined;
  readonly notice?: () => string;
}

const formats = signal<ReadonlyMap<string, SaveFormat>>(new Map());

export function registerSaveFormat(id: string, format: SaveFormat) {
  formats.value = new Map(formats.peek()).set(id, format);
}

export const saveFormat = (id: string) => formats.value.get(id);

/** These games can already have two copies on disk before their code arrives. */
export const hasLevelProgress = (id: string) =>
  id === 'ponts-et-ilots' || id === 'bocaux-de-sable' || id === 'grand-ressort' || !!saveFormat(id);

export function newerProgress(progress?: string, format?: SaveFormat): boolean {
  if (!progress || format?.prefix && progress.startsWith(format.prefix)) return false;
  return /^R\d+\./.test(progress) || Number(/^v(\d+):/.exec(progress)?.[1]) > 1
    || /^\s*\{/.test(progress) && newer(decode(progress).version, 1);
}

export function mergeProgress(format: SaveFormat | undefined, first?: string, second?: string): string | undefined {
  if (newerProgress(first, format)) first = undefined;
  if (newerProgress(second, format)) second = undefined;
  if (!first || !second) return first || second;
  return format ? format.merge(first, second) || undefined : first;
}
