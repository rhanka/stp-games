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

export interface RunConfig {
  readonly course: Course;
  readonly texts: RunTexts;
  readonly decorate?: StripDecorator;
}

/** Places a rider at a known lesson or screenshot spot; ignores obsolete saved formats. */
export function prepareAlpine(base: Ride, prepared: string | undefined, course: Course): Ride {
  if (!prepared || (!prepared.startsWith('lesson:') && !prepared.startsWith('shot:'))) return base;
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

  // Deterministic screenshot poses for tmp/ski-teens/pictures.mjs
  if (prepared === 'shot:kicker40') {
    const pad = course.jumps.find((p) => p.kind === 'kicker-s') ?? course.jumps[0];
    return pad ? place(Math.max(0, pad.s - 40), pad.xOffset, { speed: 16 }) : base;
  }
  if (prepared === 'shot:halfspin') {
    const pad = course.jumps.find((p) => p.kind === 'kicker-l') ?? course.jumps[0];
    const s = pad ? pad.s + 11 : 120;
    const x = course.centre(s) + (pad?.xOffset ?? 0);
    return { ...base, s, x, y: course.ground(x, s) + 4.0, vy: 0.6, speed: 20, air: true, flipAllowed: true, spinAngle: Math.PI };
  }
  if (prepared === 'shot:grab') {
    const pad = course.jumps.find((p) => p.kind === 'kicker-m') ?? course.jumps[0];
    const s = pad ? pad.s + 9 : 120;
    const x = course.centre(s) + (pad?.xOffset ?? 0);
    return { ...base, s, x, y: course.ground(x, s) + 3.2, vy: 0.4, speed: 19, air: true, flipAllowed: true, grab: 'nose', grabHold: 0.35, bestGrab: 'nose', bestGrabHold: 0.35 };
  }
  if (prepared === 'shot:rail') {
    const rail = course.rails.find((r) => r.kind === 'rail-kink' || r.kind === 'rail-flat') ?? course.rails[0];
    if (!rail) return base;
    const s = (rail.sStart + rail.sEnd) * 0.5;
    const x = course.centre(s) + rail.xOffset;
    return { ...base, s, x, y: course.ground(x, s) + rail.height, speed: 15, railId: rail.id, railKind: rail.kind, railDist: 6, railBalance: 0.18 };
  }
  if (prepared === 'shot:halfpipe') {
    const hp = course.halfPipe;
    return hp ? place(hp.sStart + 28, -4.5, { speed: 19, edge: -0.55 }) : base;
  }
  if (prepared === 'shot:mogul') {
    const s = (course.moguls?.sStart ?? 30) + 120;
    return place(s, 0.2, { speed: 15, crouch: 0.9, charge: 0.85, mogulsAbsorbed: 6 });
  }
  if (prepared === 'shot:landing') {
    const pad = course.jumps[0];
    const s = pad ? pad.s + pad.table + pad.landing * 0.4 : 110;
    return place(s, pad?.xOffset ?? 0, { speed: 20, landing: 0.24, crouch: 0.65 });
  }
  return base;
}

export function createAlpineRun(ctx: GameContext, config: RunConfig): GameInstance {
  const { course, texts, decorate } = config;
  const craft = ctx.options.materiel === 'board' ? 'board' : 'skis';
  const learning = ctx.prepared?.startsWith('lesson:') ?? false;
  let ride = prepareAlpine(start(craft, course), ctx.prepared, course);
  let frozen = ctx.prepared === 'lesson:trick';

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
