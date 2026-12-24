/** Two players on a simulated network, for the unit tests. A piece takes 0.5 s to fall, a player 0.3 to 1.5 s to think. */
import { effect } from '@preact/signals';
import { createSimulator, RULES, type Page, type Simulator, type SimulatorInit } from '../../../core/net/simulator';
import { COLUMNS, landingRow, roundOf } from '../rules';
import { room } from './room';
import { createSeat, type Seat, type SeatMemory } from './seat';

export const simulate = (init: Omit<SimulatorInit, 'codes'> = {}): Simulator => createSimulator({ codes: { 'aligne-4': room }, ...init });

/** What the browser of a device with one tab keeps. */
export interface Record { ticket: string | null; life?: string; replaced?: boolean }

const memoryOf = (record: Record): SeatMemory => ({
  life: () => record.life,
  keepLife(life) { Object.assign(record, { life, replaced: false }); },
  dropLife() { record.life = undefined; },
  keepReplaced() { record.replaced = true; },
  forget() { Object.assign(record, { ticket: null, life: undefined, replaced: false }); },
});

interface PageInit { ticket: string; take: boolean; replaced?: boolean; memory: SeatMemory; rules?: string }

/** A page of a network of its own, with the seat. `asked`: whether each connection was asked for by its player. */
export function openSeat(simulator: Simulator, network: string, { ticket, rules = RULES, ...init }: PageInit) {
  const page = simulator.page(network);
  const asked: boolean[] = [];
  const seat = createSeat({
    ...init,
    connect(options) {
      asked.push(options.take);
      return page.connect(ticket, { rules, ...options });
    },
  });
  return { page, seat, asked };
}

/** A page: the seat, and what it keeps. `take`: its player has just opened the link. */
export const openPage = (simulator: Simulator, device: string, record: Record, take: boolean, rules = RULES) =>
  openSeat(simulator, device, { ticket: record.ticket!, take, replaced: record.replaced, memory: memoryOf(record), rules });

export interface Player {
  readonly device: string;
  readonly record: Record;
  readonly seat: Seat;
  /** Whether each connection was asked for by its player. */
  readonly asked: readonly boolean[];
  /** Pages loaded again count too. */
  readonly takenBack: number;
  /** Moves on the screen. */
  readonly onScreen: number;
  /** The page is loaded again, by itself. */
  reload(): void;
  unload(): void;
}

/** Plays at random as long as the round goes on. `plays: false` only watches. */
export function createPlayer(simulator: Simulator, device: string, ticket: string, { plays = true } = {}): Player {
  const record: Record = { ticket };
  let opened: { page: Page; seat: Seat; asked: boolean[] };
  let onScreen = 0;
  let takenBack = 0;
  let stop = () => {};

  const open = (take: boolean) => {
    opened = openPage(simulator, device, record, take);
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

  open(true);
  return {
    device, record,
    get seat() { return opened.seat; },
    get asked() { return opened.asked; },
    get takenBack() { return takenBack; },
    get onScreen() { return onScreen; },
    reload() {
      stop();
      if (record.ticket) open(false);
    },
    unload: () => stop(),
  };
}

/** The round that the room has saved: the first one, unless a name is given. */
export function savedRound(simulator: Simulator) {
  const saved = simulator.service.rooms()[0]?.saved;
  return saved && { number: saved[1], first: saved[2] as 1 | 2, left: saved[3], known: saved[5], round: roundOf(saved[2] as 1 | 2, saved.subarray(6))! };
}
