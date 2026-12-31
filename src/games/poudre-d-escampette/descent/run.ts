import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, Outcome, Renderer, TutorialStep } from '../../../core/contract';
import { worded, type Words } from '../../../core/words';
import type { AlpineLater } from '../later';
import { clamp } from '../maths';
import { createHand } from './hand';
import { drawAlpineHud, type TrickFormatter, type TrickLabels } from './hud';
import type { MapExtra } from './map';
import { DescentRenderer } from './render';
import { DT, setTrickEvaluator, speedOf, start, step, type Input, type Ride } from './rules';
import type { RunScore } from './score';
import type { Course, Surface } from './track';
import { createView, type ViewExtras } from './view';

let loadedLater: AlpineLater | undefined;

/** Installs or clears the deferred alpine bundle (used by tests to verify async arrival). */
export function setAlpineLater(later: AlpineLater | undefined) {
  loadedLater = later;
  setTrickEvaluator(later?.evaluateTrick);
}

export interface RunTexts {
  readonly ready: Words;
  readonly ground: Readonly<Record<Surface, string>>;
  readonly air: string;
  readonly fall: string;
  readonly finish: string;
  falls(n: number): string;
  readonly tricks: TrickLabels;
}

export interface RunExtension {
  readonly step?: (previous: Readonly<Ride>, input: Readonly<Input>, course: Course) => Ride;
  readonly score?: (ride: Readonly<Ride>, seconds: number) => RunScore;
  readonly formatOutcome?: (result: RunScore, seconds: number, falls: number, finishText: string, fallsText: (n: number) => string) => string;
  readonly prepare?: (base: Ride, prepared: string | undefined, course: Course) => Ride | undefined;
  readonly view?: ViewExtras;
  readonly map?: MapExtra;
  readonly formatTrick?: TrickFormatter;
  readonly hud?: (r: Renderer, ride: Readonly<Ride>, width: number, y: number) => void;
  readonly sceneRenderer?: typeof DescentRenderer;
  readonly onStep?: (ride: Readonly<Ride>, prev: Readonly<Ride>, speed: number, ctx: GameContext) => string | undefined;
  readonly onSilence?: (hold: GameContext['hold']) => void;
}

export interface RunConfig {
  readonly course: Course;
  readonly texts: RunTexts;
  readonly ext?: RunExtension;
}

export function alpinePartMeta(
  story: { readonly summary: string; readonly rules: Words[]; readonly lesson: readonly { text: string; keys?: string }[] },
  steps: readonly (readonly [string, string?])[],
): Partial<GameMeta> {
  const tutorial: TutorialStep[] = story.lesson.map((s, i) => ({
    ...s,
    ...(steps[i]?.[0] && { start: { prepared: steps[i][0] } }),
    ...(steps[i]?.[1] && { action: steps[i][1] }),
  }));
  return {
    fingers: undefined, hands: 'one', endless: undefined, transientRound: true,
    upright: { width: 360 }, around: true, look: { place: 'garden', effects: true },
    summary: story.summary, rules: story.rules, tutorial,
  };
}

export function createAlpineRun(ctx: GameContext, { course, texts, ext }: RunConfig): GameInstance {
  const craft = ctx.options.materiel === 'board' ? 'board' : 'skis';
  const learning = ctx.prepared?.startsWith('lesson:') ?? false;
  const resetLesson = () => loadedLater?.prepareAlpine(start(craft, course), ctx.prepared, course, ext?.prepare) ?? start(craft, course);
  let ride = resetLesson();
  let frozen = ctx.prepared === 'lesson:trick';
  let width = 336, height = 480, pixels = 1, moved = false, disposed = false;
  let calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const view = ctx.options.vue === '2d' ? undefined : createView(ride.craft, course, ext?.view);
  view?.reset(ride.s);
  let waitingLater = (!view || learning) && !loadedLater && !!ctx.later;
  if (loadedLater) { setTrickEvaluator(loadedLater.evaluateTrick); view?.attach(loadedLater); }
  else if (ctx.later) {
    ctx.later().then((mod) => {
      setAlpineLater(mod as AlpineLater);
      const wasWaiting = waitingLater;
      waitingLater = false;
      if (disposed) return;
      if (wasWaiting && learning) {
        ride = resetLesson();
        frozen = ctx.prepared === 'lesson:trick';
        drawnTick = undefined;
        view?.reset(ride.s);
      }
      view?.attach(loadedLater!);
    }, () => { waitingLater = false; });
  }
  let drawnTick: number | undefined;
  const hand = createHand();
  const status = signal(worded(texts.ready));
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const stars = signal(0);
  const silence = () => {
    ext?.onSilence?.(ctx.hold);
    loadedLater?.silenceAlpine(ctx.hold);
  };
  const pause = () => { hand.release(); silence(); };

  return {
    status, score, outcome, stars,
    fit(next) { ({ width, height, pixels = 1 } = next); },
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
      if (ride.finished || waitingLater) return;
      const prev = ride, input = hand.read(ride.air);
      moved ||= !!input.steer || input.crouch;
      if (frozen && !input.spin && !input.flip && !input.grab && !input.steer) return;
      frozen = false;

      ride = (ext?.step ?? step)(ride, input, course);
      if (ctx.did) {
        if (Math.abs(ride.edge) > 0.22) ctx.did('turned');
        if (ride.event === 'jump') ctx.did('jumped');
        if (ride.event === 'trick' || (ride.air && (Math.abs(ride.spinAngle) > 0.65 || Math.abs(ride.flipAngle) > 0.65 || ride.grabHold >= 0.14))) {
          ctx.did('tricked');
        }
      }

      view?.step(ride, calm);
      const surface = course.snow(ride.x, ride.s);
      const speed = clamp(speedOf(ride) / 30.55, 0, 1);
      const extraStatus = ext?.onStep?.(ride, prev, speed, ctx);
      if (ride.finished) silence();
      loadedLater?.stepAlpineAudio(ride, surface, speed, ctx);

      score.value = ride.trickScore;
      if (learning && ride.finished) {
        silence();
        ride = resetLesson();
        frozen = ctx.prepared === 'lesson:trick';
        drawnTick = undefined;
        view?.reset(ride.s);
        status.value = worded(texts.ready);
        return;
      }
      if (!ride.finished) {
        status.value = ride.fall ? texts.fall : extraStatus ?? (ride.air ? texts.air
          : !moved && ride.tick < 195 ? worded(texts.ready) : texts.ground[surface]);
      } else {
        const seconds = ride.tick * DT;
        const result = (ext?.score ?? loadedLater?.scoreCombe)?.(ride, seconds)
          ?? { total: Math.max(100, ride.trickScore), stars: 1 as const, breakdown: {} };
        score.value = result.total;
        stars.value = result.stars;
        status.value = texts.finish;
        outcome.value = {
          result: 'won',
          score: result.total,
          message: (ext?.formatOutcome ?? loadedLater?.formatTimeOutcome)?.(result, seconds, ride.falls, texts.finish, texts.falls) ?? texts.finish,
        };
      }
    },
    render(r) {
      if (r.pixels) pixels = r.pixels;
      if (!view) loadedLater?.drawMap(r, ride, width, height, course, ext?.map);
      drawAlpineHud(r, ride, width, height, course.length, texts.tricks, ext?.formatTrick ?? loadedLater?.formatTrickName, ext?.hud, loadedLater?.drawTrickBadge);
    },
    ...(view && {
      sceneRenderer: ext?.sceneRenderer ?? DescentRenderer,
      render3d(r3) {
        calm = r3.reducedMotion;
        if (drawnTick !== undefined) view.startAssets();
        const elapsed = Math.min((ride.tick - (drawnTick ?? ride.tick)) * DT, .1);
        drawnTick = ride.tick;
        view.draw(r3, ride, elapsed);
      },
    }),
    dispose() { disposed = true; pause(); view?.dispose(); },
  };
}
