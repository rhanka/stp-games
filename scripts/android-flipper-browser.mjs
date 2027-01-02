// Run after an enabled web build. Chromium simulates the launcher and Google Play responses.
// A signed Android device is needed for the real TWA and payment verification.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import { PHONE } from './android-shots.mjs';

const MODE = process.argv[2] === 'off' ? 'off' : 'on';
const SKU = 'flipper_all_tables';
const CACHE = 'stp-games.flipper.play-entitlement.v1';
const base = 'http://127.0.0.1:4187/';
const outDir = process.env.FLIPPER_BROWSER_BUILD ?? 'dist';
const server = await preview({
  configLoader: 'runner',
  build: { outDir },
  preview: { host: '127.0.0.1', port: 4187, strictPort: true },
});
let browser;
try {
  browser = await chromium.launch({
    ...(process.env.FLIPPER_BROWSER_EXE && { executablePath: process.env.FLIPPER_BROWSER_EXE }),
    args: ['--disable-webgl'],
  });
  async function phone(locale, twa) {
    const context = await browser.newContext({ ...PHONE, locale, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.addInitScript(({ twa, SKU }) => {
      // Test the real 2D selection and gameplay in software.
      localStorage.setItem('stp-games.view', JSON.stringify({ version: 1, views: { flipper: '2d' } }));
      Object.defineProperty(window, 'googlePlayFixture', { value: { owned: false, requests: 0, reply: false, charge: false } });
      const nativeMedia = window.matchMedia.bind(window);
      window.matchMedia = query => query === '(display-mode: standalone)' ? { matches: true } : nativeMedia(query);
      if (!twa) return;
      Object.defineProperty(document, 'referrer', { get: () => 'android-app://ca.senttech.games.flipper/' });
      window.getDigitalGoodsService = async () => ({
        getDetails: async () => [{ itemId: SKU, price: { value: '0.20', currency: 'CAD' } }],
        listPurchases: async () => {
          if (!window.googlePlayFixture.reply) throw new Error('Play unavailable');
          return window.googlePlayFixture.owned ? [{ itemId: SKU }] : [];
        },
      });
      window.PaymentRequest = class {
        constructor(methods) {
          if (methods[0].supportedMethods !== 'https://play.google.com/billing' || methods[0].data.sku !== SKU) {
            throw new Error('Wrong payment method or product');
          }
          window.googlePlayFixture.requests++;
        }
        async show() {
          if (!window.googlePlayFixture.charge) throw new DOMException('', 'AbortError');
          window.googlePlayFixture.owned = true;
          window.googlePlayFixture.reply = true;
          return { complete: async () => {} };
        }
      };
    }, { twa, SKU });
    return context;
  }

  function fixture(page, fields) {
    return page.evaluate(fields => Object.assign(window.googlePlayFixture, fields), fields);
  }

  async function choose(page, mark, table) {
    const url = base + mark + '#/jeu/flipper';
    if (page.url() === url) await page.reload();
    else await page.goto(url);
    const start = page.locator('.g-dock button[type="submit"]');
    const chooser = page.locator('.flipper-selection');
    await expect(start.or(chooser)).toBeVisible({ timeout: 25_000 });
    if (!(await chooser.isVisible())) await start.tap();
    const item = chooser.locator(`[data-table-choice="${table}"]`);
    const index = await item.evaluate(element => [...element.parentElement.children].indexOf(element));
    await expect(chooser.locator('[data-table-choice]')).toHaveCount(10);
    await chooser.locator('.carousel__dots button').nth(index).tap();
    await expect(chooser).toHaveAttribute('data-table', table);
    return chooser;
  }

  async function play(page) {
    await page.locator('[data-round-confirm="table"]').tap();
    await expect(page.locator('.stage canvas')).toBeVisible({ timeout: 20_000 });
  }

  const mark = '?app=flipper&billing=play';
  const locked = 'tour-du-monde';
  for (const [twa, query] of [[false, ''], [false, mark], [true, '?app=flipper']]) {
    const context = await phone('fr-CA', twa);
    const page = await context.newPage();
    await choose(page, query, locked);
    await play(page);
    await context.close();
  }
  console.log('Website, copied launch URL and old launcher play a paid table');

  if (MODE === 'off') {
    const context = await phone('fr-CA', true);
    const page = await context.newPage();
    await choose(page, mark, locked);
    await play(page);
    await context.close();
    console.log('Default build plays the same table in the simulated Flipper launcher');
  } else {
    mkdirSync('tmp/android', { recursive: true });
    for (const [lang, locale, label, note] of [
      ['fr', 'fr-CA', 'Pour les parents', 'Cette table est verrouillée dans l’application.'],
      ['en', 'en-CA', 'For parents', 'This table is locked in the app.'],
    ]) {
      const context = await phone(locale, true);
      const page = await context.newPage();
      const chooser = await choose(page, mark, locked);
      await expect(chooser.getByText(note)).toBeVisible();
      await expect(chooser.locator('[data-round-confirm]')).toHaveCount(0);
      await expect(chooser.getByRole('button', { name: label })).toBeVisible();
      const picture = chooser.locator('.carousel__item:not([inert]) img');
      await expect(picture).toBeVisible();
      await picture.evaluate(image => image.decode());
      await page.screenshot({ path: `tmp/android/flipper-locked-${lang}.png` });
      if (lang === 'fr') {
        await chooser.getByRole('button', { name: label }).tap();
        await expect(page.getByRole('dialog')).toContainText('Choisissez un code');
        await expect(page.getByRole('dialog').getByRole('button', { name: /ouvrir les dix tables/i })).toHaveCount(0);
        await context.addInitScript(() => {
          localStorage.setItem('stp-games.learning', JSON.stringify({ version: 1, settings: { code: '2468' } }));
        });
        const withCode = await choose(page, mark, locked);
        await withCode.getByRole('button', { name: label }).tap();
        const dialog = page.getByRole('dialog');
        const buy = dialog.getByRole('button', { name: /ouvrir les dix tables/i });
        await expect(buy).toHaveCount(0);
        await dialog.locator('input[type=password]').fill('1357');
        await dialog.locator('button[type=submit]').tap();
        await expect(buy).toHaveCount(0);
        assert.equal(await page.evaluate(() => window.googlePlayFixture.requests), 0);
        await dialog.locator('input[type=password]').fill('2468');
        await dialog.locator('button[type=submit]').tap();
        await expect(buy).toBeVisible();
        await buy.tap();
        await expect(buy).toBeEnabled();
        assert.equal(await page.evaluate(key => localStorage.getItem(key), CACHE), null);
        await fixture(page, { charge: true });
        await buy.tap();
        await expect(dialog).toHaveCount(0);
        await expect(chooser.getByText(note)).toHaveCount(0);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), CACHE), 'true');
        await choose(page, mark, locked);
        await expect(chooser.getByText(note)).toHaveCount(0);
        await fixture(page, { reply: true });
        await page.evaluate(() => window.dispatchEvent(new Event('online')));
        await expect(chooser.getByText(note)).toBeVisible();
        assert.equal(await page.evaluate(key => localStorage.getItem(key), CACHE), null);
        await chooser.getByRole('button', { name: label }).tap();
        await dialog.locator('input[type=password]').fill('2468');
        await dialog.locator('button[type=submit]').tap();
        await fixture(page, { owned: true });
        await dialog.getByRole('button', { name: 'Restaurer l’achat' }).tap();
        await expect(dialog).toHaveCount(0);
        await expect(chooser.getByText(note)).toHaveCount(0);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), CACHE), 'true');
      }
      for (const table of ['ile-au-tresor', 'vingt-mille-lieues']) {
        await choose(page, mark, table);
        await play(page);
      }
      await context.close();
    }
    console.log('Enabled Flipper locks, parent code, cancelled checkout, purchase, persistence, refund and free play passed');
  }
} finally {
  await browser?.close();
  server.httpServer.closeAllConnections();
  await new Promise(resolve => server.httpServer.close(resolve));
}
