import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { ButtonId } from './layout';
import type { BestMap, HintReason, LevelId, ModeId } from './rules';

const pluralFr = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const pluralEn = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const formatTime = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60 < 10 ? '0' : ''}${s % 60}`;
};

export const fr = {
  title: 'La clôture du pré',
  summary: 'Trace une seule clôture fermée autour du pré selon les chiffres.',
  learning: 'Déduire les traits sûrs, éviter les boucles trop courtes et vérifier chaque poteau.',
  rules: [
    'Dessine une seule boucle fermée le long des traits, sans croisement ni bout libre.',
    'Un chiffre dans un carré indique combien de ses quatre côtés portent la clôture.',
    'Une petite croix note un côté sans barrière, sans être obligatoire pour gagner.',
    [
      'Touche un côté : vide, barrière, croix. Glisse de poteau en poteau pour poser.',
      'Déplace le curseur avec les flèches, change avec Entrée et pose une croix avec X.',
    ],
  ] as Words[],
  level: {
    label: 'Niveau',
    facile: 'Facile',
    moyen: 'Moyen',
    difficile: 'Difficile',
  } satisfies Record<'label' | LevelId, string>,
  mode: {
    label: 'Partie',
    libre: 'Libre',
    jour: 'Du jour',
  } satisfies Record<'label' | ModeId, string>,
  view: 'Vue',
  buttons: {
    undo: 'Annuler',
    hint: 'Indice',
    reset: 'Recommencer',
  } satisfies Record<ButtonId, string>,
  preparing: 'Préparation du pré…',
  start: 'Trace une seule clôture fermée autour du pré.',
  resumed: 'Partie reprise là où tu t’étais arrêté.',
  placed: 'Barrière posée.',
  crossed: 'Croix posée.',
  cleared: 'Côté vidé.',
  slid: 'Barrières posées.',
  nothingUndo: 'Rien à annuler.',
  undone: 'Dernier geste annulé.',
  restarted: 'Pré vidé : tu peux repartir.',
  noHint: 'Plus d’indice pour ce pré.',
  puzzleLabel: 'Pré',
  starsLabel: 'Étoiles',
  puzzleWon: (n: number, total: number, stars: number) =>
    `Pré ${n}/${total} bouclé ! ${pluralFr(stars, 'étoile', 'étoiles')}.`,
  won: (total: number, stars: number, ms: number, best: boolean) =>
    `Bravo ! ${pluralFr(total, 'pré', 'prés')} en ${formatTime(ms)}, ${pluralFr(stars, 'étoile', 'étoiles')}${best ? ', record !' : '.'}`,
  kept: (best: BestMap): string => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => {
        const entry = best[k]!;
        return `${fr.level[k]} ${pluralFr(entry.stars, 'étoile', 'étoiles')} (${formatTime(entry.ms)})`;
      });
    return parts.length > 0 ? `Meilleur : ${parts.join(', ')}.` : '';
  },
  reason: (r: HintReason, clue?: number): string => {
    if (r === 'error-fence') return 'Il y a une erreur sur cette barrière.';
    if (r === 'error-cross') return 'Cette croix bloque une barrière nécessaire.';
    if (r === 'clue-full') return clue !== undefined ? `Le ${clue} a déjà toutes ses barrières.` : 'Ce chiffre a déjà toutes ses barrières.';
    if (r === 'clue-need') return clue !== undefined ? `Le ${clue} a besoin de cette barrière.` : 'Ce chiffre a besoin de cette barrière.';
    if (r === 'post-full') return 'Ce poteau a déjà deux barrières.';
    if (r === 'post-continue') return 'La clôture doit continuer à ce poteau.';
    if (r === 'post-deadend') return 'Aucune clôture ne peut finir sur ce poteau.';
    if (r === 'corner-3') return 'Ce 3 impose ces deux barrières.';
    if (r === 'corner-1') return 'Ce 1 interdit ces deux barrières.';
    if (r === 'no-loop') return 'Sinon la clôture se fermerait trop tôt.';
    if (r === 'suppose-on') return 'Si tu poses cette barrière, tout bloque.';
    return 'Sans cette barrière, tout bloque.';
  },
  tutorial: [
    { text: 'Touche le trait en haut du 3 pour poser une barrière.', keys: 'Va sur le trait du haut du 3 et appuie sur Entrée.' },
    { text: 'Touche encore ce trait pour y noter une croix.', keys: 'Appuie sur X pour y noter une croix.' },
    { text: 'Touche Annuler pour retirer ton dernier geste.', keys: 'Choisis Annuler pour retirer ton dernier geste.' },
    { text: 'Touche Indice pour voir le prochain trait sûr.', keys: 'Choisis Indice pour voir le prochain trait sûr.' },
  ],
};

export const en: typeof fr = {
  title: 'The Meadow Fence',
  summary: 'Draw one closed fence around the meadow to match the numbers.',
  learning: 'Deducing forced edges, avoiding short loops and checking each post.',
  rules: [
    'Draw a single closed loop along grid lines with no branch or loose end.',
    'Each number in a square tells how many of its four sides hold the fence.',
    'A small cross marks a side with no fence, as a note you never have to add.',
    [
      'Tap a side: empty, fence, cross. Slide post to post to lay the fence.',
      'Move the cursor with the arrows, toggle with Enter and mark a cross with X.',
    ],
  ],
  level: {
    label: 'Level',
    facile: 'Easy',
    moyen: 'Medium',
    difficile: 'Hard',
  },
  mode: {
    label: 'Game',
    libre: 'Free',
    jour: 'Daily',
  },
  view: 'View',
  buttons: {
    undo: 'Undo',
    hint: 'Hint',
    reset: 'Restart',
  },
  preparing: 'Building meadow…',
  start: 'Draw one closed fence around the meadow.',
  resumed: 'Round resumed where you left off.',
  placed: 'Fence placed.',
  crossed: 'Cross marked.',
  cleared: 'Side cleared.',
  slid: 'Fences placed.',
  nothingUndo: 'Nothing to undo.',
  undone: 'Last action undone.',
  restarted: 'Meadow cleared to start again.',
  noHint: 'No hints left for this meadow.',
  puzzleLabel: 'Field',
  starsLabel: 'Stars',
  puzzleWon: (n, total, stars) =>
    `Field ${n}/${total} closed! ${pluralEn(stars, 'star', 'stars')}.`,
  won: (total, stars, ms, best) =>
    `Well done! ${pluralEn(total, 'field', 'fields')} in ${formatTime(ms)}, ${pluralEn(stars, 'star', 'stars')}${best ? ', new record!' : '.'}`,
  kept: (best) => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => {
        const entry = best[k]!;
        return `${en.level[k]} ${pluralEn(entry.stars, 'star', 'stars')} (${formatTime(entry.ms)})`;
      });
    return parts.length > 0 ? `Best: ${parts.join(', ')}.` : '';
  },
  reason: (r, clue) => {
    if (r === 'error-fence') return 'There is a mistake on this fence.';
    if (r === 'error-cross') return 'This cross blocks a needed fence.';
    if (r === 'clue-full') return clue !== undefined ? `The ${clue} already has all its fences.` : 'This number already has all its fences.';
    if (r === 'clue-need') return clue !== undefined ? `The ${clue} needs this fence.` : 'This number needs this fence.';
    if (r === 'post-full') return 'This post already has two fences.';
    if (r === 'post-continue') return 'The fence must continue at this post.';
    if (r === 'post-deadend') return 'No fence can end at this post.';
    if (r === 'corner-3') return 'This 3 forces both fences.';
    if (r === 'corner-1') return 'This 1 forbids both fences.';
    if (r === 'no-loop') return 'Otherwise the fence would close too soon.';
    if (r === 'suppose-on') return 'Placing this fence causes a conflict.';
    return 'Leaving this empty causes a conflict.';
  },
  tutorial: [
    { text: 'Tap the top side of the 3 to lay a fence.', keys: 'Move to the top side of the 3 and press Enter.' },
    { text: 'Tap that side again to mark a cross.', keys: 'Press X on that side to mark a cross.' },
    { text: 'Tap Undo to take back your last change.', keys: 'Choose Undo to take back your last change.' },
    { text: 'Tap Hint to show the next forced side.', keys: 'Choose Hint to show the next forced side.' },
  ],
};

export const texts = spoken({ fr, en });
