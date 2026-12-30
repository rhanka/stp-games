import { expect, it } from "vitest";
import type { GameShape } from "../../core/contract";
import { createDrivingControls } from "./controls";
import { controlLayout } from "./hud";
import { DT } from "./drivers.test-helper";

const shape: GameShape = { width: 360, height: 680, wide: false, over: { left: 0, right: 0 } };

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
  expect(controls.step(DT).steer).toBe(1);
  controls.input({ type: "action", phase: "up", action: "right" }, layout);
  controls.input({ type: "pointer", phase: "up", x, y, finger: 1 }, layout);
  expect(controls.step(DT).brake).toBe(false);
  const left = layout.left;
  controls.input({ type: "pointer", phase: "down", x: left.x + 8, y: left.y + 8, finger: 1 }, layout);
  expect(controls.step(DT).steer).toBe(-1);
});
