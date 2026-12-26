import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { ButtonId } from './layout';
import type { HintReason, LevelId } from './rules';

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
export const fr = {
  clock: (ms: number): string => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const min = Math.floor(total / 60);
    const sec = total % 60;
    return min > 0 ? `${min} min ${sec < 10 ? '0' : ''}${sec}` : `${sec} s`;
  },
  title: 'La suite en chemin',
  summary: 'Relie les pierres de la mare de 1 jusqu’au dernier nombre.',
  learning: 'Suivre une suite, anticiper le chemin et écarter les impasses.',
  rules: [
    'Trace un seul chemin de 1 jusqu’au dernier nombre en passant une fois par chaque pierre.',
    'Deux nombres qui se suivent se touchent par un côté ou par un coin.',
    'Les pierres cerclées sont données : tu ne peux pas les changer.',
    [
      'Pose le doigt sur un nombre et glisse de pierre en pierre, ou touche une pierre vide voisine.',
      'Déplace le curseur avec les flèches, appuie avec Entrée et annule avec X.',
    ],
    'Vérifier montre les erreurs. Indice pose une pierre sûre et t’explique pourquoi.',
  ] as Words[],
  level: { label: 'Niveau', facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' } satisfies Record<'label' | LevelId, string>,
  view: 'Vue',
  buttons: { undo: 'Annuler', erase: 'Gomme', check: 'Vérifier', hint: 'Indice' } satisfies Record<ButtonId, string>,
  nextLabel: 'Suivant',
  start: 'Relie les pierres de 1 jusqu’au bout.',
  resumed: 'Partie reprise là où tu t’étais arrêté.',
  wrote: (v: number, next: number | null) => (next ? `${v} posé. À suivre : ${next}.` : `${v} posé.`),
  anchor: (v: number, next: number | null) => (next ? `Départ sur ${v}, vers ${next}.` : `Départ sur ${v}.`),
  erased: (v: number) => `${v} effacé.`,
  locked: 'Ce nombre est donné.',
  eraseOn: 'Gomme active : touche une pierre écrite.',
  eraseOff: 'Gomme rangée.',
  nothingUndo: 'Rien à annuler.',
  undone: 'Dernier geste annulé.',
  noCheck: 'Plus de vérification.',
  allGood: 'Tout ce qui est posé est juste.',
  wrongCount: (n: number) => `${plural(n, 'pierre', 'pierres')} à corriger.`,
  walking: 'Bravo ! La grenouille traverse la mare.',
  badMove: 'Choisis une pierre libre à côté du départ.',
  won: (ms: number, checks: number, hints: number) =>
    `Bravo ! Fini en ${formatTime(ms)}, ${plural(checks, 'vérification', 'vérifications')} et ${plural(hints, 'indice', 'indices')}.`,
  reason: (r: HintReason): string => {
    if (r.kind === 'between') return `Entre ${r.prev} et ${r.next}, une seule pierre touche les deux.`;
    if (r.kind === 'only-neighbour') return `Près de ${r.from}, une seule pierre libre pour ${r.value}.`;
    if (r.kind === 'only-spot') return `Seule cette pierre peut recevoir ${r.value}.`;
    if (r.kind === 'only-value') return `Ici, seul le nombre ${r.value} peut tenir.`;
    if (r.kind === 'fix') return `Cette pierre vaut ${r.value}.`;
    return `Continue la suite en posant ${r.value} ici.`;
  },
  tutorial: [
    { text: 'Touche la pierre entre 1 et 3 pour écrire 2.', keys: 'Va entre 1 et 3 et appuie sur Entrée.' },
    { text: 'Touche Annuler pour effacer ton dernier geste.', keys: 'Appuie sur X pour annuler.' },
    { text: 'Touche Vérifier pour repérer une erreur.', keys: 'Choisis Vérifier pour repérer une erreur.' },
    { text: 'Touche Indice pour placer une pierre sûre.', keys: 'Choisis Indice pour placer une pierre sûre.' },
  ],
};

export const en: typeof fr = {
  clock: (ms) => {
    const total = Math.max(0, Math.floor(ms / 1000));
    const min = Math.floor(total / 60);
    const sec = total % 60;
    return `${min}:${sec < 10 ? '0' : ''}${sec}`;
  },
  title: 'Step to the Last',
  summary: 'Link the pond stones in order from 1 to the last number.',
  learning: 'Following a sequence, planning ahead and ruling out dead ends.',
  rules: [
    'Build one path from 1 to the last number, visiting every stone once.',
    'Two numbers in a row touch by a side or by a corner.',
    'Ringed stones are given: you cannot change them.',
    [
      'Set a finger on a number and slide stone to stone, or tap a free neighbour.',
      'Move the cursor with the arrows, press with Enter and undo with X.',
    ],
    'Check flags mistakes. Hint places one sure stone and explains why.',
  ],
  level: { label: 'Level', facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  view: 'View',
  buttons: { undo: 'Undo', erase: 'Erase', check: 'Check', hint: 'Hint' },
  nextLabel: 'Next',
  start: 'Link the stones from 1 to the end.',
  resumed: 'Round resumed where you left off.',
  wrote: (v, next) => (next ? `Placed ${v}. Next: ${next}.` : `Placed ${v}.`),
  anchor: (v, next) => (next ? `Starting from ${v}, toward ${next}.` : `Starting from ${v}.`),
  erased: (v) => `Erased ${v}.`,
  locked: 'This number is given.',
  eraseOn: 'Eraser on: tap a written stone.',
  eraseOff: 'Eraser off.',
  nothingUndo: 'Nothing to undo.',
  undone: 'Last move undone.',
  noCheck: 'No checks left.',
  allGood: 'Everything placed so far is right.',
  wrongCount: (n) => `${plural(n, 'stone', 'stones')} to fix.`,
  walking: 'Well done! The frog crosses the pond.',
  badMove: 'Pick an empty stone next to your start.',
  won: (ms, checks, hints) =>
    `Well done! Finished in ${formatTime(ms)}, ${plural(checks, 'check', 'checks')} and ${plural(hints, 'hint', 'hints')}.`,
  reason: (r) => {
    if (r.kind === 'between') return `Between ${r.prev} and ${r.next}, only one stone touches both.`;
    if (r.kind === 'only-neighbour') return `Next to ${r.from}, only one empty stone fits ${r.value}.`;
    if (r.kind === 'only-spot') return `Only this stone can hold ${r.value}.`;
    if (r.kind === 'only-value') return `Only the number ${r.value} can fit here.`;
    if (r.kind === 'fix') return `This stone should be ${r.value}.`;
    return `Keep the path going by placing ${r.value} here.`;
  },
  tutorial: [
    { text: 'Tap the stone between 1 and 3 to write 2.', keys: 'Move between 1 and 3 and press Enter.' },
    { text: 'Tap Undo to take back your last move.', keys: 'Press X to undo your last move.' },
    { text: 'Tap Check to spot any wrong number.', keys: 'Choose Check to spot any wrong number.' },
    { text: 'Tap Hint to place one sure number.', keys: 'Choose Hint to place one sure number.' },
  ],
};

export const texts = spoken({ fr, en });
export const formatTime = (ms: number): string => texts.clock(ms);
