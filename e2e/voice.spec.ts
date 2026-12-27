// The paper of the voice in a real browser, on a tablet: the words are whole, beside or above all that is touched.
import { Driver, settled } from './driver';
import { expect, test } from './fixtures';

test.use({ viewport: { width: 1180, height: 820 }, hasTouch: true });

/** In units of the game, from layout.ts: the thought with its arrow, then the rail, the pieces and the buttons. */
const TOUCHED = [{ x: 47, y: 57, width: 129, height: 102 }, { x: 0, y: 262, width: 336, height: 232 }];
const SCREENS = [[1180, 820], [1920, 1080], [1024, 768], [800, 1280]] as const;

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

test('Listen plays the selected French recording at the selected speed and stops quietly on media pause', async ({ page }) => {
  const requested: string[] = [];
  // Silence encoded as PCM WAVE for the browser's media pipeline.
  const frames = Buffer.alloc(64_000);
  const header = Buffer.from('524946460000000057415645666d74201000000001000100401f0000803e0000020010006461746100000000', 'hex');
  header.writeUInt32LE(36 + frames.length, 4);
  header.writeUInt32LE(frames.length, 40);
  const silence = Buffer.concat([header, frames]);
  await page.route('**/voice/ecris-et-hop/fr/v1/*.mp3', async (route) => {
    requested.push(new URL(route.request().url()).pathname);
    await route.fulfill({ contentType: 'audio/wav', body: silence });
  });
  await page.addInitScript(() => {
    let spoken = 0;
    speechSynthesis.getVoices = () => [{ lang: 'fr-FR', name: 'Test', voiceURI: 'test', localService: true, default: true }];
    speechSynthesis.speak = () => { document.documentElement.dataset.deviceSpeech = String(++spoken); };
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
  await expect(page.getByText('voix de synthèse', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Voix française')).toHaveAccessibleDescription('voix de synthèse');
  await page.getByLabel('Voix française').selectOption('lea');
  await page.getByLabel('Vitesse de lecture').selectOption('1.25');
  await driver.start();
  expect(requested).toEqual([]);
  await page.getByRole('button', { name: 'Écouter', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-voice-playback', '1.25/true');
  expect(requested[0]).toMatch(/\/voice\/ecris-et-hop\/fr\/v1\/voxtral-mini-tts-3-1-01a151d2-8c29-766d-9ca2-30f33707cef6-[a-z0-9]+\.mp3$/);
  const speechBeforePause = await page.locator('html').getAttribute('data-device-speech');
  await page.evaluate(() => window.dispatchEvent(new Event('test-media-pause')));
  await expect(page.locator('html')).toHaveAttribute('data-recording-stopped', 'true');
  expect(await page.locator('html').getAttribute('data-device-speech')).toBe(speechBeforePause);
});

test.describe('English', () => {
  test.use({ locale: 'en-CA' });

  test('offers reading speed in the game settings and pause dialog', async ({ page }) => {
    await page.goto('./#/jeu/ecris-et-hop');
    const speed = page.getByLabel('Reading speed');
    await expect(speed).toBeVisible();
    await expect(page.getByLabel('French voice')).toHaveCount(0);
    await speed.selectOption('1.25');
    await settled(page);
    await page.getByRole('button', { name: 'Play', exact: true }).tap();
    await page.getByRole('button', { name: 'Pause', exact: true }).tap();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Reading speed')).toHaveValue('1.25');
    await expect(dialog.getByLabel('French voice')).toHaveCount(0);
    await expect(dialog.getByText('synthetic voice', { exact: true })).toHaveCount(0);
  });
});
