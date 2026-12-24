import type { FamilyTexts } from '../../boards/types';
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'La mare aux nénuphars',
  summary: 'Saute de feuille en feuille, et coule celles de l’autre grenouille.',
  learning: 'Garder de la place pour soi, et deviner où l’autre veut aller.',
  rules: [
    'À ton tour, ta grenouille saute sur une feuille voisine, dans tous les sens. Elle ne va pas sur la feuille de l’autre.',
    'Ensuite, tu fais couler une feuille libre, où tu veux sur la mare. Elle ne revient plus.',
    'Une grenouille qui n’a plus de feuille où sauter a perdu.',
  ],
  reasons: { stuck: 'l’autre grenouille ne peut plus sauter' },
  sides: {
    names: ['La verte', 'La rousse'] as readonly [string, string],
    goals: ['Garde des feuilles autour de toi !', 'Garde des feuilles autour de toi !'] as readonly [string, string],
    wins: ['La verte gagne', 'La rousse gagne'] as readonly [string, string],
  },
  hop: 'saute à côté',
  sink: 'coule une feuille',
  hops: (count: number) => `${count} saut${count > 1 ? 's' : ''}`,
  why: (mine: number, theirs: number) => `Il te restera ${mine} saut${mine > 1 ? 's' : ''}, à l’autre ${theirs}.`,
  wins: 'L’autre ne peut plus sauter !',
  tutorial: {
    hop: ['Voici ta grenouille : touche une feuille à côté.', 'Voici ta grenouille : vise une feuille à côté, puis Entrée.'],
    sink: 'Touche une feuille près de l’autre : elle coule.',
    win: 'Il ne lui reste qu’une feuille : coule-la !',
  },
};

export const en: typeof fr = {
  title: 'The Lily Pond',
  summary: 'Hop from pad to pad, and sink those of the other frog.',
  learning: 'Keeping room for yourself, and guessing where the other one wants to go.',
  rules: [
    'On your turn, your frog hops to a pad next to it, in any direction. It cannot go to the pad of the other frog.',
    'Then you sink a free pad, anywhere on the pond. It never comes back.',
    'A frog with no pad to hop to has lost.',
  ],
  reasons: { stuck: 'the other frog has nowhere to hop' },
  sides: {
    names: ['The green one', 'The red one'],
    goals: ['Keep some pads around you!', 'Keep some pads around you!'],
    wins: ['The green one wins', 'The red one wins'],
  },
  hop: 'hop next to you',
  sink: 'sink a pad',
  hops: (count) => `${count} hop${count === 1 ? '' : 's'}`,
  why: (mine, theirs) => `You will have ${mine} hop${mine === 1 ? '' : 's'}, the other ${theirs}.`,
  wins: 'The other one has nowhere to hop!',
  tutorial: {
    hop: ['This is your frog: tap a pad next to it.', 'This is your frog: aim at a pad next to it, then Enter.'],
    sink: 'Tap a pad near the other frog: it sinks.',
    win: 'It has only one pad left: sink it!',
  },
};

export const texts = spoken({ fr, en } satisfies Record<'fr' | 'en', FamilyTexts>);
