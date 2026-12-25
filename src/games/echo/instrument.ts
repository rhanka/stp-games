import type { GameContext } from '../../core/contract';
import { period, singing, tick } from './rules';
import type { Picture } from './view';

/** One shared clock. Never schedule a note beyond a pause or a replay. */
export function instrument(p: Picture, sound: GameContext['sound']) {
  return {
    strike(id: number) {
      p.age[id] = 0;
      sound?.('low', 0, id, p.state.phase === 'answer' ? 0.74 : 0.46, true);
    },
    step() {
      for (let i = 0; i < p.age.length; i++) if (p.age[i] < 60) p.age[i]++;
      const s = p.state = tick(p.state);
      const call = s.phase === 'listen' && s.time % period(s) === 0 ? singing(s) : [];
      for (const id of call) sound?.('low', 0, id, call.length === 2 ? 0.64 : 0.84, true);
      return call;
    },
  };
}
