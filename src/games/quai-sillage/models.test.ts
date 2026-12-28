import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { expect, it } from "vitest";
import { CAR_DIRECTORY, carIds, carOf, cars, decodeCar, defaultCar, rivalOf } from "./models";

function readParts(car: keyof typeof cars, tier: string) {
  const file = new URL(`../../../public/${CAR_DIRECTORY}${car}-${tier}.car`, import.meta.url);
  return decodeCar(Uint8Array.from(gunzipSync(readFileSync(file))).buffer);
}

it.each(carIds)("%s ships three compatible meshes with distinct wheel pivots", (car) => {
  const triangles = ["low", "medium", "high"].map((tier) => {
    const parts = readParts(car, tier);
    expect(parts.every(({ model }) => model.indices.length > 0)).toBe(true);
    const wheels = parts.slice(2);
    expect(wheels).toHaveLength(4);
    for (const [{ pivot, model }, index] of wheels.map((part, i) => [part, i] as const)) {
      expect(Math.sign(pivot[0])).toBe(index % 2 === 0 ? -1 : 1);
      expect(Math.sign(pivot[2])).toBe(index < 2 ? -1 : 1);
      expect(pivot[1]).toBeGreaterThan(0.22);
      expect(pivot[1]).toBeLessThan(0.45);
      expect(model.indices.length).toBeGreaterThan(24);
    }
    return parts.reduce((sum, { model }) => sum + model.indices.length / 3, 0);
  });
  expect(triangles[0]).toBeLessThan(27_000);
  expect(triangles[1]).toBeGreaterThan(triangles[0] * 2);
  expect(triangles[2]).toBeGreaterThan(triangles[1] * 1.6);
});

it("retains valid car selections and chooses another car in the same class", () => {
  expect(carOf("giimann")).toBe(defaultCar);
  expect(new Set(carIds.map(rivalOf)).size).toBe(carIds.length);
  for (const car of carIds) {
    expect(carOf(car)).toBe(car);
    expect(rivalOf(car)).not.toBe(car);
    expect(cars[rivalOf(car)].class).toBe(cars[car].class);
  }
});
