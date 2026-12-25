import { expect, it } from 'vitest';
import { en, fr } from './texts';

const sources = import.meta.glob<string>(['./*.ts', './*.tsx', './*.css'], { query: '?raw', import: 'default', eager: true });
const pages = Object.entries(sources).filter(([path]) => path.endsWith('.tsx'));

/** Each text by its name, the ones that wait for words with « W ». */
function flat(value: unknown, name = ''): [string, string][] {
  if (typeof value === 'string') return [[name, value]];
  if (typeof value === 'function') return [[name, name === '.devices' ? [0, 1, 2].map((count) => value(count)).join(' / ') : value('W', 'W', 'W')]];
  return Object.entries(value as object).flatMap(([key, one]) => flat(one, `${name}.${key}`));
}

it('has the same texts in both languages, and no other', () => {
  expect(flat(en).map(([name]) => name)).toEqual(flat(fr).map(([name]) => name));
  for (const [name, text] of [...flat(fr), ...flat(en)]) expect(text.trim(), name).not.toBe('');
  const used = pages.map(([, code]) => code).join('\n');
  for (const name of Object.keys(fr)) expect(used, name).toMatch(new RegExp(`texts\\.${name}\\b`));
});

it('keeps a French sign with its word, and says « vous »', () => {
  for (const [name, text] of flat(fr)) {
    expect(text, name).not.toMatch(/ [?!:;»%]|« /);
    expect(text, name).not.toMatch(/'|\b(tu|ton|ta|tes|toi)\b/i);
  }
});

it('says « vous » to no child: the device page has other words for each failure', () => {
  const code = sources['./Device.tsx'];
  // The one page of it that an adult reads, on their own device.
  const names = [...new Set([...code.matchAll(/\btexts\.(\w+)/g)].map(([, name]) => name))].filter((name) => name !== 'ofAdult');
  expect(names).toContain('noNewDigits');
  const heard = [...flat(Object.fromEntries(names.map((name) => [name, fr[name as keyof typeof fr]]))), ['.why.closed', fr.why.closed]];
  for (const [name, text] of heard) expect(text, name).not.toMatch(/\bvous\b|\bvo(s|tre)\b|\p{L}ez\b/iu);
  // `Trouble` has the words of an adult: it is there once, with those of a child in their place.
  expect(code.match(/<Trouble\b[^>]*>/g)).toEqual(['<Trouble why={why} words={{ away: texts.noNewDigits }} />']);
});

it('promises nothing to families on how their data is protected', () => {
  for (const [name, text] of [...flat(fr), ...flat(en)]) expect(text, name).not.toMatch(/illisible|chiffré|protég|nobody can read|encrypt|protect|après 7|after 7/i);
});

it('does not say that the Google account is kept, only what it takes to recognise it', () => {
  expect(fr.keeps).toContain('Votre code, et de quoi reconnaître votre compte Google.');
  expect(en.keeps).toContain('Your code, and what it takes to recognise your Google account.');
  for (const [name, text] of [...flat({ keeps: fr.keeps }), ...flat({ keeps: en.keeps })]) expect(text, name).not.toMatch(/(et|and) (votre compte|your Google account)/i);
});

it('never says that somebody has a nickname or an account, nor that somebody had agreed', () => {
  for (const [name, text] of [...flat(fr), ...flat(en)]) expect(text, name).not.toMatch(/existe|exist|pas de compte|no account|aviez|had accepted|had agreed/i);
});

it('writes no text in the pages, and asks for none', () => {
  for (const [path, code] of pages) {
    expect(code.match(/>\s*[A-Za-zÀ-ÿ][^<>{}=;()]*<\//g), path).toBeNull();
    expect(code, path).not.toMatch(/<textarea|type="(email|password|date|number)"|contenteditable/);
  }
});

it('takes its colours and its radii from the theme', () => {
  expect(sources['./people.css'].replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|border-radius:\s*\d|font-size:\s*\.[0-6]/i);
});

it('names whoever is in charge of the games in the same four sentences of both languages, and has words without a name', () => {
  for (const all of [fr, en]) {
    const own = (['sendNumber', 'answers', 'closedFamily', 'forgotWhat'] as const).map((name) => all[name]('Zébulon Tournesol'));
    for (const text of own) expect(text.split('Zébulon Tournesol')).toHaveLength(2);
    // Nowhere else, or a page would say the usual words beside a name.
    expect(flat(all).filter(([, text]) => text.includes(all.inCharge)).map(([name]) => name)).toEqual(['.inCharge']);
  }
  expect(fr.sendNumber(fr.inCharge)).toBe('Envoyez-le à la personne responsable des jeux. Votre famille ouvre quand il est accepté.');
  expect(en.sendNumber(en.inCharge)).toBe('Send it to the person in charge of the games. Your family opens once it is accepted.');
});
