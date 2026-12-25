import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import { type LevelId, type Step, type Tier, formatStep } from './rules';

export const formatTime = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${s % 60 < 10 ? '0' : ''}${s % 60}`;
};

export const fr = {
  title: 'Six nombres, un total',
  summary: 'Combine des poids en laiton et des jetons en bois pour atteindre le total.',
  learning: 'Calcul mental, ordre des opérations et choix du chemin le plus court.',
  rules: [
    'Combine deux nombres avec +, −, × ou ÷ : ils partent et leur résultat revient.',
    'La soustraction reste positive et entière. La division tombe juste.',
    'Atteins le total sur l’ardoise, ou approche-le au plus près. Cinq totaux par partie.',
    [
      'Touche un nombre, un signe, puis un autre nombre, ou glisse un nombre sur un autre.',
      'Au clavier : 1 à 6 choisissent une pierre, + - * / le signe, Entrée valide, Retour arrière annule, H donne un indice.',
    ],
    'Tu peux annuler autant que tu veux, pas à pas. Chaque total montre ensuite un chemin exact.',
  ] as Words[],
  level: { label: 'Niveau', facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' } satisfies Record<'label' | LevelId, string>,
  chrono: { label: 'Chrono', sans: 'Sans chrono', avec: 'Avec chrono' },
  view: 'Vue',
  buttons: { undo: 'Annuler', hint: 'Indice', validate: 'Valider', next: 'Suivant', finish: 'Terminer' },
  targetLabel: 'Objectif',
  historyEmpty: 'Choisis deux nombres.',
  pickSecond: (v: number) => `${v} choisi. Choisis un signe ou une autre pierre.`,
  pickSign: (a: number, b: number) => `${a} et ${b} choisis. Touche un signe.`,
  pairSign: (a: number, sym: string) => `${a} ${sym} ? Touche une deuxième pierre.`,
  made: (s: Step) => `${formatStep(s)}.`,
  exactBell: 'Exact ! La clochette sonne. Touche Valider.',
  exactReady: 'Le total est prêt : touche Valider.',
  start: 'Atteins le total de l’ardoise.',
  resumed: 'Partie reprise là où tu t’étais arrêté.',
  undone: 'Dernier calcul annulé.',
  nothingUndo: 'Rien à annuler.',
  whySub: (a: number, b: number) => `${a} − ${b} ne donne pas un entier positif.`,
  whyDiv: (a: number, b: number) => `${a} ÷ ${b} ne tombe pas juste.`,
  needTwo: 'Choisis d’abord une pierre.',
  hintStep: (s: Step) => `Indice : essaie ${formatStep(s)}.`,
  hintDead: 'Plus de chemin exact ici : annule un coup.',
  tierTitle: { exact: 'Exact !', close1: 'Tout près !', close5: 'Belle approche !', try: 'Bien essayé !' } satisfies Record<Tier, string>,
  reached: (v: number, target: number) => `Atteint : ${v} / ${target}`,
  pts: (n: number) => `+${n} ${n > 1 ? 'pts' : 'pt'}`,
  solutionLabel: 'Un chemin exact :',
  roundDone: (score: number, exact: number) => `Colis expédiés ! ${score} / 50 (${exact} / 5 exacts).`,
  tutorial: [
    { text: 'Touche une pierre pour la choisir.', keys: 'Appuie sur 1 pour choisir la première pierre.' },
    { text: 'Touche le signe × pour multiplier.', keys: 'Appuie sur * pour choisir la multiplication.' },
    { text: 'Touche Indice pour voir le prochain calcul.', keys: 'Appuie sur H pour voir le prochain calcul.' },
    { text: 'Touche Valider pour envoyer le colis.', keys: 'Appuie sur Entrée pour envoyer le colis.' },
  ],
};

export const en: typeof fr = {
  title: 'Six Numbers, One Total',
  summary: 'Combine brass weights and wooden tokens to reach the target total.',
  learning: 'Mental math, order of operations and finding the shortest way.',
  rules: [
    'Combine two numbers with +, −, × or ÷: both leave and their result arrives.',
    'Subtraction stays a positive whole number. Division must be exact.',
    'Reach the total on the slate, or get as close as you can. Five totals per round.',
    [
      'Tap a number, a sign, then another number, or drag one number onto another.',
      'Keyboard: 1 to 6 pick a stone, + - * / the sign, Enter validates, Backspace undoes, H gives a hint.',
    ],
    'You can undo as many steps as you want. Each total then shows one exact way.',
  ],
  level: { label: 'Level', facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  chrono: { label: 'Timer', sans: 'No timer', avec: 'With timer' },
  view: 'View',
  buttons: { undo: 'Undo', hint: 'Hint', validate: 'Validate', next: 'Next', finish: 'Finish' },
  targetLabel: 'Target',
  historyEmpty: 'Pick two numbers.',
  pickSecond: (v) => `${v} picked. Choose a sign or another stone.`,
  pickSign: (a, b) => `${a} and ${b} picked. Tap a sign.`,
  pairSign: (a, sym) => `${a} ${sym} ? Tap a second stone.`,
  made: (s) => `${formatStep(s)}.`,
  exactBell: 'Exact! The bell rings. Tap Validate.',
  exactReady: 'The total is ready: tap Validate.',
  start: 'Reach the total on the slate.',
  resumed: 'Round resumed where you left off.',
  undone: 'Last step undone.',
  nothingUndo: 'Nothing to undo.',
  whySub: (a, b) => `${a} − ${b} is not a positive whole number.`,
  whyDiv: (a, b) => `${a} ÷ ${b} is not an exact division.`,
  needTwo: 'Pick a stone first.',
  hintStep: (s) => `Hint: try ${formatStep(s)}.`,
  hintDead: 'No exact way left here: undo a step.',
  tierTitle: { exact: 'Exact!', close1: 'So close!', close5: 'Nice try!', try: 'Good effort!' },
  reached: (v, target) => `Reached: ${v} / ${target}`,
  pts: (n) => `+${n} ${n === 1 ? 'pt' : 'pts'}`,
  solutionLabel: 'One exact way:',
  roundDone: (score, exact) => `Parcels sent! ${score} / 50 (${exact} / 5 exact).`,
  tutorial: [
    { text: 'Tap a stone to pick it.', keys: 'Press 1 to pick the first stone.' },
    { text: 'Tap the × sign to multiply.', keys: 'Press * to choose multiplication.' },
    { text: 'Tap Hint to see the next step.', keys: 'Press H to see the next step.' },
    { text: 'Tap Validate to send the parcel.', keys: 'Press Enter to send the parcel.' },
  ],
};

export const texts = spoken({ fr, en });
