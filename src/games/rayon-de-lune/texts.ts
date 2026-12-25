import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { ButtonId } from './layout';
import type { BestTimes, HintReason, LevelId } from './rules';

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const pluralEn = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const formatTime = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60 < 10 ? '0' : ''}${s % 60}`;
};

export const fr = {
  title: 'Rayon de lune',
  summary: 'Place des miroirs dans le jardin de l’observatoire pour éveiller chaque fleur.',
  learning: 'Anticiper le trajet d’un rayon, combiner réflexions, prisme et vitre bleue.',
  rules: [
    'Fais passer le rayon de lune sur toutes les fleurs pour les ouvrir.',
    'Pose un miroir sur un socle en laiton : / ou \\ renvoie le rayon à angle droit.',
    'Une pierre arrête la lumière ; un prisme la sépare en deux ; la vitre la teinte en bleu.',
    'Une fleur bleue ne s’ouvre qu’après le passage par la vitre bleue.',
    [
      'Touche un socle : /, puis \\, puis retour. Glisse un miroir d’un socle à un autre.',
      'Déplace le curseur avec les flèches, change avec Entrée et annule avec X.',
    ],
  ] as Words[],
  level: { label: 'Niveau', facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' } satisfies Record<'label' | LevelId, string>,
  view: 'Vue',
  buttons: { undo: 'Annuler', reset: 'Vider', hint: 'Indice' } satisfies Record<ButtonId, string>,
  start: 'Éveille toutes les fleurs de la nuit.',
  resumed: 'Partie reprise là où tu t’étais arrêté.',
  placed: 'Miroir posé.',
  turned: 'Miroir tourné.',
  removed: 'Miroir remis dans le plateau.',
  moved: 'Miroir déplacé.',
  noMirror: 'Plus de miroir dans le plateau.',
  nothingUndo: 'Rien à annuler.',
  undone: 'Dernier geste annulé.',
  emptied: 'Tous tes miroirs sont de retour.',
  boardWon: (n: number, total: number) => `Tableau ${n}/${total} réussi ! La coupole s’ouvre.`,
  trayLabel: 'Miroirs',
  nightLabel: 'Nuit',
  flowersLabel: 'Fleurs',
  kept: (best: BestTimes): string => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => `${fr.level[k]} ${formatTime(best[k]!)}`);
    return parts.length > 0 ? `Meilleur temps : ${parts.join(', ')}.` : '';
  },
  won: (boards: number, hints: number, ms: number, best: boolean) =>
    `Bravo ! ${plural(boards, 'tableau', 'tableaux')} en ${formatTime(ms)} (${plural(hints, 'indice', 'indices')})${best ? ', nouveau record !' : '.'}`,
  reason: (r: HintReason): string => {
    if (r === 'remove') return 'Retire ce miroir qui ne sert pas ici.';
    if (r === 'turn') return 'Tourne ce miroir pour guider le rayon.';
    if (r === 'place-blue') return 'Pose un miroir pour viser la vitre bleue.';
    if (r === 'place-prism') return 'Pose un miroir vers le prisme.';
    return 'Pose un miroir pour éveiller une fleur.';
  },
  tutorial: [
    { text: 'Touche le socle au centre pour poser un miroir /.', keys: 'Va au socle du centre et appuie sur Entrée.' },
    { text: 'Touche encore ce miroir pour le tourner en \\.', keys: 'Appuie encore sur Entrée pour le tourner en \\.' },
    { text: 'Touche Annuler pour revenir au geste précédent.', keys: 'Appuie sur X pour annuler le dernier geste.' },
    { text: 'Touche Indice pour placer un bon miroir.', keys: 'Choisis Indice pour placer un bon miroir.' },
  ],
};

export const en: typeof fr = {
  title: 'Moonbeam',
  summary: 'Place mirrors in the observatory garden to wake every night flower.',
  learning: 'Predicting a beam path with reflections, a prism and a coloured glass pane.',
  rules: [
    'Guide the moonbeam across every flower to open its petals.',
    'Place a mirror on a brass base: / or \\ turns the beam by a right angle.',
    'A stone stops light; a prism splits it in two; the pane tints it blue.',
    'A blue flower wakes only after the beam passes the blue pane.',
    [
      'Tap a base: /, then \\, then back to the tray. Drag a mirror between bases.',
      'Move the cursor with the arrows, toggle with Enter and undo with X.',
    ],
  ],
  level: { label: 'Level', facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  view: 'View',
  buttons: { undo: 'Undo', reset: 'Clear', hint: 'Hint' },
  start: 'Wake every flower of the night.',
  resumed: 'Round resumed where you left off.',
  placed: 'Mirror placed.',
  turned: 'Mirror turned.',
  removed: 'Mirror returned to the tray.',
  moved: 'Mirror moved.',
  noMirror: 'No mirror left in the tray.',
  nothingUndo: 'Nothing to undo.',
  undone: 'Last move undone.',
  emptied: 'All your mirrors are back in the tray.',
  boardWon: (n, total) => `Board ${n}/${total} solved! The dome opens.`,
  trayLabel: 'Mirrors',
  nightLabel: 'Night',
  flowersLabel: 'Flowers',
  kept: (best) => {
    const parts = (['facile', 'moyen', 'difficile'] as LevelId[])
      .filter((k) => best[k] !== undefined)
      .map((k) => `${en.level[k]} ${formatTime(best[k]!)}`);
    return parts.length > 0 ? `Best time: ${parts.join(', ')}.` : '';
  },
  won: (boards, hints, ms, best) =>
    `Well done! ${pluralEn(boards, 'board', 'boards')} in ${formatTime(ms)} (${pluralEn(hints, 'hint', 'hints')})${best ? ', new record!' : '.'}`,
  reason: (r) => {
    if (r === 'remove') return 'Remove this mirror that is not needed here.';
    if (r === 'turn') return 'Turn this mirror to guide the beam.';
    if (r === 'place-blue') return 'Place a mirror towards the blue pane.';
    if (r === 'place-prism') return 'Place a mirror towards the prism.';
    return 'Place a mirror to wake a flower.';
  },
  tutorial: [
    { text: 'Tap the centre base to place a / mirror.', keys: 'Move to the centre base and press Enter.' },
    { text: 'Tap that mirror again to turn it to \\.', keys: 'Press Enter again to turn it to \\.' },
    { text: 'Tap Undo to go back one move.', keys: 'Press X to undo the last move.' },
    { text: 'Tap Hint to place one right mirror.', keys: 'Choose Hint to place one right mirror.' },
  ],
};

export const texts = spoken({ fr, en });
