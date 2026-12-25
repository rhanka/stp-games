/** What is heard. Nothing is told by a sound alone: each of them goes with something that is seen or said. */
import type { GameContext, SoundEffect } from '../../core/contract';
import type { State } from '../../platform';
import { type Dive, diverOf, isLifted, momentOf, jetWater } from './dive';
import { breath, CYCLE } from './breath';

const MARKS: Readonly<Record<string, SoundEffect>> = { piece: 'pickup', lamp: 'bell', splash: 'splash', crack: 'creak', break: 'thud', turned: 'crank' };
/** Metres between two feet, walking then running, and the speed of a landing that is heavy. */
const [WALK, RUN, HEAVY] = [0.55, 1.15, 8];

export function createSounds({ sound, hold }: Pick<GameContext, 'sound' | 'hold'>) {
  let warned: Dive | undefined;
  let cycle = -1;
  let [way, open, weight] = [0, false, 0];
  return {
    /** Once after each step of the rules. */
    hear(dive: Dive, state: State): void {
      const diver = diverOf(state);
      for (const { type, name = '', speed = 0 } of state.events) {
        if (type === 'jump') sound?.('hop');
        else if (type === 'land') { sound?.(speed > HEAVY ? 'thud' : 'flip'); way = 0; }
        else if (type === 'bump') sound?.('bump');
        else if (type === 'hold') sound?.('card');
        else if (type === 'down') sound?.('error');
        else if (type === 'mark' && MARKS[name]) sound?.(MARKS[name]);
      }
      // All mouths share a beat. Leaving earshot cannot rearm it.
      if (dive.room.jets) {
        const beat = Math.floor(state.steps / CYCLE);
        if (warned !== dive || cycle !== beat) {
          const sea = jetWater(dive, state.steps);
          if (dive.room.jets.some((jet) => Math.abs(jet.y - diver.y - 1) < 2.6 &&
            diver.x > Math.min(jet.mouth, jet.fan) - 6 && diver.x < Math.max(jet.mouth, jet.fan) + 6 &&
            breath(state.steps, sea, jet) === 'bubbles')) {
            sound?.('splash');
            warned = dive;
            cycle = beat;
          }
        }
      }
      const speed = Math.abs(diver.vx);
      if (diver.act === 'stand' && speed > 0.8) {
        way += speed / 60;
        if (way > (speed > 3 ? RUN : WALK)) { way = 0; sound?.('flip'); }
      }
      const lifted = isLifted(dive, state);
      if (lifted !== open) { open = lifted; sound?.(lifted ? 'creak' : 'thud'); }
      // The sea, and the water that goes from a basin to another one.
      const moment = momentOf(dive, state);
      const sea = moment === null ? 0 : moment.name === 'slack' ? 0.12 : 0.25 + 0.6 * moment.near;
      const now = state.own.reduce((sum, water, i) => sum + water * (i + 1), 0);
      const level = Math.max(sea, now !== weight ? 0.35 : 0);
      weight = now;
      if (level > 0) hold?.('waves', Math.min(1, level), moment?.name === 'flood' ? 1.25 : 1);
    },
  };
}
