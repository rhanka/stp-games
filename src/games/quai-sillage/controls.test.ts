import { expect, it } from "vitest";
import type { GameShape } from "../../core/contract";
import { inputKind } from "../../core/words";
import { createDrivingControls } from "./controls";
import { controlLayout } from "./hud";
import game from "./index";
import { DT } from "./drivers.test-helper";
import type { Race } from "./rules";

const shape: GameShape = { width: 360, height: 680, wide: false, over: { left: 0, right: 0 } };
const film = globalThis as typeof globalThis & { wakeRace?: Race };

it("steers proportionally from any free anchor and releases on cancel", () => {
  const controls = createDrivingControls();
  const layout = controlLayout(shape, 1);
  controls.fit(1, 360);
  const settle = () => {
    for (let i = 0; i < 20; i++) controls.step(DT);
    return controls.step(DT).steer;
  };
  controls.input({ type: "pointer", phase: "down", x: 220, y: 370 }, layout);
  expect(settle()).toBe(0);
  controls.input({ type: "pointer", phase: "move", x: 247, y: 365 }, layout);
  expect(settle()).toBeGreaterThan(0.3);
  expect(settle()).toBeLessThan(0.5);
  controls.input({ type: "pointer", phase: "move", x: 274, y: 362 }, layout);
  expect(settle()).toBeCloseTo(1, 4);
  controls.input({ type: "pointer", phase: "move", x: 193, y: 367 }, layout);
  expect(settle()).toBeLessThan(-0.3);
  controls.input({ type: "pointer", phase: "move", x: 320, y: 367 }, layout);
  expect(settle()).toBeCloseTo(1, 4);
  expect(controls.ring?.x).toBeCloseTo(320 - controls.ring!.travel);
  controls.input({ type: "pointer", phase: "move", x: 320 - controls.ring!.travel, y: 367 }, layout);
  expect(settle()).toBeCloseTo(0, 4);
  controls.input({ type: "pointer", phase: "cancel", x: 193, y: 367 }, layout);
  expect(controls.step(DT).steer).toBe(0);
});

it("brakes with a second finger without stealing the thumb or disabling arrows", () => {
  const controls = createDrivingControls();
  const layout = controlLayout(shape, 1);
  controls.input({ type: "pointer", phase: "down", x: 130, y: 450, finger: 0 }, layout);
  controls.input({ type: "pointer", phase: "move", x: 100, y: 450, finger: 0 }, layout);
  const { x, y } = layout.down;
  controls.input({ type: "pointer", phase: "down", x: x + 3, y: y + 3, finger: 1 }, layout);
  expect(controls.step(DT)).toMatchObject({ brake: true, boost: false });
  expect(controls.step(DT).steer).toBeLessThan(-0.1);
  controls.input({ type: "action", phase: "down", action: "right" }, layout);
  expect(controls.step(DT).steer).toBeCloseTo(0.1);
  expect(controls.ring?.pull).toBeLessThan(0);
  controls.input({ type: "action", phase: "up", action: "right" }, layout);
  controls.input({ type: "pointer", phase: "up", x, y, finger: 1 }, layout);
  expect(controls.step(DT).brake).toBe(false);
  const left = layout.left;
  controls.input({ type: "pointer", phase: "down", x: left.x + 8, y: left.y + 8, finger: 1 }, layout);
  expect(controls.step(DT).steer).toBeCloseTo(-0.1);
});

it("ramps steering through a reversal and keeps a direction until both key aliases lift", () => {
  const controls = createDrivingControls();
  const layout = controlLayout(shape);
  const key = (action: "left" | "right", phase: "down" | "up") => controls.input({ type: "action", action, phase }, layout);
  const settle = () => {
    for (let i = 0; i < 20; i++) controls.step(DT);
    return controls.step(DT).steer;
  };
  key("left", "down");
  expect(controls.step(DT).steer).toBeCloseTo(-0.1);
  key("left", "down");
  expect(settle()).toBeCloseTo(-0.72);
  key("left", "up");
  expect(controls.step(DT).steer).toBeCloseTo(-0.72);
  key("right", "down");
  expect(controls.step(DT).steer).toBeCloseTo(-0.62);
  expect(settle()).toBeCloseTo(0.72);
  key("right", "up");
  expect(settle()).toBeCloseTo(-0.72);
  key("left", "up");
  expect(controls.step(DT).steer).toBeCloseTo(-0.62);
  expect(settle()).toBe(0);
});

it("clears chevron steering on rotation and preserves a held key", () => {
  const controls = createDrivingControls();
  const layout = controlLayout(shape);
  const { x, y } = layout.left;
  controls.input({ type: "pointer", phase: "down", x: x + 4, y: y + 4 }, layout);
  for (let frame = 0; frame < 10; frame++) controls.step(DT);
  expect(controls.step(DT).steer).toBeCloseTo(-0.72);
  controls.cancelTouches();
  expect(controls.step(DT).steer).toBe(0);
  controls.input({ type: "action", phase: "down", action: "right" }, layout);
  for (let frame = 0; frame < 10; frame++) controls.step(DT);
  controls.cancelTouches();
  expect(controls.step(DT).steer).toBeCloseTo(0.72);
});

it("isolates the pedals from the chevrons and lets the same thumb slide up to steer", () => {
  const controls = createDrivingControls();
  const layout = controlLayout(shape, 0.72);
  const input = (phase: "down" | "move", x: number, y: number) => controls.input({ type: "pointer", phase, x, y }, layout);
  input("down", layout.down.x + 2, layout.down.y + 2);
  expect(controls.step(DT).brake).toBe(true);
  input("move", layout.right.x + 2, layout.right.y + 2);
  expect(controls.step(DT)).toMatchObject({ brake: false, steer: 0 });
  input("move", 150, 300);
  input("move", 185, 300);
  expect(controls.step(DT).steer).toBeGreaterThan(0);
  input("down", layout.down.x + 2, layout.down.y + 2);
  expect(controls.ring).toBeNull();
  expect(controls.step(DT)).toMatchObject({ brake: true, steer: 0 });
});

it("passes steering to the remaining finger with a fresh anchor", () => {
  const controls = createDrivingControls();
  const layout = controlLayout(shape);
  controls.input({ type: "pointer", phase: "down", finger: 0, x: 100, y: 200 }, layout);
  controls.input({ type: "pointer", phase: "down", finger: 1, x: 200, y: 300 }, layout);
  controls.input({ type: "pointer", phase: "move", finger: 1, x: 250, y: 300 }, layout);
  controls.input({ type: "pointer", phase: "up", finger: 0, x: 100, y: 200 }, layout);
  expect(controls.ring).toMatchObject({ x: 250, y: 300, pull: 0 });
  controls.input({ type: "pointer", phase: "move", finger: 1, x: 210, y: 300 }, layout);
  expect(controls.step(DT).steer).toBeLessThan(0);
});

it("fits scaled hitboxes before rendering and clears both active fingers on rotation", () => {
  const instance = game.create({ random: () => 0.5, options: { aide: "sans" } });
  try {
    const race = film.wakeRace!;
    race.time = 1;
    instance.fit!({ ...shape, pixels: 0.6 });
    const { down } = controlLayout(shape, 0.6);
    instance.input({ type: "pointer", phase: "down", finger: 0, x: down.x + 4, y: down.y + 4 });
    instance.input({ type: "pointer", phase: "down", finger: 1, x: 180, y: 300 });
    instance.input({ type: "pointer", phase: "move", finger: 1, x: 120, y: 300 });
    instance.update(DT);
    expect(race.brake).toBe(1);
    expect(race.steer).toBeLessThan(0);
    instance.fit!({ ...shape, wide: true, width: 1000 });
    instance.input({ type: "pointer", phase: "move", finger: 1, x: 20, y: 300 });
    instance.update(DT);
    expect(race.brake).toBe(0);
    expect(race.steer).toBe(0);
  } finally {
    instance.dispose();
  }
});

it.each([
  ["touch", {}, true],
  ["touch", { aide: "sans" }, false],
  ["keys", { aide: "avec" }, false],
  ["mouse", { aide: "avec" }, false],
] as const)("uses the assist only for touch with help enabled (%s, %j)", (kind, options, helps) => {
  const previous = inputKind.value;
  const instance = game.create({ random: () => 0.5, options });
  try {
    inputKind.value = kind;
    const race = film.wakeRace!;
    race.time = 1;
    race.rivals = [];
    Object.assign(race.player, { s: 260, speed: 52, lane: 3.6 });
    instance.update(DT);
    expect(race.brake > 0).toBe(helps);
    expect(race.steer < 0).toBe(helps);
  } finally {
    inputKind.value = previous;
    instance.dispose();
  }
});
