import type { GameMeta } from './contract';

/** Defaults of the game, overridden by the known and valid values of `chosen`. */
export function resolveOptions(meta: GameMeta, chosen: Readonly<Record<string, string>> = {}): Record<string, string> {
  const result: Record<string, string> = {};
  for (const option of meta.options ?? []) {
    const value = chosen[option.id];
    result[option.id] = option.choices.some((choice) => choice.value === value) ? value : option.default;
  }
  return result;
}
