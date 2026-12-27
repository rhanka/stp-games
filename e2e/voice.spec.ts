// The paper of the voice in a real browser, on a tablet: the words are whole, beside or above all that is touched.
import { Driver, settled } from './driver';
import { expect, test } from './fixtures';
import { servedPath, voices } from '../src/voice/hop';
import type { Page } from '@playwright/test';

test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true });

/** In units of the game, from layout.ts: the thought with its arrow, then the rail, the pieces and the buttons. */
const TOUCHED = [{ x: 47, y: 57, width: 129, height: 102 }, { x: 0, y: 262, width: 336, height: 232 }];
const SCREENS = [[1180, 820], [1920, 1080], [1024, 768], [800, 1280]] as const;

async function deviceVoice(page: Page, lang: string) {
  await page.addInitScript((language) => {
    let spoken = 0;
    speechSynthesis.getVoices = () => [{ lang: language, name: 'Test', voiceURI: 'test', localService: true, default: true }];
    // Chromium's native setter only accepts voices from the operating system.
    window.SpeechSynthesisUtterance = class extends SpeechSynthesisUtterance {
      constructor(text?: string) {
        super(text);
        Object.defineProperty(this, 'voice', { value: null, writable: true });
      }
    };
    speechSynthesis.speak = (utterance) => {
      document.documentElement.dataset.deviceSpeech = `${++spoken}/${utterance.lang}/${utterance.rate}`;
    };
  }, lang);
}

test('the paper of the voice is readable on a tablet, over nothing that is touched', async ({ page }) => {
  const driver = new Driver(page, 'phone', 'ecris-et-hop', '2D');
  await driver.openFromCatalogue();
  await driver.start();
  const paper = page.locator('.g-paper');
  for (const [width, height] of SCREENS) {
    await page.setViewportSize({ width, height });
    const look = () => page.evaluate((touched) => {
      const element = document.querySelector('.g-paper')!;
      const { left, top, right, bottom, width } = element.getBoundingClientRect();
      const board = document.querySelector('.board')!.getBoundingClientRect();
      const unit = board.width / 336;
      const over = touched.filter(({ x, y, width, height }) => left < board.left + (x + width) * unit && right > board.left + x * unit
        && top < board.top + (y + height) * unit && bottom + 4 > board.top + y * unit).length;
      const whole = left >= 0 && right <= innerWidth && bottom <= innerHeight && element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight;
      return { over, whole, wide: width >= 200 };
    }, TOUCHED);
    await expect.poll(look, { message: `${width} x ${height}` }).toEqual({ over: 0, whole: true, wide: true });
  }
  await paper.tap();
  await expect(paper).toBeHidden();
});

test.describe('French recordings', () => {
  // Route the missing clip at the browser boundary. The worker's network path is covered in src/pwa/sw.test.ts.
  test.use({ serviceWorkers: 'block', networkErrors: /\/assets\/voice\/ecris-et-hop\/fr\/v1\/[^/]+\.mp3/ });

  test('Écouter plays the shipped MP3 and falls back to the device when a clip returns 404', async ({ page }) => {
    const requested: string[] = [];
    let missing = false;
    await page.route(`**/${servedPath}/*.mp3`, async (route) => {
      requested.push(route.request().url());
      if (missing) await route.fulfill({ status: 404 });
      else await route.continue();
    });
    await deviceVoice(page, 'fr-FR');
    await page.addInitScript(() => {
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = async function () {
        await play.call(this);
        document.documentElement.dataset.voicePlayback = `${this.playbackRate}/${this.preservesPitch}`;
        window.addEventListener('test-media-pause', () => {
          const watch = new MutationObserver(() => {
            if (this.hasAttribute('src')) return;
            watch.disconnect();
            document.documentElement.dataset.recordingStopped = 'true';
          });
          watch.observe(this, { attributes: true, attributeFilter: ['src'] });
          this.pause();
        }, { once: true });
      };
    });

    const driver = new Driver(page, 'phone', 'ecris-et-hop', '2D');
    await driver.openFromCatalogue();
    await expect(page.getByLabel('Voix française')).toHaveAccessibleDescription('Voix de synthèse. Les enregistrements sont disponibles en ligne.');
    await page.getByLabel('Voix française').selectOption('lea');
    await page.getByLabel('Vitesse de lecture').selectOption('1.25');
    await driver.start();
    expect(requested).toEqual([]);
    const listen = page.getByRole('button', { name: 'Écouter', exact: true });
    const responseForClip = page.waitForResponse((response) => response.url().includes(`/${servedPath}/`));
    await listen.click();
    const response = await responseForClip;
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toBe('audio/mpeg');
    await expect(page.locator('html')).toHaveAttribute('data-voice-playback', '1.25/true');
    expect(response.url()).toContain(`/${servedPath}/voxtral-mini-tts-3-1-${voices.lea}-`);
    const speechBeforePause = await page.locator('html').getAttribute('data-device-speech');
    await page.evaluate(() => window.dispatchEvent(new Event('test-media-pause')));
    await expect(page.locator('html')).toHaveAttribute('data-recording-stopped', 'true');
    expect(await page.locator('html').getAttribute('data-device-speech')).toBe(speechBeforePause);

    missing = true;
    const notFound = page.waitForResponse((response) => response.url().includes(`/${servedPath}/`) && response.status() === 404);
    await listen.click();
    await notFound;
    await expect(page.locator('html')).not.toHaveAttribute('data-device-speech', speechBeforePause ?? '');
    await expect(page.locator('html')).toHaveAttribute('data-device-speech', /^\d+\/fr-FR\//);
  });
});

test.describe('English', () => {
  test.use({ locale: 'en-CA' });

  test('offers reading speed in the game settings and pause dialog', async ({ page }) => {
    const recordings: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes(`/${servedPath}/`)) recordings.push(request.url());
    });
    await deviceVoice(page, 'en-CA');
    await page.goto('./#/jeu/ecris-et-hop');
    const speed = page.getByLabel('Reading speed');
    await expect(speed).toBeVisible();
    await expect(page.getByLabel('French voice')).toHaveCount(0);
    await speed.selectOption('1.25');
    await settled(page);
    await page.getByRole('button', { name: 'Play', exact: true }).tap();
    const before = await page.locator('html').getAttribute('data-device-speech');
    await page.getByRole('button', { name: 'Listen', exact: true }).tap();
    await expect(page.locator('html')).not.toHaveAttribute('data-device-speech', before ?? '');
    await expect(page.locator('html')).toHaveAttribute('data-device-speech', /^\d+\/en-CA\//);
    expect(recordings).toEqual([]);
    await page.getByRole('button', { name: 'Pause', exact: true }).tap();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Reading speed')).toHaveValue('1.25');
    await expect(dialog.getByLabel('French voice')).toHaveCount(0);
    await expect(dialog.getByText('synthetic voice', { exact: true })).toHaveCount(0);
  });
});
