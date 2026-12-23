import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, InputEvent, Outcome } from '../../core/contract';
import { FETE } from '../../gl3d/moods';
import type { SceneLook } from '../../gl3d/types';
import { createPose, drawCar, stageOf, stepPose } from './cars3d';
import { createWheel, VIEW } from './controls';
import { createEye, createEyeCamera, followCar } from './eye';
import { drawAction, drawPlace, drawRing, drawTable } from './hud';
import { PAINT } from './kit';
import { type Car, createRace, type Level, step } from './rules';
import { placeAt, STREET } from './street';
import { drawStreet, PIER, SEA } from './street3d';
import { fr as texts } from './texts';

const meta: GameMeta = {
  id: 'degringolade',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  view: VIEW,
  categories: ['adresse'],
  fingers: 2,
  draft: true,
  options: [{
    id: 'niveau',
    label: texts.level,
    choices: [{ value: 'tranquille', label: texts.levels.tranquille }, { value: 'normal', label: texts.levels.normal }],
    default: 'normal',
  }],
};

export const DESCENTS = 5;
/** Seconds after the finish: a touch before the first one is the end of a gesture, and the round ends by itself after the last. */
const PAUSE = { touch: 0.9, end: 2.6 };
const LOOK: SceneLook = { mood: FETE, whole: true, shadow: [...PAINT.ink.slice(0, 3), 0.3] as unknown as SceneLook['shadow'] };

/** A short knock in the hand, where the device can: it says the notch and the golden moment without a look at the ring. */
const knock = (milliseconds: number) => void globalThis.navigator?.vibrate?.(milliseconds);

/** After the finish the car is no longer in the rules: it leaves the pier, and floats. */
function flyOff(car: Car, dt: number): void {
  const ground = placeAt({ x: 0, y: 0, z: 0, heading: 0, pitch: 0 }, car.s).y;
  car.s += car.vs * dt;
  car.nose *= 1 - 3 * dt;
  car.boost = 0;
  if (car.s < PIER) return;
  const floating = SEA - 0.25 - ground;
  car.vy -= 15 * dt;
  car.vs *= 1 - 2.2 * dt; // it falls where the eye can see it
  car.y += car.vy * dt;
  if (car.y > floating) return;
  car.y = floating;
  car.vy = 0;
  car.vs *= 1 - 5 * dt;
}

function create(ctx: GameContext): GameInstance {
  const level = ctx.options.niveau as Level;
  const wheel = createWheel();
  const camera = createEyeCamera(VIEW);
  const newRace = () => createRace({ level, mode: 'descent', seed: Math.floor(ctx.random() * 1e6), cars: [{ car: 'baignoire', driver: 'flaque' }] });
  const times: number[] = [];
  let race = newRace();
  let phase: 'ready' | 'rolling' | 'arrived' = 'ready';
  /** What is drawn: the car of the rules, or the one that has left the pier. */
  let car = race.cars[0];
  let eye = createEye(car);
  let pose = createPose();
  let since = 0;
  let clock = 0;
  let learnt: 'nothing' | 'slide' | 'gold' = 'nothing';

  const status = signal(texts.ready(1, DESCENTS));
  const hint = signal(texts.hints.start);
  const outcome = signal<Outcome | null>(null);

  function start(): void {
    if (phase === 'arrived') {
      race = newRace();
      car = race.cars[0];
      eye = createEye(car);
      pose = createPose();
    }
    phase = 'rolling';
    status.value = texts.running(times.length + 1, DESCENTS);
  }

  /** One line at a time, and none once the golden moment is known. */
  function advise(): string {
    const { hints } = texts;
    if (learnt === 'gold') return '';
    if (car.slide !== 0) return hints.gold;
    if (learnt === 'slide') return hints.again;
    return race.time < 5 ? hints.steer : hints.slide;
  }

  function roll(dt: number): void {
    const command = wheel.step();
    const before = stageOf(car);
    step(race, [command]);
    const after = stageOf(car);
    if (after !== before && (after === 'low' || after === 'gold')) knock(after === 'gold' ? 22 : 8);
    for (const event of race.events) {
      if (event.type === 'slide' && learnt === 'nothing') learnt = 'slide';
      if (event.type === 'release' && event.what === 'gold') learnt = 'gold';
      if (event.type === 'wall' || event.type === 'land') eye.shake = Math.min(1, (event.amount ?? 0) / 8);
    }
    stepPose(pose, car, race.events, command.pull, dt);
    hint.value = advise();
    if (car.finish === null) return;
    times.push(car.finish);
    status.value = texts.arrived(texts.seconds(car.finish));
    hint.value = '';
    phase = 'arrived';
    since = 0;
    car = { ...car, slide: 0, charge: 0, vy: 2.5 };
  }

  return {
    status,
    score: signal(null),
    outcome,
    hint,
    input(event: InputEvent) {
      if (outcome.value) return;
      wheel.input(event);
      if (event.type === 'swipe' || event.phase !== 'down') return;
      if (phase === 'ready' || (phase === 'arrived' && since > PAUSE.touch && times.length < DESCENTS)) start();
    },
    update(dt) {
      if (outcome.value) return;
      clock += dt;
      if (phase === 'rolling') roll(dt);
      else if (phase === 'arrived') {
        wheel.step();
        since += dt;
        const above = car.y;
        flyOff(car, dt);
        stepPose(pose, car, above > car.y + 0.05 && car.vy === 0 ? [{ type: 'land', car: 0, amount: 6 }] : [], 0, dt);
        if (times.length === DESCENTS && since > PAUSE.end) {
          const seconds = times.map(texts.seconds);
          outcome.value = { result: 'finished', message: texts.outcome(seconds, times[0] - Math.min(...times)) };
        }
      }
      // The eye goes to the end of the pier, over the car that floats.
      followCar(eye, phase === 'arrived' ? { ...car, s: Math.min(car.s, STREET.length + 13), y: Math.max(0, car.y) } : car, phase === 'ready' ? 0 : dt);
    },
    render(r) {
      const ring = wheel.ring;
      if (phase === 'arrived' && since > PAUSE.touch) {
        drawTable(r, texts, times, times.length < DESCENTS ? texts.touch : null);
        return;
      }
      // First the car leaves the pier, then the table comes.
      drawPlace(r, texts, times.length + (phase === 'arrived' ? 0 : 1), DESCENTS, race.time);
      if (phase === 'ready') drawAction(r, texts.touch, VIEW.height * 0.9);
      else if (ring && phase === 'rolling') drawRing(r, ring, car);
    },
    render3d(r3) {
      camera.look(eye, r3.reducedMotion);
      r3.begin(camera, LOOK);
      drawStreet(r3, car.s, clock);
      drawCar(r3, car, pose);
    },
    dispose() {},
  };
}

const module: GameModule = { meta, create };
export default module;
