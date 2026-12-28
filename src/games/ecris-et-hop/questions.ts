import { language } from '../../core/i18n';
import { storyOf } from './book';
import type { Thought } from './rules';
import { texts } from './texts';
import type { FirstId, Lang } from './words';

/** What is asked in front of an obstacle, or in a story. `next`: by the second snail. */
export function questionOf(id: string, next = false): string {
  const told = storyOf(id)?.told[language];
  return told ? (next ? texts.other : `${told[0]} ${told[1]}`) : next ? texts.second : texts.obstacles[id as FirstId];
}
/** The question of the obstacle, what the snail thinks of, and the boxes to fill. */
export const asked = (question: string, { thing, pieces }: Thought, lang: Lang): string => `${texts.thinks(question, thing, lang)} ${texts.boxes(pieces)}`;
