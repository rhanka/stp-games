import type { Age } from './ages';
import type { GameMeta, GameOption } from './contract';

/** False when the option depends on another one that has a different value. */
export function optionApplies({ when }: GameOption, values: Readonly<Record<string, string>>): boolean {
  if (!when) return true;
  const current = values[when.option];
  return current === when.value || (when.more?.includes(current) ?? false);
}

const mergedMeta = new WeakMap<GameMeta, WeakMap<Partial<GameMeta>, GameMeta>>();

/** Resolves any per-part metadata overrides supplied by the loaded part, keeping a stable object reference. */
export function metaFor(meta: GameMeta, options: Readonly<Record<string, string>> = {}): GameMeta {
  const value = meta.parts && (options[meta.parts.option] ?? meta.parts.first);
  const extra = value !== undefined ? meta.parts?.of?.(value) : undefined;
  if (!extra) return meta;
  let byExtra = mergedMeta.get(meta);
  if (!byExtra) mergedMeta.set(meta, byExtra = new WeakMap());
  let resolved = byExtra.get(extra);
  if (!resolved) byExtra.set(extra, resolved = { ...meta, ...extra });
  return resolved;
}

/** Another look of the same round, made for some ages: the rules and the position are the same in each one. */
export const isLook = ({ choices }: GameOption): boolean => choices.some(({ ages }) => ages !== undefined);

/** The first choice made for this `age`, or else the default of the game: overridden by the known and valid values of `chosen`, or by what an earlier value is today. */
export function resolveOptions(meta: GameMeta, chosen: Readonly<Record<string, string>> = {}, age?: Age): Record<string, string> {
  const { parts } = meta;
  const variant = parts?.variants;
  if (parts && variant && variant.only.includes(chosen[parts.option])) {
    chosen = { ...chosen, [variant.option]: chosen[parts.option], [parts.option]: variant.parent };
  }
  const result: Record<string, string> = {};
  for (const option of meta.options ?? []) {
    const asked = chosen[option.id];
    const value = option.was && Object.hasOwn(option.was, asked) ? option.was[asked] : asked;
    const beyond = option.rungs === true && option.beyond === true && typeof value === 'string'
      && /^[1-9]\d*$/.test(value) && Number(value) > option.choices.length && Number(value) <= 1_000_000;
    result[option.id] = option.choices.some((choice) => choice.value === value) || beyond ? value : (age && option.choices.find(({ ages }) => ages?.includes(age))?.value) ?? option.default;
  }
  return result;
}
