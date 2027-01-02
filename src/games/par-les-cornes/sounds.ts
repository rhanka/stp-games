/** What is heard: one sound for each thing that is seen, and the wind and the snow all the time. */
import type { GameContext } from '../../core/contract';
import { type Race, speedOf } from './race';

export function createSounds({ sound, hold }: Pick<GameContext, 'sound' | 'hold'>) {
  return (race: Race, seat: number): void => {
    const me = race.riders[seat], before = race.time - 1 / 60;
    if (race.time < 0) { if (Math.ceil(-race.time) !== Math.ceil(-before)) sound?.('low'); } else {
      const v = speedOf(me) / 50;
      hold?.('wind', Math.min(.9, v * v * .85 + (me.air ? .14 : 0) + (me.boost > 0 ? .15 : 0)), .75 + v * .8);
      // The edge that scrapes, and the powder under it.
      if (!me.air && me.finish === null) hold?.('rain', Math.min(.6, v * (.16 + .55 * Math.abs(me.edge))), 1.25 + .35 * v);
    }
    for (const e of race.events) {
      if (e.id === 'go') { sound?.('high'); continue; }
      const own = e.seat === seat;
      if (e.id === 'bump' && (own || e.by === seat)) sound?.('bump', 0, undefined, .8);
      if (!own) continue;
      if (e.id === 'jump') sound?.('spring', 0, undefined, .35 + Math.min(.5, me.hang * .25));
      else if (e.id === 'land') sound?.('thud', 0, undefined, Math.min(1, .25 + (e.n ?? 4) * .06));
      else if (e.id === 'trick') {
        const grand = me.last?.trick.signature, notes = grand ? [0, 2, 4, 7] : [2, 4, ...(me.chain > 1 ? [7] : [])];
        notes.forEach((note, i) => sound?.('brass', i * .09, note, grand ? .8 : .5));
      } else if (e.id === 'turbo') { sound?.('gust'); sound?.('brass', 0, e.n === 2 ? 7 : 4, .7); if (e.n === 2) sound?.('brass', .12, 9, .8); } else if (e.id === 'start') sound?.('puff');
      else if (e.id === 'fall') { sound?.('thud', 0, undefined, 1); sound?.('puff', .08); } else if (e.id === 'rescue') sound?.('whistle');
      else if (e.id === 'pass') sound?.('pickup');
      else if (e.id === 'revenge' || e.id === 'loop') sound?.('bell');
      else if (e.id === 'finish') [0, 2, 4, 7].slice(0, me.rank ? 2 : 4).forEach((note, i) => sound?.('brass', .1 + i * .13, note, .8));
    }
  };
}
