import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/loop';
import { createSession, type Session, type SessionState } from '../../../core/session';
import { createRecordingRenderer, type RecordingRenderer } from '../../../core/testing';
import { VIEW } from '../view';
import { followRounds, gameOf } from './game';
import { openPage, savedRound, simulate } from './testPlayers';
import { en, fr } from './texts';

type Shown = Extract<SessionState, { game: unknown }>;

/** Discs in the grid of the 2D view, the one in hand left out: the Ronds have one ring each, the Croix two lines. */
const discsOf = ({ calls }: RecordingRenderer) => calls.filter(({ method, args }) => {
  const [x, y, third] = args as number[];
  return y > 56 && ((method === 'circle' && Math.abs(third - 10.08) < 0.01) || (method === 'line' && x < third));
}).length;

/** A phone with the real session of the game, which advances with the clock of the network. */
function phoneOf(simulator: ReturnType<typeof simulate>, device: string, record: { ticket: string | null; life?: string }, take = true) {
  const { seat, page } = openPage(simulator, device, record, take);
  const session: Session = createSession(gameOf(seat));
  session.keep({ vue: '2d' });
  const stop = followRounds(seat, session);
  const frame = () => {
    session.tick(STEP);
    page.clock.after(STEP * 1000, frame);
  };
  frame();
  const state = () => session.state.value as Shown;
  return {
    device, seat, session, state,
    get status() { return state().game.status.value; },
    tap(column: number) {
      for (const phase of ['down', 'up'] as const) session.input({ type: 'pointer', phase, x: column * 48 + 24, y: 200 });
    },
    pieces() {
      const r = createRecordingRenderer({ ...VIEW, reducedMotion: true });
      session.render(r);
      return discsOf(r);
    },
    unload() {
      stop();
      page.unload();
    },
  };
}

function start() {
  const simulator = simulate({ seed: 6 });
  const records = simulator.draw('aligne-4', 2).map((ticket): { ticket: string | null; life?: string } => ({ ticket }));
  const phones = records.map((record, i) => phoneOf(simulator, `phone ${i + 1}`, record));
  simulator.run(1000);
  /** The one who begins, then the other one. */
  const order = () => (phones[0].seat.table.value!.first === 1 ? [phones[0], phones[1]] : [phones[1], phones[0]]);
  /** Plays these columns in turn, and waits for each piece on both screens. */
  const play = (columns: readonly number[]) => {
    columns.forEach((column, i) => {
      order()[i % 2].tap(column);
      simulator.run(1000);
    });
  };
  return { simulator, records, phones, order, play };
}

const WON = [0, 1, 0, 1, 0, 1, 0];

describe('a round on two phones', () => {
  it('gives the turn to one and tells the other', () => {
    const { order, simulator } = start();
    const [first, second] = order();
    expect(first.status).toMatch(/^À toi de jouer/);
    expect(second.status).toMatch(/^À l’autre joueur/);
    second.tap(3); // not their turn
    simulator.run(1000);
    expect(savedRound(simulator)!.round.moves).toEqual([]);
    first.tap(3);
    simulator.run(50);
    expect(first.pieces()).toBe(1); // before the room has answered
    expect(second.pieces()).toBe(0);
    simulator.run(1000);
    expect(second.pieces()).toBe(1);
    expect(second.status).toMatch(/^À toi de jouer/);
  });

  it('ends with a winner and a loser, who start another round together', () => {
    const { order, play, phones, simulator } = start();
    const [winner, loser] = order();
    play(WON);
    simulator.run(500);
    expect(winner.state()).toMatchObject({ phase: 'ended', outcome: { result: 'won', message: 'Tu as aligné quatre jetons.' } });
    expect(loser.state()).toMatchObject({ phase: 'ended', outcome: { result: 'lost', message: 'L’autre joueur a aligné quatre jetons.' } });
    expect(phones.map((phone) => phone.pieces())).toEqual([7, 7]);
    winner.seat.again();
    simulator.run(1000);
    expect(winner.state().phase).toBe('ended');
    loser.seat.again();
    simulator.run(1000);
    expect(phones.map((phone) => phone.state().phase)).toEqual(['playing', 'playing']);
    expect(phones.map((phone) => phone.pieces())).toEqual([0, 0]);
    expect(order()[0]).toBe(loser);
    expect(loser.status).toMatch(/^À toi de jouer/);
  });

  it('ends in a draw for both', () => {
    const { play, phones, simulator } = start();
    play([2, 3].flatMap((c) => Array<number>(6).fill(c)).concat(6, [0, 1, 4, 5].flatMap((c) => Array<number>(6).fill(c)), Array<number>(5).fill(6)));
    simulator.run(500);
    expect(phones.map((phone) => phone.state())).toMatchObject([
      { outcome: { result: 'draw', message: fr.drawLine } },
      { outcome: { result: 'draw', message: fr.drawLine } },
    ]);
  });

  it('says that a column is full, until another one is chosen', () => {
    const { play, order } = start();
    play([0, 0, 0, 0, 0, 0]);
    const [first] = order();
    first.tap(0);
    expect(first.status).toBe(fr.full);
    first.session.input({ type: 'action', action: 'right', phase: 'down' });
    expect(first.status).toMatch(/^À toi de jouer/);
  });
});

it('does not know its side before the first table: nothing is said, shown or played', () => {
  const simulator = simulate({ seed: 6 });
  const [, ticket] = simulator.draw('aligne-4', 2);
  const { seat } = openPage(simulator, 'phone', { ticket }, true);
  const game = gameOf(seat).create({ random: () => 0, options: { vue: '2d' } });
  const pieces = () => {
    const r = createRecordingRenderer({ ...VIEW, reducedMotion: true });
    game.render(r);
    return discsOf(r);
  };
  const tap = () => { for (const phase of ['down', 'up'] as const) game.input({ type: 'pointer', phase, x: 24, y: 200 }); };
  tap();
  simulator.run(2000); // the table comes, for the seat 2
  expect(seat.table.value!.seat).toBe(2);
  tap();
  game.update(STEP);
  expect([game.status.value, pieces(), seat.round.value!.moves]).toEqual(['', 0, []]);
});

describe('a cut', () => {
  it('lets the player play, and shows what the other one did meanwhile', () => {
    const { simulator, order, play } = start();
    play([3]);
    const [other, phone] = order();
    simulator.silence(phone.device, 9000);
    simulator.run(8000);
    expect(phone.seat.state.value).toBe('lost');
    phone.tap(3);
    simulator.run(500);
    expect(phone.pieces()).toBe(2);
    expect(other.pieces()).toBe(1);
    simulator.run(5000);
    expect(other.pieces()).toBe(2);
    expect(other.status).toMatch(/^À toi de jouer/);
  });

  it('shows the board at once in a page loaded again', () => {
    const { simulator, order, phones, records, play } = start();
    play([3, 3, 4]);
    const [first] = order();
    first.unload();
    const again = phoneOf(simulator, first.device, records[phones.indexOf(first)], false);
    expect(simulator.run(1000, () => again.seat.table.value !== null)).toBe(true);
    expect(again.pieces()).toBe(3);
    expect(again.seat.table.value!.seat).toBe(first.seat.table.value!.seat);
  });

  it('takes back a piece that did not count, and says so', () => {
    const { simulator, order, phones, records } = start();
    const [first] = order();
    simulator.silence(first.device, 6000);
    first.tap(2);
    const tablet = phoneOf(simulator, 'tablet', { ...records[phones.indexOf(first)], life: undefined });
    simulator.run(1000);
    tablet.tap(5);
    simulator.run(1000);
    expect(first.pieces()).toBe(1);
    simulator.run(12_000);
    expect(first.seat.closing.value).toBe('replaced');
    first.seat.here();
    simulator.run(1000);
    expect(first.seat.round.value!.moves).toEqual([5]);
    expect(first.pieces()).toBe(1);
    expect(first.status).toBe(fr.notCounted);
  });
});

it('waits behind a panel, then shows what came meanwhile', () => {
  const { simulator, order, play } = start();
  const [first, second] = order();
  second.session.pause();
  play([3]);
  expect(second.pieces()).toBe(0);
  second.session.resume();
  simulator.run(1000);
  expect(second.pieces()).toBe(1);
  expect(first.pieces()).toBe(1);
});

it('starts another round in another room with the same tickets, once the first one has gone', () => {
  const { simulator, phones, order, play } = start();
  play(WON);
  for (const phone of phones) simulator.cut(phone.device);
  simulator.run(5000);
  expect(phones.map((phone) => phone.seat.closing.value)).toEqual(['over', 'over']);
  expect(phones.map((phone) => phone.state().phase)).toEqual(['ended', 'ended']);
  for (const phone of phones) phone.seat.again();
  simulator.run(1000);
  expect(phones.map((phone) => phone.state().phase)).toEqual(['playing', 'playing']);
  play(WON);
  expect(order()[0].seat.round.value!.end).toMatchObject({ kind: 'line' });
});

it('has the same sentences in both languages, and a turn of 38 letters at most', () => {
  const keys = (value: object): string[] => Object.entries(value).flatMap(([key, inner]) => (typeof inner === 'string' ? [key] : keys(inner).map((own) => `${key}.${own}`)));
  expect(keys(en)).toEqual(keys(fr));
  for (const { yourTurn, theirTurn } of [fr, en]) {
    for (const text of [...Object.values(yourTurn), ...Object.values(theirTurn)]) expect(text.length).toBeLessThanOrEqual(38);
  }
});
