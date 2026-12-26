import { locale, spoken } from '../../core/i18n';
import type { Words } from '../../core/words';
import type { ControlId } from './layout';
import { DIFF_IDS, type BestScores, type DiffId } from './rules';

export const fr = {
  title: 'Alunissage',
  summary: 'Pose le module lunaire sur chaque zone éclairée avant la panne sèche.',
  learning: 'Doser la poussée, l’assiette et la glisse face à la gravité lunaire.',
  rules: [
    'Traverse trois cratères avec trois coques de réserve.',
    'Pose les deux patins à plat sur la zone éclairée.',
    'Surveille les trois jauges : chute, glisse et pente.',
    'Chaque jauge montre un signe et un mot quand ça va ou non.',
    [
      'Tiens gauche ou droite pour incliner, feu pour freiner.',
      'Incline avec les flèches, freine avec la flèche du haut ou Entrée.',
    ],
  ] as Words[],
  level: {
    label: 'Niveau',
    facile: 'Facile',
    moyen: 'Moyen',
    difficile: 'Difficile',
  } satisfies Record<'label' | DiffId, string>,
  mode: {
    label: 'Mode',
    libre: 'Libre',
    jour: 'Du jour',
  },
  view: 'Vue',
  buttons: {
    left: 'Gauche',
    right: 'Droite',
    thrust: 'Feu',
  } satisfies Record<ControlId, string>,
  gauges: {
    fuel: 'Carb.',
    fall: 'Chute',
    drift: 'Glisse',
    tilt: 'Pente',
    ok: 'OK',
    fallBad: 'Vite',
    driftBad: 'Fort',
    tiltBad: 'Biais',
  },
  sector: (n: number, total: number) => `Secteur ${n}/${total}`,
  padDist: (m: number) => `${Math.max(1, Math.round(m))} m`,
  guidance: (
    advice: 'fast' | 'tilt' | 'drift' | 'safe',
    val: number,
    dir: 'left' | 'right' | 'over',
    dist: number,
  ) => {
    const num = val.toFixed(1).replace('.', ',');
    const head =
      advice === 'fast'
        ? `Trop vite : ${num}.`
        : advice === 'tilt'
          ? `Trop penché : ${Math.round(val)}°.`
          : advice === 'drift'
            ? `Glisse trop forte : ${num}.`
            : 'Approche sûre.';
    const m = Math.max(0, Math.round(dist));
    const where =
      dir === 'left'
        ? `Plateforme à gauche, ${m} m.`
        : dir === 'right'
          ? `Plateforme à droite, ${m} m.`
          : `Au-dessus de la plateforme, ${m} m.`;
    return `${head} ${where}`;
  },
  start: (n: number, total: number) => `Secteur ${n}/${total} : pose le module à plat.`,
  resumed: 'Partie reprise, commandes relâchées.',
  sectorCleared: (n: number, total: number, pts: number, perfect: boolean) =>
    perfect
      ? `Posé parfait ! Secteur ${n}/${total} (+${new Intl.NumberFormat(locale()).format(Math.round(pts))}).`
      : `Secteur ${n}/${total} réussi (+${new Intl.NumberFormat(locale()).format(Math.round(pts))}).`,
  pickup: 'Réserve reprise !',
  lowFuel: 'Carburant bas !',
  crash: {
    rock: 'Rocher touché. Une coque perdue.',
    hard: 'Chute trop rapide. Une coque perdue.',
    drift: 'Glisse trop forte. Une coque perdue.',
    tilt: 'Module trop penché. Une coque perdue.',
    edge: 'Bord de la zone manqué. Une coque perdue.',
    bounds: 'Hors du canyon. Une coque perdue.',
    ceiling: 'Plafond atteint. Une coque perdue.',
  },
  won: (score: number, stars: number, best: boolean) =>
    `Mission réussie ! ${stars}/3 étoiles, score ${Math.round(score)}${best ? ', record !' : '.'}`,
  lost: (sector: number, total: number, score: number) =>
    `Coques perdues au secteur ${Math.min(total, Math.max(1, sector))}/${total}. Score ${Math.round(score)}.`,
  kept: (best: BestScores): string => {
    const parts: string[] = [];
    for (const d of DIFF_IDS) {
      const val = best[d];
      if (val !== undefined) parts.push(`${fr.level[d]} ${Math.round(val)}`);
    }
    return parts.length > 0 ? `Records : ${parts.join(', ')}.` : '';
  },
  tutorial: [
    {
      text: 'Touche gauche pour incliner le module.',
      keys: 'Tiens la flèche gauche pour incliner le module.',
    },
    {
      text: 'Touche droite pour redresser le module.',
      keys: 'Tiens la flèche droite pour redresser le module.',
    },
    {
      text: 'Touche feu pour freiner la descente.',
      keys: 'Tiens la flèche du haut ou Entrée pour freiner.',
    },
  ],
};

export const en: typeof fr = {
  title: 'Moon Landing',
  summary: 'Set the lunar craft down on each lit pad before fuel runs out.',
  learning: 'Balancing thrust, tilt and horizontal drift under lunar gravity.',
  rules: [
    'Cross three craters with three spare hulls.',
    'Set both skids flat on the lit landing pad.',
    'Watch all three gauges: fall, drift and tilt.',
    'Each gauge shows a shape and a word for safe or unsafe.',
    [
      'Hold left or right to tilt, burn to slow down.',
      'Tilt with the arrows, burn with the up arrow or Enter.',
    ],
  ],
  level: {
    label: 'Level',
    facile: 'Easy',
    moyen: 'Medium',
    difficile: 'Hard',
  },
  mode: {
    label: 'Mode',
    libre: 'Free',
    jour: 'Daily',
  },
  view: 'View',
  buttons: {
    left: 'Left',
    right: 'Right',
    thrust: 'Burn',
  },
  gauges: {
    fuel: 'Fuel',
    fall: 'Fall',
    drift: 'Drift',
    tilt: 'Tilt',
    ok: 'OK',
    fallBad: 'Fast',
    driftBad: 'Wide',
    tiltBad: 'Lean',
  },
  sector: (n: number, total: number) => `Sector ${n}/${total}`,
  padDist: (m: number) => `${Math.max(1, Math.round(m))} m`,
  guidance: (
    advice: 'fast' | 'tilt' | 'drift' | 'safe',
    val: number,
    dir: 'left' | 'right' | 'over',
    dist: number,
  ) => {
    const num = val.toFixed(1);
    const head =
      advice === 'fast'
        ? `Too fast: ${num}.`
        : advice === 'tilt'
          ? `Too tilted: ${Math.round(val)}°.`
          : advice === 'drift'
            ? `Drift too wide: ${num}.`
            : 'Safe approach.';
    const m = Math.max(0, Math.round(dist));
    const where =
      dir === 'left'
        ? `Pad left, ${m} m.`
        : dir === 'right'
          ? `Pad right, ${m} m.`
          : `Over the pad, ${m} m.`;
    return `${head} ${where}`;
  },
  start: (n: number, total: number) => `Sector ${n}/${total}: land flat on the lit pad.`,
  resumed: 'Round resumed, controls released.',
  sectorCleared: (n: number, total: number, pts: number, perfect: boolean) =>
    perfect
      ? `Perfect touchdown! Sector ${n}/${total} (+${new Intl.NumberFormat(locale()).format(Math.round(pts))}).`
      : `Sector ${n}/${total} cleared (+${new Intl.NumberFormat(locale()).format(Math.round(pts))}).`,
  pickup: 'Fuel canister collected!',
  lowFuel: 'Low fuel!',
  crash: {
    rock: 'Struck rock. One hull lost.',
    hard: 'Descent too fast. One hull lost.',
    drift: 'Drift too wide. One hull lost.',
    tilt: 'Craft tilted too far. One hull lost.',
    edge: 'Missed pad edge. One hull lost.',
    bounds: 'Outside canyon wall. One hull lost.',
    ceiling: 'Hit ceiling limit. One hull lost.',
  },
  won: (score: number, stars: number, best: boolean) =>
    `Mission complete! ${stars}/3 stars, score ${Math.round(score)}${best ? ', record!' : '.'}`,
  lost: (sector: number, total: number, score: number) =>
    `Out of hulls on sector ${Math.min(total, Math.max(1, sector))}/${total}. Score ${Math.round(score)}.`,
  kept: (best: BestScores): string => {
    const parts: string[] = [];
    for (const d of DIFF_IDS) {
      const val = best[d];
      if (val !== undefined) parts.push(`${en.level[d]} ${Math.round(val)}`);
    }
    return parts.length > 0 ? `Best scores: ${parts.join(', ')}.` : '';
  },
  tutorial: [
    {
      text: 'Tap left to tilt the craft left.',
      keys: 'Hold the left arrow to tilt the craft left.',
    },
    {
      text: 'Tap right to level the craft.',
      keys: 'Hold the right arrow to level the craft.',
    },
    {
      text: 'Tap burn to slow your descent.',
      keys: 'Hold the up arrow or Enter to slow down.',
    },
  ],
};

export const texts = spoken({ fr, en });
