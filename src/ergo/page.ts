/**
 * Finds the defects of what the shell shows around the canvas, on the real page: texts and controls of HTML.
 * `readPage` needs a DOM; the rules below it are pure. docs/ERGONOMICS.md describes them and their limits.
 */
import { type Defect, LIMITS, MESSAGE_ROOM } from './check';
import type { Box } from './shapes';

export interface PageText {
  value: string;
  /** Font size and positions in CSS px. */
  size: number;
  box: Box;
  /** The part that its containers leave visible. */
  visible: Box;
}

export interface PageTarget {
  name: string;
  box: Box;
}

export interface PageContent {
  texts: PageText[];
  targets: PageTarget[];
  status: string | null;
  end: string | null;
}

const TARGETS = 'a[href], button, summary, select, textarea, label:has(input), input:not(label input)';
/** What the debugger adds, what is only for screen readers, and what an open panel makes inert. */
const IGNORED = '[inert], .ergo-panel, .ergo-marks, .visually-hidden, [aria-hidden="true"], canvas, script, style, option';

const toBox = ({ left, top, right, bottom }: Box): Box => ({ left, top, right, bottom });

/** Reads the texts and the controls of the page as they are laid out now. */
export function readPage(root: Element = document.body): PageContent {
  const texts: PageText[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement!;
    if (!node.textContent!.trim() || parent.closest(IGNORED) || !parent.checkVisibility({ visibilityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = toBox(range.getBoundingClientRect());
    if (box.right - box.left < 1 || box.bottom - box.top < 1) continue;
    const visible = { ...box };
    // The page itself, the pause panel and the end of a round scroll: what is outside of them is only further down.
    for (let element: Element | null = parent; element && element !== document.body && !element.matches('.g-panel, .end'); element = element.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(element);
      const place = element.getBoundingClientRect();
      if (overflowX !== 'visible') {
        visible.left = Math.max(visible.left, place.left);
        visible.right = Math.min(visible.right, place.right);
      }
      if (overflowY !== 'visible') {
        visible.top = Math.max(visible.top, place.top);
        visible.bottom = Math.min(visible.bottom, place.bottom);
      }
    }
    texts.push({ value: node.textContent!.replace(/\s+/g, ' ').trim(), size: parseFloat(getComputedStyle(parent).fontSize), box, visible });
  }
  const targets = [...root.querySelectorAll(TARGETS)]
    .filter((element) => !element.closest(IGNORED) && element.checkVisibility({ visibilityProperty: true }))
    .map((element) => ({ name: (element.getAttribute('aria-label') ?? element.textContent ?? '').replace(/\s+/g, ' ').trim(), box: toBox(element.getBoundingClientRect()) }))
    .filter(({ box }) => box.right > box.left && box.bottom > box.top);
  const textOf = (selector: string) => document.querySelector(selector)?.textContent ?? null;
  return { texts, targets, status: textOf('.status'), end: textOf('#end-message') };
}

const round = (value: number) => Math.round(value * 10) / 10;
const defect = (kind: Defect['kind'], text: string, box: Box, detail: string): Defect => ({
  kind, text, detail, x: round(box.left), y: round(box.top), width: round(box.right - box.left), height: round(box.bottom - box.top),
});
const sentences = (text: string | null) => (text ?? '').toLowerCase().split(/[.!?…]+(?:\s|$)/).map((part) => part.trim()).filter((part) => part.includes(' '));

export function inspectPage({ texts, targets, status, end }: PageContent): Defect[] {
  const defects: Defect[] = [];
  for (const { value, size, box, visible } of texts) {
    if (size < LIMITS.textSize - 0.01) defects.push(defect('small', value, box, `${size.toFixed(1)} px, minimum ${LIMITS.textSize} px, on the page`));
    // A line box is taller than its letters: a loss of two pixels at its top or bottom hides nothing.
    const across = box.right - box.left - Math.max(0, visible.right - visible.left);
    const down = box.bottom - box.top - Math.max(0, visible.bottom - visible.top);
    if (across > 1 || down > 2) defects.push(defect('cut', value, box, `${Math.max(across, down).toFixed(1)} px hidden by its container`));
  }
  for (const [i, a] of texts.entries()) {
    for (const b of texts.slice(i + 1)) {
      const width = Math.min(a.visible.right, b.visible.right) - Math.max(a.visible.left, b.visible.left);
      const height = Math.min(a.visible.bottom, b.visible.bottom) - Math.max(a.visible.top, b.visible.top);
      if (width > 1 && height > 2) defects.push(defect('covered', a.value, a.box, `« ${b.value} », ${Math.round(width * height)} px², on the page`));
    }
  }
  for (const { name, box } of targets) {
    const side = Math.min(box.right - box.left, box.bottom - box.top);
    // Half a pixel of rounding.
    if (side < LIMITS.target - 0.5) defects.push(defect('target', name, box, `${side.toFixed(1)} px, minimum ${LIMITS.target} px`));
  }
  const said = sentences(status);
  const twice = sentences(end).find((part) => said.includes(part));
  if (twice) defects.push(defect('duplicate', end!, { left: 0, top: 0, right: 0, bottom: 0 }, `the end panel repeats the status: ${status}`));
  return defects;
}

export interface Size {
  width: number;
  height: number;
}

/** Null while the board keeps more than LIMITS.endArea of its surface at the end of a round. */
export function boardShrink(before: Size, after: Size): Defect | null {
  const share = (after.width * after.height) / (before.width * before.height);
  if (!(share <= LIMITS.endArea)) return null;
  const size = ({ width, height }: Size) => `${Math.round(width)} x ${Math.round(height)}`;
  return {
    kind: 'shrink', text: 'board at the end of the round', x: 0, y: 0, width: round(after.width), height: round(after.height),
    detail: `${Math.round(share * 100)} % of its surface, from ${size(before)} to ${size(after)} CSS px`,
  };
}

/** Size of the board once fitted in its stage, as src/shell/GameCanvas.tsx does it. */
export function fitted(stage: Size, view: Size): Size {
  const scale = Math.max(0, Math.min(stage.width / view.width, stage.height / view.height));
  return { width: view.width * scale, height: view.height * scale };
}

/**
 * Board that the end of a round would leave, for a game whose end is not reached: puts the end panel of src/shell/EndPanel.tsx in the page,
 * measures, and removes it before anything is painted. The panel lies over the board, which must keep its size.
 */
export function endBoard(view: Size): Size | null {
  const body = document.querySelector('.play-body');
  const stage = document.querySelector('.stage');
  if (!body || !stage) return null;
  const panel = document.createElement('section');
  panel.className = 'end';
  const title = document.createElement('h2');
  title.textContent = 'Partie terminée';
  const message = document.createElement('p');
  message.textContent = 'La partie est terminée.';
  const actions = document.createElement('div');
  actions.className = 'end-dock';
  const button = document.createElement('span');
  button.className = 'g-play';
  button.textContent = 'Rejouer';
  actions.append(button);
  panel.append(title, message, actions);
  body.append(panel);
  try {
    const { clientWidth: width, clientHeight: height } = stage;
    return fitted({ width, height: height > width ? height - MESSAGE_ROOM : height }, view);
  } finally {
    panel.remove();
  }
}
