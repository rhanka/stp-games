import type { GameModule } from './contract';

/** The value of the option that names the part of a round; undefined when this choice needs none. A choice that the options do not have is the first one. */
export function partOf({ meta: { parts } }: Pick<GameModule, 'meta'>, options: Readonly<Record<string, string>>): string | undefined {
  const value = parts && (options[parts.option] ?? parts.first);
  return value !== undefined && parts?.only && !parts.only.includes(value) ? undefined : value;
}

/** The value of the option that names the look of a round, when this look has a file of its own. */
export function skinOf({ meta: { skins } }: Pick<GameModule, 'meta'>, options: Readonly<Record<string, string>>): string | undefined {
  const value = skins && options[skins.option];
  return value !== undefined && skins!.only.includes(value) ? value : undefined;
}

/**
 * The same game, whose rounds receive their part: `get` gives the default export of `parts/<value>.ts`. Nothing else in the shell knows about
 * parts once a round begins. A round whose part is not there does not start; one whose look is not there starts in the first look.
 */
export function withParts(module: GameModule, get: (value: string) => unknown): GameModule {
  const { parts, skins, options = [] } = module.meta;
  if (!parts && !skins) return module;
  return {
    ...module,
    create(given) {
      const look = skinOf(module, given.options);
      const skin = look === undefined ? undefined : get(look);
      const first = look !== undefined && skin === undefined ? { [skins!.option]: options.find(({ id }) => id === skins!.option)!.default } : null;
      const ctx = look === undefined ? given : { ...given, options: { ...given.options, ...first }, skin };
      const value = partOf(module, ctx.options);
      if (value === undefined) return module.create(ctx);
      const part = get(value);
      if (part === undefined) throw new Error(`The part ${value} of ${module.meta.id} is not loaded`);
      return module.create({ ...ctx, part });
    },
  };
}
