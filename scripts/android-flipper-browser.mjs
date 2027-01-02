// Run after an enabled web build. Chromium simulates the launcher and Google Play responses.
// A signed Android device is needed for the real TWA and payment verification.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { preview } from 'vite';
import { PHONE } from './android-shots.mjs';
import { SETTLE_MS } from '../src/shell/settle.ts';

const MODE = process.argv[2] === 'off' ? 'off' : 'on';
const SKU = 'flipper_all_tables';
const CACHE = 'stp-games.flipper.play-entitlement.v1';
const outDir = process.env.FLIPPER_BROWSER_BUILD ?? 'dist';
const server = await preview({
  configLoader: 'runner',
  build: { outDir },
  preview: { host: '127.0.0.1', port: 4187 },
});
const address = server.httpServer.address();
assert(address && typeof address === 'object', 'Preview is not listening on a TCP port');
const base = `http://127.0.0.1:${address.port}/`;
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
      Object.defineProperty(window, 'googlePlayFixture', { value: { owned: false, requests: 0, reply: false, charge: false, pending: false } });
      const nativeMedia = window.matchMedia.bind(window);
      window.matchMedia = query => query === '(display-mode: standalone)' ? { matches: true } : nativeMedia(query);
      if (!twa) return;
      Object.defineProperty(document, 'referrer', { get: () => 'android-app://ca.senttech.games.flipper/' });
      window.getDigitalGoodsService = async () => ({
        getDetails: async () => [{ itemId: SKU, price: { value: '0.20', currency: 'CAD' } }],
        listPurchases: async () => {
          if (!window.googlePlayFixture.reply || window.googlePlayFixture.pending) throw new Error('Play has no final answer');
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
          window.googlePlayFixture.pending = window.googlePlayFixture.charge === 'pending';
          window.googlePlayFixture.owned = !window.googlePlayFixture.pending;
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
    const choices = chooser.locator('[data-table-choice]');
    await expect(choices).toHaveCount(10);
    const tables = await choices.evaluateAll(items => items.map(item => item.getAttribute('data-table-choice')));
    const target = tables.indexOf(table);
    const current = tables.indexOf(await chooser.getAttribute('data-table'));
    assert(target >= 0 && current >= 0, 'The chooser must contain both tables');
    const direction = Math.sign(target - current);
    const track = chooser.locator('.carousel__track');
    // Follow the carousel one snap point at a time and wait for each new table to settle.
    for (let index = current; index !== target;) {
      index += direction;
      await track.press(direction > 0 ? 'ArrowRight' : 'ArrowLeft');
      await expect(chooser).toHaveAttribute('data-table', tables[index]);
    }
    await expect(chooser).toHaveAttribute('data-table', table);
    return chooser;
  }

  async function play(page) {
    await page.locator('[data-round-confirm="table"]').tap();
    await expect(page.locator('.stage canvas')).toBeVisible({ timeout: 20_000 });
  }

  function downloadedScripts(page) {
    const scripts = new Set();
    page.on('response', response => {
      if (!response.ok() || !response.url().startsWith(base)) return;
      const path = new URL(response.url()).pathname;
      if (path.startsWith('/assets/') && path.endsWith('.js')) scripts.add(path.slice(1));
    });
    return scripts;
  }

  const mark = '?app=flipper&billing=play';
  const locked = 'tour-du-monde';
  for (const [twa, query] of [[false, ''], [false, mark], [true, '?app=flipper']]) {
    const context = await phone('fr-CA', twa);
    const page = await context.newPage();
    const scripts = downloadedScripts(page);
    await choose(page, query, locked);
    await play(page);
    assert(scripts.size > 0, 'No downloaded scripts were checked');
    for (const path of scripts) {
      assert.doesNotMatch(readFileSync(join(outDir, path), 'utf8'), /flipper_all_tables|getDigitalGoodsService|https:\/\/play\.google\.com\/billing|Unlock eight more tables for/, path);
    }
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
    const withoutCode = await phone('fr-CA', true);
    const lockedPage = await withoutCode.newPage();
    lockedPage.on('pageerror', error => console.error(error));
    lockedPage.on('console', message => { if (message.type() === 'error') console.error(message.text()); });
    await lockedPage.goto(base + mark + '#/parents');
    const settings = lockedPage.locator('main.parents');
    await expect(settings.getByRole('heading', { name: 'Réglages des parents' })).toBeVisible({ timeout: 25_000 });
    const question = settings.locator('.unlock .problem');
    const match = /Multipliez (\d+) par (\d+), puis (ajoutez|retirez) (\d+)/.exec(await question.innerText());
    assert(match, 'Could not read the arithmetic question');
    await lockedPage.screenshot({ path: 'tmp/android/flipper-parent-settings-fr.png' });
    const answer = Number(match[1]) * Number(match[2]) + (match[3] === 'ajoutez' ? 1 : -1) * Number(match[4]);
    await lockedPage.locator('.unlock input').fill(String(answer));
    await lockedPage.locator('.unlock button[type=submit]').tap();
    await expect(lockedPage.getByRole('heading', { name: 'En ce moment' })).toBeVisible();
    await expect(lockedPage.getByLabel('Code à 4 chiffres, à la place du calcul')).toHaveCount(0);
    const stillLocked = await choose(lockedPage, mark, locked);
    await expect(stillLocked.getByText('Cette table est verrouillée dans l’application.')).toBeVisible();
    await expect(stillLocked.getByRole('button', { name: 'Pour les parents' })).toHaveCount(0);
    await withoutCode.close();

    for (const [lang, locale, label, note] of [
      ['fr', 'fr-CA', 'Pour les parents', 'Cette table est verrouillée dans l’application.'],
      ['en', 'en-CA', 'For parents', 'This table is locked in the app.'],
    ]) {
      const context = await phone(locale, true);
      await context.addInitScript(() => {
        if (!localStorage.getItem('stp-games.learning')) {
          localStorage.setItem('stp-games.learning', JSON.stringify({ version: 1, settings: { code: '2468' } }));
        }
      });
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
        await fixture(page, { reply: true });
        await chooser.getByRole('button', { name: label }).tap();
        const dialog = page.getByRole('dialog');
        const buy = dialog.getByRole('button', { name: /ouvrir les huit autres tables/i });
        await expect(buy).toHaveCount(0);
        const code = dialog.locator('input[type=password]');
        await expect(code).toBeVisible();
        await page.screenshot({ path: 'tmp/android/flipper-parent-code-fr.png' });
        await code.fill('1357');
        await dialog.locator('button[type=submit]').tap();
        await expect(buy).toHaveCount(0);
        assert.equal(await page.evaluate(() => window.googlePlayFixture.requests), 0);
        await dialog.locator('input[type=password]').fill('2468');
        await expect(dialog.locator('button[type=submit]')).toBeEnabled({ timeout: 10_000 });
        await dialog.locator('button[type=submit]').tap();
        await expect(buy).toBeEnabled();
        await buy.tap();
        await expect(buy).toBeEnabled();
        assert.equal(await page.evaluate(key => localStorage.getItem(key), CACHE), null);
        await fixture(page, { charge: 'pending' });
        await buy.tap();
        await expect(dialog.getByRole('status')).toContainText('après confirmation');
        await expect(buy).toBeDisabled();
        assert.equal(await page.evaluate(() => window.googlePlayFixture.requests), 2);
        await dialog.getByRole('button', { name: 'Fermer' }).tap();
        await expect(page.locator('dialog.flipper-purchase')).toHaveCount(0);
        await chooser.getByRole('button', { name: label }).tap();
        await dialog.locator('input[type=password]').fill('2468');
        await dialog.locator('button[type=submit]').tap();
        await expect(buy).toBeDisabled();
        await fixture(page, { pending: false, owned: true });
        await dialog.getByRole('button', { name: 'Restaurer l’achat' }).tap();
        await expect(dialog).toHaveCount(0);
        await expect(chooser.getByText(note)).toHaveCount(0);
        assert.equal(await page.evaluate(key => localStorage.getItem(key), CACHE), 'true');
        await choose(page, mark, locked);
        await expect(chooser.getByText(note)).toHaveCount(0);
        await fixture(page, { reply: true });
        await page.evaluate(() => window.dispatchEvent(new Event('online')));
        await expect(chooser.getByText(note)).toBeVisible();
        assert.equal(await page.evaluate(key => localStorage.getItem(key), CACHE), null);
        // The reload leaves the start screen's tap guard active even after the table is relocked.
        await page.evaluate(delay => new Promise(resolve => {
          requestAnimationFrame(() => setTimeout(resolve, delay));
        }), SETTLE_MS + 20);
        await chooser.getByRole('button', { name: label }).tap();
        await dialog.locator('input[type=password]').fill('2468');
        await dialog.locator('button[type=submit]').tap();
        // Let the check on opening finish before Play makes ownership available to Restore.
        await expect(buy).toBeEnabled();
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
    console.log('Enabled Flipper locks, parent code, cancelled and pending checkout, restore, persistence, refund and free play passed');
  }
} finally {
  await browser?.close();
  server.httpServer.closeAllConnections();
  await new Promise(resolve => server.httpServer.close(resolve));
}
