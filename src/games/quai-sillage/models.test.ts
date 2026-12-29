import { readFileSync, readdirSync, statSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { expect, it, vi } from "vitest";
import { createGarage } from "./garage";
import { CAR_DIRECTORY, carStem, carIds, carOf, cars, decodeCar, defaultCar, noteCarDownload, rivalOf } from "./models";

const directory = new URL(`../../../public/${CAR_DIRECTORY}`, import.meta.url);
const budgets = [
  { tier: "low", bytes: 150_000, triangles: 12_000 },
  { tier: "medium", bytes: 450_000, triangles: 40_000 },
  { tier: "high", bytes: 1_500_000, triangles: 150_000 },
] as const;

it.each(carIds)("%s ships three compatible meshes with distinct wheel pivots", (car) => {
  const triangles = budgets.map(({ bytes, triangles }, tier) => {
    const stem = carStem(car, tier as 0 | 1 | 2);
    const compressed = readFileSync(new URL(stem + ".car", directory));
    const atlas = car === "goblin" ? statSync(new URL(stem + ".webp", directory)).size : 0;
    expect(compressed.length + atlas, `${stem} compressed bytes`).toBeLessThanOrEqual(bytes);
    const parts = decodeCar(Uint8Array.from(gunzipSync(compressed)).buffer);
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
    const count = parts.reduce((sum, { model }) => sum + model.indices.length / 3, 0);
    expect(count, `${stem} triangles`).toBeLessThanOrEqual(triangles);
    return count;
  });
  expect(triangles[1]).toBeGreaterThan(triangles[0] * 2);
  expect(triangles[2]).toBeGreaterThan(triangles[1] * 1.6);
});

it("keeps every car file together within 8 MB compressed", () => {
  // The files on disk are already gzipped (.car) or compressed (.webp atlas), so their sizes are the
  // gzip weight the published archive would carry. 8 MB leaves the 32 MiB archive limit its room.
  let bytes = 0;
  for (const car of carIds) {
    for (const tier of [0, 1, 2] as const) {
      const stem = carStem(car, tier);
      bytes += statSync(new URL(stem + ".car", directory)).size;
      if (car === "goblin") bytes += statSync(new URL(stem + ".webp", directory)).size;
    }
  }
  expect(bytes).toBeLessThanOrEqual(8_000_000);
});

it("limits the published car directory to 17 MB", () => {
  const bytes = readdirSync(directory, { recursive: true, encoding: "utf8" }).reduce((sum, path) => {
    const stat = statSync(new URL(path, directory));
    return sum + (stat.isFile() ? stat.size : 0);
  }, 0);
  expect(bytes).toBeLessThanOrEqual(17_000_000);
});

it.each(carIds)("credits the chosen car and all three rivals in the race for %s", (car) => {
  const view = createGarage();
  const credits = view.describe({ voiture: car }, "11-14").credits!;
  const grid = [car, ...[0, 1, 2].map((index) => rivalOf(car, index))];
  expect(credits).toHaveLength(4);
  expect(credits.map(({ title }) => title)).toEqual(grid.map((id) => cars[id].title));
  expect(new Set(credits.map(({ role }) => role)).size).toBe(4);
  expect(credits.every(({ source }) => source.startsWith("http"))).toBe(true);
  view.dispose?.();
});

it("names a downloaded light car to the worker, and names it again when the worker takes over", () => {
  const url = "https://games.example/race-cars/v3/ternik-low.car";
  const controller = { postMessage: vi.fn() };
  let heard: (() => void) | undefined;
  vi.stubGlobal("navigator", {
    serviceWorker: {
      controller,
      addEventListener: (_type: string, listener: () => void) => { heard = listener; },
    },
  });
  try {
    noteCarDownload(url);
    expect(controller.postMessage).toHaveBeenLastCalledWith({ cars: [url] });
    heard?.();
    expect(controller.postMessage).toHaveBeenCalledTimes(2);
    expect(controller.postMessage).toHaveBeenLastCalledWith({ cars: [url] });
  } finally {
    vi.unstubAllGlobals();
  }
});

it("retains valid car selections and chooses another car in the same class", () => {
  expect(carOf("giimann")).toBe(defaultCar);
  expect(new Set(carIds.map((car) => rivalOf(car))).size).toBe(carIds.length);
  for (const car of carIds) {
    expect(carOf(car)).toBe(car);
    expect(rivalOf(car)).not.toBe(car);
    expect(cars[rivalOf(car)].class).toBe(cars[car].class);
    const grid = [car, ...[0, 1, 2].map((index) => rivalOf(car, index))];
    expect(new Set(grid).size).toBe(4);
  }
});
