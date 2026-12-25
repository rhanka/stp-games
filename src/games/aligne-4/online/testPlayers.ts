/** Two players on a simulated network, for the unit tests. A piece takes 0.5 s to fall, a player 0.3 to 1.5 s to think. */
import { effect } from '@preact/signals';
import { createSimulator, RULES, type Page, type Simulator, type SimulatorInit } from '../../../core/net/simulator';
import { COLUMNS, landingRow, roundOf } from '../rules';
import { room } from './room';
import { createSeat, type Seat } from './seat';

export const simulate = (init: Omit<SimulatorInit, 'codes'> = {}): Simulator => createSimulator({ codes: { 'aligne-4': room }, ...init });

/** A page of a network of its own, whose player has just asked for the seat of this ticket. */
export function openPage(simulator: Simulator, network: string, ticket: string, rules = RULES) {
  const page = simulator.page(network);
  const seat = createSeat({ connect: (life) => page.connect(ticket, { rules, take: true, ...(life !== undefined && { life }) }) });
  return { page, seat };
}

export interface Player {
  readonly device: string;
  readonly seat: Seat;
  /** Pages loaded again count too. */
  readonly takenBack: number;
  /** Moves on the screen. */
  readonly onScreen: number;
  /** The page is loaded again, and its player joins the round again. */
  reload(): void;
  unload(): void;
}

/** Plays at random as long as the round goes on. `plays: false` only watches. */
export function createPlayer(simulator: Simulator, device: string, ticket: string, { plays = true } = {}): Player {
  let opened: { page: Page; seat: Seat; };
  let onScreen = 0;
  let takenBack = 0;
  let stop = () => {};

  const open = () => {
    opened = openPage(simulator, device, ticket);
    const { page, seat } = opened;
    let falling = false;
    let thinking = false;
    let rounds = 0;
    onScreen = 0;
    const follow = () => {
      if (rounds !== seat.rounds.peek()) {
        rounds = seat.rounds.peek();
        onScreen = 0;
      }
      const round = seat.round.peek();
      if (!round) return;
      onScreen = Math.min(onScreen, round.moves.length);
      seat.shown(onScreen);
      if (onScreen < round.moves.length && !falling) {
        falling = true;
        page.clock.after(500, () => {
          falling = false;
          onScreen = seat.round.peek()?.moves.length ?? 0;
          follow();
        });
      }
      if (!plays || thinking || falling || round.end || round.turn !== seat.table.peek()?.seat) return;
      thinking = true;
      page.clock.after(300 + simulator.random() * 1200, () => {
        thinking = false;
        const now = seat.round.peek();
        if (!now) return;
        const free = [...Array(COLUMNS).keys()].filter((column) => landingRow(now.board, column) >= 0);
        seat.play(free[Math.floor(simulator.random() * free.length)]);
      });
    };
    const stopRound = effect(() => {
      void seat.round.value;
      page.clock.after(0, follow);
    });
    const stopCount = effect(() => {
      if (seat.takenBack.value > 0) takenBack++;
    });
    stop = () => {
      stopRound();
      stopCount();
      page.unload();
    };
  };

  open();
  return {
    device,
    get seat() { return opened.seat; },
    get takenBack() { return takenBack; },
    get onScreen() { return onScreen; },
    reload() {
      stop();
      open();
    },
    unload: () => stop(),
  };
}

/** The round that the room has saved: the first one, unless a name is given. */
export function savedRound(simulator: Simulator) {
  const saved = simulator.service.rooms()[0]?.saved;
  return saved && { number: saved[1], first: saved[2] as 1 | 2, known: saved[4], round: roundOf(saved[2] as 1 | 2, saved.subarray(5))! };
}
