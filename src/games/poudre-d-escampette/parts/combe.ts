import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameShape, Outcome } from '../../../core/contract';
import { locale } from '../../../core/i18n';
import { measured, worded } from '../../../core/words';
import { clamp } from '../maths';
import { LENGTH, snow } from '../descent/course';
import { createHand } from '../descent/hand';
import { drawMap } from '../descent/map';
import { DescentRenderer } from '../descent/render';
import { DT, speedOf, start, step, type Craft, type Ride } from '../descent/rules';
import { downhill } from '../descent/texts';
import { createView } from '../descent/view';

const SURFACE = { groomed: [.54, .83, 1.03], powder: [.47, .66, .61], ice: [.79, 1.42, 1.36], crust: [.72, 1.03, .83] } as const;
const secondsText = new Intl.NumberFormat(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const SAVE_PREFIX = 'combe/1/';
const VIEW = { width: 336, height: 480, wide: false, over: { left: 0, right: 0 } };

function restore(craft: Craft, prepared?: string): Ride {
  const ride = start(craft);
  if (!prepared?.startsWith(SAVE_PREFIX)) return ride;
  try {
    const data: unknown = JSON.parse(prepared.slice(SAVE_PREFIX.length));
    if (!data || typeof data !== 'object') return ride;
    const snapshot = data as Partial<Ride>;
    if ((snapshot.craft !== 'skis' && snapshot.craft !== 'board') || !(Number(snapshot.s) >= 0 && Number(snapshot.s) < LENGTH)
      || !(Number(snapshot.tick) >= 0) || snapshot.finished !== false) return ride;
    for (const key of Object.keys(ride) as (keyof Ride)[]) {
      if (typeof snapshot[key] !== typeof ride[key] || typeof ride[key] === 'number' && !Number.isFinite(snapshot[key])) return ride;
    }
    return { ...ride, ...snapshot, craft, event: 'none' };
  } catch {
    return ride;
  }
}

export default function createCombe(ctx: GameContext): GameInstance {
  const craft = ctx.options.materiel === 'board' ? 'board' : 'skis';
  let ride = restore(craft, ctx.prepared);
  let shape: GameShape = VIEW;
  let moved = false;
  let calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const solid = ctx.options.vue !== '2d';
  const view = solid ? createView() : undefined;
  view?.reset();
  let drew = false;
  let drawnTick = ride.tick;
  const hand = createHand();
  const status = signal(worded(downhill.ready));
  const score = signal<number | null>(null);
  const outcome = signal<Outcome | null>(null);
  const stars = signal(0);
  const saves = signal('');
  const save = () => { if (!ride.finished) saves.value = SAVE_PREFIX + JSON.stringify(ride); };

  return {
    status, score, outcome, stars, saves,
    fit(next) { shape = next; },
    field: () => [0, 0, shape.width, 0, shape.width, shape.height, 0, shape.height],
    input(event) {
      if (event.type !== 'swipe' && event.phase === 'down') moved = true;
      hand.input(event, shape.pixels ?? 1);
    },
    pause() {
      hand.release();
      save();
    },
    update() {
      if (ride.finished) return;
      const input = hand.read();
      moved ||= !!input.steer || input.crouch;
      ride = step(ride, input);
      view?.step(ride, calm);
      const surface = snow(ride.x, ride.s);
      const [edgeGain, rollPitch, edgePitch] = SURFACE[surface];
      const speed = clamp(speedOf(ride) / 30.55, 0, 1);
      ctx.hold?.('wind', speed ** 1.7 * .85, .67 + speed * .68);
      if (!ride.air && !ride.fall) {
        ctx.hold?.('rolling', .24 * speed * edgeGain, rollPitch);
        ctx.hold?.('tyres', clamp(Math.abs(ride.edge) * .19 + ride.skid * .77, 0, .75) * speed * edgeGain, edgePitch);
      }
      if (ride.event === 'fall' || ride.event === 'land') ctx.sound?.('thud', 0, undefined, ride.event === 'fall' ? .90 : .62);
      status.value = ride.fall ? downhill.fall : ride.air ? downhill.air
        : !moved && ride.tick < 195 ? worded(downhill.ready) : downhill.ground[surface];
      if (ride.finished) {
        const seconds = ride.tick * DT;
        const points = Math.max(1, Math.round(20_000 - 100 * seconds - 250 * ride.falls));
        score.value = points;
        stars.value = seconds <= 100 && ride.falls <= 2 ? 3 : seconds <= 120 && ride.falls <= 7 ? 2 : 1;
        status.value = downhill.finish;
        outcome.value = { result: 'won', score: points, message: `${downhill.finish} · ${measured(secondsText.format(seconds), 's')} · ${downhill.falls(ride.falls)}` };
      } else if (ride.tick % 180 === 0) save();
    },
    render(r) {
      const { width, height } = shape;
      if (!view) drawMap(r, ride, width, height);
      const x = 12;
      const y = height - 59;
      r.rect(x, y - 4, 95, 47, [.07, .16, .23, .94], { radius: 9 });
      r.text(String(Math.round(speedOf(ride) * 3.6)), x + 8, y + 21, 24, [1, 1, 1, 1], { align: 'left', weight: 'label' });
      r.text('km/h', x + 53, y + 26, 13, [.91, .95, .98, 1], { align: 'left' });
      r.rect(x - 1, height - 12, width - x * 2 + 2, 6, [.07, .16, .23, 1], { radius: 3 });
      r.rect(x, height - 11, width - x * 2, 4, [.85, .92, .95, 1], { radius: 2 });
      r.rect(x, height - 11, (width - x * 2) * ride.s / LENGTH, 4, [.08, .39, .38, 1], { radius: 2 });
    },
    ...(view && {
      sceneRenderer: DescentRenderer,
      render3d(r3) {
        calm = r3.reducedMotion;
        if (drew) view.startAssets();
        drew = true;
        const elapsed = clamp((ride.tick - drawnTick) * DT || DT, DT, .1);
        drawnTick = ride.tick;
        view.draw(r3, ride, elapsed);
      },
    }),
    dispose: () => hand.release(),
  };
}
