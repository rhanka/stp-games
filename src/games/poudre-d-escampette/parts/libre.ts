import type { Renderer3D } from '../../../core/contract';
import { bake } from '../../../gl3d/bake';
import { withAlpha } from '../../../gl/color';
import { drawBall, paint } from '../hero3d';
import { clamp, DT, near } from '../maths';
import type { Ball, Mode, Play } from '../mode';
import { save } from '../progress';
import type { Level, Ride } from '../rules';
import { planOfRide } from '../runs';
import { texts } from '../stories/classic';
import { drawChalet, drawPine, MODELS, once } from '../works3d';

/** Metres per second of the ball at the start, then what the first kilometre adds. Each one adds a little more than the one before. */
const PACE: Readonly<Record<Level, readonly [number, number]>> = { facile: [12.5, 1.6], moyen: [15, 2.2], difficile: [16, 2.4] };
const GROWS = 0.2;
/** Faster than any skier: the ride always has an end. */
const FASTEST = 36;
export const paceOf = (level: Level, metres: number): number => {
  const far = Math.max(0, metres) / 1000;
  return Math.min(FASTEST, PACE[level][0] + (PACE[level][1] + GROWS * far) * far);
};
/** Metres: behind the skier at the start, and at the most later on. */
const [START, MOST] = [48, 70];

/** In one ride, one after the other: three are shown. After the last one: metres, further each time in a ride, and always within reach at its start. */
type What = 'far' | 'snowmen' | 'tricks' | 'air' | 'points' | 'turns';
const GOALS: readonly (readonly [What, number])[] = [
  ['far', 400], ['snowmen', 3], ['tricks', 2], ['far', 900], ['air', 8], ['points', 600], ['snowmen', 8], ['turns', 3], ['far', 1600], ['tricks', 8], ['points', 2500], ['air', 25],
];
/** `from`: goals done before this ride. */
const goalAt = (i: number, from: number) => GOALS[i] ?? (['far', from < GOALS.length ? 2000 + 400 * (i - GOALS.length) : 1200 + 400 * (i - from)] as const);
const shown = (done: number) => [0, 1, 2].map((i) => goalAt(done + i, done));

const THINGS = {
  snowman: MODELS.snowman,
  pine: once(o => drawPine(o, 0, 0, 0, 1, 0.3)),
  chair: MODELS.chair,
  chamois: MODELS.chamois,
  chalet: once(o => drawChalet(o, 0, -1, 0, 1, 0, 0.4, 0.3)),
};
const DEBRIS = Object.entries(THINGS);
const nothing = () => {};

const ink = paint(0x1d2748);
const white = paint(0xffffff);
const debris = [ink, ...[0x2f8a6b, 0xff3b4e, 0x9b6238, 0x5b3d2f].map(paint)];

const mode: Mode = {
  runs(saved, level, random) {
    const best = saved.far[level];
    return [{
      id: 'libre', name: texts.free.name, shade: null, hour: (['morning', 'evening', 'night'] as const)[Math.floor(random() * 2.6)], stars: null, missing: 0,
      plan: planOfRide(1 + Math.floor(random() * 1e6)),
      notes: [best ? texts.free.best(Math.round(best)) : texts.free.note, ...shown(saved.goals).slice(0, 2).map(([what, count]) => texts.free.goals[what](count))],
    }];
  },
  start(_, ride: Ride, level, saved) {
    const ball: Ball = { x: ride.rider.x, s: -START, y: 0, size: 1.7, roll: 0, taken: 0 };
    const counts: Record<What, number> = { far: 0, snowmen: 0, tricks: 0, air: 0, points: 0, turns: 0 };
    const before = saved.goals;
    let [goals, reached, caught, side] = [before, 0, 0, 1];
    const play: Play & { large: string; small: string; danger: number; news: string | null } = {
      ghost: null, ball, danger: 0, large: '', small: '', news: null,
      step() {
        const { rider, slope, events } = ride;
        play.news = null;
        const gap = rider.s - ball.s;
        const speed = paceOf(level, rider.s);
        ball.s = caught > 0 ? ball.s + 9 * DT : Math.max(ball.s + speed * DT, rider.s - MOST);
        ball.size = 1.7 + Math.min(3.2, rider.s / 700);
        ball.taken = Math.min(DEBRIS.length, Math.floor(rider.s / 260));
        ball.roll += (speed / ball.size) * DT;
        play.danger = clamp((34 - gap) / 26, 0, 1);
        // It comes along one side, where it is seen, and closes in at the end.
        if (gap > 30) side = rider.x > slope.centre(rider.s) ? -1 : 1;
        const beside = side * (ball.size + 1.6) * clamp((gap + 1.5) / 5, 0, 1);
        ball.x = near(ball.x, rider.x + beside, 2.4);
        ball.y = slope.soil(ball.x, ball.s) + ball.size * 0.9 + Math.abs(Math.sin(ball.s * 0.21)) * 0.7;
        if (caught === 0 && gap < 0.5) caught = DT;
        if (caught > 0) {
          caught += DT;
          rider.fall = 0.5;
          rider.s = ball.s - 0.3;
          rider.x = ball.x;
          rider.y = ball.y + ball.size * 0.75;
        }
        for (const event of events) {
          if (event.type === 'burst') counts.snowmen++;
          else if (event.type === 'land' && event.trick) {
            counts.tricks++;
            counts.turns += Math.floor(Math.abs(event.trick.spins) / 2) + Math.abs(event.trick.flips);
          }
        }
        counts.far = rider.s;
        counts.points = ride.score;
        if (rider.air) counts.air += DT;
        for (let i = goals; i < goals + 3 && caught === 0; i++) {
          const [what, count] = goalAt(i, before);
          if (counts[what] < count || i !== goals) continue;
          play.news = texts.free.done(texts.free.goals[what](count));
          goals++;
          reached++;
          break;
        }
        play.large = texts.metres(Math.max(0, Math.round(rider.s)));
        const [what, count] = goalAt(goals, before);
        play.small = texts.free.left[what](Math.min(count, Math.floor(counts[what])), count);
      },
      score: () => Math.max(0, Math.round(ride.rider.s)) + ride.score,
      end(_, now) {
        if (caught === 0) return null;
        const far = Math.round(ride.rider.s);
        const record = far > (now.far[level] ?? 0);
        now.far[level] = Math.max(far, now.far[level] ?? 0);
        now.goals = goals;
        save(now);
        return { result: 'finished', score: play.score(ride), message: `${texts.free.caught(texts.metres(far))} ${reached ? texts.free.reached(reached) : record ? texts.free.record : texts.free.next}` };
      },
    };
    return play;
  },
  drawFlat(r, { ball }, x, y, scale, snow) {
    if (!ball) return;
    const size = ball.size * scale;
    const px = x(ball.x), py = y(ball.s);
    r.circle(px + 6, py + 8, size, withAlpha(ink, 0.2));
    r.circle(px, py, size, white);
    r.circle(px, py, size, withAlpha(ink, 0.35), { stroke: 2 });
    for (let i = 0; i < 6; i++) {
      const roll = Math.sin(ball.roll + i * 1.7);
      r.circle(px + Math.sin(i * 2.4) * size * 0.6, py + roll * size * 0.7, size * 0.16, i < ball.taken ? debris[i % 5] : snow);
    }
  },
  /** The ball with all that it has met. */
  draw(r3: Renderer3D, { ball }: Play) {
    if (!ball) return;
    r3.push();
    r3.translate(ball.x, ball.y, -ball.s);
    r3.rotateX(-ball.roll);
    r3.push();
    r3.scale(ball.size);
    r3.still('ball', bake, drawBall);
    r3.pop();
    for (let i = 0; i < ball.taken; i++) {
      const [name, model] = DEBRIS[i];
      r3.push();
      r3.rotateZ(i % 2 ? 0.8 : -0.7);
      r3.rotateX(i * 1.9);
      r3.translate(0, ball.size * 0.86, 0);
      if (name === 'chair') r3.translate(0, 2.4, 0);
      r3.scale(name === 'pine' ? 0.55 : name === 'chalet' ? 0.5 : 0.85);
      r3.still(name, model, nothing);
      r3.pop();
    }
    r3.pop();
  },
};
export default mode;
