import { expect, it, vi } from "vitest";
import { invert } from "../../gl3d/matrix";
import { QUALITIES } from "../../gl3d/quality";
import { LIT_VERTEX, litFragment, PLAIN_FRAGMENT, PLAIN_VERTEX } from "../../gl3d/shaders";
import { createRecordingRenderer3D } from "../../gl3d/testing";
import { createRace } from "./rules";
import { chase, qualityTier } from "./scene";
import { raceShaders } from "./shaders";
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

it("changes the text at every replacement it makes, in the plain program and in the lit one", () => {
  // One marker of its own from each replacement of raceShaders: if a replacement stops finding its text, its marker is missing.
  const [plainVertex, plainFragment] = raceShaders(PLAIN_VERTEX, PLAIN_FRAGMENT);
  expect([plainVertex, plainFragment]).not.toEqual([PLAIN_VERTEX, PLAIN_FRAGMENT]);
  for (const marker of [
    "flat out float vModelMix;",
    "out vec2 vModelUv; flat out float vMapped; flat out float vBrake;",
    "vModelMix = effect - 3.0 * brakeOn;",
    "vBrake = brake; gl_Position",
    "vModelUv = within.xy;",
    "vMapped = within.w < -0.5 ? 1.0 : 0.0;",
  ]) expect(plainVertex, marker).toContain(marker);
  for (const marker of [
    "bool showModel()",
    "if (!showModel()) discard;",
    "in vec2 vModelUv;",
    "flat in float vMapped;",
    "uniform sampler2D modelAtlas;",
    "vec4 texel = vMapped > 0.5 ? texture(modelAtlas, vModelUv) : vec4(1.0);",
    "(vColor.rgb * texel.rgb * (1.0 + 0.35 * (vBrake + 1.0 - texel.a)))",
  ]) expect(plainFragment, marker).toContain(marker);

  const lit = litFragment(QUALITIES.high);
  const [litVertex, litText] = raceShaders(LIT_VERTEX, lit);
  expect([litVertex, litText]).not.toEqual([LIT_VERTEX, lit]);
  for (const marker of [
    "flat out float vModelMix;",
    "vModelMix = effect - 3.0 * brakeOn;",
    "vOwn.z += brake; gl_Position",
    "if (within.w < -0.5) vGrain.y = -1.0;",
  ]) expect(litVertex, marker).toContain(marker);
  for (const marker of [
    "bool showModel()",
    "uniform sampler2D modelAtlas;\nuniform vec4 eye;",
    "vec4 texel = vGrain.y < 0.0 ? texture(modelAtlas, vLocal.xy) : vec4(1.0);",
    "rgb += (vGrain.y < 0.0 ? base : vColor.rgb) * vOwn.z + base * 3.0 * (1.0 - texel.a);",
  ]) expect(litText, marker).toContain(marker);
});

it("keeps the chase camera behind the car as its preview crosses the lap line", () => {
  const race = createRace();
  const camera = chase();
  const renderer = createRecordingRenderer3D({ width: 390, height: 680 });
  race.player.speed = 40;
  const eyeAt = (s: number) => {
    race.player.s = s;
    camera.step(race, 0.05);
    const frame = renderer.record({ render3d: (r) => camera.draw(r, race, "low", false) });
    const eye = new Float32Array(16);
    invert(eye, frame.camera!.views[0].view);
    return [eye[12], eye[13], eye[14]];
  };
  const first = eyeAt(LENGTH - 14);
  const second = eyeAt(LENGTH - 12);
  expect(Math.hypot(...first.map((value, i) => value - second[i]))).toBeLessThan(3);
});
