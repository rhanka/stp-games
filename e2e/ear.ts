// Listens to a page for the tests: what goes to the loudspeakers is measured, as nobody hears it.
import type { Page } from '@playwright/test';

/** What was heard during about 90 ms. `level` is in decibels under full scale. */
export interface Heard { at: number; level: number; peak: number }

declare global {
  interface Window {
    ear: { contexts: AudioContext[]; heard: Heard[] };
  }
}

export const EVERY = 50;
/** Decibels: nothing at all. */
export const SILENCE = -120;

/** To call before the page is opened. */
export async function listen(page: Page) {
  await page.addInitScript(({ every, silence }) => {
    const ear: Window['ear'] = (window.ear = { contexts: [], heard: [] });
    const connect = AudioNode.prototype.connect as (this: AudioNode, ...to: unknown[]) => unknown;
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options);
        ear.contexts.push(this);
        const analyser = this.createAnalyser();
        analyser.fftSize = 4096;
        const samples = new Float32Array(analyser.fftSize);
        AudioNode.prototype.connect = function (this: AudioNode, ...to: unknown[]) {
          if (to[0] === analyser.context.destination) connect.call(this, analyser);
          return connect.apply(this, to);
        } as AudioNode['connect'];
        setInterval(() => {
          // A context at rest gives its last samples for ever.
          if (this.state === 'running') analyser.getFloatTimeDomainData(samples);
          else samples.fill(0);
          let peak = 0;
          let sum = 0;
          for (const value of samples) {
            peak = Math.max(peak, Math.abs(value));
            sum += value * value;
          }
          ear.heard.push({ at: performance.now(), peak, level: Math.max(silence, 10 * Math.log10(sum / samples.length + 1e-15)) });
        }, every);
      }
    };
  }, { every: EVERY, silence: SILENCE });
}

/** What is heard from now on, for some seconds: the mean level and the highest peak. */
export async function hear(page: Page, seconds: number): Promise<{ level: number; peak: number; states: string[] }> {
  const from = await page.evaluate(() => performance.now());
  await page.waitForTimeout(seconds * 1000);
  return page.evaluate((start) => {
    const heard = window.ear.heard.filter(({ at }) => at >= start);
    const power = heard.reduce((sum, { level }) => sum + 10 ** (level / 10), 0) / Math.max(1, heard.length);
    return { level: 10 * Math.log10(power + 1e-12), peak: Math.max(0, ...heard.map(({ peak }) => peak)), states: window.ear.contexts.map(({ state }) => state) };
  }, from);
}
