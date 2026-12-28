import { locale } from "../../core/i18n";
import type { Action, GameShape, Rect } from "../../core/contract";
import type { Color, Renderer } from "../../gl/types";
import type { Race } from "./rules";
import { FINISH, lap, LAPS, nextGap, position } from "./rules";
import { texts } from "./texts";
import { clamp, metresToBend, sector } from "./track";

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
  const travel = race.player.s * 0.033;
  for (let i = 0; i < 20; i++) {
    const side = i % 2 ? 1 : -1;
    const phase = (travel + i * 0.38197) % 1;
    const reach = phase * phase;
    const startX = width * (0.50 + side * (0.24 + reach * 0.28));
    const startY = height * (0.43 + reach * (0.18 + (i % 4) * 0.10));
    const endX = startX + side * (12 + reach * 60) * rush;
    const endY = startY + (startY - height * 0.40) * 0.30 * rush;
    r.line(startX, startY, endX, endY, 1 + phase, [0.57, 0.79, 1, 0.46 * phase * rush]);
  }
}

export function drawHud(
  r: Renderer, state: Race, shape: GameShape, layout: Record<Button, Rect>, pressed: (button: Action) => boolean,
  reducedMotion: boolean, rush: number,
) {
  const { width, height, wide, over } = shape;
  const kph = Math.round(state.player.speed * 3.6);
  if (!reducedMotion && kph >= 50) streaks(r, state, shape, Math.max(rush, clamp((kph - 48) / 175, 0.09, 0.91)));
  const left = 13;
  const right = width - 13;
  const topLeft = (wide ? over.left : 51) + 12;
  const topRight = (wide ? over.right : 51) + 12;
  r.rect(left, topLeft, 114, 72, DARK, { radius: 8 });
  r.text(texts.position, left + 10, topLeft + 14, 11, MUTED, { weight: "label", align: "left" });
  r.text(`${position(state)} / 4`, left + 10, topLeft + 36, 26, INK, { weight: "label", align: "left" });
  const gap = nextGap(state);
  if (state.time >= 0 && state.player.finish === null) {
    const label = gap < 0 ? texts.gapBehind(Math.round(-gap)) : texts.gapAhead(Math.round(gap));
    r.text(label, left + 10, topLeft + 58, 13, INK, { weight: "label", align: "left" });
  }
  r.rect(right - 123, topRight, 123, 72, DARK, { radius: 8 });
  r.text(texts.time, right - 10, topRight + 14, 10, MUTED, { weight: "label", align: "right" });
  r.text(timeLabel(state.player.finish ?? state.time), right - 10, topRight + 35, 25, GOLD, { weight: "label", align: "right" });
  r.text(texts.lap(lap(state), LAPS), right - 10, topRight + 56, 13, INK, { weight: "label", align: "right" });
  r.rect(right - 112, topRight + 66, 102, 2, MUTED, { radius: 1 });
  r.rect(right - 112, topRight + 66, 102 * Math.min(1, state.player.s / FINISH), 2, GOLD, { radius: 1 });

  const speedY = wide ? 77 : topLeft + 106;
  r.rect(width * 0.5 - 62, speedY - 26, 124, 59, DARK, { radius: 11 });
  r.text(String(kph), width * 0.5 - 20, speedY - 4, 32, INK, { weight: "label" });
  r.text(texts.units, width * 0.5 + 31, speedY, 12, MUTED, { weight: "label" });
  const barX = width * 0.5 - 49;
  r.rect(barX, speedY + 17, 98, 5, [0.19, 0.28, 0.39, 1], { radius: 2.5 });
  if (state.nitrous > 0) r.rect(barX, speedY + 17, 98 * state.nitrous, 5, state.boosting ? INK : BLUE, { radius: 2.5 });
  const recharge = state.drafting ? texts.slipstream : state.brakingCleanly ? texts.cleanBrake : "";
  const tag = recharge || (wide ? texts.sectors[sector(state.player.s)] : "");
  if (tag) {
    r.rect(width * 0.5 - 72, speedY + 38, 144, 24, DARK, { radius: 7 });
    r.text(tag, width * 0.5, speedY + 50, 13, recharge ? BLUE : INK, { weight: "label" });
  }

  const banner = state.player.finish !== null ? texts.finishLine
    : state.time < 0 ? String(Math.ceil(-state.time)) : state.time < 0.66 ? texts.go
      : lap(state) === LAPS && state.time - state.lapStarted < 1.8 ? texts.lastLap : "";
  if (banner) {
    const y = height * (wide ? 0.32 : 0.46);
    r.rect(width * 0.5 - 111, y - 27, 222, 54, DARK, { radius: 10 });
    r.text(banner, width * 0.5, y, 30, GOLD, { weight: "title" });
    if (state.player.finish !== null) {
      r.rect(width * 0.5 - 117, y + 35, 234, 30, DARK, { radius: 7 });
      r.text(texts.finish(position(state), timeLabel(state.player.finish)), width * 0.5, y + 50, 17, INK, { weight: "label" });
    }
  } else if (metresToBend(state.player.s) > 2 && metresToBend(state.player.s) < 105 && kph > 142) {
    const y = height * (wide ? 0.81 : 0.73);
    r.rect(width * 0.5 - 58, y - 15, 116, 30, DARK, { radius: 7 });
    r.text(texts.bend, width * 0.5, y, 16, GOLD, { weight: "label" });
  }
  if (state.player.finish !== null) return;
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
