import { batch, computed, signal } from '@preact/signals';
import type { Age } from '../core/ages';
import type { GameMeta } from '../core/contract';
import { resolveOptions } from '../core/options';
import { failed3D } from './openView';
import { texts } from './pageTexts';
import { views } from './viewStore';

/** The options shown before a round, with the view last chosen for this game on this device. The view is 2D once 3D has failed on this device, until the player chooses 3D again. `age`: the band chosen for the visit, whose looks come first. */
export function createStartForm(meta: GameMeta, age?: Age) {
  const chosen = signal(resolveOptions(meta, views.of(meta.id), age));
  const options = computed(() => (failed3D.value ? resolveOptions(meta, { ...chosen.value, vue: '2d' }) : chosen.value));
  return {
    options,
    /** Sentence to show beside the option `vue`, or null. */
    viewNote: computed(() =>
      failed3D.value && options.value.vue === '2d'
        ? texts.failed3D
        : null),
    choose(id: string, value: string) {
      batch(() => {
        if (id === 'vue') {
          if (value === '3d') failed3D.value = false;
          views.choose(meta.id, value);
        }
        chosen.value = { ...chosen.value, [id]: value };
      });
    },
  };
}
