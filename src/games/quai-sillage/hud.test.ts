import { expect, it } from "vitest";
import type { GameShape } from "../../core/contract";
import type { Renderer } from "../../gl/types";
import { controlLayout, drawHud, finishGapLabel } from "./hud";
import { createRace, FINISH } from "./rules";
import { texts as gameTexts } from "./texts";

// A phone of 740 x 360 held flat: the wide board is 600 logical units high at 0.56 CSS pixels each.
const PIXELS = 0.56;
const shape: GameShape = { width: 1278, height: 600, wide: true, over: { left: 296, right: 86 } };

function fakeRenderer(pixels = PIXELS) {
  const texts: { value: string; size: number; y: number }[] = [];
  const rects: { x: number; y: number; width: number; height: number }[] = [];
  const renderer = {
    pixels,
    reducedMotion: true,
    rect: (x: number, y: number, width: number, height: number) => { rects.push({ x, y, width, height }); },
    text: (value: string, _x: number, y: number, size: number) => { texts.push({ value: String(value), size, y }); },
    line: () => {},
  } as unknown as Renderer;
  return { renderer, texts, rects };
}

it("keeps every button at least 48 CSS pixels on a flat phone", () => {
  const layout = controlLayout(shape, PIXELS);
  for (const rect of Object.values(layout)) {
    expect(rect.width * PIXELS).toBeGreaterThanOrEqual(48);
    expect(rect.height * PIXELS).toBeGreaterThanOrEqual(48);
  }
});

it("keeps every text at least 13 CSS pixels on a flat phone, with the gap and the lap among them", () => {
  const race = createRace();
  race.time = 5;
  race.player.speed = 40;
  const { renderer, texts } = fakeRenderer();
  drawHud(renderer, race, shape, controlLayout(shape, PIXELS), () => false, true, 0);
  expect(texts.length).toBeGreaterThan(5);
  for (const { size } of texts) expect(size * PIXELS).toBeGreaterThanOrEqual(12.99);
  expect(texts.some(({ value }) => /m (ahead|behind)|m (devant|derrière)/.test(value))).toBe(true);
  expect(texts.some(({ value }) => value.includes("/2"))).toBe(true);
});

it("keeps the countdown banner above the road's vanishing point on a flat phone", () => {
  const race = createRace();
  race.time = -1.2;
  const { renderer, rects } = fakeRenderer();
  drawHud(renderer, race, shape, controlLayout(shape, PIXELS), () => false, true, 0);
  const banner = rects.find(({ width, height }) => width === 222 && height >= 50);
  expect(banner).toBeDefined();
  expect(banner!.y + banner!.height).toBeLessThan(0.36 * shape.height);
});

it("keeps the upright panels in one compact row above y 128 at 390 x 700 and 320 x 568, road clear below", () => {
  const upright: GameShape = { width: 360, height: 600, wide: false, over: { left: 0, right: 0 } };
  for (const pixels of [700 / 600, 568 / 600]) {
    const race = createRace();
    race.time = 5;
    race.player.speed = 40;
    race.drafting = true;
    const { renderer, texts, rects } = fakeRenderer(pixels);
    drawHud(renderer, race, upright, controlLayout(upright, pixels), () => false, true, 0);
    const panels = rects.filter(({ y }) => y < 200);
    expect(panels.length).toBeGreaterThanOrEqual(4);
    for (const panel of panels) expect((panel.y + panel.height) * pixels).toBeLessThanOrEqual(128);
    for (const { size } of texts) expect(size * pixels).toBeGreaterThanOrEqual(12.99);
    const values = texts.map(({ value }) => value);
    expect(values).toContain("144");
    expect(values.some((value) => /m (ahead|behind)|m (devant|derrière)/.test(value))).toBe(true);
    expect(values.some((value) => value.includes("/2"))).toBe(true);
    expect(values.some((value) => value.includes("/ 4"))).toBe(true);
  }
});

it("calls a lead a lead: first of four reads metres ahead, not behind", () => {
  const race = createRace();
  race.time = 5;
  race.player.speed = 40;
  race.player.s = 14;
  const { renderer, texts } = fakeRenderer();
  drawHud(renderer, race, shape, controlLayout(shape, PIXELS), () => false, true, 0);
  const values = texts.map(({ value }) => value);
  expect(values.some((value) => /m (lead|d'avance)/.test(value))).toBe(true);
  expect(values.some((value) => /m (behind|derrière)/.test(value))).toBe(false);
});

it("shows the finish gap in seconds at the end of the race", () => {
  const race = createRace();
  race.time = 52;
  race.player.finish = 50;
  race.player.speed = 40;
  race.rivals[0].finish = 48.7;
  race.rivals[1].finish = 52;
  race.rivals[2].finish = 53;
  expect(finishGapLabel(race)).toMatch(/1[.,]30/);
  const { renderer, texts } = fakeRenderer();
  drawHud(renderer, race, shape, controlLayout(shape, PIXELS), () => false, true, 0);
  expect(texts.map(({ value }) => value)).toContain(finishGapLabel(race));
  expect(race.player.s).toBeLessThan(FINISH);
  race.time = 53;
  const settled = fakeRenderer();
  drawHud(settled.renderer, race, shape, controlLayout(shape, PIXELS), () => false, true, 0);
  expect(settled.texts.map(({ value }) => value)).not.toContain(gameTexts.finishLine);
});
