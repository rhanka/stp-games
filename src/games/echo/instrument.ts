import type { GameContext } from '../../core/contract';
import { period, singing, tick } from './rules';
import type { Picture } from './view';

/** Space repeats of one note past the sound engine's 0.05 s APART merge window, with one 60 Hz frame of margin. */
const GAP = 0.07;

/** One shared clock. Never schedule a note beyond a pause or a replay. */
export function instrument(p: Picture, sound: GameContext['sound']) {
  let ticks = 0;
  const last = new Map<number, number>();
  const play = (id: number, force: number) => {
    if (!sound) return;
    const now = ticks / 60;
    const at = Math.max(now, (last.get(id) ?? -Infinity) + GAP);
    last.set(id, at);
    sound('low', at - now, id, force);
  };
  return {
    strike(id: number) {
      p.age[id] = 0;
      play(id, p.state.phase === 'answer' ? 0.74 : 0.46);
    },
    step() {
      ticks++;
      for (let i = 0; i < p.age.length; i++) if (p.age[i] < 60) p.age[i]++;
      const s = p.state = tick(p.state);
      const call = s.phase === 'listen' && s.time % period(s) === 0 ? singing(s) : [];
      for (const id of call) play(id, call.length === 2 ? 0.64 : 0.84);
      return call;
    },
  };
}
