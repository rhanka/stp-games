import { batch, computed, signal } from '@preact/signals';
import type { Age } from '../core/ages';
import type { GameMeta } from '../core/contract';
import { isLook, resolveOptions } from '../core/options';
import { failed3D } from './openView';
import { texts } from './pageTexts';
import { views } from './viewStore';

/** The looks that the player chose for each game, in memory only: they last for the visit. */
const looks = new Map<string, Readonly<Record<string, string>>>();

/** The options shown before a round, with the view last chosen for this game on this device. The view is 2D once 3D has failed on this device, until the player chooses 3D again. `age`: the band chosen for the visit, whose looks come first, until the player chooses one. `kept`: the options of the kept round, whose look is the one shown. */
export function createStartForm(meta: GameMeta, age?: Age, kept?: Readonly<Record<string, string>>) {
  /** Of a kept round: its own look, or the first one for a round of a version without looks. */
  const lookOf = (own: Readonly<Record<string, string>>) =>
    Object.fromEntries((meta.options ?? []).filter(isLook).map((option) => [option.id, own[option.id] ?? option.default]));
  const chosen = signal(resolveOptions(meta, { ...(kept && lookOf(kept)), ...looks.get(meta.id), ...views.of(meta.id) }, age));
  const options = computed(() => (failed3D.value ? resolveOptions(meta, { ...chosen.value, vue: '2d' }) : chosen.value));
  return {
    options,
    /** Sentence to show beside the option `vue`, or null. */
    viewNote: computed(() =>
      failed3D.value && options.value.vue === '2d'
        ? texts.failed3D
        : null),
    /** The options of a kept round. It goes on in the look that the player chose on this page or earlier in the visit, or else in its own. */
    ofKept(own: Readonly<Record<string, string>>): Record<string, string> {
      return { ...options.value, ...own, ...lookOf(own), ...looks.get(meta.id) };
    },
    choose(id: string, value: string) {
      batch(() => {
        if (id === 'vue') {
          if (value === '3d') failed3D.value = false;
          views.choose(meta.id, value);
        }
        if (meta.options?.some((option) => option.id === id && isLook(option))) looks.set(meta.id, { ...looks.get(meta.id), [id]: value });
        chosen.value = { ...chosen.value, [id]: value };
      });
    },
  };
}
