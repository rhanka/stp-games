import { locale } from "../../core/i18n";
import type { Action, GameShape, Rect } from "../../core/contract";
import type { Color, Renderer } from "../../gl/types";
import { readable } from "../../gl/readable";
import type { Race } from "./rules";
import { FINISH, finishGap, lap, LAPS, nextGap, position } from "./rules";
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
const gapSeconds = new Intl.NumberFormat(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });

export function timeLabel(time: number): string {
  const cs = Math.floor(Math.max(0, time) * 100 + 1e-5);
  return `${clock.format(Math.floor(cs / 6000))}′ ${seconds.format((cs % 6000) / 100)}″`;
}

/** The finish gap in seconds: to the winner, or to second when the player won. Empty before the finish. */
export function finishGapLabel(race: Race): string {
  const gap = finishGap(race);
  if (gap === null) return "";
  const value = gapSeconds.format(gap);
  return position(race) === 1 ? texts.aheadSecond(value) : texts.behindWinner(value);
}

export function controlLayout({ width, height }: GameShape, pixels = 1): Record<Button, Rect> {
  const side = 10;
  const size = readable({ pixels }, 54, 48);
  const boostWidth = readable({ pixels }, 64, 58);
  const gap = 5 / pixels;
  const y = height - size - 12;
  const brakeX = width - side - size - boostWidth - gap;
  const pedalY = brakeX < side + 2 * (size + gap) ? y - size - gap : y;
  return {
    left: { x: side, y, width: size, height: size },
    right: { x: side + size + gap, y, width: size, height: size },
    down: { x: brakeX, y: pedalY, width: size, height: size },
    primary: { x: width - side - boostWidth, y: pedalY, width: boostWidth, height: size },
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
  ring?: { x: number; y: number; pull: number; travel: number } | null,
) {
  const { width, height, wide, over } = shape;
  // On a flat phone the logical board is shrunk, so even the smallest text stays at 13 CSS pixels.
  const fit = (size: number) => readable(r, size, 13);
  const small = fit(13);
  const kph = Math.round(state.player.speed * 3.6);
  if (!reducedMotion && kph >= 50) streaks(r, state, shape, Math.max(rush, clamp((kph - 48) / 175, 0.09, 0.91)));
  const left = 13;
  const right = width - 13;
  let tagY: number;
  if (!wide) {
    // Upright: one compact row at the top, speed included, so the road below stays clear.
    const rowY = 10;
    const valueSize = fit(20);
    const panelH = 7 + valueSize + 4 + small + 12;
    const avail = width - 16 - 12;
    const leftW = avail * 0.33;
    const speedW = avail * 0.31;
    const timeW = avail - leftW - speedW;
    const valueBase = rowY + 7 + valueSize;
    const subBase = valueBase + 4 + small;
    r.rect(8, rowY, leftW, panelH, DARK, { radius: 8 });
    r.text(`${position(state)} / 4`, 18, valueBase, valueSize, INK, { weight: "label", align: "left" });
    const gap = nextGap(state);
    if (state.time >= 0 && state.player.finish === null) {
      const label = gap < 0 ? texts.gapAhead(Math.round(-gap)) : texts.gapBehind(Math.round(gap));
      r.text(label, 18, subBase, small, INK, { weight: "label", align: "left" });
    }
    const speedX = 8 + leftW + 6;
    r.rect(speedX, rowY, speedW, panelH, DARK, { radius: 8 });
    const numSize = fit(26);
    const speedBase = rowY + 7 + numSize;
    // Centre the whole speed group on its own panel, not on the screen: at 320 wide the panel
    // centre sits well left of the screen centre, and the units used to spill over its edge.
    const centreX = speedX + speedW / 2;
    const numW = String(kph).length * 0.58 * numSize;
    const numRight = centreX + (numW - 2.5 * small - 5) / 2;
    r.text(String(kph), numRight, speedBase, numSize, INK, { weight: "label", align: "right" });
    r.text(texts.units, numRight + 5, speedBase, small, MUTED, { weight: "label", align: "left" });
    const barW = speedW - 18;
    const barX = centreX - barW / 2;
    const barY = rowY + panelH - 13;
    r.rect(barX, barY, barW, 5, [0.19, 0.28, 0.39, 1], { radius: 2.5 });
    if (state.nitrous > 0) r.rect(barX, barY, barW * state.nitrous, 5, state.boosting ? INK : BLUE, { radius: 2.5 });
    const timeX = speedX + speedW + 6;
    r.rect(timeX, rowY, timeW, panelH, DARK, { radius: 8 });
    r.text(timeLabel(state.player.finish ?? state.time), width - 18, valueBase, fit(20), GOLD, { weight: "label", align: "right" });
    r.text(texts.lap(lap(state), LAPS), width - 18, subBase, small, INK, { weight: "label", align: "right" });
    r.rect(timeX + 10, rowY + panelH - 6, timeW - 20, 2, MUTED, { radius: 1 });
    r.rect(timeX + 10, rowY + panelH - 6, (timeW - 20) * Math.min(1, state.player.s / FINISH), 2, GOLD, { radius: 1 });
    // The tag sits as a tab on the row's bottom edge, so the road below the row stays clear
    // even where the board is placed lower on the stage (placeForHands keeps a message band).
    tagY = rowY + panelH;
  } else {
    const topLeft = over.left + 12;
    const topRight = over.right + 12;
    const labelSize = fit(11);
    const valueSize = fit(26);
    const labelY = labelSize + 3;
    const valueY = labelY + valueSize + 4;
    const rowY = valueY + small + 6;
    const panelH = rowY + 16;
    const panelW = Math.max(114, small * 7.2);
    r.rect(left, topLeft, panelW, panelH, DARK, { radius: 8 });
    r.text(texts.position, left + 10, topLeft + labelY, labelSize, MUTED, { weight: "label", align: "left" });
    r.text(`${position(state)} / 4`, left + 10, topLeft + valueY, valueSize, INK, { weight: "label", align: "left" });
    const gap = nextGap(state);
    if (state.time >= 0 && state.player.finish === null) {
      const label = gap < 0 ? texts.gapAhead(Math.round(-gap)) : texts.gapBehind(Math.round(gap));
      r.text(label, left + 10, topLeft + rowY, small, INK, { weight: "label", align: "left" });
    }
    const timePanelW = Math.max(123, small * 7.8, fit(25) * 6.2);
    r.rect(right - timePanelW, topRight, timePanelW, panelH, DARK, { radius: 8 });
    r.text(texts.time, right - 10, topRight + labelY, labelSize, MUTED, { weight: "label", align: "right" });
    r.text(timeLabel(state.player.finish ?? state.time), right - 10, topRight + valueY, fit(25), GOLD, { weight: "label", align: "right" });
    r.text(texts.lap(lap(state), LAPS), right - 10, topRight + rowY, small, INK, { weight: "label", align: "right" });
    r.rect(right - timePanelW + 11, topRight + panelH - 6, timePanelW - 21, 2, MUTED, { radius: 1 });
    r.rect(right - timePanelW + 11, topRight + panelH - 6, (timePanelW - 21) * Math.min(1, state.player.s / FINISH), 2, GOLD, { radius: 1 });

    const speedY = 77;
    const speedW = Math.max(124, small * 6.4);
    r.rect(width * 0.5 - speedW / 2, speedY - 26, speedW, 59, DARK, { radius: 11 });
    r.text(String(kph), width * 0.5 - 20, speedY - 4, fit(32), INK, { weight: "label" });
    r.text(texts.units, width * 0.5 + 31, speedY, fit(12), MUTED, { weight: "label" });
    const barW = speedW - 26;
    const barX = width * 0.5 - barW / 2;
    r.rect(barX, speedY + 17, barW, 5, [0.19, 0.28, 0.39, 1], { radius: 2.5 });
    if (state.nitrous > 0) r.rect(barX, speedY + 17, barW * state.nitrous, 5, state.boosting ? INK : BLUE, { radius: 2.5 });
    tagY = speedY + 38;
  }
  const banner = state.player.finish !== null
    ? state.time - state.player.finish > 2.1 ? "" : texts.finishLine
    : state.time < 0 ? String(Math.ceil(-state.time)) : state.time < 0.66 ? texts.go
      : lap(state) === LAPS && state.time - state.lapStarted < 1.8 ? texts.lastLap : "";
  const recharge = state.drafting ? texts.slipstream : state.brakingCleanly ? texts.cleanBrake : "";
  const tag = wide && banner ? "" : recharge || (wide ? texts.sectors[sector(state.player.s)] : "");
  if (tag) {
    const tagW = Math.max(144, small * 8.2);
    const tagH = Math.max(24, small + 12);
    const tagTop = wide ? tagY : tagY - tagH / 2;
    r.rect(width * 0.5 - tagW / 2, tagTop, tagW, tagH, DARK, { radius: 7 });
    r.text(tag, width * 0.5, tagTop + tagH / 2 + small * 0.36, small, recharge ? BLUE : INK, { weight: "label" });
  }

  if (banner) {
    const y = height * (wide ? 0.25 : 0.36);
    const mainH = fit(30) + 24;
    r.rect(width * 0.5 - 111, y - mainH / 2, 222, mainH, DARK, { radius: 10 });
    r.text(banner, width * 0.5, y + fit(30) * 0.36, fit(30), GOLD, { weight: "title" });
    if (state.player.finish !== null) {
      const resultSize = fit(17);
      const subW = Math.max(234, small * 14);
      const subH = resultSize + small + 26;
      const subY = y + mainH / 2 + 8;
      r.rect(width * 0.5 - subW / 2, subY, subW, subH, DARK, { radius: 7 });
      r.text(texts.finish(position(state), timeLabel(state.player.finish)), width * 0.5, subY + resultSize + 6, resultSize, INK, { weight: "label" });
      const gapLabel = finishGapLabel(state);
      if (gapLabel) r.text(gapLabel, width * 0.5, subY + resultSize + small + 12, small, GOLD, { weight: "label" });
    }
  } else if (metresToBend(state.player.s) > 2 && metresToBend(state.player.s) < 105 && kph > 142) {
    // Above the player's car on both shapes, with room to spare over its roof, so the warning
    // never sits on its bodywork at any board size.
    const y = height * 0.505;
    const warnH = fit(16) + 14;
    const warnW = Math.max(116, small * 5.6);
    r.rect(width * 0.5 - warnW / 2, y - warnH / 2, warnW, warnH, DARK, { radius: 7 });
    r.text(texts.bend, width * 0.5, y + fit(16) * 0.36, fit(16), GOLD, { weight: "label" });
  }
  if (state.player.finish !== null) return;
  if (ring) {
    const { x, y, pull, travel } = ring;
    const size = travel * 0.58;
    r.circle(x, y, size, [0.67, 0.85, 1, 0.5], { stroke: 2 });
    r.circle(x + pull * travel, y, size * 0.32, [0.60, 0.84, 1, 0.75]);
  }
  for (const button of buttons) {
    const { x, y, width: w, height: h } = layout[button];
    const active = pressed(button);
    const color = button === "primary" ? BLUE : button === "down" ? GOLD : INK;
    r.rect(x, y, w, h, active ? [0.18, 0.29, 0.43, 0.98] : [0.039, 0.069, 0.124, 0.76], { radius: 10 });
    r.rect(x + 5, y + h - 9, w - 10, 2, color, { radius: 1 });
    if (button === "left" || button === "right") {
      const sign = button === "left" ? -1 : 1;
      const cx = x + w / 2, cy = y + h / 2 - 3;
      r.line(cx - 5 * sign, cy - 10, cx + 5 * sign, cy, 3, color);
      r.line(cx + 5 * sign, cy, cx - 5 * sign, cy + 10, 3, color);
    } else {
      r.text(button === "primary" ? texts.nitro : texts.brake, x + w / 2, y + h / 2 - 2, small, color, { weight: "label" });
    }
  }
}
