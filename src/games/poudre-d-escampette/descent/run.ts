import { signal } from '@preact/signals';
import type { GameContext, GameInstance, Outcome } from '../../../core/contract';
import { locale } from '../../../core/i18n';
import { measured, worded, type Words } from '../../../core/words';
import { clamp } from '../maths';
import { createHand } from './hand';
import { drawAlpineHud, type TrickLabels } from './hud';
import type { StripDecorator } from './land';
import { drawMap } from './map';
import { DescentRenderer } from './render';
import { DT, speedOf, start, step, type Ride } from './rules';
import type { Course, Surface } from './track';
import { createView } from './view';

const SURFACE = { groomed: [.54, .83, 1.03], powder: [.47, .66, .61], ice: [.79, 1.42, 1.36], crust: [.72, 1.03, .83] } as const;

export interface RunTexts {
  readonly ready: Words;
  readonly ground: Readonly<Record<Surface, string>>;
  readonly air: string;
  readonly rail: string;
  readonly fall: string;
  readonly finish: string;
  falls(n: number): string;
  readonly tricks: TrickLabels;
}

export interface RunFinish {
  readonly points: number;
  readonly stars: number;
  readonly message: string;
}

export interface RunConfig {
  readonly course: Course;
  readonly texts: RunTexts;
  readonly decorate?: StripDecorator;
  finish?(ride: Readonly<Ride>, seconds: number): RunFinish;
  prepare?(ride: Ride, prepared: string): Ride;
  onStep?(ride: Readonly<Ride>, prev: Readonly<Ride>, did?: (action: string) => void): void;
}

export function createAlpineRun(ctx: GameContext, config: RunConfig): GameInstance {
  const { course, texts, decorate } = config;
  const craft = ctx.options.materiel === 'board' ? 'board' : 'skis';
  let ride = start(craft, course);
  if (ctx.prepared && config.prepare) ride = config.prepare(ride, ctx.prepared);

  let width = 336, height = 480, pixels = 1;
  let moved = false;
  let calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const view = ctx.options.vue === '2d' ? undefined : createView(ride.craft, course, decorate);
  view?.reset(ride.s);
  let drawnTick: number | undefined;
  const hand = createHand();
  const status = signal(worded(texts.ready));
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const stars = signal(0);
  const hold = ctx.hold;
  const hasRails = course.rails.length > 0;
  const silence = () => {
    if (hasRails) hold?.('rail', 0);
    for (const loop of ['wind', 'rolling', 'tyres'] as const) hold?.(loop, 0);
  };
  const pause = () => {
    hand.release();
    silence();
  };

  return {
    status, score, outcome, stars,
    fit(next) { ({ width, height, pixels = 1 } = next); },
    field: () => [0, 0, width, 0, width, height, 0, height],
    input(event) {
      if (event.type !== 'swipe' && event.phase === 'down') moved = true;
      hand.input(event, pixels);
    },
    pause,
    update() {
      if (ride.finished) return;
      const prev = ride;
      const input = hand.read(ride.air);
      moved ||= !!input.steer || input.crouch;
      ride = step(ride, input, course);
      config.onStep?.(ride, prev, ctx.did);
      view?.step(ride, calm);
      const surface = course.snow(ride.x, ride.s);
      const [edgeGain, rollPitch, edgePitch] = SURFACE[surface];
      const speed = clamp(speedOf(ride) / 30.55, 0, 1);
      if (ride.finished) silence();
      else {
        const onRail = ride.railId !== null;
        if (hasRails) hold?.('rail', onRail ? clamp(speed * .65, .18, .65) : 0, .9 + speed * .3);
        hold?.('wind', speed ** 1.7 * .85, .67 + speed * .68);
        const contact = ride.air || ride.fall || onRail ? 0 : speed * edgeGain;
        hold?.('rolling', .24 * contact, rollPitch);
        hold?.('tyres', clamp(Math.abs(ride.edge) * .19 + ride.skid * .77, 0, .75) * contact, edgePitch);
      }
      if (ride.event === 'fall' || ride.event === 'land') ctx.sound?.('thud', 0, undefined, ride.event === 'fall' ? .90 : .62);
      else if (ride.event === 'trick') ctx.sound?.('bell', 0, Math.min(10, ride.comboMult + 2), .75);

      if (course.kind === 'park') score.value = ride.trickScore;
      if (!ride.finished) {
        status.value = ride.fall ? texts.fall : ride.railId ? texts.rail : ride.air ? texts.air
          : !moved && ride.tick < 195 ? worded(texts.ready) : texts.ground[surface];
      } else {
        const seconds = ride.tick * DT;
        const result = config.finish ? config.finish(ride, seconds) : (() => {
          const points = Math.max(1, Math.round(20_000 - 100 * seconds - 250 * ride.falls + ride.trickScore));
          const earned = seconds <= 100 && ride.falls <= 2 ? 3 : seconds <= 120 && ride.falls <= 7 ? 2 : 1;
          const time = seconds.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
          return { points, stars: earned, message: `${texts.finish} · ${measured(time, 's')} · ${texts.falls(ride.falls)}` };
        })();
        score.value = result.points;
        stars.value = result.stars;
        status.value = texts.finish;
        outcome.value = { result: 'won', score: result.points, message: result.message };
      }
    },
    render(r) {
      if (!view) drawMap(r, ride, width, height, course);
      drawAlpineHud(r, ride, width, height, course.length, texts.tricks);
    },
    ...(view && {
      sceneRenderer: DescentRenderer,
      render3d(r3) {
        calm = r3.reducedMotion;
        if (drawnTick !== undefined) view.startAssets();
        const elapsed = Math.min((ride.tick - (drawnTick ?? ride.tick)) * DT, .1);
        drawnTick = ride.tick;
        view.draw(r3, ride, elapsed);
      },
    }),
    dispose() { pause(); view?.dispose(); },
  };
}
