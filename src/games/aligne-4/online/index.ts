// Aligne 4 between two devices, as src/duo/ asks for it.
import { computed } from '@preact/signals';
import type { DuoGame, Standing } from '../../../duo/game';
import '../index'; // it is there already: named here, the bundler leaves its file whole
import { followRounds, gameOf } from './game';
import { bit } from './messages';
import { createSeat } from './seat';

export const online: DuoGame = {
  start(game, connect, other) {
    const seat = createSeat({ connect });
    let met = false;
    const standing = computed((): Standing | null => {
      const table = seat.table.value;
      if (!table) return null;
      const mine = bit(table.seat);
      const theirs = 3 - mine;
      const here = (table.here & theirs) !== 0;
      met ||= here || table.round.moves.length > 0;
      return { other: here ? 'here' : met ? 'away' : 'waiting', ended: table.round.end !== null, again: { mine: (table.again & mine) !== 0, theirs: (table.again & theirs) !== 0 } };
    });
    const { state, closing, again, here, retry, leave, close } = seat;
    return { module: gameOf(game, seat, other), state, closing, standing, follow: (session) => followRounds(seat, session), again, here, retry, leave, close };
  },
};
