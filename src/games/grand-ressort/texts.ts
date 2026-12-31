import { formatNumber, spoken } from '../../core/i18n';
import type { Words } from '../../core/words';

export interface Texts {
  title: string; summary: string; learning: string; rules: Words[];
  view: string; level: string; all: string; originalFour: string; pilot: string; gears: string;
  pace: string; paces: Record<'calme' | 'normal' | 'vif', string>;
  levels: Record<'etabli' | 'horloge' | 'train' | 'boite', string>;
  coming: string; missing: string; give: string;
  ready: string; low: string; empty: string; lost: string; record: string; records(list: string): string; kept(level: string, time: string, gears: number): string; best(time: string): string; lamp: string; wound: string;
  finish: string; punched: string; gold: string;
  time(seconds: number): string;
  lesson: Record<'run' | 'jump' | 'key' | 'give', readonly [string, string]>;
  pieces(count: number, all: number): string;
  receiptLine(time: string, gears: number, all: number): string;
  keptSummary(courses: number, parts: number, shadows: number, tricks: number): string;
  back: string;
  won(count: number, all: number, time: string): string;
}

const joinList = (items: readonly string[], andWord: string): string => {
  if (items.length === 0) return '';
  if (items.length === 1) return `${items[0]}.`;
  return `${items.slice(0, -1).join(', ')} ${andWord} ${items[items.length - 1]}.`;
};

const toCount = (value: unknown): number => {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export const fr: Texts = {
  title: 'Le Grand Ressort',
  summary: 'Un petit jouet mécanique court dans un atelier grand comme une ville : garde son ressort remonté, saute et va plus loin.',
  learning: 'On apprend à doser un geste, à lire un rythme et à garder son élan.',
  rules: [
    ['Pose le pouce gauche et tire pour courir. Touche la moitié droite pour sauter : plus tu appuies, plus tu sautes haut.', 'Les flèches font courir. Espace ou la flèche du haut font sauter : plus tu appuies, plus tu sautes haut.'],
    'Le ressort se détend. Cours sans t’arrêter, rebondis ou tourne une clé pour le remonter : tu iras plus vite et plus haut.',
    'Après une chute, tu repars de la dernière lampe allumée. Les pièces ramassées restent à toi.',
  ],
  view: 'Vue', level: 'Parcours', all: 'Tous à la suite', originalFour: 'Les quatre d’origine', pilot: 'Le billet plié', gears: 'Engrenages',
  pace: 'Allure', paces: { calme: 'Calme', normal: 'Normale', vif: 'Vive' },
  levels: { etabli: 'L’établi', horloge: 'La grande horloge', train: 'Le train de nuit', boite: 'La boîte à musique' },
  coming: 'La boîte à musique arrive…', missing: 'La boîte à musique n’est pas arrivée. Le jeu la redemande.', give: 'Reste sur la clé : ton ressort fait marcher la machine.',
  ready: 'En route !', lamp: 'Lampe allumée', low: 'Le ressort faiblit : cours, rebondis ou tourne une clé', empty: 'Le ressort est à plat', lost: 'La partie gardée est illisible : on recommence', wound: 'Ressort remonté à fond',
  finish: 'Terminer', punched: 'Billet poinçonné', gold: 'Bord doré',
  time: (seconds) => (seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`),
  lesson: {
    run: ['Pose le pouce à gauche et tire pour courir.', 'Cours avec les flèches.'],
    jump: ['Touche à droite pour sauter, appuie pour monter.', 'Saute avec Espace, appuie pour monter.'],
    key: ['Ton ressort est détendu : va toucher la clé.', 'Ton ressort est détendu : va toucher la clé.'],
    give: ['Reste sur la clé au sol pour donner de l’élan.', 'Reste sur la clé au sol pour donner de l’élan.'],
  },
  pieces: (count, all) => `Engrenages : ${count} sur ${all}`,
  receiptLine: (time, gears, all) => `${time} · ${gears}/${all} engrenages`,
  keptSummary: (courses, parts, shadows, tricks) => {
    const [c, p, s, t] = [toCount(courses), toCount(parts), toCount(shadows), toCount(tricks)];
    const items: string[] = [];
    if (c > 0) items.push(`${formatNumber(c)} parcours`);
    if (p > 0) items.push(`${formatNumber(p)} ${p > 1 ? 'pièces' : 'pièce'} du théâtre`);
    if (s > 0) items.push(`${formatNumber(s)} ${s > 1 ? 'ombres' : 'ombre'}`);
    if (t > 0) items.push(`${formatNumber(t)} ${t > 1 ? 'défis' : 'défi'}`);
    return joinList(items, 'et');
  },
  back: 'On repart de la lampe',
  won: (count, all, time) => `Arrivé en ${time}, avec ${count} engrenages sur ${all}.`,
  records: (list) => `Tes records : ${list}.`, kept: (level, time, gears) => `${level} en ${time} et ${gears} engrenages`,
  record: 'C’est ton meilleur temps !', best: (time) => `Ton meilleur temps : ${time}.`,
};

export const en: Texts = {
  title: 'The Big Spring',
  summary: 'A small wind-up toy runs through a workshop as large as a city: keep its spring wound, jump and go further.',
  learning: 'You learn to measure a gesture, to read a rhythm and to keep your speed.',
  rules: [
    ['Put your left thumb down and pull to run. Touch the right half to jump: the longer you press, the higher you go.', 'The arrows run. Space or the up arrow jumps: the longer you press, the higher you go.'],
    'The spring runs down. Keep running, bounce or turn a key to wind it up: you go faster and higher.',
    'After a fall you start again from the last lamp you lit. The gears you took stay yours.',
  ],
  view: 'View', level: 'Course', all: 'All in a row', originalFour: 'Original four', pilot: 'Folded ticket', gears: 'Gears',
  pace: 'Pace', paces: { calme: 'Calm', normal: 'Normal', vif: 'Lively' },
  levels: { etabli: 'The bench', horloge: 'The great clock', train: 'The night train', boite: 'The music box' },
  coming: 'The music box is on its way…', missing: 'The music box has not come. The game asks for it again.', give: 'Stay on the key: your spring drives the machine.',
  ready: 'Off we go!', lamp: 'Lamp lit', low: 'The spring runs down: run, bounce or turn a key', empty: 'The spring has run down', lost: 'The kept round cannot be read: a new one starts', wound: 'Spring fully wound',
  finish: 'Finish', punched: 'Ticket punched', gold: 'Gold edge',
  time: (seconds) => (seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`),
  lesson: {
    run: ['Put a thumb down on the left and pull to run.', 'Run with the arrows.'],
    jump: ['Touch the right to jump, press longer to rise.', 'Jump with Space, press longer to rise.'],
    key: ['Your spring has run down: go and touch the key.', 'Your spring has run down: go and touch the key.'],
    give: ['Stay on the floor key to give it power.', 'Stay on the floor key to give it power.'],
  },
  pieces: (count, all) => `Gears: ${count} of ${all}`,
  receiptLine: (time, gears, all) => `${time} · ${gears}/${all} gears`,
  keptSummary: (courses, parts, shadows, tricks) => {
    const [c, p, s, t] = [toCount(courses), toCount(parts), toCount(shadows), toCount(tricks)];
    const items: string[] = [];
    if (c > 0) items.push(`${formatNumber(c)} ${c > 1 ? 'courses' : 'course'}`);
    if (p > 0) items.push(`${formatNumber(p)} theatre ${p > 1 ? 'parts' : 'part'}`);
    if (s > 0) items.push(`${formatNumber(s)} ${s > 1 ? 'shadows' : 'shadow'}`);
    if (t > 0) items.push(`${formatNumber(t)} ${t > 1 ? 'tricks' : 'trick'}`);
    return joinList(items, 'and');
  },
  back: 'Back to the lamp',
  won: (count, all, time) => `There in ${time}, with ${count} gears of ${all}.`,
  records: (list) => `Your records: ${list}.`, kept: (level, time, gears) => `${level} in ${time} and ${gears} gears`,
  record: 'Your best time!', best: (time) => `Your best time: ${time}.`,
};

export const texts = spoken({ fr, en });
