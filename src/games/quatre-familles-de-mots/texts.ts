import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { ButtonId } from './layout';
import type { Lang, LevelId, PartyMode } from './rules';

export const fr = {
  title: 'Quatre familles de mots',
  summary: 'Regroupe seize mots en quatre familles de quatre avant la fin des essais.',
  learning: 'Repérer les sens cachés, les pièges et les liens entre les mots.',
  rules: [
    'Trouve les quatre familles de quatre mots sur deux tableaux.',
    'Quatre essais par tableau : à trois mots justes, il en manque un.',
    'Un même quatuor déjà essayé ne te coûte aucun essai.',
    'Un indice relie deux mots d’une famille et coûte une étoile.',
    [
      'Touche quatre plaques, puis Valider ; touche Mélanger pour brasser.',
      'Les flèches visent une plaque ou un bouton, Entrée choisit, X retire.',
    ],
  ] as Words[],
  level: {
    label: 'Niveau',
    facile: 'Facile',
    moyen: 'Moyen',
    difficile: 'Difficile',
  } satisfies Record<'label' | LevelId, string>,
  lang: {
    label: 'Langue',
    fr: 'Français',
    en: 'Anglais',
  } satisfies Record<'label' | Lang, string>,
  party: {
    label: 'Série',
    libre: 'Libre',
    jour: 'Du jour',
  } satisfies Record<'label' | PartyMode, string>,
  view: 'Vue',
  buttons: {
    undo: 'Annuler',
    shuffle: 'Mélanger',
    hint: 'Indice',
    submit: 'Valider',
  } satisfies Record<ButtonId, string>,
  nextBtn: 'Tableau suivant',
  start: 'Choisis quatre mots d’une même famille.',
  resumed: 'Série reprise là où tu t’étais arrêté.',
  pickedWord: (word: string, count: number) => `${word} choisi (${count}/4).`,
  unpickedWord: (word: string, count: number) => `${word} retiré (${count}/4).`,
  limitFour: 'Quatre mots maximum : valide ou retire un choix.',
  needFour: 'Choisis d’abord quatre mots.',
  undone: (word: string) => `${word} retiré du choix.`,
  nothingUndo: 'Aucun mot à retirer.',
  shuffled: 'Plaques mélangées.',
  duplicate: 'Déjà essayé : aucun essai perdu.',
  oneAway: 'Presque : il en manque un !',
  miss: 'Pas de lien commun ici.',
  foundFamily: (title: string) => `Famille trouvée : ${title} !`,
  boardSolved: (n: number, total: number) => `Tableau ${n}/${total} résolu !`,
  hintLinked: (a: string, b: string) => `Indice : ${a} et ${b} vont ensemble.`,
  hintNoStar: 'Plus d’étoile pour un indice.',
  hintNone: 'Toutes les familles ont déjà un indice.',
  boardTag: (n: number, total: number) => `${n}/${total}`,
  kept: (cleared: number, total: number, stars: number) =>
    cleared > 0 ? `Plateaux réussis : ${cleared}/${total} (${stars} étoiles).` : '',
  won: (stars: number, mistakes: number, lastTitle: string) =>
    `Bravo ! ${stars} étoiles, ${mistakes} erreur${mistakes > 1 ? 's' : ''}. Dernière famille : ${lastTitle}.`,
  lost: (lastTitle: string) =>
    `Plus d’essai. Dernière famille : ${lastTitle}.`,
  tutorial: [
    { text: 'Touche une plaque pour la choisir.', keys: 'Va sur une plaque et appuie sur Entrée.' },
    { text: 'Touche Mélanger pour brasser les mots.', keys: 'Choisis Mélanger et appuie sur Entrée.' },
    { text: 'Touche Indice pour lier deux mots.', keys: 'Choisis Indice et appuie sur Entrée.' },
  ],
};

export const en: typeof fr = {
  title: 'Four Word Families',
  summary: 'Group sixteen words into four families of four before tries run out.',
  learning: 'Spotting hidden meanings, decoys and links between words.',
  rules: [
    'Find all four families of four words across two boards.',
    'Four tries per board: with three right, one word is missing.',
    'Repeating the same quartet never costs a try.',
    'A hint links two words from one family and costs a star.',
    [
      'Tap four plaques, then Check; tap Shuffle to mix them.',
      'Arrows move across plaques and buttons, Enter picks, X clears.',
    ],
  ],
  level: {
    label: 'Level',
    facile: 'Easy',
    moyen: 'Medium',
    difficile: 'Hard',
  },
  lang: {
    label: 'Words',
    fr: 'French',
    en: 'English',
  },
  party: {
    label: 'Mode',
    libre: 'Free',
    jour: 'Daily',
  },
  view: 'View',
  buttons: {
    undo: 'Undo',
    shuffle: 'Shuffle',
    hint: 'Hint',
    submit: 'Check',
  },
  nextBtn: 'Next board',
  start: 'Pick four words that share a family.',
  resumed: 'Round resumed where you stopped.',
  pickedWord: (word, count) => `${word} picked (${count}/4).`,
  unpickedWord: (word, count) => `${word} dropped (${count}/4).`,
  limitFour: 'Four words max: check or drop one first.',
  needFour: 'Pick four words first.',
  undone: (word) => `${word} dropped from choice.`,
  nothingUndo: 'Nothing selected to drop.',
  shuffled: 'Plaques shuffled.',
  duplicate: 'Already tried: no try lost.',
  oneAway: 'One away: three belong together!',
  miss: 'No shared link here.',
  foundFamily: (title) => `Family found: ${title}!`,
  boardSolved: (n, total) => `Board ${n}/${total} solved!`,
  hintLinked: (a, b) => `Hint: ${a} and ${b} go together.`,
  hintNoStar: 'No star left for a hint.',
  hintNone: 'Every open family already has a link.',
  boardTag: (n, total) => `${n}/${total}`,
  kept: (cleared, total, stars) =>
    cleared > 0 ? `Boards cleared: ${cleared}/${total} (${stars} stars).` : '',
  won: (stars, mistakes, lastTitle) =>
    `Well done! ${stars} stars, ${mistakes} mistake${mistakes === 1 ? '' : 's'}. Last family: ${lastTitle}.`,
  lost: (lastTitle) =>
    `Out of tries. Last family: ${lastTitle}.`,
  tutorial: [
    { text: 'Tap a plaque to select it.', keys: 'Move to a plaque and press Enter.' },
    { text: 'Tap Shuffle to mix the plaques.', keys: 'Pick Shuffle and press Enter.' },
    { text: 'Tap Hint to link two words.', keys: 'Pick Hint and press Enter.' },
  ],
};

export const texts = spoken({ fr, en });
