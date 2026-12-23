import type { GameModule } from './contract';

/** The value of the option that names the part of a round; undefined when this choice needs none. A choice that the options do not have is the first one. */
export function partOf({ meta: { parts } }: Pick<GameModule, 'meta'>, options: Readonly<Record<string, string>>): string | undefined {
  const value = parts && (options[parts.option] ?? parts.first);
  return value !== undefined && parts?.only && !parts.only.includes(value) ? undefined : value;
}

/**
 * The same game, whose rounds receive their part: `get` gives the default export of `parts/<value>.ts`. Nothing else in the shell knows about
 * parts once a round begins. A round whose part is not there does not start.
 */
export function withParts(module: GameModule, get: (value: string) => unknown): GameModule {
  if (!module.meta.parts) return module;
  return {
    ...module,
    create(ctx) {
      const value = partOf(module, ctx.options);
      if (value === undefined) return module.create(ctx);
      const part = get(value);
      if (part === undefined) throw new Error(`The part ${value} of ${module.meta.id} is not loaded`);
      return module.create({ ...ctx, part });
    },
  };
}
