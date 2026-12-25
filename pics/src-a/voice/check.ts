// For the tests of a game that speaks.
import { type Lang, type Spoken } from './texts';

/** Letters of a sentence that a child of six can follow. */
const SHORT = 64;
/** Words of one letter. Any other lone letter is a piece of a word, which a device says badly. */
const ALONE: Readonly<Record<Lang, RegExp>> = { fr: /^[aàyôçljdmtsnc]$/i, en: /^[aist]$/i };

/** What a device would say badly, or a child would not follow. `answers`: words that must not be said. */
export function spokenFaults(spoken: Spoken, answers: readonly string[] = []): string[] {
  const faults: string[] = [];
  if (spoken.fr.length !== spoken.en.length) faults.push('not as many sentences in both languages');
  for (const lang of ['fr', 'en'] as const) {
    const sentences = spoken[lang];
    if (sentences.length < 1 || sentences.length > 2) faults.push(`${lang}: ${sentences.length} sentences`);
    for (const sentence of sentences) {
      const say = (what: string) => faults.push(`${what}: ${sentence}`);
      const words = sentence.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
      if (sentence.length > SHORT) say(`${sentence.length} letters`);
      if (!/[.!?]$/.test(sentence)) say('no end');
      if (/\p{N}/u.test(sentence)) say('a number in figures');
      if (/[«»“”"…/+=()-]/.test(sentence)) say('a sign that is not said');
      if (words.some((word) => word.length === 1 && !ALONE[lang].test(word))) say('a lone letter');
      for (const answer of answers) if (words.includes(answer.toLowerCase())) say(`the answer "${answer}"`);
    }
  }
  return faults;
}
