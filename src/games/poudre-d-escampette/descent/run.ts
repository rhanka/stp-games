import { signal } from '@preact/signals';
import type { GameContext, GameInstance, Outcome } from '../../../core/contract';
import { worded, type Words } from '../../../core/words';
import { clamp } from '../maths';
import { createHand } from './hand';
import { drawAlpineHud, type TrickLabels } from './hud';
import type { StripDecorator } from './land';
import { drawMap } from './map';
import { DescentRenderer } from './render';
import { DT, speedOf, start, step, type Ride } from './rules';
import { formatOutcome, scoreRun } from './score';
import type { Course, Surface } from './track';
import { createView, type NightScene } from './view';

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

export interface RunConfig {
  readonly course: Course;
  readonly texts: RunTexts;
  readonly decorate?: StripDecorator;
  readonly night?: () => NightScene;
}

/** Places a rider at a known lesson spot; ignores obsolete saved formats. */
export function prepareAlpine(base: Ride, prepared: string | undefined, course: Course): Ride {
  if (!prepared || !prepared.startsWith('lesson:')) return base;
  const place = (s: number, xOff = 0, extra: Partial<Ride> = {}): Ride => {
    const x = course.centre(s) + xOff;
    return { ...base, s, x, y: course.ground(x, s), speed: 17, ...extra };
  };
  if (prepared === 'lesson:steer') return place(25, 0, { speed: 15 });
  if (prepared === 'lesson:jump') {
    const pad = course.jumps[0];
    return pad ? place(Math.max(10, pad.s - 22), pad.xOffset, { speed: 17 }) : place(30);
  }
  if (prepared === 'lesson:trick') {
    const pad = course.jumps.find((p) => p.flipAllowed) ?? course.jumps[0];
    const s = pad ? pad.s + 6 : 60;
    const x = course.centre(s) + (pad?.xOffset ?? 0);
    return { ...base, s, x, y: course.ground(x, s) + 3.4, vy: 2.2, speed: 18, air: true, flipAllowed: true };
  }
  if (prepared === 'lesson:rail') {
    const rail = course.rails[0];
    return rail ? place(rail.sStart - 16, rail.xOffset, { speed: 15 }) : place(30);
  }
  if (prepared === 'lesson:absorb') return place((course.moguls?.sStart ?? 30) + 12, 0, { speed: 15 });
  return base;
}

export function createAlpineRun(ctx: GameContext, config: RunConfig): GameInstance {
  const { course, texts, decorate, night } = config;
  const craft = ctx.options.materiel === 'board' ? 'board' : 'skis';
  const learning = ctx.prepared?.startsWith('lesson:') ?? false;
  let ride = prepareAlpine(start(craft, course), ctx.prepared, course);
  let frozen = ctx.prepared === 'lesson:trick';

  let width = 336, height = 480, pixels = 1;
  let moved = false;
  let calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const view = ctx.options.vue === '2d' ? undefined : createView(ride.craft, course, decorate, undefined, night);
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
    fit(next) {
      ({ width, height } = next);
      // Wide shapes carry no `pixels` field so other games stay untouched; infer it from `over.left` (174 CSS px) until render supplies `r.pixels`.
      pixels = next.pixels ?? (next.wide && next.over.left > 0 ? 174 / next.over.left : 1);
    },
    field: () => {
      const bottom = Math.max(0, height - 64);
      return [0, 0, width, 0, width, bottom, 0, bottom];
    },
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
      if (frozen && !input.spin && !input.flip && !input.grab && !input.steer) return;
      frozen = false;

      ride = step(ride, input, course);
      if (ctx.did) {
        if (Math.abs(ride.edge) > 0.22) ctx.did('turned');
        if (ride.event === 'jump') ctx.did('jumped');
        if (ride.event === 'trick' || (ride.air && (Math.abs(ride.spinAngle) > 0.65 || Math.abs(ride.flipAngle) > 0.65 || ride.grabHold >= 0.14))) {
          ctx.did('tricked');
        }
        if (ride.railId !== null || ride.event === 'rail') ctx.did('railed');
        if (ride.mogulsAbsorbed > prev.mogulsAbsorbed) ctx.did('absorbed');
      }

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
      if (!ride.finished || learning) {
        status.value = ride.fall ? texts.fall : ride.railId ? texts.rail : ride.air ? texts.air
          : !moved && ride.tick < 195 ? worded(texts.ready) : texts.ground[surface];
      } else {
        const seconds = ride.tick * DT;
        const result = scoreRun(course.kind, ride, seconds);
        score.value = result.total;
        stars.value = result.stars;
        status.value = texts.finish;
        outcome.value = {
          result: 'won',
          score: result.total,
          message: formatOutcome(course.kind, result, seconds, ride.falls, texts.finish, texts.falls),
        };
      }
    },
    render(r) {
      if (r.pixels) pixels = r.pixels;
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
