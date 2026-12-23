import { describe, expect, it } from 'vitest';
import page from '../../index.html?raw';
import source from '../../public/manifest.webmanifest?raw';
import english from '../../public/manifest.en.webmanifest?raw';
import readme from '../../README.md?raw';
import theme from '../shell/theme/games.css?raw';

const images = import.meta.glob<string>('../../public/icons/*.png', { query: '?inline', import: 'default', eager: true });
const manifest = JSON.parse(source);

/** Width, height and colour type, read from the PNG header. */
function readPng(name: string) {
  const data = atob(images[`../../public/icons/${name}`].split(',')[1]);
  const integer = (at: number) => [0, 1, 2, 3].reduce((sum, i) => sum * 256 + data.charCodeAt(at + i), 0);
  expect(data.slice(1, 4)).toBe('PNG');
  return { width: integer(16), height: integer(20) };
}

describe('manifest', () => {
  it.each(['https://family.example/stp-games/', 'https://games.example/'])('starts and stays inside %s', (base) => {
    const url = new URL('manifest.webmanifest', base);
    expect(new URL(manifest.start_url, url).href).toBe(base);
    expect(new URL(manifest.scope, url).href).toBe(base);
    for (const icon of manifest.icons) expect(new URL(icon.src, url).href.startsWith(`${base}icons/`)).toBe(true);
  });

  // Without an id, the identity was start_url. A browser resolves an id against the origin alone: docs/LOADING.md.
  it('keeps the identity of the apps installed from the published site before it had an id', () => {
    const site = /https:\/\/games\.[\w.-]+/.exec(readme)![0];
    const before = new URL('./', `${site}/manifest.webmanifest`).href;
    for (const { id, start_url } of [manifest, JSON.parse(english)]) {
      expect(new URL(start_url, `${site}/manifest.webmanifest`).href).toBe(before);
      expect(new URL(id, new URL(before).origin).href).toBe(before);
    }
  });

  it('is the same app in English: only what is read changes', () => {
    const { name, description, lang, ...same } = JSON.parse(english);
    expect({ ...manifest, ...same }).toEqual(manifest);
    expect(Object.keys(JSON.parse(english))).toEqual(Object.keys(manifest));
    expect([name, description, lang]).toEqual(['Family games', expect.stringContaining('Free games'), 'en']);
  });

  it('declares PNG icons with their real size, maskable included', () => {
    const icons = manifest.icons.filter((icon: { type: string }) => icon.type === 'image/png');
    expect(icons.map((icon: { purpose: string; sizes: string }) => `${icon.purpose} ${icon.sizes}`)).toEqual([
      'any 192x192', 'any 512x512', 'maskable 192x192', 'maskable 512x512',
    ]);
    for (const icon of icons) {
      const { width, height } = readPng(icon.src.replace('icons/', ''));
      expect(`${width}x${height}`).toBe(icon.sizes);
    }
    expect(readPng('apple-touch-icon.png')).toEqual({ width: 180, height: 180 });
  });

  it('uses the shade of the room, by day and in the evening: nothing white while the app starts', () => {
    const [light, dark] = [...theme.matchAll(/--st-semantic-game-room-shade: (.*?);/g)].map((match) => match[1]);
    expect(manifest.theme_color).toBe(light);
    expect(manifest.background_color).toBe(light);
    expect(page).toContain(`content="${light}" media="(prefers-color-scheme: light)"`);
    expect(page).toContain(`content="${dark}" media="(prefers-color-scheme: dark)"`);
  });
});
