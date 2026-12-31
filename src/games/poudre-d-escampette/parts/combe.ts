import { signal } from '@preact/signals';
import type { GameContext, GameInstance, Outcome } from '../../../core/contract';
import { locale } from '../../../core/i18n';
import { measured, worded } from '../../../core/words';
import { clamp } from '../maths';
import { LENGTH, snow } from '../descent/course';
import { createHand } from '../descent/hand';
import { drawMap } from '../descent/map';
import { DescentRenderer } from '../descent/render';
import { DT, speedOf, start, step } from '../descent/rules';
import { downhill } from '../stories/combe';
import { createView } from '../descent/view';

const SURFACE = { groomed: [.54, .83, 1.03], powder: [.47, .66, .61], ice: [.79, 1.42, 1.36], crust: [.72, 1.03, .83] } as const;

export default function createCombe(ctx: GameContext): GameInstance {
  let ride = start(ctx.options.materiel === 'board' ? 'board' : 'skis');
  let width = 336, height = 480, pixels = 1;
  let moved = false;
  let calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const view = ctx.options.vue === '2d' ? undefined : createView(ride.craft);
  view?.reset();
  let drawnTick: number | undefined;
  const hand = createHand();
  const status = signal(worded(downhill.ready));
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const stars = signal(0);
  const hold = ctx.hold;
  const silence = () => {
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
      const input = hand.read();
      moved ||= !!input.steer || input.crouch;
      ride = step(ride, input);
      view?.step(ride, calm);
      const surface = snow(ride.x, ride.s);
      const [edgeGain, rollPitch, edgePitch] = SURFACE[surface];
      const speed = clamp(speedOf(ride) / 30.55, 0, 1);
      if (ride.finished) silence();
      else {
        hold?.('wind', speed ** 1.7 * .85, .67 + speed * .68);
        const contact = ride.air || ride.fall ? 0 : speed * edgeGain;
        hold?.('rolling', .24 * contact, rollPitch);
        hold?.('tyres', clamp(Math.abs(ride.edge) * .19 + ride.skid * .77, 0, .75) * contact, edgePitch);
      }
      if (ride.event === 'fall' || ride.event === 'land') ctx.sound?.('thud', 0, undefined, ride.event === 'fall' ? .90 : .62);
      if (!ride.finished) {
        status.value = ride.fall ? downhill.fall : ride.air ? downhill.air
          : !moved && ride.tick < 195 ? worded(downhill.ready) : downhill.ground[surface];
      } else {
        const seconds = ride.tick * DT;
        const points = Math.max(1, Math.round(20_000 - 100 * seconds - 250 * ride.falls));
        score.value = points;
        stars.value = seconds <= 100 && ride.falls <= 2 ? 3 : seconds <= 120 && ride.falls <= 7 ? 2 : 1;
        status.value = downhill.finish;
        const time = seconds.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
        outcome.value = { result: 'won', score: points, message: `${downhill.finish} · ${measured(time, 's')} · ${downhill.falls(ride.falls)}` };
      }
    },
    render(r) {
      if (!view) drawMap(r, ride, width, height);
      const x = 12;
      const y = height - 59;
      const bar = width - 2 * x;
      r.rect(x, y - 4, 104, 47, [.07, .16, .23, .94], { radius: 9 });
      r.text(String(Math.round(speedOf(ride) * 3.6)), x + 57, y + 25, 24, [1, 1, 1, 1], { align: 'right', weight: 'label' });
      r.text('km/h', x + 65, y + 25, 13, [.91, .95, .98, 1], { align: 'left' });
      r.rect(x - 1, height - 12, bar + 2, 6, [.07, .16, .23, 1], { radius: 3 });
      for (const [fill, color] of [[bar, [.85, .92, .95, 1]], [bar * ride.s / LENGTH, [.08, .39, .38, 1]]] as const) {
        r.rect(x, height - 11, fill, 4, color, { radius: 2 });
      }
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
