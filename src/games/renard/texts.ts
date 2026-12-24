import type { FamilyTexts } from '../../boards/types';
import { spoken } from '../../core/i18n';

export const fr = {
  title: 'Le renard et les oies',
  summary: 'Croque les oies en sautant, ou serre les rangs pour enfermer le renard.',
  learning: 'Prévoir le coup de l’autre, et avancer ensemble sans laisser de trou.',
  rules: [
    'Le renard commence. Il va d’une case, tout droit : en avant, en arrière ou de côté.',
    'Il croque une oie en sautant par-dessus, si la case juste derrière elle est libre. Il saute encore tant qu’il le peut.',
    'Une oie va d’une case, en avant ou de côté, jamais en arrière. Elle ne croque pas.',
    'Le renard gagne quand il a croqué dix oies, ou quand plus aucune oie ne peut bouger.',
    'Les oies gagnent quand le renard ne peut plus ni bouger ni sauter.',
    'Le renard s’échappe, et gagne, si vingt tours passent sans qu’une oie avance ni soit croquée.',
    'Au niveau facile, tu as dix-neuf oies au lieu de dix-sept ; et si tu es le renard, sept oies croquées suffisent.',
  ],
  reasons: {
    few: 'assez d’oies sont croquées',
    caught: 'le renard est enfermé',
    stuck: 'plus aucune oie ne peut bouger',
    quiet: 'le renard s’est échappé',
  },
  sides: {
    names: ['Le renard', 'Les oies'] as readonly [string, string],
    choose: 'Ton camp',
    goals: ['Croque les oies !', 'Enferme le renard !'] as readonly [string, string],
    wins: ['Le renard gagne', 'Les oies gagnent'] as readonly [string, string],
  },
  fox: 'vise une case',
  again: 'saute encore',
  goose: 'choisis une oie',
  /** Before the fox gets away. */
  hold: (turns: number) => `encore ${turns} tour${turns > 1 ? 's' : ''}`,
  hurry: (turns: number) => `fuite dans ${turns} tour${turns > 1 ? 's' : ''}`,
  walk: 'vise une case',
  eaten: (count: number, all: number) => `Croquées : ${count} sur ${all}`,
  geese: (count: number) => `En jeu : ${count}`,
  eats: 'Ce saut croque une oie.',
  guards: 'Ce coup protège une oie.',
  tutorial: {
    fox: ['Voici le renard : touche une case marquée.', 'Voici le renard : vise une case marquée, puis Entrée.'],
    jump: 'Saute par-dessus l’oie pour la croquer !',
    goose: 'Les oies vont en avant ou de côté, jamais en arrière.',
    guard: 'Bouche le trou derrière l’oie pour la protéger.',
  },
};

export const en: typeof fr = {
  title: 'The Fox and the Geese',
  summary: 'Jump over the geese to catch them, or close ranks and trap the fox.',
  learning: 'Seeing the other player’s move coming, and moving together without leaving a gap.',
  rules: [
    'The fox starts. It moves one place in a straight line: forward, back or sideways.',
    'It catches a goose by jumping over it, if the place just behind is empty. It keeps jumping as long as it can.',
    'A goose moves one place, forward or sideways, never back. It cannot catch.',
    'The fox wins when it has caught ten geese, or when no goose can move.',
    'The geese win when the fox can neither move nor jump.',
    'The fox gets away, and wins, if twenty turns go by without a goose moving forward or being caught.',
    'At the easy level, you have nineteen geese instead of seventeen; and if you are the fox, seven geese caught are enough.',
  ],
  reasons: {
    few: 'enough geese are caught',
    caught: 'the fox is trapped',
    stuck: 'no goose can move',
    quiet: 'the fox got away',
  },
  sides: {
    names: ['The fox', 'The geese'],
    choose: 'Your side',
    goals: ['Catch the geese!', 'Trap the fox!'],
    wins: ['The fox wins', 'The geese win'],
  },
  fox: 'pick where to go',
  again: 'jump again',
  goose: 'pick a goose',
  hold: (turns) => `hold on, ${turns} turn${turns > 1 ? 's' : ''} left`,
  hurry: (turns) => `hurry, ${turns} turn${turns > 1 ? 's' : ''} left`,
  walk: 'pick where to go',
  eaten: (count, all) => `Caught: ${count} of ${all}`,
  geese: (count) => `In play: ${count}`,
  eats: 'This jump catches a goose.',
  guards: 'This move protects a goose.',
  tutorial: {
    fox: ['This is the fox: tap a marked place.', 'This is the fox: aim at a marked place, then Enter.'],
    jump: 'Jump over the goose to catch it!',
    goose: 'Geese go forward or sideways, never back.',
    guard: 'Fill the gap behind the goose to protect it.',
  },
};

export const texts = spoken({ fr, en } satisfies Record<'fr' | 'en', FamilyTexts>);
