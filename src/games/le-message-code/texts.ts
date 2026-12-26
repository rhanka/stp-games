import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { ButtonId } from './layout';
import type { BestScores, Lang, LevelId, PartyMode } from './rules';

export const formatTime = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60 < 10 ? '0' : ''}${s % 60}`;
};

export const fr = {
  title: 'Le message codé',
  summary: 'Déchiffre trois phrases où chaque lettre se cache derrière un signe unique.',
  learning: 'Repérer les fréquences, comparer les motifs et déduire un texte chiffré.',
  rules: [
    'Chaque signe remplace toujours la même lettre, sans accent.',
    'Les mots restent séparés ; virgules et apostrophes ne changent pas.',
    'En Facile, cinq lettres sont offertes et toute erreur se voit aussitôt.',
    'En Moyen, deux lettres sont offertes et Vérifier sert trois fois.',
    'En Difficile, un petit tableau compte chaque signe ; Vérifier sert une fois.',
    [
      'Touche un signe puis une lettre ; une lettre déjà posée se déplace.',
      'Les flèches visent un signe ou une touche, Entrée choisit, X annule.',
    ],
  ] as Words[],
  level: {
    label: 'Niveau',
    facile: 'Facile',
    moyen: 'Moyen',
    difficile: 'Difficile',
  } satisfies Record<'label' | LevelId, string>,
  lang: { label: 'Langue', fr: 'Français', en: 'Anglais' } satisfies Record<'label' | Lang, string>,
  party: { label: 'Série', libre: 'Libre', jour: 'Du jour' } satisfies Record<'label' | PartyMode, string>,
  view: 'Vue',
  buttons: {
    erase: 'Effacer',
    undo: 'Annuler',
    hint: 'Indice',
    check: 'Vérifier',
  } satisfies Record<ButtonId, string>,
  nextBtn: 'Message suivant',
  start: 'Touche un signe, puis choisis une lettre.',
  resumed: 'Série reprise là où tu t’étais arrêté.',
  pickSign: 'Choisis d’abord un signe sur la bande.',
  signChosen: 'Signe éclairé : choisis une lettre.',
  placed: (letter: string) => `Lettre posée : ${letter.toLowerCase()}.`,
  placedRight: (letter: string) => `Oui ! Le ${letter.toLowerCase()} est bien posé.`,
  placedWrong: (letter: string) => `Non, le ${letter.toLowerCase()} ne va pas ici.`,
  moved: (letter: string) => `Le ${letter.toLowerCase()} est déplacé ici.`,
  movedRight: (letter: string) => `Oui ! Le ${letter.toLowerCase()} est déplacé et juste.`,
  movedWrong: (letter: string) => `Non, le ${letter.toLowerCase()} déplacé est faux.`,
  lockedSym: 'Ce signe est déjà trouvé. Choisis-en un autre.',
  lockedLetter: (letter: string) => `Le ${letter.toLowerCase()} est déjà fixé.`,
  erased: 'Lettre effacée.',
  nothingErase: 'Rien à effacer ici.',
  undone: 'Dernier geste annulé.',
  nothingUndo: 'Rien à annuler.',
  hintUsed: (letter: string) => `Indice : le ${letter.toLowerCase()} est posé.`,
  noHints: 'Plus d’indice pour cette phrase.',
  checkOk: 'Toutes tes lettres posées sont justes.',
  checkWrong: (n: number) => (n === 1 ? '1 lettre est à corriger.' : `${n} lettres sont à corriger.`),
  noChecks: 'Plus de vérification pour cette phrase.',
  nothingCheck: 'Pose d’abord une lettre à vérifier.',
  msgSolved: (n: number, total: number) => `Phrase ${n}/${total} déchiffrée !`,
  freqTitle: 'Fréquence',
  kept: (best: BestScores): string => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => `${fr.level[k]} ${best[k]!}`);
    return parts.length > 0 ? `Meilleurs scores : ${parts.join(', ')}.` : '';
  },
  won: (score: number, lastSentence: string, comment: string, best: boolean) =>
    `Bravo ! Score : ${score}${best ? ' (nouveau record !)' : '.'} « ${lastSentence} » ${comment}`,
  tutorial: [
    { text: 'Touche un signe libre sur la bande.', keys: 'Va sur un signe libre et appuie sur Entrée.' },
    { text: 'Touche une lettre pour l’écrire sous le signe.', keys: 'Choisis une lettre et appuie sur Entrée.' },
    { text: 'Touche Annuler pour retirer ce geste.', keys: 'Appuie sur X pour annuler le dernier geste.' },
    { text: 'Touche Indice pour révéler le signe utile.', keys: 'Choisis Indice pour révéler le signe utile.' },
  ],
};

export const en: typeof fr = {
  title: 'The Coded Message',
  summary: 'Crack three lines where each letter hides behind one unique symbol.',
  learning: 'Counting frequencies, spotting patterns and solving a substitution cipher.',
  rules: [
    'Each sign always stands for one plain letter without accents.',
    'Words stay apart; commas and apostrophes stay unchanged.',
    'On Easy, five letters are given and mistakes show at once.',
    'On Medium, two letters are given and Check works three times.',
    'On Hard, a small table counts each sign; Check works once.',
    [
      'Tap a sign then a letter; an already used letter moves over.',
      'Arrows pick a sign or key, Enter selects, X undoes.',
    ],
  ],
  level: { label: 'Level', facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  lang: { label: 'Words', fr: 'French', en: 'English' },
  party: { label: 'Mode', libre: 'Free', jour: 'Daily' },
  view: 'View',
  buttons: {
    erase: 'Erase',
    undo: 'Undo',
    hint: 'Hint',
    check: 'Check',
  },
  nextBtn: 'Next line',
  start: 'Tap a sign, then pick a letter.',
  resumed: 'Round resumed where you stopped.',
  pickSign: 'Pick a sign on the strip first.',
  signChosen: 'Sign lit: pick a letter.',
  placed: (letter) => `${letter} placed.`,
  placedRight: (letter) => `Yes! ${letter} fits right here.`,
  placedWrong: (letter) => `No, ${letter} does not fit here.`,
  moved: (letter) => `${letter} moved here.`,
  movedRight: (letter) => `Yes! ${letter} moved and right.`,
  movedWrong: (letter) => `No, ${letter} moved is wrong.`,
  lockedSym: 'This sign is already found. Pick another one.',
  lockedLetter: (letter) => `${letter} is fixed.`,
  erased: 'Letter erased.',
  nothingErase: 'Nothing to erase here.',
  undone: 'Last step undone.',
  nothingUndo: 'Nothing to undo.',
  hintUsed: (letter) => `Hint: ${letter} is set.`,
  noHints: 'No hints left for this line.',
  checkOk: 'All placed letters are right.',
  checkWrong: (n) => (n === 1 ? '1 letter needs fixing.' : `${n} letters need fixing.`),
  noChecks: 'No checks left for this line.',
  nothingCheck: 'Place a letter to check first.',
  msgSolved: (n, total) => `Line ${n}/${total} cracked!`,
  freqTitle: 'Counts',
  kept: (best) => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => `${en.level[k]} ${best[k]!}`);
    return parts.length > 0 ? `Best scores: ${parts.join(', ')}.` : '';
  },
  won: (score, lastSentence, comment, best) =>
    `Well done! Score: ${score}${best ? ' (new record!)' : '.'} “${lastSentence}” ${comment}`,
  tutorial: [
    { text: 'Tap an open sign on the strip.', keys: 'Move to an open sign and press Enter.' },
    { text: 'Tap a letter key to write it.', keys: 'Pick a letter and press Enter.' },
    { text: 'Tap Undo to revert that step.', keys: 'Press X to undo the last step.' },
    { text: 'Tap Hint to reveal the best sign.', keys: 'Choose Hint to reveal the best sign.' },
  ],
};

export const texts = spoken({ fr, en });
