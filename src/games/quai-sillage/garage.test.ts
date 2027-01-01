import { expect, it, vi } from "vitest";
import { previewTravel, slotPose } from "../../carousel/pose";
import { garageMeshes, garageModels, garageSlots, modelLicence } from "./garage";
import { Scene } from "../../gl3d/scene";
import { drawCar } from "./car";
import { createRecordingRenderer3D } from "../../gl3d/testing";
import { createPerspectiveCamera } from "../../gl3d/camera";
import { carIds, cars, type Car } from "./models";
import { texts } from "./texts";
import game from "./index";
import { createStartForm } from "../../shell/startForm";
import { otherSettings } from "../../shell/gameSelection";
import { planStart } from "../../shell/startPlan";

it("shows the nearest three cars and wraps at the ends", () => {
  expect(garageSlots(0)).toEqual([
    { car: "vacum-gt", offset: -1 }, { car: "orvane", offset: 1 }, { car: "ternik", offset: 0 },
  ]);
  expect(garageSlots(1.25).map(({ offset }) => offset)).toEqual([-1.25, 0.75, -0.25]);
  expect(garageSlots(7).map(({ car }) => car)).toEqual(["selva", "ternik", "vacum-gt"]);
});

it.each([60, 30])("travels one slot in either wrap direction at %i fps", fps => {
  for (const direction of [-1, 1]) {
    const travel = previewTravel();
    const from = direction === 1 ? carIds.length * 3 - 1 : -carIds.length * 3;
    const to = from + direction;
    const car = garageSlots(from)[2].car;
    let previous = slotPose(0, 1, 0, 0.3, 0.25);
    travel(from, 0, false);
    const step = 1000 / fps;
    for (let now = step; now <= 300; now += step) {
      const { place } = travel(to, now, false);
      const slot = garageSlots(place).find(slot => slot.car === car)!;
      const pose = slotPose(slot.offset, 1, 0, 0.3, 0.25);
      expect(Math.abs(pose.place - previous.place)).toBeLessThan(0.22);
      expect(Math.abs(pose.angle - previous.angle)).toBeLessThan(0.066);
      expect(Math.abs(pose.size - previous.size)).toBeLessThan(0.055);
      previous = pose;
    }
    expect(previous.place).toBe(-direction);
    expect(garageSlots(to)[2].car).toBe(carIds[direction === 1 ? 0 : carIds.length - 1]);
    expect(travel(from, 310, true)).toEqual({ place: from, moving: false });
  }
});

it("lazily requests light meshes and releases cars leaving the scene", () => {
  const make = () => ({ want: vi.fn(), best: vi.fn(), pending: vi.fn(), dispose: vi.fn() });
  const load = vi.fn(make);
  const wake = vi.fn();
  const models = garageModels(wake, load);
  expect(load).not.toHaveBeenCalled();

  const show = (at: number) => models.show(garageSlots(at).map(({ car }) => car));
  expect(show(0)).toEqual([undefined, undefined, undefined]);
  const [previous, next, centre] = load.mock.results.map(({ value }) => value);
  expect(load).toHaveBeenCalledTimes(3);
  expect(load).toHaveBeenCalledWith("ternik", wake);
  for (const model of [previous, next, centre]) {
    expect(model.want).toHaveBeenCalledExactlyOnceWith(0);
  }

  show(0.25);
  show(1);
  expect(load).toHaveBeenCalledTimes(4);
  expect(previous.dispose).toHaveBeenCalledTimes(1);
  expect(next.dispose).not.toHaveBeenCalled();
  expect(centre.dispose).not.toHaveBeenCalled();
  models.dispose();
  for (const { value } of load.mock.results) expect(value.dispose).toHaveBeenCalledTimes(1);
});

it("keeps the existing settings and the confirmed car for the visit", () => {
  const { meta, selection } = game;
  const visit = new Map();
  const form = createStartForm(meta, "15", undefined, visit);
  const options = form.options.peek();
  expect(otherSettings(meta, options, planStart(meta, options), selection!.options).map(({ id }) => id))
    .toEqual(["qualite", "niveau", "aide"]);
  form.choose("voiture", "orvane");
  expect(createStartForm(meta, "15", undefined, visit).options.peek().voiture).toBe("orvane");
  expect(meta.parts).toBeUndefined();
});

it("retains the two surviving meshes when the carousel crosses a midpoint", () => {
  const view = { width: 412, height: 560 };
  const r = new Scene({ view, theme: createRecordingRenderer3D().theme, reducedMotion: true });
  const camera = createPerspectiveCamera(view, { target: [0, 0, 0], distance: 11 });
  const look = {};
  const fleet = new Map(carIds.map(id => [id, [{
    pivot: [0, 0, 0] as const,
    model: { vertices: new Float32Array(30), indices: Uint32Array.of(0, 1, 2) },
  }]]));
  const meshes = garageMeshes();
  const draw = (at: number) => {
    const slots = garageSlots(at);
    r.begin(camera, look);
    meshes.keep(r, slots, slots.map(({ car }) => car === "cadrin-gt" ? undefined : fleet.get(car)));
    for (const { car } of slots) {
      if (!meshes.draw(r, car)) drawCar(r, [0.28, 0.36, 0.41, 1], false, false, false);
    }
  };
  const batchOf = (id: Car) => r.batches.find(batch => batch.model === fleet.get(id)![0].model);
  draw(0.49);
  const ternik = batchOf("ternik");
  const orvane = batchOf("orvane");
  const vacum = batchOf("vacum-gt");
  draw(0.51);
  expect(r.dropped).toEqual([vacum]);
  expect(batchOf("vacum-gt")).toBeUndefined();
  expect(batchOf("ternik")).toBe(ternik);
  expect(batchOf("orvane")).toBe(orvane);
  expect([ternik?.count, orvane?.count]).toEqual([1, 1]);
  const placeholder = r.batches.find(batch => batch.count && (batch.model?.vertices.length ?? 0) > 30);
  expect(placeholder).toBeDefined();
  draw(0.49);
  draw(0.51);
  expect(r.batches.find(batch => batch.count && batch.model?.vertices.length! > 30)).toBe(placeholder);
});

it("publishes every model's attribution independently of the chooser", () => {
  const credits = game.meta.credits!;
  for (const { title, author, source } of Object.values(cars)) {
    const credit = credits.find(({ href }) => href === source);
    expect(credit?.text).toContain(title);
    expect(credit?.text).toContain(author);
    expect(credit?.text).toContain(texts.modified);
  }
  expect(credits.some(({ href }) => href === modelLicence)).toBe(true);
});
