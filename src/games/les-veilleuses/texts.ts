import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { ButtonId } from './layout';
import type { BestTimes, HintReason, LevelId, MotifId } from './rules';

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
export const fr = {
  clock: (ms: number): string => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const min = Math.floor(total / 60), sec = total % 60;
    return min > 0 ? `${min} min ${sec < 10 ? '0' : ''}${sec}` : `${sec} s`;
  },
  title: 'Les veilleuses',
  summary: 'Place des lampes dans le vieux musée sombre pour révéler sa mosaïque.',
  learning: 'Déduire par les chiffres, exclure les cases éclairées et vérifier ses hypothèses.',
  rules: [
    'Place des lampes pour éclairer toutes les cases libres du musée.',
    'Une lampe éclaire sa ligne et sa colonne jusqu’au mur voisin.',
    'Deux lampes ne doivent jamais s’éclairer l’une l’autre.',
    'Un chiffre sur un mur dit combien de lampes le touchent par un côté.',
    [
      'Touche une case : lampe, puis croix, puis vide. Glisse pour poser plusieurs croix.',
      'Déplace le curseur avec les flèches, change la case avec Entrée et annule avec X.',
    ],
  ] as Words[],
  level: { label: 'Niveau', facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' } satisfies Record<'label' | LevelId, string>,
  view: 'Vue',
  buttons: { undo: 'Annuler', reset: 'Vider', hint: 'Indice' } satisfies Record<ButtonId, string>,
  motifs: { whale: 'la baleine', comet: 'la comète', fig: 'le figuier' } satisfies Record<MotifId, string>,
  start: 'Éclaire tout le musée sans conflit.',
  resumed: 'Partie reprise là où tu t’étais arrêté.',
  placedLamp: 'Lampe posée.',
  placedCross: 'Croix posée.',
  clearedCell: 'Case vidée.',
  conflict: 'Attention : deux lampes s’éclairent.',
  tooMany: 'Ce mur a trop de lampes.',
  nothingUndo: 'Rien à annuler.',
  undone: 'Dernier geste annulé.',
  emptied: 'Toutes les cases ont été vidées.',
  litLabel: 'Clarté',
  hintsLabel: 'Indices',
  kept: (best: BestTimes): string => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => `${fr.level[k]} ${formatTime(best[k]!)}`);
    return parts.length > 0 ? `Meilleur temps : ${parts.join(', ')}.` : '';
  },
  won: (ms: number, hints: number, motif: MotifId, best: boolean) =>
    `Bravo ! Tu révèles ${fr.motifs[motif]} en ${formatTime(ms)} (${plural(hints, 'indice', 'indices')})${best ? ', nouveau record !' : '.'}`,
  reason: (r: HintReason): string => {
    if (r.kind === 'remove-lamp') return 'Cette lampe n’est pas au bon endroit.';
    if (r.kind === 'need-lamp') return 'Une lampe va sur cette case.';
    if (r.kind === 'wall-zero') return 'Ce mur demande 0 lampe : pas de lampe à côté.';
    if (r.kind === 'wall-full') return 'Ce mur a déjà toutes ses lampes.';
    if (r.kind === 'wall-exact') {
      return `Ce mur demande ${plural(r.clue, 'lampe', 'lampes')} et il ne reste que ${plural(r.open, 'case', 'cases')}.`;
    }
    if (r.kind === 'only-self') return 'Seule cette case peut s’éclairer elle-même.';
    if (r.kind === 'only-light') return 'Seule cette case peut éclairer une case sombre.';
    if (r.kind === 'wall-conflict') return 'Une lampe ici bloquerait un mur voisin.';
    if (r.kind === 'already-lit') return 'Cette case est déjà éclairée par une lampe.';
    return 'Une lampe ici est sûre pour finir le musée.';
  },
  tutorial: [
    { text: 'Touche la case à gauche du 3 pour poser une lampe.', keys: 'Va à gauche du 3 et appuie sur Entrée.' },
    { text: 'Touche encore la lampe pour poser une croix.', keys: 'Appuie encore sur Entrée pour poser une croix.' },
    { text: 'Touche Annuler pour retirer ton dernier geste.', keys: 'Appuie sur X pour annuler ton dernier geste.' },
    { text: 'Touche Indice pour poser une case sûre.', keys: 'Choisis Indice pour poser une case sûre.' },
  ],
};

export const en: typeof fr = {
  clock: (ms) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const min = Math.floor(total / 60), sec = total % 60;
    return `${min}:${sec < 10 ? '0' : ''}${sec}`;
  },
  title: 'Night Lights',
  summary: 'Place lamps in the dark old museum to reveal its mosaic floor.',
  learning: 'Deducing from clues, ruling out lit squares and checking conflicts.',
  rules: [
    'Place lamps to light every open square in the museum.',
    'A lamp lights its row and column until a wall blocks it.',
    'Two lamps must never light each other.',
    'A number on a wall tells how many lamps touch it by a side.',
    [
      'Tap a square: lamp, then cross, then empty. Drag to draw several crosses.',
      'Move the cursor with the arrows, toggle with Enter and undo with X.',
    ],
  ],
  level: { label: 'Level', facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  view: 'View',
  buttons: { undo: 'Undo', reset: 'Clear', hint: 'Hint' },
  motifs: { whale: 'the whale', comet: 'the comet', fig: 'the fig tree' },
  start: 'Light the whole museum without conflicts.',
  resumed: 'Round resumed where you left off.',
  placedLamp: 'Lamp placed.',
  placedCross: 'Cross placed.',
  clearedCell: 'Square cleared.',
  conflict: 'Watch out: two lamps light each other.',
  tooMany: 'This wall has too many lamps.',
  nothingUndo: 'Nothing to undo.',
  undone: 'Last move undone.',
  emptied: 'All squares cleared.',
  litLabel: 'Light',
  hintsLabel: 'Hints',
  kept: (best) => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => `${en.level[k]} ${formatTime(best[k]!)}`);
    return parts.length > 0 ? `Best time: ${parts.join(', ')}.` : '';
  },
  won: (ms, hints, motif, best) =>
    `Well done! You revealed ${en.motifs[motif]} in ${formatTime(ms)} (${plural(hints, 'hint', 'hints')})${best ? ', new record!' : '.'}`,
  reason: (r) => {
    if (r.kind === 'remove-lamp') return 'This lamp does not belong here.';
    if (r.kind === 'need-lamp') return 'A lamp belongs on this square.';
    if (r.kind === 'wall-zero') return 'This wall needs 0 lamps: no lamp next to it.';
    if (r.kind === 'wall-full') return 'This wall already has all its lamps.';
    if (r.kind === 'wall-exact') {
      return `This wall needs ${plural(r.clue, 'lamp', 'lamps')} and only ${plural(r.open, 'square remains', 'squares remain')}.`;
    }
    if (r.kind === 'only-self') return 'Only this square can light itself.';
    if (r.kind === 'only-light') return 'Only this square can light a dark square.';
    if (r.kind === 'wall-conflict') return 'A lamp here would block a nearby wall.';
    if (r.kind === 'already-lit') return 'This square is already lit by a lamp.';
    return 'A lamp here is sure to finish the museum.';
  },
  tutorial: [
    { text: 'Tap left of the 3 to place a lamp.', keys: 'Move left of the 3 and press Enter.' },
    { text: 'Tap the lamp again to place a cross.', keys: 'Press Enter again to place a cross.' },
    { text: 'Tap Undo to take back your last move.', keys: 'Press X to undo your last move.' },
    { text: 'Tap Hint to place one sure square.', keys: 'Choose Hint to place one sure square.' },
  ],
};

export const texts = spoken({ fr, en });
export const formatTime = (ms: number): string => texts.clock(ms);
