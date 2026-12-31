import { expect, it } from "vitest";
import type { GameShape } from "../../core/contract";
import type { Renderer } from "../../gl/types";
import { placeForHands } from "../../shell/placeBoard";
import { controlLayout, drawHud, finishGapLabel } from "./hud";
import { createRace, FINISH } from "./rules";
import { texts as gameTexts } from "./texts";

// A phone of 740 x 360 held flat: the wide board is 600 logical units high at 0.56 CSS pixels each.
const PIXELS = 0.56;
const shape: GameShape = { width: 1278, height: 600, wide: true, over: { left: 296, right: 86 } };

function fakeRenderer(pixels = PIXELS) {
  const texts: { value: string; size: number; x: number; y: number }[] = [];
  const rects: { x: number; y: number; width: number; height: number }[] = [];
  const circles: { x: number; y: number; radius: number }[] = [];
  const renderer = {
    pixels,
    reducedMotion: true,
    rect: (x: number, y: number, width: number, height: number) => { rects.push({ x, y, width, height }); },
    text: (value: string, x: number, y: number, size: number) => { texts.push({ value: String(value), size, x, y }); },
    line: () => {},
    circle: (x: number, y: number, radius: number) => { circles.push({ x, y, radius }); },
  } as unknown as Renderer;
  return { renderer, texts, rects, circles };
}

it("keeps the desktop pedal labels inside their buttons and draws the thumb ring and offset dot", () => {
  const pixels = 1.5;
  const layout = controlLayout(shape, pixels);
  const { renderer, texts, circles } = fakeRenderer(pixels);
  drawHud(renderer, createRace(), shape, layout, () => false, true, 0, { x: 230, y: 360, travel: 54, pull: -0.5 });
  for (const [button, word] of [[layout.down, gameTexts.brake], [layout.primary, gameTexts.nitro]] as const) {
    const label = texts.find(({ value }) => value === word)!;
    const halfWidth = word.length * label.size * 0.65 / 2;
    expect(label.x - halfWidth).toBeGreaterThan(button.x + 4);
    expect(label.x + halfWidth).toBeLessThan(button.x + button.width - 4);
  }
  expect(circles).toEqual([
    { x: 230, y: 360, radius: 54 * 0.58 },
    { x: 203, y: 360, radius: 54 * 0.58 * 0.32 },
  ]);
});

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
  for (const [viewportW, viewportH] of [[390, 700], [320, 568]] as const) {
    const pixels = viewportH / 600;
    const race = createRace();
    race.time = 5;
    race.player.speed = 40;
    race.drafting = true;
    const { renderer, texts, rects } = fakeRenderer(pixels);
    drawHud(renderer, race, upright, controlLayout(upright, pixels), () => false, true, 0);
    const panels = rects.filter(({ y }) => y < 200);
    expect(panels.length).toBeGreaterThanOrEqual(4);
    for (const panel of panels) expect((panel.y + panel.height) * pixels).toBeLessThanOrEqual(128);
    // The panels sit on the board, and the board sits on the stage under the play bar: measure from
    // the stage top with the board's own scale and offset. This game is placed by placeForHands
    // (two thumbs), which keeps a message band over the board; placeForPanel would forget it.
    // The stage loses the body padding (12 px each side), the bar (52) and the gap (8) to the bar.
    const placed = placeForHands({ width: viewportW - 24, height: viewportH - 84 }, { width: 360, height: 600 }, null, 12);
    for (const panel of panels) {
      expect(placed.top + (panel.y + panel.height) * placed.scale).toBeLessThanOrEqual(128);
    }
    for (const { size } of texts) expect(size * pixels).toBeGreaterThanOrEqual(12.99);
    const values = texts.map(({ value }) => value);
    expect(values).toContain("144");
    expect(values.some((value) => /m (ahead|behind)|m (devant|derrière)/.test(value))).toBe(true);
    expect(values.some((value) => value.includes("/2"))).toBe(true);
    expect(values.some((value) => value.includes("/ 4"))).toBe(true);
  }
});

it("keeps the speed group inside its panel and the bend and finish panels above the car, upright", () => {
  const upright: GameShape = { width: 360, height: 600, wide: false, over: { left: 0, right: 0 } };
  const pixels = 700 / 600;
  const race = createRace();
  race.time = 5;
  race.player.speed = 45;
  race.player.s = 250;
  const { renderer, texts, rects } = fakeRenderer(pixels);
  drawHud(renderer, race, upright, controlLayout(upright, pixels), () => false, true, 0);
  const speedPanel = rects.filter(({ y }) => y === 10)[1];
  expect(speedPanel).toBeDefined();
  const units = texts.find(({ value }) => value === gameTexts.units);
  const number = texts.find(({ value }) => value === "162");
  expect(units).toBeDefined();
  expect(number).toBeDefined();
  // The units label (about 28 logical units wide at this size) ends inside the panel, and the
  // three-digit speed starts inside it: centred on the panel, not on the screen.
  expect(units!.x).toBeLessThanOrEqual(speedPanel.x + speedPanel.width - 24);
  expect(number!.x - 3 * 0.58 * number!.size).toBeGreaterThanOrEqual(speedPanel.x + 2);
  const bend = rects.find(({ width, y }) => width >= 116 && y > 200);
  expect(bend).toBeDefined();
  // The player's roof sits near y 330 on this board: the warning's bottom keeps at least that
  // 6 CSS px of air at the smallest placement scale (0.72 at 320 x 568).
  expect(bend!.y + bend!.height).toBeLessThanOrEqual(322);

  const done = createRace();
  done.time = 52;
  done.player.finish = 50;
  done.player.speed = 40;
  done.rivals[0].finish = 48.7;
  done.rivals[1].finish = 52;
  done.rivals[2].finish = 53;
  const settled = fakeRenderer(pixels);
  drawHud(settled.renderer, done, upright, controlLayout(upright, pixels), () => false, true, 0);
  const panels = settled.rects.filter(({ width }) => width >= 222);
  expect(panels.length).toBeGreaterThanOrEqual(2);
  for (const panel of panels) expect(panel.y + panel.height).toBeLessThanOrEqual(336);
  const sub = panels.reduce((lowest, panel) => (panel.y > lowest.y ? panel : lowest));
  const gapText = settled.texts.find(({ value }) => value === finishGapLabel(done));
  expect(gapText).toBeDefined();
  expect(sub.y + sub.height - gapText!.y).toBeGreaterThanOrEqual(8);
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
