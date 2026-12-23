import { signal } from '@preact/signals';
import type { GameContext, GameInstance, GameMeta, GameModule, Outcome } from '../../core/contract';
import { FluidRenderer } from '../../gl3d/fluid';
import { createHand, VIEW } from './controls';
import { createRide, type HeroId, type Level, REST, speedOf, step } from './rules';
import { FIRST } from './runs';
import { createSlope } from './slope';
import { texts } from './texts';
import { createScene } from './view3d';
import type { Hour } from './sky';

const meta: GameMeta = {
  id: 'poudre-d-escampette',
  title: texts.title,
  summary: texts.summary,
  learning: texts.learning,
  rules: texts.rules,
  players: 1,
  view: VIEW,
  categories: ['adresse'],
  energy: 'very-lively',
  // The whole screen: a thumb plays from its very edge.
  fingers: 2,
  hands: 'one',
  draft: true,
  options: [
    { id: 'niveau', label: texts.options.level, choices: (['facile', 'moyen', 'difficile'] as const).map((value) => ({ value, label: texts.levels[value] })), default: 'facile' },
  ],
};

function create(ctx: GameContext): GameInstance {
  const level = ctx.options.niveau as Level;
  const slope = createSlope({ ...FIRST, seed: 1 + Math.floor(ctx.random() * 1e6) });
  const [hero, hour] = (ctx.prepared ?? 'noisette morning').split(' ') as [HeroId, Hour];
  const ride = createRide(slope, hero, level);
  const scene = createScene(ride, hour);
  const hand = createHand();
  const command = { ...REST };
  const status = signal(texts.ready);
  const outcome = signal<Outcome | null>(null);
  let started = false;
  let after = 0;

  return {
    status,
    score: signal(null),
    outcome,
    input(event) {
      if (outcome.value) return;
      hand.input(event);
      if (!started && event.type !== 'swipe' && event.phase === 'down') {
        started = true;
        status.value = texts.going;
      }
    },
    update(dt) {
      if (outcome.value || !started) return;
      hand.step(command, ride.rider.air);
      step(ride, command);
      scene.step(ride, dt);
      if (ride.finish === null) return;
      after += dt;
      if (after > 2) outcome.value = { result: 'finished', message: texts.arrived(texts.seconds(ride.finish)) };
    },
    render(r) {
      r.text(texts.speed(Math.round(speedOf(ride.rider) * 3.6)), VIEW.width / 2, VIEW.height - 20, 18, r.theme.textInverse, { weight: 'label' });
    },
    render3d: (r3) => scene.draw(r3, ride),
    dispose() {
      hand.release();
    },
  };
}

const module: GameModule = { meta, create, scene: FluidRenderer };
export default module;
