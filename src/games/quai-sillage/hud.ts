import { locale } from "../../core/i18n";
import type { Action, GameShape, Rect } from "../../core/contract";
import type { Color, Renderer } from "../../gl/types";
import type { Race } from "./rules";
import { position } from "./rules";
import { texts } from "./texts";
import { clamp, LENGTH, metresToBend } from "./track";

export type Button = "left" | "right" | "down" | "primary";
const buttons = ["left", "right", "down", "primary"] as const;
const INK: Color = [0.94, 0.97, 1, 1];
const GOLD: Color = [1, 0.79, 0.38, 1];
const BLUE: Color = [0.39, 0.84, 1, 1];
const DARK: Color = [0.039, 0.069, 0.124, 0.92];
const MUTED: Color = [0.63, 0.71, 0.82, 1];
const clock = new Intl.NumberFormat(locale(), { minimumIntegerDigits: 2, useGrouping: false });
const seconds = new Intl.NumberFormat(locale(), {
  minimumIntegerDigits: 2, minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false,
});

export function timeLabel(time: number): string {
  const cs = Math.floor(Math.max(0, time) * 100 + 1e-5);
  return `${clock.format(Math.floor(cs / 6000))}′ ${seconds.format((cs % 6000) / 100)}″`;
}

export function controlLayout({ width, height }: GameShape, pixels = 1): Record<Button, Rect> {
  const side = 13;
  const size = clamp(48 / pixels, 61, (width - 60) / 4);
  const y = height - size - 22;
  return {
    left: { x: side, y, width: size, height: size },
    right: { x: side + size + 7, y, width: size, height: size },
    down: { x: width - side - size * 2 - 14, y, width: size, height: size },
    primary: { x: width - side - size - 7, y, width: size + 7, height: size },
  };
}

export function controlAt(layout: Record<Button, Rect>, x: number, y: number): Button | null {
  return buttons.find((button) => {
    const rect = layout[button];
    return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
  }) ?? null;
}

function streaks(r: Renderer, race: Race, { width, height }: GameShape, rush: number): void {
  if (rush < 0.025) return;
  const travel = Math.max(0, race.time) * (1.1 + rush);
  for (let i = 0; i < 20; i++) {
    const side = i % 2 ? 1 : -1;
    const phase = (travel + i * 0.38197) % 1;
    const reach = phase * phase;
    const startX = width * (0.50 + side * (0.286 + reach * 0.34));
    const startY = height * (0.43 + reach * (0.18 + (i % 4) * 0.10));
    const endX = startX + side * (12 + reach * 60) * rush;
    const endY = startY + (startY - height * 0.40) * 0.30 * rush;
    r.line(startX, startY, endX, endY, 1 + phase, [0.48, 0.76, 1, 0.38 * phase * rush]);
  }
}

export function drawHud(
  r: Renderer, state: Race, shape: GameShape, layout: Record<Button, Rect>, pressed: (button: Action) => boolean,
  reducedMotion: boolean, rush: number, showControls: boolean, notice = "",
) {
  const { width, height, wide, over } = shape;
  if (!reducedMotion) streaks(r, state, shape, Math.max(rush, clamp((state.player.speed - 24) / 38, 0, 0.48)));
  const left = 13;
  const right = width - 13;
  const topLeft = (wide ? over.left : 51) + 12;
  const topRight = (wide ? over.right : 51) + 12;
  r.rect(left, topLeft, 92, 55, DARK, { radius: 8 });
  r.text(texts.position, left + 10, topLeft + 14, 10, MUTED, { weight: "label", align: "left" });
  r.text(`${position(state)} / 2`, left + 10, topLeft + 35, 24, INK, { weight: "label", align: "left" });
  r.rect(right - 123, topRight, 123, 55, DARK, { radius: 8 });
  r.text(texts.time, right - 10, topRight + 14, 10, MUTED, { weight: "label", align: "right" });
  r.text(timeLabel(state.player.finish ?? state.time), right - 10, topRight + 35, 25, GOLD, { weight: "label", align: "right" });
  r.rect(right - 112, topRight + 50, 102, 2, MUTED, { radius: 1 });
  r.rect(right - 112, topRight + 50, 102 * Math.min(1, state.player.s / LENGTH), 2, GOLD, { radius: 1 });

  const speedY = wide ? 64 : topLeft + 77;
  r.rect(width * 0.5 - 62, speedY - 26, 124, 59, DARK, { radius: 11 });
  r.text(String(Math.round(state.player.speed * 3.6)), width * 0.5 - 20, speedY - 4, 32, INK, { weight: "label" });
  r.text(texts.units, width * 0.5 + 31, speedY, 12, MUTED, { weight: "label" });
  const barX = width * 0.5 - 49;
  r.rect(barX, speedY + 17, 98, 5, [0.19, 0.28, 0.39, 1], { radius: 2.5 });
  if (state.nitrous > 0) r.rect(barX, speedY + 17, 98 * state.nitrous, 5, state.boosting ? INK : BLUE, { radius: 2.5 });

  const count = state.time < 0 ? String(Math.ceil(-state.time)) : state.time < 0.66 ? texts.go : "";
  if (notice) {
    r.rect(width * 0.5 - 110, height * 0.34 - 20, 220, 40, DARK, { radius: 10 });
    r.text(notice, width * 0.5, height * 0.34, 15, INK, { weight: "label" });
  } else if (count) {
    r.rect(width * 0.5 - 58, height * 0.34 - 29, 116, 58, DARK, { radius: 10 });
    r.text(count, width * 0.5, height * 0.34, 35, GOLD, { weight: "title" });
  } else if (metresToBend(state.player.s) < 30 && metresToBend(state.player.s) > 2 && state.player.speed > 16) {
    r.rect(width * 0.5 - 41, height * 0.29 - 14, 82, 28, DARK, { radius: 6 });
    r.text(texts.bend, width * 0.5, height * 0.29, 14, GOLD, { weight: "label" });
  }
  if (!showControls || state.player.finish !== null) return;
  for (const button of buttons) {
    const { x, y, width: w, height: h } = layout[button];
    const active = pressed(button);
    const color = button === "primary" ? BLUE : button === "down" ? GOLD : INK;
    r.rect(x, y, w, h, active ? [0.18, 0.29, 0.43, 0.98] : DARK, { radius: 12 });
    r.rect(x + 5, y + h - 9, w - 10, 2, color, { radius: 1 });
    if (button === "left" || button === "right") {
      const sign = button === "left" ? -1 : 1;
      const cx = x + w / 2, cy = y + h / 2 - 3;
      r.line(cx - 5 * sign, cy - 10, cx + 5 * sign, cy, 3, color);
      r.line(cx + 5 * sign, cy, cx - 5 * sign, cy + 10, 3, color);
    } else {
      r.text(button === "primary" ? texts.nitro : texts.brake, x + w / 2, y + h / 2 - 2, 12, color, { weight: "label" });
    }
  }
}
