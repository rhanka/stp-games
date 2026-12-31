import { batch, computed, signal } from '@preact/signals';
import type { Age } from '../core/ages';
import type { GameMeta } from '../core/contract';
import { isLook, resolveOptions } from '../core/options';
import { failed3D } from './openView';
import { texts } from './pageTexts';
import type { SavedStore } from './saved';
import { views } from './viewStore';

/** The looks and showcase choices that the player chose for each game, in memory only: they last for the visit. */
const choices = new Map<string, Readonly<Record<string, string>>>();

/** 3D that fails during a round counts for this visit (`failed3D`), and for that round when it is kept. The usual view of the player stays: at another visit, a new round tries 3D again. */
export function followFailure({ id, options }: GameMeta, store: Pick<SavedStore, 'keepView'>): (() => void) | undefined {
  if (!options?.some((option) => option.id === 'vue' && option.choices.some(({ value }) => value === '2d'))) return undefined;
  let had = failed3D.peek();
  return failed3D.subscribe((has) => {
    if (has && !had) store.keepView(id, '2d');
    had = has;
  });
}

/** The options shown before a round, with the view last chosen for this game on this device. The view is 2D once 3D has failed on this device, until the player chooses 3D again. `age`: the band chosen for the visit, whose looks come first, until the player chooses one. `kept`: the options of the kept round, whose look is the one shown. */
export function createStartForm(meta: GameMeta, age?: Age, kept?: Readonly<Record<string, string>>, visit = choices, initialChoices?: Readonly<Record<string, string>> | null) {
  const remembered = (meta.options ?? []).filter(option => option.remember).map(option => option.id);
  const key = meta.showcase ? `${meta.id}/${age ?? ''}` : meta.id;
  /** The looks and the view chosen on this page: the player sees the kept round while choosing. */
  let here: Readonly<Record<string, string>> = {};
  /** The looks of a kept round: the one chosen on this page, or earlier in the visit when the round has a look, or its own by its name of today. A round of a version without looks has the first one. */
  const lookOf = (own: Readonly<Record<string, string>>) => {
    const today = resolveOptions(meta, own);
    return Object.fromEntries((meta.options ?? []).filter(isLook).map(({ id }) => [id, here[id] ?? (own[id] === undefined ? undefined : visit.get(key)?.[id]) ?? today[id]]));
  };
  // A showcase reopens on the kept item. Ordinary choices last for this visit only.
  const defaults = age && meta.showcase?.defaults?.[age];
  const initial = meta.showcase ? { ...defaults, ...kept } : initialChoices ?? {};
  const opening = resolveOptions(meta, { ...initial, ...(kept ? lookOf(kept) : visit.get(key)), ...views.of(meta.id, remembered) }, age);
  const chosen = signal(opening);
  const options = computed(() => (failed3D.value ? resolveOptions(meta, { ...chosen.value, vue: '2d' }) : chosen.value));
  return {
    options,
    /** Sentence to show beside the option `vue`, or null. */
    viewNote: computed(() =>
      failed3D.value && options.value.vue === '2d'
        ? texts.failed3D
        : null),
    /** A different exhibit or race setup starts from the beginning. Device preferences can change on resume. */
    matchesRound(own: Readonly<Record<string, string>>) {
      const spec = meta.showcase;
      if (!spec) return true;
      // Freeze the displayed look before choose() updates the visit. Later rounds have their own choices.
      const previous = resolveOptions(meta, { ...defaults, ...own }, age);
      return [spec.option, spec.paintOption, ...spec.rows ?? [], ...spec.tuneOptions ?? []]
        .every(id => !id || id === 'vue' || remembered.includes(id) ||
          (kept && kept[id] === own[id] ? opening[id] : previous[id]) === options.value[id]);
    },
    /** The kept setup with the displayed look and device preferences. The kept view has its own fallback. */
    ofKept(own: Readonly<Record<string, string>>): Record<string, string> {
      const preferences = Object.fromEntries(remembered.map(id => [id, options.value[id]]));
      return { ...options.value, ...own, ...lookOf(own), ...preferences, ...(own.vue && { vue: failed3D.value ? '2d' : here.vue ?? own.vue }) };
    },
    choose(id: string, value: string) {
      batch(() => {
        if (id === 'vue') {
          if (value === '3d') failed3D.value = false;
          views.choose(meta.id, value);
          here = { ...here, vue: value };
        } else if (remembered.includes(id)) {
          views.choose(meta.id, value, id);
        }
        if (id === meta.showcase?.option || id === meta.showcase?.paintOption || meta.options?.some((option) => option.id === id && isLook(option))) {
          here = { ...here, [id]: value };
          visit.set(key, { ...visit.get(key), [id]: value });
        }
        // A level made past the list belongs to the chapter it was reached in.
        const past = id === meta.parts?.option ? meta.options?.find((o) => o.beyond && !o.choices.some((c) => c.value === chosen.value[o.id])) : undefined;
        chosen.value = { ...chosen.value, [id]: value, ...(past && { [past.id]: past.default }) };
      });
    },
  };
}
