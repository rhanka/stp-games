// The title of a game in both languages, from where the game keeps its texts: texts.ts, or scenario.json when it is a story.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Language } from '../src/core/i18n';
import { directory } from './catalogue';

export async function titlesOf(id: string): Promise<Record<Language, string>> {
  const story = join(directory, id, 'scenario.json');
  const { fr, en }: Record<Language, string> = existsSync(story)
    ? JSON.parse(readFileSync(story, 'utf8')).title
    : await import(`../src/games/${id}/texts.ts`).then((texts: Record<Language, { title: string }>) => ({ fr: texts.fr.title, en: texts.en.title }));
  return { fr, en };
}
