import { batch, computed, signal } from '@preact/signals';
import type { Age } from '../core/ages';
import type { GameMeta } from '../core/contract';
import { isLook, resolveOptions } from '../core/options';
import { failed3D } from './openView';
import { texts } from './pageTexts';
import { views } from './viewStore';

/** The looks that the player chose for each game, in memory only: they last for the visit. */
const looks = new Map<string, Readonly<Record<string, string>>>();

/** 3D that fails on the page of a game counts as a choice of 2D for that game: the next visit does not try it again, until the player chooses 3D. */
export function followFailure(meta: GameMeta): (() => void) | undefined {
  if (!meta.options?.some(({ id }) => id === 'vue')) return undefined;
  let had = failed3D.peek();
  return failed3D.subscribe((has) => {
    if (has && !had) views.choose(meta.id, '2d');
    had = has;
  });
}

/** The options shown before a round, with the view last chosen for this game on this device. The view is 2D once 3D has failed on this device, until the player chooses 3D again. `age`: the band chosen for the visit, whose looks come first, until the player chooses one. `kept`: the options of the kept round, whose look is the one shown. */
export function createStartForm(meta: GameMeta, age?: Age, kept?: Readonly<Record<string, string>>) {
  /** The looks chosen on this page: the player sees the kept round while choosing. */
  let here: Readonly<Record<string, string>> = {};
  /** The looks of a kept round: the one chosen on this page, or earlier in the visit when the round has a look, or its own by its name of today. A round of a version without looks has the first one. */
  const lookOf = (own: Readonly<Record<string, string>>) => {
    const today = resolveOptions(meta, own);
    return Object.fromEntries((meta.options ?? []).filter(isLook).map(({ id }) => [id, here[id] ?? (own[id] === undefined ? undefined : looks.get(meta.id)?.[id]) ?? today[id]]));
  };
  const chosen = signal(resolveOptions(meta, { ...(kept ? lookOf(kept) : looks.get(meta.id)), ...views.of(meta.id) }, age));
  const options = computed(() => (failed3D.value ? resolveOptions(meta, { ...chosen.value, vue: '2d' }) : chosen.value));
  return {
    options,
    /** Sentence to show beside the option `vue`, or null. */
    viewNote: computed(() =>
      failed3D.value && options.value.vue === '2d'
        ? texts.failed3D
        : null),
    /** The options of a kept round, with its look and its view as the form shows them: the view may have changed after its last move. */
    ofKept(own: Readonly<Record<string, string>>): Record<string, string> {
      return { ...options.value, ...own, ...lookOf(own), ...(own.vue && { vue: options.value.vue }) };
    },
    choose(id: string, value: string) {
      batch(() => {
        if (id === 'vue') {
          if (value === '3d') failed3D.value = false;
          views.choose(meta.id, value);
        }
        if (meta.options?.some((option) => option.id === id && isLook(option))) {
          here = { ...here, [id]: value };
          looks.set(meta.id, { ...looks.get(meta.id), [id]: value });
        }
        chosen.value = { ...chosen.value, [id]: value };
      });
    },
  };
}
