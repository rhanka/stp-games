// Checks the French and the English of every game, so a game lane gets this for free.
import { expect, it } from 'vitest';
import type { GameModule } from '../core/contract';
import type { Translated } from '../core/i18n';
import { checkLanguages, isTranslated, listen, STATUS_LIMIT } from '../core/languageCheck';

const modules = Object.values(import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default', eager: true }));
const files = import.meta.glob<{ texts?: Translated<unknown> }>('../games/*/texts.ts', { eager: true });

for (const module of modules.filter(isTranslated)) {
  const { id } = module.meta;
  it(`${id} speaks French and English`, () => {
    const file = files[`../games/${id}/texts.ts`];
    if (file) expect(file.texts, 'texts.ts exports `texts`').toBeDefined();
    expect(checkLanguages(module, file?.texts)).toEqual([]);
  }, 30_000);
}

// To make this fail once every game has migrated: expect(waiting).toEqual([]).
it('lists the games still to migrate', () => {
  const waiting = modules.filter((module) => !isTranslated(module));
  const lines = waiting.map((module) => {
    const long = [...listen(module).statuses.fr].filter((text) => [...text].length > STATUS_LIMIT);
    return `- ${module.meta.id}${long.length > 0 ? `, with statuses over ${STATUS_LIMIT} characters: ${long.map((text) => `"${text}"`).join(' ')}` : ''}`;
  });
  if (lines.length > 0) console.info(`Games still to migrate to French and English:\n${lines.join('\n')}`);
}, 30_000);
