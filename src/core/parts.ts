import type { GameInstance, GameModule } from './contract';

/** The value of the option that names the part of a round; undefined when this choice needs none. A choice that the options do not have is the first one. */
export function partOf({ meta: { parts } }: Pick<GameModule, 'meta'>, options: Readonly<Record<string, string>>): string | undefined {
  const value = parts && (options[parts.option] ?? parts.first);
  const variant = parts?.variants;
  if (variant && value === variant.parent && variant.only.includes(options[variant.option])) return options[variant.option];
  return value !== undefined && parts?.only && !parts.only.includes(value) ? undefined : value;
}

/** The value of the option that names the look of a round, when this look has a file of its own. */
export function skinOf({ meta: { skins } }: Pick<GameModule, 'meta'>, options: Readonly<Record<string, string>>): string | undefined {
  const value = skins && options[skins.option];
  return value !== undefined && skins!.only.includes(value) ? value : undefined;
}

/** A sectioned part is playable only after its entry has assembled all its sections. */
export async function preparePart(part: unknown, read: (name: string) => unknown): Promise<boolean> {
  if (part && typeof part === 'object' && 'ready' in part && 'prepare' in part && typeof part.prepare === 'function') {
    return !!await part.prepare(read);
  }
  return true;
}

/** The catalogue and simulations already have all the files and start rounds synchronously. */
export async function prepareChoices({ meta }: GameModule, read: (name: string) => unknown) {
  const option = meta.parts?.option;
  if (!option) return;
  for (const { value } of meta.options?.find(o => o.id === option)?.choices ?? []) {
    if (!await preparePart(read(value), read)) throw new Error('Incomplete part ' + meta.id + '/' + value);
  }
}

const plain = new WeakSet<GameInstance>();
/** Whether this round is in the first look because the chosen one was not there. */
export const lacksLook = (game: GameInstance): boolean => plain.has(game);

/**
 * The same game, whose rounds receive their part: `get` gives the default export of `parts/<value>.ts`. Nothing else in the shell knows about
 * parts once a round begins. A round whose part is not there does not start; one whose look is not there starts in the first look: `lacksLook`.
 */
export function withParts(module: GameModule, get: (value: string) => unknown): GameModule {
  const { parts, skins, options = [] } = module.meta;
  if (!parts && !skins) return module;
  return {
    ...module,
    create(given) {
      const look = skinOf(module, given.options);
      const skin = look === undefined ? undefined : get(look);
      const lacks = look !== undefined && skin === undefined;
      const first = lacks ? { [skins!.option]: options.find(({ id }) => id === skins!.option)!.default } : null;
      const ctx = look === undefined ? { ...given } : { ...given, options: { ...given.options, ...first }, skin };
      const value = partOf(module, ctx.options);
      if (value !== undefined) ctx.part = get(value);
      if (value !== undefined && ctx.part === undefined) throw new Error(`The part ${value} of ${module.meta.id} is not loaded`);
      const game = module.create(ctx);
      if (lacks) plain.add(game);
      return game;
    },
  };
}
