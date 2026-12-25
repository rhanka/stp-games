import { expect, it } from 'vitest';
import type { Input, State } from '../../platform';
import { type Answer, createWatcher, dropAt } from './cues';
import { createDive, diverOf, type Dive, enterRoom, stepDive } from './dive';
import { ROOMS } from './deeper';
import type { RoomId } from './rooms';
import { en, fr } from './texts';

type Part = readonly [Input & { use?: boolean }, number, ((state: State) => boolean)?];
const roomOf = (id: RoomId) => ROOMS.find((room) => room.id === id)!;
const enter = (id: RoomId, dive: Dive = createDive(roomOf(id), 'vif')) => {
  const watcher = createWatcher(dive);
  const play = (...parts: Part[]): Answer[] => {
    const answers: Answer[] = [];
    for (const [input, most, until] of parts) for (let i = 0; i < most && !until?.(dive.state); i++) {
      stepDive(dive, dive.state, input, input.use);
      const answer = watcher.step(dive.state, input);
      if (answer) answers.push(answer);
    }
    return answers;
  };
  return { dive, watcher, play };
};
const stands = (from: number) => (state: State) => diverOf(state).act === 'stand' && state.hero.x > from;

it('lets a cord down from an edge that is too high, and none over a small step nor over water', () => {
  const { dive, watcher, play } = enter('seuil');
  play([{ x: 0.5 }, 200]);
  expect(watcher.now.drop).toMatchObject({ top: 9, floor: 1, hard: true });
  // Her other side is a wall.
  diverOf(dive.state).face = -1;
  expect(dropAt(dive, dive.state)).toBeNull();
  const basins = enter('bassins');
  basins.play([{ x: 0.5 }, 200]);
  expect([basins.watcher.now.drop, dropAt(basins.dive, basins.dive.state)]).toEqual([null, null]);
});

it('says why she was hurt, and shows it for a moment', () => {
  const high = enter('dalles');
  expect(high.play([{ x: 1 }, 300, (state) => diverOf(state).act === 'hurt'])).toEqual(['fell']);
  expect(high.watcher.now.drop).toMatchObject({ floor: 1, hard: true });
  expect(high.watcher.now.drop!.top).toBeGreaterThan(6);
  const sharp = enter('bassins');
  expect(sharp.play([{ x: 1 }, 400, stands(5)], [{ x: 1 }, 60, stands(7.9)], [{ x: 1 }, 200, (state) => diverOf(state).act === 'hurt'])).toEqual(['stung']);
  expect(sharp.watcher.now.stung).not.toBeNull();
  sharp.play([{ x: 0 }, 210]);
  expect(sharp.watcher.now.stung).toBeNull();
});

it('answers a push on the shut door once, and shows what opens it', () => {
  // She swims up to it, on a sea that goes out.
  const { watcher, play } = enter('bassins', enterRoom(roomOf('bassins'), 'calme'));
  expect(play([{ x: 1 }, 900, () => watcher.now.knock > 0])).toEqual(['shut']);
  // The wheel, until the water is on its way.
  expect([watcher.look, watcher.now.knock > 0.9]).toEqual([6.5, true]);
  expect(play([{ x: 1 }, 200])).toEqual([]);
  expect([watcher.look, watcher.now.knock]).toEqual([null, 0]);
  // Once, down to the urchins.
  expect(play([{ x: 1 }, 1500, (state) => diverOf(state).act === 'hurt'])).toEqual(['stung']);
});

it('shows which basin a wheel empties, before and after it is turned', () => {
  const { watcher, play } = enter('bassins');
  play([{ x: 1 }, 400, stands(5)], [{ x: -0.5 }, 80, ({ hero }) => hero.x < 6.8], [{ x: 0 }, 5]);
  expect(watcher.now.flow).toEqual({ out: 0, into: 1 });
  play([{ x: 0, use: true }, 1]);
  expect([watcher.now.flow, watcher.look]).toEqual([{ out: 0, into: 1 }, 3]);
  // Once it is full, the wheel would send the water back.
  play([{ x: 0 }, 400]);
  expect(watcher.now.flow).toEqual({ out: 1, into: 0 });
});

it('tells who swims over the way out that she does not dive', () => {
  const { dive, watcher, play } = enter('dalles');
  play([{ x: 1 }, 200, ({ hero }) => hero.x > 5], [{ x: 0 }, 120]);
  expect([diverOf(dive.state).act, watcher.floats]).toEqual(['swim', false]);
  play([{ x: 0, down: true }, 2]);
  expect(watcher.floats).toBe(true);
});

it('counts the tablets as one speaks', () => {
  expect([0, 1, 2].map((count) => fr.won(count, 3, '9 s'))).toEqual(['Tu es descendue en 9 s, avec 0 tablette sur 3.', 'Tu es descendue en 9 s, avec 1 tablette sur 3.', 'Tu es descendue en 9 s, avec 2 tablettes sur 3.']);
  expect([en.won(1, 1, '9 s'), en.won(1, 2, '9 s')]).toEqual(['You came down in 9 s, with 1 of 1 tablet.', 'You came down in 9 s, with 1 of 2 tablets.']);
});
