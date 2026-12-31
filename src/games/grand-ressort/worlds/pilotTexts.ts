/** Preview-only bilingual strings for Lot 1 pilot UI, receipt, give tutorial and R2 summary (not shipped in published texts.ts). */
import { formatNumber, spoken } from '../../../core/i18n';

export interface PilotTexts {
  originalFour: string;
  pilot: string;
  finish: string;
  punched: string;
  gold: string;
  giveLesson: readonly [string, string];
  receiptLine(time: string, gears: number, all: number): string;
  keptSummary(courses: number, parts: number, shadows: number, tricks: number): string;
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

export const fr: PilotTexts = {
  originalFour: 'Les quatre d’origine',
  pilot: 'Le billet plié',
  finish: 'Terminer',
  punched: 'Billet poinçonné',
  gold: 'Bord doré',
  giveLesson: ['Reste sur la clé au sol pour donner de l’élan.', 'Reste sur la clé au sol pour donner de l’élan.'],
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
};

export const en: PilotTexts = {
  originalFour: 'Original four',
  pilot: 'Folded ticket',
  finish: 'Finish',
  punched: 'Ticket punched',
  gold: 'Gold edge',
  giveLesson: ['Stay on the floor key to give it power.', 'Stay on the floor key to give it power.'],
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
};

export const pilotTexts = spoken({ fr, en });
