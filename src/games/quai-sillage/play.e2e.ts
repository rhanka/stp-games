import { expect, type Page } from "@playwright/test";
import { settled } from "../../../e2e/driver";
import type { FullRound, PlayFullRound } from "../../../e2e/play";

async function startRace({ page, start }: FullRound, keyboard = false) {
  // The simulated round has no chooser and still tests the race itself.
  if (typeof page.context !== "function") return start();
  const play = page.getByRole("button", { name: "Jouer", exact: true });
  if (keyboard) await play.press("Enter");
  else {
    await settled(page);
    await play.tap();
    await page.getByRole("heading", { name: "Choisis ta voiture" }).waitFor();
    await settled(page);
  }
  const car = page.getByRole("heading", { name: "Orvane", exact: true });
  if (keyboard) await page.locator(".carousel__track").press("ArrowRight");
  else await page.getByRole("button", { name: "Suivante" }).tap();
  await expect(car).toBeVisible();
  await expect(page.locator("main.play")).toHaveCount(0);
  const confirm = page.getByRole("button", { name: "Prendre le départ" });
  if (keyboard) await confirm.press("Enter");
  else await confirm.tap();
  await expect(page.locator("main.play .stage canvas")).toBeFocused();
}

const play: PlayFullRound = async (round) => {
  const { choose, untilEnd, tap } = round;
  await choose("Légère");
  await startRace(round);
  await untilEnd((turn) => tap(turn % 2 ? 0.12 : 0.87, 0.89), { timeout: 120_000, interval: 900 });
};

export const byKeyboard: PlayFullRound = async (round) => {
  const { page, untilEnd } = round;
  await startRace(round, true);
  await untilEnd((turn) => page.keyboard.press(["Space", "ArrowLeft", "ArrowDown", "ArrowRight"][turn % 4], { delay: 110 }), {
    timeout: 120_000, interval: 900,
  });
};

export async function afterRound(page: Page) {
  await expect(page.getByRole("button", { name: "Rejouer" })).toBeVisible();
  await settled(page);
  await page.getByRole("button", { name: "Changer de voiture" }).tap();
  await expect(page.getByRole("heading", { name: "Orvane", exact: true })).toBeVisible();
  await settled(page);
  await page.getByText("Crédits des modèles", { exact: true }).tap();
  const licenses = page.getByRole("link", { name: "CC BY 4.0" });
  await expect(licenses).toHaveCount(8);
  const target = await licenses.first().boundingBox();
  expect(target?.width).toBeGreaterThanOrEqual(44);
  expect(target?.height).toBeGreaterThanOrEqual(44);
  await licenses.first().press("Escape");
  await expect(page.getByText("Crédits des modèles", { exact: true })).toBeFocused();
  await expect(licenses.first()).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.locator(".wake-selection")).toHaveCount(0);
}

export default play;
