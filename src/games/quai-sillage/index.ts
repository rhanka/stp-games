import { signal } from "@preact/signals";
import type { Action, GameContext, GameInstance, GameModule, GameShape, Outcome } from "../../core/contract";
import { box, coverPicture } from "./box";
import { createGarage, garage } from "./garage";
import { type Button, controlAt, controlLayout, drawHud, timeLabel } from "./hud";
import { createRace, position, step } from "./rules";
import { chase, RaceRenderer } from "./scene";
import { texts } from "./texts";
import { carIds, carModels, carOf, cars, defaultCar, rivalOf } from "./models";

const view = { width: 360, height: 600 };
const COVER = "dessin";

function create(ctx: GameContext): GameInstance {
  const status = signal(texts.grid);
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const race = createRace();
  const choice = carOf(ctx.options.voiture);
  const player = carModels(choice);
  const rival = carModels(rivalOf(choice));
  const eye = chase({ player, rival, choice });
  const flat = ctx.prepared === COVER;
  const quality = ctx.options.qualite ?? "auto";
  const keys = new Set<Action>();
  const fingers: [Button | null, Button | null] = [null, null];
  const touching = [false, false];
  let shape: GameShape = { ...view, wide: false, over: { left: 0, right: 0 } };
  let layout = controlLayout(shape);
  const pressed = (button: Action) => keys.has(button) || fingers.includes(button as Button);
  const braking = () => pressed("down") || pressed("secondary");
  const steering = () => Number(pressed("right")) - Number(pressed("left"));
  const field = () => [0, 0, shape.width, 0, shape.width, shape.height, 0, shape.height];
  return {
    status, score, outcome, written: signal(true),
    fit(next) {
      shape = next;
      layout = controlLayout(shape);
    },
    field,
    input(event) {
      if (event.type === "action") {
        if (event.phase === "down") keys.add(event.action);
        else keys.delete(event.action);
      }
      if (event.type === "pointer") {
        const finger = event.finger ?? 0;
        if (event.phase === "down") touching[finger] = controlAt(layout, event.x, event.y) !== null;
        if (event.phase === "up" || event.phase === "cancel") touching[finger] = false;
        fingers[finger] = touching[finger] ? controlAt(layout, event.x, event.y) : null;
      }
    },
    update(dt) {
      if (flat || outcome.value) return;
      const before = race.time;
      const wasBoosting = race.boosting;
      const impact = race.impact;
      const brake = braking();
      step(race, { steer: steering(), brake, boost: pressed("primary") }, dt);
      eye.step(race, dt);
      if (Math.ceil(-race.time) !== Math.ceil(-before) && before < 0) ctx.sound?.(race.time >= 0 ? "high" : "low");
      if (race.boosting && !wasBoosting) ctx.sound?.("gust");
      if (race.impact > impact) ctx.sound?.("bump");
      ctx.hold?.("motor", 0.41 + race.player.speed * 0.005, 0.66 + race.player.speed * 0.024 - race.shift * 0.064);
      ctx.hold?.("tyres", Math.max(race.slide * 0.46, brake ? race.player.speed * 0.008 : 0), 0.89);
      ctx.hold?.("wind", race.player.speed * 0.008 + (race.boosting ? 0.22 : 0), 0.87 + race.player.speed * 0.013);
      ctx.hold?.("rain", 0.14);
      if (race.time >= 0) status.value = texts.place(position(race));
      const finish = race.player.finish;
      if (finish !== null) {
        const rank = position(race);
        score.value = Math.round(finish * 100);
        outcome.value = { result: rank === 1 ? "won" : "lost", message: texts.finish(rank, timeLabel(finish)) };
      }
    },
    render(r) {
      if (flat) return coverPicture(r);
      layout = controlLayout(shape, r.pixels);
      drawHud(r, race, shape, layout, pressed, r.reducedMotion, eye.rush, true);
    },
    render3d: flat ? undefined : (r) => {
      eye.draw(r, race, quality, braking(), steering());
    },
    dispose() {
      player.dispose();
      rival.dispose();
      keys.clear();
      fingers.fill(null);
      touching.fill(false);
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
    players: 1,
    view,
    wide: { height: view.height },
    categories: ["adresse"],
    energy: "lively",
    fingers: 2,
    showcase: garage,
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
    }],
  },
  create,
  createShowcase: createGarage,
  scene: RaceRenderer,
  cover: { box, prepared: COVER, area: { x: 0, y: view.height - view.width, size: view.width }, play: () => {} },
};

export default game;
