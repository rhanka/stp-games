import { formats, type Translated } from '../../core/i18n';
import type { ButtonId } from './layout';
import type { Kind } from './rules';

const fr = {
  /** Each status fits on one line at 360 px: 38 characters. `describeClears` joins the parts of the last ones. */
  status: {
    first: 'Placez la première pièce.',
    aim: 'Formez une ligne ou un groupe de 5.',
    full: 'Le puits est plein.',
  },
  points: (count: number) => formats.fr.count(count, { one: 'point', other: 'points' }),
  gain: (what: string, points: string) => `${what} : +${points}.`,
  levelReached: (level: number) => `Niveau ${level}`,
  chain: (length: number) => `Chaîne ×${length}`,
  rows: (count: number) => formats.fr.count(count, { one: 'ligne', other: 'lignes' }),
  groups: (count: number) => formats.fr.count(count, { one: 'groupe', other: 'groupes' }),
  /** Always several: a group has five symbols or more. */
  kinds: { leaf: 'feuilles', drop: 'gouttes', sun: 'soleils', stone: 'pierres' } satisfies Record<Kind, string>,
  and: ' et ',
  finished: (points: string) => `Le puits est plein. Vous avez ${points}.`,

  next: 'Suivante',
  pace: 'Rythme',
  calm: 'Calme',
  level: 'Niveau',
  bestChain: 'Chaîne max.',
  toClear: 'Pour effacer',
  fullRow: 'ligne pleine',
  sameKind: '5 pareils',
  sideBySide: 'côte à côte',
  over: 'Puits plein',
  buttons: { left: 'Gauche', right: 'Droite', rotate: 'Tourner', down: 'Bas', drop: 'Poser' } satisfies Record<ButtonId, string>,
};

export type Texts = typeof fr;

export const texts: Translated<Texts> = {
  fr,
  en: {
    status: {
      first: 'Place the first piece.',
      aim: 'Make a full row or a group of 5.',
      full: 'The well is full.',
    },
    points: (count) => formats.en.count(count, { one: 'point', other: 'points' }),
    gain: (what, points) => `${what}: +${points}.`,
    levelReached: (level) => `Level ${level}`,
    chain: (length) => `Chain ×${length}`,
    rows: (count) => formats.en.count(count, { one: 'row', other: 'rows' }),
    groups: (count) => formats.en.count(count, { one: 'group', other: 'groups' }),
    kinds: { leaf: 'leaves', drop: 'raindrops', sun: 'suns', stone: 'stones' },
    and: ' and ',
    finished: (points) => `The well is full. You have ${points}.`,

    next: 'Next',
    pace: 'Pace',
    calm: 'Calm',
    level: 'Level',
    bestChain: 'Best chain',
    toClear: 'To clear',
    fullRow: 'a full row',
    sameKind: '5 the same',
    sideBySide: 'side by side',
    over: 'Well is full',
    buttons: { left: 'Left', right: 'Right', rotate: 'Turn', down: 'Down', drop: 'Drop' },
  },
};
