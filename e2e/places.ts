// The places of the words of a page. Used by language.spec.ts and words.spec.ts.
import type { Page } from '@playwright/test';

/** A phone of the smallest size. */
export const smallest = { viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };

/** The words that go past the screen or past their own place, sideways or behind an edge that hides them. */
export const cut = (page: Page) => page.evaluate(() => {
  const wrong = new Set<string>();
  const wide = document.documentElement.scrollWidth;
  if (wide > window.innerWidth) wrong.add(`the page is ${wide} px wide`);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const own = node.parentElement!;
    // For screen readers only.
    if (!node.textContent!.trim() || !own.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || own.closest('.visually-hidden, script, style') || own.getBoundingClientRect().width === 1) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rows = [...range.getClientRects()].filter(({ width }) => width > 0);
    const say = (what: string) => wrong.add(`${node!.textContent!.trim()}: ${what}`);
    let near = true; // until the first ancestor with a box of its own
    for (let around: Element | null = own; around && around !== document.documentElement; around = around.parentElement) {
      const { display, overflowX, overflowY } = getComputedStyle(around);
      if (display === 'inline' || display === 'contents') continue;
      const box = around.getBoundingClientRect();
      if ((near || overflowX !== 'visible') && rows.some(({ left, right }) => left < box.left - 1 || right > box.right + 1)) {
        // A row that slides under the finger.
        if (!/auto|scroll/.test(overflowX)) say(`sticks out of its ${around.className || around.tagName}`);
        break;
      }
      if (/hidden|clip/.test(overflowY) && rows.some(({ top, bottom }) => top < box.top - 3 || bottom > box.bottom + 3)) say(`hidden by its ${around.className || around.tagName}`);
      near = false;
    }
  }
  return [...wrong];
});
