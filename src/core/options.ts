import type { GameMeta, GameOption } from './contract';

/** False when the option depends on another one that has a different value. */
export function optionApplies({ when }: GameOption, values: Readonly<Record<string, string>>): boolean {
  return !when || values[when.option] === when.value;
}

/** Defaults of the game, overridden by the known and valid values of `chosen`, or by what an earlier value is today. */
export function resolveOptions(meta: GameMeta, chosen: Readonly<Record<string, string>> = {}): Record<string, string> {
  const result: Record<string, string> = {};
  for (const option of meta.options ?? []) {
    const asked = chosen[option.id];
    const value = option.was && Object.hasOwn(option.was, asked) ? option.was[asked] : asked;
    result[option.id] = option.choices.some((choice) => choice.value === value) ? value : option.default;
  }
  return result;
}
