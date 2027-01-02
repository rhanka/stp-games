import { signal } from "@preact/signals";
import type { GameContext, GameInstance, GameModule, GameShape, Outcome } from "../../core/contract";
import { coverPicture } from "./box";
import { inputKind } from "../../core/words";
import { createDrivingControls } from "./controls";
import { controlLayout, drawHud, finishGapLabel, timeLabel } from "./hud";
import { BOOST_SPEED, createRace, lap, LAPS, type Niveau, position, step } from "./rules";
import { chase, RaceRenderer } from "./scene";
import { texts } from "./texts";
import { modelCredits } from "./garage";
import { carIds, carModels, carOf, cars, defaultCar, rivalOf } from "./models";

const view = { width: 360, height: 600 };
const COVER = "dessin";

function create(ctx: GameContext): GameInstance {
  const status = signal(texts.grid);
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const niveau: Niveau = ctx.options.niveau === "facile" || ctx.options.niveau === "difficile" ? ctx.options.niveau : "moyen";
  const race = createRace(ctx.random, niveau);
  const levelWord = niveau === "facile" ? texts.levels.easy : niveau === "difficile" ? texts.levels.hard : texts.levels.medium;
  // Development tools read the live race for screenshots and films.
  const filmState = globalThis as unknown as { wakeRace?: typeof race };
  if (import.meta.env.DEV) filmState.wakeRace = race;
  const choice = carOf(ctx.options.voiture);
  const player = carModels(choice);
  const rivals = race.rivals.map((_, index) => carModels(rivalOf(choice, index)));
  const eye = chase({ player, rivals, choice });
  const flat = ctx.prepared === COVER;
  const quality = ctx.options.qualite ?? "auto";
  const controls = createDrivingControls();
  let shape: GameShape = { ...view, wide: false, over: { left: 0, right: 0 } };
  let pixels = 1;
  let layout = controlLayout(shape);
  const fitControls = (scale: number) => {
    pixels = scale;
    layout = controlLayout(shape, pixels);
    controls.fit(pixels, Math.min(shape.width, shape.height) * pixels);
  };
  const field = () => [0, 0, shape.width, 0, shape.width, shape.height, 0, shape.height];
  return {
    status, score, outcome, written: signal(true),
    fit(next) {
      if (next.wide !== shape.wide) controls.cancelTouches();
      shape = next;
      fitControls(next.pixels ?? pixels);
    },
    field,
    input(event) { controls.input(event, layout); },
    update(dt) {
      if (flat || outcome.value) return;
      const before = race.time;
      const previousLap = lap(race);
      const wasFinished = race.player.finish !== null;
      const wasBoosting = race.boosting;
      const impact = race.impact;
      const command = controls.step(dt);
      const assist = ctx.options.aide !== "sans" && inputKind.value === "touch";
      step(race, { ...command, assist }, dt, ctx.random);
      eye.step(race, dt);
      if (Math.ceil(-race.time) !== Math.ceil(-before) && before < 0) ctx.sound?.(race.time >= 0 ? "high" : "low");
      if (race.boosting && !wasBoosting) ctx.sound?.("gust");
      if (race.impact > impact) ctx.sound?.("bump");
      const pace = race.player.speed / BOOST_SPEED;
      ctx.hold?.("motor", 0.29 + pace * 0.52, 0.64 + pace * 1.24 - race.shift * 0.09);
      ctx.hold?.("tyres", Math.max(race.slide * 0.69, race.brake * pace * 0.37), 0.75 + pace * 0.41);
      ctx.hold?.("wind", pace ** 2 * 0.69 + (race.boosting ? 0.23 : 0), 0.79 + pace * 0.94);
      ctx.hold?.("rain", 0.14);
      const lastLap = lap(race) === LAPS && previousLap !== LAPS;
      if (lastLap) ctx.sound?.("bell");
      const finish = race.player.finish;
      if (finish !== null && !wasFinished) ctx.sound?.("whistle");
      const finishText = () => {
        const gap = finishGapLabel(race);
        const result = gap ? `${texts.finish(position(race), timeLabel(finish!))} · ${gap}` : texts.finish(position(race), timeLabel(finish!));
        return `${result} · ${texts.level} ${levelWord}`;
      };
      if (finish !== null) status.value = finishText();
      else if (lastLap) status.value = texts.lastLap;
      else if (race.time >= 0 && race.time - race.lapStarted > 1.8) status.value = texts.place(position(race));
      if (finish !== null && race.time - finish > 2.1) {
        const rank = position(race);
        score.value = Math.round(finish * 100);
        outcome.value = { result: rank === 1 ? "won" : "lost", message: finishText() };
      }
    },
    render(r) {
      if (flat) return coverPicture(r);
      if (r.pixels !== undefined && r.pixels !== pixels) fitControls(r.pixels);
      drawHud(r, race, shape, layout, controls.pressed, r.reducedMotion, eye.rush, controls.ring);
    },
    render3d: flat ? undefined : (r) => {
      eye.draw(r, race, quality, race.brake > 0.12, race.steer);
    },
    dispose() {
      if (filmState.wakeRace === race) delete filmState.wakeRace;
      player.dispose();
      for (const rival of rivals) rival.dispose();
    },
  };
}

const game: GameModule = {
  meta: {
    id: "quai-sillage",
    title: texts.title,
    summary: texts.summary,
    learning: texts.learning,
    rules: texts.rules,
    credits: modelCredits(),
    players: 1,
    view,
    wide: { height: view.height },
    categories: ["sport", "adresse"],
    energy: "lively",
    fingers: 2,
    // Keep the start form’s existing choice and round matching behaviour.
    showcase: { option: "voiture", rows: ["qualite", "niveau", "aide"] },
    options: [{
      id: "voiture", label: texts.car, default: defaultCar,
      choices: carIds.map((value) => ({
        value,
        label: value in texts.roadTypes ? `${cars[value].name} · ${texts.roadTypes[value as keyof typeof texts.roadTypes]}`
          : texts.prototype(cars[value].name),
      })),
    }, {
      id: "qualite", label: texts.quality, default: "auto",
      choices: Object.entries(texts.tiers).map(([value, label]) => ({ value, label })),
    }, {
      id: "niveau", label: texts.level, default: "moyen",
      choices: [
        { value: "facile", label: texts.levels.easy },
        { value: "moyen", label: texts.levels.medium },
        { value: "difficile", label: texts.levels.hard },
      ],
    }, {
      id: "aide", label: texts.assist, default: "avec", remember: true,
      choices: [{ value: "avec", label: texts.withAssist }, { value: "sans", label: texts.withoutAssist }],
    }],
  },
  create,
  selection: { options: ["voiture"] },
  scene: RaceRenderer,
  cover: { prepared: COVER, area: { x: 0, y: view.height - view.width, size: view.width }, play: () => {} },
};

export default game;
