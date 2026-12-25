// The name of the person in charge of the games, that the page around these screens gives. Every name here is invented.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { PEOPLE } from '../../services/games/trial/page';
import type { Language } from '../core/i18n';
import { all } from '../shell/testPage';
import { hide, installScreens, press, says, show } from './testScreens';
import { createTestService, type TestService } from './testService';
import { en, fr } from './texts';

const NAME = 'Zébulon Tournesol';
let service: TestService;
beforeEach(() => {
  vi.resetModules();
  installScreens();
  service = createTestService(PEOPLE);
});
afterEach(() => {
  hide();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Opens each page that names this person, and gives what each one says. */
async function pages(language: Language, inCharge?: string) {
  (await import('../core/i18n')).speak(language);
  const texts = { fr, en }[language];
  const seen: string[] = [];
  const phone = service.device();
  service.signIn(phone, 'zoe');
  await show(phone, 'join', { inCharge });
  seen.push(says());
  service.invite('zoe');
  await press(texts.look);
  seen.push(says());
  const other = service.open(service.device(), 'ann');
  await show(other, 'family', { inCharge });
  await press(texts.forgot);
  seen.push(says());
  service.invite('ann', false);
  await show(other, 'family', { inCharge });
  seen.push(says());
  return seen;
}
const sentences = (texts: typeof fr, who: string) => [texts.sendNumber(who), texts.answers(who), texts.forgotWhat(who), texts.closedFamily(who)];

it.each(['fr', 'en'] as const)('says the name wherever the usual words stand: %s', async (language) => {
  const texts = { fr, en }[language];
  const seen = await pages(language, `  ${NAME} `);
  sentences(texts, NAME).forEach((sentence, at) => expect(seen[at]).toContain(sentence));
  expect(seen.join()).not.toContain(texts.inCharge);
});

it.each([['fr', undefined], ['fr', ''], ['fr', ' \n\u00a0 '], ['en', undefined], ['en', '   ']] as const)('has the usual words without a name: %s, %j', async (language, inCharge) => {
  const texts = { fr, en }[language];
  const seen = await pages(language, inCharge);
  sentences(texts, texts.inCharge).forEach((sentence, at) => expect(seen[at]).toContain(sentence));
});

it('shows a name as text, never as markup', async () => {
  const name = '<b>Zébulon</b> & <img src=x onerror=alert(1)>';
  const seen = await pages('fr', name);
  sentences(fr, name).forEach((sentence, at) => expect(seen[at]).toContain(sentence));
  expect([...all('b'), ...all('img')]).toEqual([]);
  const sources = import.meta.glob<string>('./*.tsx', { query: '?raw', import: 'default', eager: true });
  for (const [path, code] of Object.entries(sources)) expect(code, path).not.toMatch(/dangerouslySetInnerHTML|innerHTML|insertAdjacentHTML/);
});
