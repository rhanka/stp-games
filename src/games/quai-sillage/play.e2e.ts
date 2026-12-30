import type { PlayFullRound } from "../../../e2e/play";

const play: PlayFullRound = async ({ choose, start, untilEnd, tap }) => {
  await choose("Légère");
  await start();
  await untilEnd((turn) => tap(turn % 2 ? 0.12 : 0.87, 0.89), { timeout: 120_000, interval: 900 });
};

export const byKeyboard: PlayFullRound = async ({ start, page, untilEnd }) => {
  await start();
  await untilEnd((turn) => page.keyboard.press(["Space", "ArrowLeft", "ArrowDown", "ArrowRight"][turn % 4], { delay: 110 }), {
    timeout: 120_000, interval: 900,
  });
};

export default play;
