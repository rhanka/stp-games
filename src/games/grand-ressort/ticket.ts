/**
 * Shared layout and 2D canvas rendering for Lot 1 ticket imagery:
 * - First ticket banner at entry to 1.1 (with persistent punch hole if already earned and Beat 1 line),
 * - Small embossed punch badge beside the spring gauge on re-entry,
 * - Stable receipt at exit Z (punched ticket, optional gold scalloped edge, stats, honours and Finish button).
 * Uses measured CSS pixel bounds so rendering and hit-testing always share the exact same rectangles.
 */
import type { GameShape, Rect } from '../../core/contract';
import { tied } from '../../core/words';
import type { Color, Renderer } from '../../gl/types';
import type { Window } from './flat';
import type { ReceiptState } from './rules';
import { INK } from './theme';

const faint = (color: Color, alpha: number): Color => [color[0], color[1], color[2], alpha];

export interface ReceiptLayout {
  readonly card: Rect;
  readonly stub: Rect;
  readonly button: Rect;
  readonly fontBody: number;
  readonly fontTitle: number;
  readonly compact: boolean;
}

/** Computes receipt rectangles in logical units from CSS pixel budgets (at least 48 CSS px tall button, 12 CSS px margins). */
export function receiptLayout(view: Pick<Window, 'width' | 'height'>, shape: Pick<GameShape, 'wide' | 'over'>, pixels = 1): ReceiptLayout {
  const px = Math.max(0.5, pixels);
  const u = (css: number) => css / px;
  const marginX = u(12);
  const topSafe = shape.wide ? Math.max(shape.over.left, shape.over.right, u(16)) : u(44);
  const bottomSafe = u(16);
  const usableW = Math.max(u(260), view.width - marginX * 2);
  const usableH = Math.max(u(210), view.height - topSafe - bottomSafe);
  const compact = usableH * px < 288;

  const cardW = Math.min(usableW, u(compact ? 420 : 336));
  const cardH = Math.min(usableH, u(compact ? 228 : 344));
  const cardX = (view.width - cardW) / 2;
  const cardY = topSafe + (usableH - cardH) / 2;

  const pad = u(14);
  const btnH = u(48);
  const btnW = Math.min(cardW - pad * 2, Math.max(u(168), cardW * 0.62));
  const button: Rect = {
    x: cardX + (cardW - btnW) / 2,
    y: cardY + cardH - pad - btnH,
    width: btnW,
    height: btnH,
  };

  const stubH = compact ? u(54) : u(88);
  const stubW = Math.min(cardW - pad * 2, u(240));
  const stub: Rect = {
    x: cardX + (cardW - stubW) / 2,
    y: cardY + pad + u(compact ? 24 : 30),
    width: stubW,
    height: stubH,
  };

  return {
    card: { x: cardX, y: cardY, width: cardW, height: cardH },
    stub,
    button,
    fontTitle: u(compact ? 16 : 18),
    fontBody: u(15),
    compact,
  };
}

/** Word-wraps text cleanly within `maxWidth`, tying French punctuation first so no line starts with `: ; ! ? »`. */
export function wrapLines(r: Renderer, text: string, size: number, maxWidth: number, weight: 'normal' | 'bold' = 'normal'): string[] {
  const words = tied(text).split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (!current || r.measureText(candidate, size, { weight }) <= maxWidth) current = candidate;
    else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/** Draws a miniature folded ticket with a circular punch hole (when punched) and scalloped gold rim (when gold). */
function drawTicketStub(
  r: Renderer, rect: Rect, label: string, punched: boolean, gold: boolean, punchAnim: number, fontSize: number,
): void {
  const { x, y, width, height } = rect;
  const rad = Math.min(height * 0.14, 10);
  // Subtle wood shadow + ivory paper body.
  r.rect(x + 2, y + 3, width, height, faint(INK.eye, 0.35), { radius: rad });
  r.rect(x, y, width, height, INK.face, { radius: rad });
  r.rect(x, y, width, height, gold ? INK.brass : INK.body, { radius: rad, stroke: gold ? 3 : 2 });
  // Scalloped gold edge along top and bottom when gold earned.
  if (gold) {
    const count = 8;
    for (let i = 1; i < count; i++) {
      const sx = x + (width * i) / count;
      r.circle(sx, y + 1, 3.2, INK.piece);
      r.circle(sx, y + height - 1, 3.2, INK.piece);
    }
  }
  // Perforated fold line dividing ticket body from stub.
  const tearX = x + width * 0.68;
  for (let dy = 6; dy < height - 6; dy += 8) {
    r.line(tearX, y + dy, tearX, y + Math.min(height - 6, dy + 4), 1.5, INK.body);
  }
  // Ticket number & tiny snail spiral emblem on the left side.
  const emblemX = x + width * 0.19;
  const emblemY = y + height * 0.52;
  const radius = Math.min(height * 0.24, 15);
  r.circle(emblemX, emblemY, radius, INK.sand);
  r.circle(emblemX, emblemY, radius * 0.68, INK.body, { stroke: 1.5 });
  r.circle(emblemX, emblemY, radius * 0.3, INK.eye);
  r.text(label, x + width * 0.44, y + height * 0.52, fontSize, INK.eye, { align: 'center', weight: 'bold' });

  // Punch hole on the right stub.
  const holeX = x + width * 0.84;
  const holeY = y + height * 0.5;
  const holeR = Math.min(height * 0.2, 12);
  if (punched) {
    const scale = Math.max(0.2, Math.min(1, punchAnim));
    r.circle(holeX, holeY, holeR * scale + 2, INK.brass);
    r.circle(holeX, holeY, holeR * scale, INK.eye);
    if (punchAnim < 1) {
      // Descending brass punch ring during animation.
      const drop = (1 - punchAnim) * height * 0.65;
      r.circle(holeX, holeY - drop, holeR * 1.15, INK.brass, { stroke: 2.5 });
    }
  } else {
    // Hollow dotted guide awaiting the first punch.
    r.circle(holeX, holeY, holeR, INK.body, { stroke: 1.5 });
  }
}

export interface IntroTicketProps {
  readonly view: Window;
  readonly shape: Pick<GameShape, 'wide' | 'over'>;
  readonly topOffset: number;
  readonly beat: string;
  readonly punched: boolean;
  readonly gold: boolean;
  readonly alpha: number;
}

/** First ticket image at entry to 1.1: keeps jump arc and thumb half clear, shows persistent punch if already earned. */
export function drawIntroTicket(r: Renderer, { view, shape, topOffset, beat, punched, gold, alpha }: IntroTicketProps): void {
  if (alpha <= 0.01) return;
  const px = Math.max(0.5, r.pixels ?? 1);
  const u = (css: number) => css / px;
  const margin = u(12);
  const width = Math.min(view.width - margin * 2, u(328));
  const x = (view.width - width) / 2;
  const y = shape.wide ? Math.max(shape.over.left, shape.over.right, u(42)) : topOffset + u(22);
  const fontSize = u(14);
  const stubW = u(74);
  const textX = x + stubW + u(12);
  const textMaxW = Math.max(u(100), width - stubW - u(22));
  const lines = wrapLines(r, beat, fontSize, textMaxW);
  const height = Math.max(u(54), u(16) + lines.length * fontSize * 1.3);

  r.opacity(alpha);
  r.rect(x, y, width, height, INK.face, { radius: u(10) });
  r.rect(x, y, width, height, gold ? INK.brass : INK.body, { radius: u(10), stroke: 2 });
  drawTicketStub(r, { x: x + u(8), y: y + u(8), width: stubW - u(8), height: height - u(16) }, '1.1', punched, gold, 1, u(13));
  const startY = y + (height - lines.length * fontSize * 1.25) / 2 + fontSize * 0.55;
  lines.forEach((line, i) => {
    r.text(line, textX, startY + i * fontSize * 1.25, fontSize, INK.eye, { align: 'left' });
  });
  r.opacity(1);
}

/** Small embossed punched-ticket sign beside the spring gauge when 1.1 is already punched on re-entry. */
export function drawPunchBadge(r: Renderer, x: number, y: number, size: number, gold: boolean): void {
  const w = size * 1.5;
  const h = size;
  r.rect(x, y, w, h, INK.face, { radius: size * 0.22 });
  r.rect(x, y, w, h, gold ? INK.piece : INK.brass, { radius: size * 0.22, stroke: 1.5 });
  r.circle(x + w * 0.7, y + h * 0.5, h * 0.24, INK.eye);
}

export interface ReceiptCopy {
  readonly title: string;
  readonly stats: string;
  readonly honours: string;
  readonly finish: string;
}

/** Renders the stable exit Z receipt card, punched ticket, stats, honours and Finish button. */
export function drawReceipt(
  r: Renderer, view: Window, shape: Pick<GameShape, 'wide' | 'over'>, receipt: ReceiptState, copy: ReceiptCopy,
): ReceiptLayout {
  const pixels = r.pixels ?? 1;
  const layout = receiptLayout(view, shape, pixels);
  const { card, stub, button, fontTitle, fontBody, compact } = layout;
  const punchAnim = r.reducedMotion ? 1 : Math.min(1, receipt.tick / 24);

  // Soft dark veil framing the frozen stage behind the receipt.
  r.rect(-view.width, -view.height, view.width * 3, view.height * 3, faint(INK.air, 0.58));

  // Ivory ticket-book receipt panel framed in wood and brass.
  const radius = 14 / pixels;
  r.rect(card.x + 2 / pixels, card.y + 4 / pixels, card.width, card.height, faint(INK.eye, 0.5), { radius });
  r.rect(card.x, card.y, card.width, card.height, INK.face, { radius });
  r.rect(card.x, card.y, card.width, card.height, INK.brass, { radius, stroke: 3 / pixels });

  const centerX = card.x + card.width / 2;
  const maxTextW = card.width - 28 / pixels;

  // Title line.
  r.text(tied(copy.title), centerX, card.y + (compact ? 20 : 26) / pixels, fontTitle, INK.eye, { align: 'center', weight: 'bold' });

  // Punched ticket stub illustration.
  drawTicketStub(r, stub, '1.1', true, receipt.gold, punchAnim, fontTitle);

  // Stats & honours lines below the stub.
  const belowStubY = stub.y + stub.height + (compact ? 18 : 24) / pixels;
  r.text(tied(copy.stats), centerX, belowStubY, fontBody, INK.eye, { align: 'center', weight: 'bold' });

  if (copy.honours) {
    const lines = wrapLines(r, copy.honours, fontBody, maxTextW);
    const startY = belowStubY + (compact ? 18 : 24) / pixels;
    lines.slice(0, compact ? 1 : 2).forEach((line, i) => {
      r.text(line, centerX, startY + i * fontBody * 1.25, fontBody, INK.body, { align: 'center' });
    });
  }

  // Finish button (high-contrast dark indigo with ivory text, relief when pressed, brass ring when focused).
  const armed = receipt.allReleased;
  const btnRadius = 10 / pixels;
  const lift = receipt.pressed ? 2 / pixels : 0;
  if (!receipt.pressed) {
    r.rect(button.x, button.y + 3 / pixels, button.width, button.height, INK.body, { radius: btnRadius });
  }
  r.rect(button.x, button.y + lift, button.width, button.height, armed ? INK.eye : INK.iron, { radius: btnRadius });
  if (receipt.focused) {
    r.rect(button.x - 3 / pixels, button.y + lift - 3 / pixels, button.width + 6 / pixels, button.height + 6 / pixels, INK.brass, { radius: btnRadius + 2 / pixels, stroke: 3 / pixels });
  }
  r.text(tied(copy.finish), button.x + button.width / 2, button.y + lift + button.height / 2, fontBody, INK.face, { align: 'center', weight: 'bold' });

  return layout;
}
