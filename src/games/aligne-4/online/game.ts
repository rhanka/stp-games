// Aligne 4 on the device of one of its two players: the usual session and canvas show it, and the room decides.
import { effect, signal, untracked } from '@preact/signals';
import type { GameContext, GameInstance, GameModule, Outcome } from '../../../core/contract';
import type { Session } from '../../../core/session';
import { COLUMNS, landingRow, play, type Player, type Round } from '../rules';
import { CELEBRATION, createTable } from '../table';
import type { Seat } from './seat';
import { texts } from './texts';

/** More new moves than this are shown at once: this device was away. */
const FALLS = 2;

/** `game` is the usual one, `other` the nickname of the other player. */
export function gameOf({ meta: { tutorial: _, options = [], ...meta }, scene }: GameModule, seat: Seat, other: string): GameModule {
  const create = (ctx: GameContext): GameInstance => {
    const own = seat.rounds.peek(); // the next round is for the next game
    const me = seat.table.peek()?.seat ?? null; // null before the first table: that table starts another game
    let board: Round | null = seat.round.peek(); // on the screen, with the disc that is falling
    let notice = ''; // about the last choice, until the player makes another one
    let takenBack = seat.takenBack.peek();
    let delay = CELEBRATION;

    const text = () => {
      if (notice) return notice;
      if (!board) return '';
      if (board.end) return board.end.kind === 'full' ? texts.drawLine : board.end.winner === me ? texts.wonLine : texts.lostLine(other);
      return board.turn === me ? texts.yourTurn[board.turn] : texts.theirTurn(other, board.turn);
    };
    const side = (player: Player) => (player === 1 ? 0 : 1);
    const status = signal(text());
    const outcome = signal<Outcome | null>(null);
    const turn = signal<0 | 1>(side(board?.turn ?? 1));
    const tell = () => {
      if (table.falling) return; // the turn is told once the disc has landed
      status.value = text();
      if (board && !board.end) turn.value = side(board.turn);
    };

    const table = createTable({
      ctx,
      show(scene) {
        scene.board = board?.board ?? [];
        scene.player = me ?? 1;
        scene.winners = board?.end?.kind === 'line' ? board.end.cells : [];
      },
      canPlay: () => me !== null && board !== null && !board.end && board.turn === me && board === seat.round.peek() && seat.state.peek() !== 'closed',
      play(column) {
        notice = seat.play(column) === 'full' ? texts.full : '';
        if (notice) tell();
      },
      moved() {
        notice = '';
        tell();
      },
    });

    /** Brings the screen one step closer to the round. */
    const follow = () => {
      const next = seat.round.peek();
      if (!next || next === board) return;
      const from = board?.moves.length ?? 0;
      const follows = board !== null && board.moves.every((column, i) => next.moves[i] === column);
      const missing = next.moves.length - from;
      if (!board || !follows || missing > FALLS) {
        board = next;
        table.clear();
      } else if (missing === 0) {
        board = next; // the same moves, confirmed
      } else if (!table.falling) {
        const column = next.moves[from];
        const row = landingRow(board.board, column);
        const { turn: player } = board;
        const after = play(board, player, column);
        board = missing === 1 || typeof after === 'string' ? next : after;
        table.drop(row * COLUMNS + column, player);
        notice = '';
      }
      if (takenBack !== seat.takenBack.peek()) {
        takenBack = seat.takenBack.peek();
        notice = texts.notCounted;
      }
      tell();
    };

    const advance = (dt: number) => {
      if (own !== seat.rounds.peek()) return;
      follow();
      const fell = table.falling;
      if (table.fall(dt)) {
        table.turned(false);
        tell();
      } else if (fell) {
        return;
      }
      const known = seat.table.peek()?.round;
      if (!board || !known || board.moves.length !== known.moves.length) return;
      seat.shown(board.moves.length);
      if (!board.end) return;
      delay -= dt;
      if (delay <= 0 && table.isSettled(-delay)) outcome.value = { result: board.end.kind === 'full' ? 'draw' : board.end.winner === me ? 'won' : 'lost', message: text() };
    };

    const { input, render, render3d, view } = table;
    return {
      status,
      score: signal(null),
      outcome,
      turn,
      input,
      update(dt) {
        advance(dt);
        table.update(dt);
      },
      render, render3d, view,
      dispose: () => {},
    };
  };

  return { meta: { ...meta, options: options.filter(({ id }) => id === 'vue') }, create, scene };
}

/** Starts the game at each new round of the room. Returns what to call when the page goes. */
export function followRounds(seat: Seat, session: Session): () => void {
  return effect(() => {
    if (seat.rounds.value > 0) untracked(session.restart);
  });
}
