import { spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { ButtonId } from './layout';
import { type BestStars, CHAPTER_COUNT, DIFF_IDS, type DiffId } from './rules';

export const fr = {
  title: 'En orbite',
  summary: 'Lance une bille d’acier parmi les astres pour atteindre l’anneau bleu.',
  learning: 'Anticiper une trajectoire courbée par la gravité, la répulsion et le freinage.',
  rules: [
    'Un seul lancer sans moteur : la gravité des astres courbe la trajectoire.',
    'Vise l’anneau d’émail bleu en allumant toutes les lanternes sur la route.',
    'Les astres à anneaux concentriques attirent ; l’étoile sombre à chevrons repousse.',
    'Les lunes tournent sur leur cercle de laiton ; le sable ralentit ta bille.',
    [
      'Tire en arrière depuis le lanceur puis relâche pour lancer.',
      'Règle l’angle et la force avec les flèches, lance avec Entrée, recommence avec X.',
    ],
  ] as Words[],
  chapter: { label: 'Chapitre' },
  level: { label: 'Niveau', facile: 'Facile', moyen: 'Moyen', difficile: 'Difficile' } satisfies Record<'label' | DiffId, string>,
  view: 'Vue',
  buttons: { hint: 'Indice', reset: 'Refaire' } satisfies Record<ButtonId, string>,
  start: 'Tire en arrière puis relâche.',
  resumed: 'Partie reprise en cours.',
  aiming: 'Relâche pour lancer la bille.',
  pullCancelled: 'Tir annulé : la bille n’est pas partie.',
  flying: 'En vol…',
  levelWon: (stars: number, n: number, total: number) =>
    `Anneau atteint (${stars}/3) ! Niveau ${n}/${total}.`,
  lostBody: 'Un astre a été touché. Corrige le tir !',
  lostOut: 'Hors du cadran. Essaie moins fort !',
  lostTime: 'Temps écoulé. Vise plus franc !',
  restarted: 'Niveau repris au départ.',
  hintShown: (left: number) => `Flèche d’indice affichée (${left} restants).`,
  noHint: 'Plus d’indice pour ce chapitre.',
  stageLabel: (n: number, total: number) => `Niveau ${n}/${total}`,
  tryNum: (n: number) => `Essai ${n}`,
  parLine: (par: number) => `Trois étoiles en ${par}`,
  tryInline: (n: number, par: number) => `Essai ${n} · en ${par}`,
  chapterTitle: (c: number) => `Chapitre ${c}`,
  won: (chapter: number, stars: number, maxStars: number, tries: number, best: boolean) =>
    `Chapitre ${chapter} terminé ! ${stars}/${maxStars} étoiles en ${tries} essais${best ? ', record !' : '.'}`,
  kept: (best: BestStars): string => {
    const parts: string[] = [];
    for (let c = 1; c <= CHAPTER_COUNT; c++) {
      const row = best[c as 1 | 2 | 3 | 4];
      if (!row) continue;
      for (const d of DIFF_IDS) {
        if (row[d] !== undefined) parts.push(`Chapitre ${c} ${fr.level[d]} ${row[d]}/27`);
      }
    }
    return parts.length > 0 ? `Meilleurs scores : ${parts.join(', ')}.` : '';
  },
  tutorial: [
    {
      text: 'Tire en arrière depuis l’anneau pour lancer.',
      keys: 'Règle le tir avec les flèches et appuie sur Entrée.',
    },
    {
      text: 'Touche Indice pour voir la flèche d’aide.',
      keys: 'Choisis Indice pour voir la flèche d’aide.',
    },
    {
      text: 'Touche Refaire pour repartir au départ.',
      keys: 'Appuie sur X pour repartir au départ.',
    },
  ],
};

export const en: typeof fr = {
  title: 'In Orbit',
  summary: 'Launch a steel marble past turning bodies to reach the blue enamel ring.',
  learning: 'Predicting a curved path shaped by pull, repulsion and sand drag.',
  rules: [
    'One launch with no engine: each body bends the path.',
    'Reach the blue enamel ring while lighting every beacon lantern on the way.',
    'Bodies with inward rings pull; the faceted dark star with chevrons pushes away.',
    'Moons turn on fixed brass circles; the tray of fine sand slows your marble.',
    [
      'Pull back from the launcher and let go to launch.',
      'Adjust angle and force with the arrows, launch with Enter, restart with X.',
    ],
  ],
  chapter: { label: 'Chapter' },
  level: { label: 'Level', facile: 'Easy', moyen: 'Medium', difficile: 'Hard' },
  view: 'View',
  buttons: { hint: 'Hint', reset: 'Restart' },
  start: 'Pull back, then let go.',
  resumed: 'Round resumed.',
  aiming: 'Let go to launch the marble.',
  pullCancelled: 'Shot cancelled: pulled back to the ring.',
  flying: 'In flight…',
  levelWon: (stars: number, n: number, total: number) =>
    `Ring reached (${stars}/3)! Stage ${n}/${total}.`,
  lostBody: 'Hit a body. Adjust your shot!',
  lostOut: 'Out of the table. Try less force!',
  lostTime: 'Time up. Aim bolder!',
  restarted: 'Stage reset to start.',
  hintShown: (left: number) => `Hint arrow shown (${left} left).`,
  noHint: 'No hints left in this chapter.',
  stageLabel: (n: number, total: number) => `Stage ${n}/${total}`,
  tryNum: (n: number) => `Try ${n}`,
  parLine: (par: number) => `Three stars in ${par}`,
  tryInline: (n: number, par: number) => `Try ${n} · in ${par}`,
  chapterTitle: (c: number) => `Chapter ${c}`,
  won: (chapter: number, stars: number, maxStars: number, tries: number, best: boolean) =>
    `Chapter ${chapter} done! ${stars}/${maxStars} stars in ${tries} tries${best ? ', record!' : '.'}`,
  kept: (best: BestStars): string => {
    const parts: string[] = [];
    for (let c = 1; c <= CHAPTER_COUNT; c++) {
      const row = best[c as 1 | 2 | 3 | 4];
      if (!row) continue;
      for (const d of DIFF_IDS) {
        if (row[d] !== undefined) parts.push(`Chapter ${c} ${en.level[d]} ${row[d]}/27`);
      }
    }
    return parts.length > 0 ? `Best scores: ${parts.join(', ')}.` : '';
  },
  tutorial: [
    {
      text: 'Pull back from the ring to launch.',
      keys: 'Aim with the arrows and press Enter.',
    },
    {
      text: 'Tap Hint to reveal the guide arrow.',
      keys: 'Select Hint to reveal the guide arrow.',
    },
    {
      text: 'Tap Restart to start again.',
      keys: 'Press X to start again.',
    },
  ],
};

export const texts = spoken({ fr, en });
