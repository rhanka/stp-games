import { createHash } from "node:crypto";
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

// The names in this folder carry no hash, and a kept light car is never asked again (src/pwa/sw.js keeps it by its
// address alone): a changed car under the same name would never reach a device that has it. Pin every file by the
// first 16 hex digits of its SHA-256, so a change in place refuses the build. Publish changed cars in a new folder
// (for example race-cars/v4/), then set CAR_DIRECTORY in ./models and the CARS address in ../../pwa/sw.js to it,
// and pin the new folder here.
const PINNED_CARS: Readonly<Record<string, string>> = {
  "cadrin-gt-high.car": "fb4fff590e358b9a",
  "cadrin-gt-low.car": "db575e60666141eb",
  "cadrin-gt-medium.car": "9ac8254c9924806c",
  "CC-BY-4.0.txt": "0820b79605d305cb",
  "goblin-high.car": "63528894aa58b3e6",
  "goblin-high.webp": "66c568018e1192fa",
  "goblin-light.car": "90338c691ed98e11",
  "goblin-light.webp": "6a12b1cf6af9645c",
  "goblin-medium.car": "49f88b5aac7341f2",
  "goblin-medium.webp": "477a9e51ef283710",
  "ioneve-high.car": "1afbccd60bb8b905",
  "ioneve-low.car": "164fbfb616beec3a",
  "ioneve-medium.car": "22b6a88682ed0a7a",
  "orvane-high.car": "af046878772f5e8e",
  "orvane-low.car": "d4ef9ed5995e2107",
  "orvane-medium.car": "a5bcaf9bf61a5341",
  "selva-high.car": "ec0222c6d6772b53",
  "selva-low.car": "33e7be88183ad19c",
  "selva-medium.car": "dc805ef6bb059de0",
  "sorell-high.car": "a35d4ac46922fcc9",
  "sorell-low.car": "33f54c047101053e",
  "sorell-medium.car": "60c252c3cd1c5f14",
  "ternik-high.car": "3e40a2ccea79ad43",
  "ternik-low.car": "5c19fed83b2e6678",
  "ternik-medium.car": "4ad82c53654f40d4",
  "vacum-gt-high.car": "818e4d79b853b8cf",
  "vacum-gt-light.car": "16413ec9668208ef",
  "vacum-gt-medium.car": "e19c89ece8d26816",
  "vinish-source-2026-12-27.md": "4eba283f7650cf33",
};
const PUBLISH_ELSEWHERE = "Publish the changed cars in a new folder (for example race-cars/v4/, never in place in this one), "
  + "and set CAR_DIRECTORY (src/games/quai-sillage/models.ts) and the CARS address in src/pwa/sw.js to that folder.";

it("pins the car files by name and SHA-256, so no car changes in place", () => {
  const actual = Object.fromEntries(readdirSync(directory, { recursive: true, encoding: "utf8" })
    .filter((path) => statSync(new URL(path, directory)).isFile())
    .sort()
    .map((path) => [path, createHash("sha256").update(readFileSync(new URL(path, directory))).digest("hex").slice(0, 16)]));
  expect(actual, `The files of ${CAR_DIRECTORY} changed. ${PUBLISH_ELSEWHERE}`).toEqual(PINNED_CARS);
});

it("names the same car folder in CAR_DIRECTORY and in src/pwa/sw.js", () => {
  const worker = readFileSync(new URL("../../pwa/sw.js", import.meta.url), "utf8");
  const address = /const CARS = `\$\{BASE\}([^`]+)`;/.exec(worker)?.[1];
  expect(address, `No CARS address found in src/pwa/sw.js. ${PUBLISH_ELSEWHERE}`).toBeTypeOf("string");
  expect(address, `CAR_DIRECTORY is ${CAR_DIRECTORY} but src/pwa/sw.js keeps the cars of ${address}. ${PUBLISH_ELSEWHERE}`)
    .toBe(CAR_DIRECTORY.replace(/^\.\//, ""));
});

it("limits the published car directory to 17 MB", () => {
  const bytes = readdirSync(directory, { recursive: true, encoding: "utf8" }).reduce((sum, path) => {
    const stat = statSync(new URL(path, directory));
    return sum + (stat.isFile() ? stat.size : 0);
  }, 0);
  expect(bytes).toBeLessThanOrEqual(17_000_000);
});

it.each(carIds)("credits the cover, chosen car and three rivals for %s", (car) => {
  const view = createGarage();
  const credits = view.describe({ voiture: car }, "11-14").credits!;
  const grid = [car, ...[0, 1, 2].map((index) => rivalOf(car, index))];
  const credited = grid.includes("goblin") ? grid : [...grid, "goblin" as const];
  expect(credits.map(({ title }) => title)).toEqual(credited.map((id) => cars[id].title));
  expect(new Set(credits.map(({ role }) => role)).size).toBe(credited.length);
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
