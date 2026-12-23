import { expect, it } from 'vitest';
import { versionLine, versionMeta } from './version';

const time = Date.UTC(2026, 11, 22, 17, 4) / 1000;
const commit = 'cb3a4ca0123456789abcdef0123456789abcdef0';
const tags = (...texts: (string | undefined)[]) => (versionMeta(...texts).transformIndexHtml as () => unknown)();
const meta = (content: string) => [{ tag: 'meta', attrs: { name: 'version', content }, injectTo: 'head' }];

it('shows the short commit and its time, on the clock of the player', () => {
  expect(versionLine(`cb3a4ca ${time}`, 'Europe/Paris')).toBe('Version cb3a4ca · 22 déc. 18:04');
  expect(versionLine(`cb3a4ca ${time}`, 'America/Montreal')).toBe('Version cb3a4ca · 22 déc. 12:04');
});

it.each([undefined, '', 'cb3a4ca', 'main 1', `<b> ${time}`])('says “développement” for an unknown version: %o', (text) => {
  expect(versionLine(text)).toBe('Version développement');
  expect(tags(text)).toEqual([]);
});

it('writes the same page for the same commit, from the variable first, then from git', () => {
  expect(tags(undefined, `${commit} ${time}\n`)).toEqual(meta(`cb3a4ca ${time}`));
  expect(tags(undefined, `${commit} ${time}\n`)).toEqual(tags('', `cb3a4ca01 ${time}`));
  expect(tags('1234567 42', `${commit} ${time}`)).toEqual(meta('1234567 42'));
});
