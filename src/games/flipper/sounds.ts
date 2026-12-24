/** What is heard of a round: at most one sound for each update, and the flippers. All of it is also seen or written. */
import type { GameContext, SoundEffect } from '../../core/contract';
import type { TablePart } from './part';
import type { PartKind } from './physics';
import type { Round, RoundEvent } from './rules';

const STORY: Readonly<Partial<Record<RoundEvent['type'], SoundEffect>>> = { told: 'step', step: 'step', goal: 'pickup', lost: 'error' };
const HITS: Readonly<Partial<Record<PartKind, SoundEffect>>> = { bumper: 'bump', sling: 'bump', target: 'tap', drop: 'tap', door: 'tap' };
/** The strongest first: a goal that is hit says that it is a goal. */
const ORDER: readonly SoundEffect[] = ['step', 'dive', 'splash', 'whistle', 'bell', 'gust', 'pickup', 'error', 'bump', 'tap'];

/** Call the result after each update of the round. `own`: the parts that have a sound of their table, when they are hit, when a hole takes the ball, or at the end of the rail. */
export function createSounds(play: GameContext['sound'], round: Round, kindOf: (id: string) => PartKind | undefined, own: TablePart['sounds'] = {}): () => void {
  const { sim, events } = round;
  const risen = [false, false];
  return () => {
    if (!play) return;
    for (const n of [0, 1]) {
      const up = sim.flippers[n].a > 0;
      if (up && !risen[n]) play('flip');
      risen[n] = up;
    }
    if (events.length === 0 && sim.events.length === 0) return;
    const heard = new Set(events.map(({ type }) => STORY[type]));
    for (const { type, id } of sim.events) {
      if (type === 'hit' || type === 'catch' || type === 'arrive') heard.add(own[id]);
      const kind = type === 'hit' ? kindOf(id) : undefined;
      if (kind) heard.add(HITS[kind]);
    }
    const effect = ORDER.find((one) => heard.has(one));
    if (effect) play(effect);
  };
}
