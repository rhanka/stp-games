import { expect, it } from "vitest";
import type { GameShape } from "../../core/contract";
import type { Renderer } from "../../gl/types";
import { controlLayout, drawHud, finishGapLabel } from "./hud";
import { createRace, FINISH } from "./rules";

// A phone of 740 x 360 held flat: the wide board is 600 logical units high at 0.56 CSS pixels each.
const PIXELS = 0.56;
const shape: GameShape = { width: 1278, height: 600, wide: true, over: { left: 296, right: 86 } };

function fakeRenderer() {
  const texts: { value: string; size: number }[] = [];
  const rects: { x: number; y: number; width: number; height: number }[] = [];
  const renderer = {
    pixels: PIXELS,
    reducedMotion: true,
    rect: (x: number, y: number, width: number, height: number) => { rects.push({ x, y, width, height }); },
    text: (value: string, _x: number, _y: number, size: number) => { texts.push({ value: String(value), size }); },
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
});
