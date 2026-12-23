/** What a person sees with `?debug=ergo`. It lies over the game, takes no pointer but on its own panel, and never the focus. */
import { type Defect, type DefectKind, TO_REVIEW } from './check';
import type { FrameReport } from './ergo';

const LABELS: Record<DefectKind, string> = {
  covered: 'Texte caché',
  crossing: 'Texte qui déborde',
  overlap: 'Texte sur une autre forme',
  padding: 'Marge trop faible',
  outside: 'Texte coupé par le bord',
  small: 'Texte trop petit',
  contrast: 'Contraste du texte',
  duplicate: 'Déjà affiché par la page',
  cut: 'Texte coupé',
  target: 'Commande trop petite',
  shrink: 'Plateau trop réduit à la fin',
  offscreen: 'Texte hors de la vue (à vérifier)',
  'shape-contrast': 'Contraste de la forme (à vérifier)',
  'canvas-target': 'Zone à toucher trop petite (à vérifier)',
};

const REFRESH = 500; // ms
const TOUCH = 44; // CSS px
const RED = '#d6002a';
const AMBER = '#a85a00';
const BLUE = '#0a62d0';

const STYLE = `
.ergo-marks { position: fixed; z-index: 2147483646; pointer-events: none; }
.ergo-panel { position: fixed; z-index: 2147483647; top: 4px; left: 4px; max-width: min(22rem, calc(100vw - 8px));
  font: 13px/1.35 system-ui, sans-serif; color: #111; background: #fff; border: 2px solid ${RED}; border-radius: 6px; }
.ergo-panel summary { padding: 4px 8px; cursor: pointer; font-weight: 700; }
.ergo-panel div { padding: 0 8px 8px; }
.ergo-panel button { min-height: 44px; padding: 0 12px; font: inherit; color: #111; background: #eee; border: 1px solid #555; border-radius: 6px; }
.ergo-panel label { display: flex; align-items: center; gap: 6px; min-height: 44px; }
.ergo-panel ol { max-height: 40vh; margin: 8px 0 0; padding-left: 2em; overflow: auto; }
.ergo-panel textarea { width: 100%; height: 6em; margin-top: 8px; }`;

export function createOverlay(report: () => FrameReport | null): { remove(): void } {
  const add = <K extends keyof HTMLElementTagNameMap>(parent: Element, tag: K, text = '') => {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
    return element;
  };
  // Not a style element: the Content-Security-Policy of the site refuses inline styles.
  const style = new CSSStyleSheet();
  style.replaceSync(STYLE);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, style];
  const marks = add(document.body, 'canvas');
  marks.className = 'ergo-marks';
  marks.setAttribute('aria-hidden', 'true');
  const panel = add(document.body, 'details');
  panel.className = 'ergo-panel';
  const summary = add(panel, 'summary');
  const body = add(panel, 'div');
  const copy = add(body, 'button', 'Copier le rapport');
  copy.type = 'button';
  const gridLabel = add(body, 'label');
  const grid = add(gridLabel, 'input');
  grid.type = 'checkbox';
  grid.checked = true;
  gridLabel.append('Grille tactile de 44 px');
  const list = add(body, 'ol');
  // The canvas of the game keeps the focus, so the keyboard still plays after a click on the panel.
  panel.addEventListener('mousedown', (event) => {
    if (!(event.target instanceof HTMLTextAreaElement)) event.preventDefault();
  });

  copy.addEventListener('click', async () => {
    const text = JSON.stringify(report(), null, 2);
    body.querySelector('textarea')?.remove();
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = 'Rapport copié';
    } catch {
      copy.textContent = 'Rapport à copier ci-dessous';
      const area = add(body, 'textarea');
      area.readOnly = true;
      area.value = text;
    }
    setTimeout(() => {
      copy.textContent = 'Copier le rapport';
    }, 3000);
  });

  const refresh = () => {
    const current = report();
    const canvas = document.querySelector('.stage canvas');
    marks.hidden = !current || !canvas;
    if (!current || !canvas) {
      summary.textContent = 'Ergo : lancez un jeu';
      list.replaceChildren();
      return;
    }
    const defects = [...current.defects].sort((a, b) => Number(TO_REVIEW.has(a.kind)) - Number(TO_REVIEW.has(b.kind)));
    // Short: at 360 px it must not reach the pause button.
    summary.textContent = `Ergo : ${defects.filter(({ kind }) => !TO_REVIEW.has(kind)).length} défaut(s)`;
    list.replaceChildren(...defects.map((defect) => {
      const item = document.createElement('li');
      item.textContent = `${LABELS[defect.kind]} : « ${defect.text} », ${defect.detail} (x ${defect.x}, y ${defect.y})`;
      return item;
    }));
    drawMarks(marks, canvas.getBoundingClientRect(), current, defects, grid.checked);
  };
  grid.addEventListener('change', refresh);
  refresh();
  const timer = setInterval(refresh, REFRESH);
  return {
    remove() {
      clearInterval(timer);
      document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => sheet !== style);
      for (const element of [marks, panel]) element.remove();
    },
  };
}

function drawMarks(marks: HTMLCanvasElement, place: DOMRect, report: FrameReport, defects: readonly Defect[], grid: boolean) {
  const ratio = window.devicePixelRatio || 1;
  marks.style.left = `${place.left}px`;
  marks.style.top = `${place.top}px`;
  marks.style.width = `${place.width}px`;
  marks.style.height = `${place.height}px`;
  marks.width = Math.round(place.width * ratio); // also clears it
  marks.height = Math.round(place.height * ratio);
  const context = marks.getContext('2d')!;
  context.scale(ratio, ratio);
  if (grid) {
    context.strokeStyle = 'rgba(128, 128, 128, 0.45)';
    context.beginPath();
    for (let x = TOUCH; x < place.width; x += TOUCH) {
      context.moveTo(x, 0);
      context.lineTo(x, place.height);
    }
    for (let y = TOUCH; y < place.height; y += TOUCH) {
      context.moveTo(0, y);
      context.lineTo(place.width, y);
    }
    context.stroke();
  }

  const { scale } = report;
  context.lineWidth = 1;
  context.strokeStyle = BLUE;
  for (const { box } of report.texts) {
    context.strokeRect(box.left * scale, box.top * scale, (box.right - box.left) * scale, (box.bottom - box.top) * scale);
  }

  // Several reasons for the same text are stacked above it.
  const stacked = new Map<string, number>();
  context.font = '700 10px system-ui, sans-serif';
  context.textBaseline = 'top';
  for (const { kind, detail, x, y, width, height } of defects) {
    const color = TO_REVIEW.has(kind) ? AMBER : RED;
    context.lineWidth = 2;
    context.strokeStyle = color;
    context.strokeRect(x * scale - 1, y * scale - 1, width * scale + 2, height * scale + 2);
    const key = `${x} ${y}`;
    const row = stacked.get(key) ?? 0;
    stacked.set(key, row + 1);
    const reason = `${LABELS[kind]} : ${detail}`;
    const long = context.measureText(reason).width + 4;
    const left = Math.max(0, Math.min(x * scale - 2, place.width - long));
    const above = y * scale - 15 - row * 12;
    const top = above >= 0 ? above : (y + height) * scale + 3 + row * 12;
    context.fillStyle = color;
    context.fillRect(left, top, long, 12);
    context.fillStyle = '#fff';
    context.fillText(reason, left + 2, top + 1);
  }
}
