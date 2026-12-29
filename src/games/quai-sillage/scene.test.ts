import { expect, it, vi } from "vitest";
import { createRecordingRenderer3D } from "../../gl3d/testing";
import { createRace } from "./rules";
import { chase, qualityTier } from "./scene";
import { LENGTH } from "./track";

it("selects a tier from the shared performance meter or the start option", () => {
  expect(["plain", "low", "medium", "high"].map((level) => qualityTier("auto", level as "plain" | "low" | "medium" | "high"))).toEqual([0, 0, 1, 2]);
  expect(qualityTier("low", "high")).toBe(0);
  expect(qualityTier("medium", "low")).toBe(1);
  expect(qualityTier("high", "plain")).toBe(2);
  expect(qualityTier("auto", "high", { saveData: true })).toBe(1);
  expect(qualityTier("auto", "high", { type: "cellular" })).toBe(1);
  expect(qualityTier("auto", "high", undefined, true)).toBe(1);
  expect(qualityTier("high", "high", undefined, true)).toBe(2);
  expect(qualityTier("high", "high", { saveData: true, type: "cellular" })).toBe(2);
});

it("keeps wet cues on low and stays within the scene budget around the loop", () => {
  const race = createRace();
  const camera = chase();
  const r = createRecordingRenderer3D({ width: 1024, height: 600 });
  const max = { low: [0, 0], medium: [0, 0], high: [0, 0] };
  for (const tier of ["low", "medium", "high"] as const) {
    for (let s = 0; s < LENGTH; s += 5) {
      race.player.s = s;
      race.rivals.forEach((car, i) => { car.s = s + 6 + i * 7; });
      race.player.speed = 22;
      camera.step(race, 1);
      r.record({ render3d: (renderer) => camera.draw(renderer, race, tier, false) });
      const { triangles, drawCalls } = r.stats();
      max[tier][0] = Math.max(max[tier][0], triangles);
      max[tier][1] = Math.max(max[tier][1], drawCalls);
    }
  }
  expect(r.shapes("halo").length).toBeGreaterThan(10);
  expect(max.low[0]).toBeLessThanOrEqual(35_000);
  expect(max.low[1]).toBeLessThanOrEqual(40);
  expect(max.high[0]).toBeLessThanOrEqual(60_000);
  expect(max.high[1]).toBeLessThanOrEqual(50);
  expect(max.high[0]).toBeGreaterThan(max.low[0]);
});

it("keeps the reduced-motion camera fixed when nitrous comes on", () => {
  const race = createRace();
  const camera = chase();
  const renderer = createRecordingRenderer3D({ reducedMotion: true });
  const record = () => [...renderer.record({ render3d: (r) => camera.draw(r, race, "high", false) }).camera!.views[0].projection];
  const before = record();
  race.boosting = true;
  camera.step(race, 1);
  expect(record()).toEqual(before);
});

it("draws the grid with built-in cars while downloads are pending and blends in the imports", () => {
  const model = [{ pivot: [0, 0, 0] as const, model: { vertices: new Float32Array(0), indices: new Uint32Array(3) } }];
  let waiting = true;
  const delivery = () => ({
    want: vi.fn(), best: vi.fn(() => waiting ? undefined : model), pending: () => waiting, dispose() {},
  });
  const player = delivery();
  const rival = delivery();
  const eye = chase({ player, rivals: [rival, rival, rival], choice: "ternik" });
  const race = createRace();
  const renderer = createRecordingRenderer3D();
  const draw = vi.spyOn(renderer, "still");
  const material = vi.spyOn(renderer, "material");
  const frame = () => renderer.record({ render3d: (r) => eye.draw(r, race, "high", false) });
  frame();
  expect(draw.mock.calls.some(([id]) => id.startsWith("wake-car"))).toBe(true);
  // One download is asked for on the first frame, the rest follow over the next frames.
  expect(player.want.mock.calls).toEqual([[2]]);
  expect(rival.want).not.toHaveBeenCalled();
  for (let i = 0; i < 8; i++) frame();
  expect(player.want.mock.calls.map(([tier]) => tier).sort()).toEqual([0, 1, 2]);
  expect(rival.want.mock.calls.map(([tier]) => tier).sort()).toEqual([0, 0, 0, 1]);
  waiting = false;
  frame();
  eye.step(race, 0.12);
  frame();
  expect(material).toHaveBeenCalledWith("satin", 0.5);
  expect(material).toHaveBeenCalledWith("satin", -0.5);
  eye.step(race, 0.24);
  frame();
  expect(draw.mock.calls.map(([id]) => id)).toEqual(expect.arrayContaining(["-1-1-0", "1-1-0"]));
  race.rivals.forEach((car, index) => { car.s = 40 + index * 7; });
  frame();
  expect(rival.best).toHaveBeenLastCalledWith(0);
});
