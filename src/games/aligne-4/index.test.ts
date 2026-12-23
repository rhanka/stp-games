import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, tap } from '../../core/testing';
import module from './index';
import { centreX, VIEW } from './view';

const create = (options: Record<string, string>) => module.create(createTestContext({ seed: 1, meta: module.meta, options: { vue: '2d', ...options } }));
const place = (column: number) => ({ x: centreX(column), y: 200 });
const finger = (game: GameInstance, phase: 'down' | 'move' | 'up' | 'cancel', column: number) => game.input({ type: 'pointer', phase, ...place(column) });
const drawn = (game: GameInstance) => {
  const r = createRecordingRenderer(VIEW);
  game.render(r);
  return r.calls;
};

describe('a finger that was down before the turn has changed', () => {
  it.each(['duo', 'ordinateur'])('drops nothing and aims at nothing for the next one, until it is down again: %s', (mode) => {
    const [game, twin] = [create({ mode }), create({ mode })];
    for (const one of [game, twin]) {
      tap(one, place(3).x, place(3).y);
      finger(one, 'down', 0); // the disc still falls
    }
    const { value } = game.turn!;
    for (let i = 0; i < 600 && game.turn!.value === value; i++) for (const one of [game, twin]) advance(one, 1 / 60);
    expect(game.turn!.value).not.toBe(value);
    finger(twin, 'cancel', 0);
    const expectSame = () => {
      expect([game.status.value, game.turn!.value]).toEqual([twin.status.value, twin.turn!.value]);
      expect(drawn(game)).toEqual(drawn(twin));
    };
    finger(game, 'move', 5);
    expectSame();
    finger(game, 'up', 5);
    expectSame();
    for (const one of [game, twin]) advance(one, 3);
    expectSame();
    // A mouse that hovers aims again, and the next touch plays.
    for (const one of [game, twin]) finger(one, 'move', 6);
    expectSame();
    const before = drawn(game).length;
    for (const one of [game, twin]) tap(one, place(6).x, place(6).y);
    advance(game, 0.1);
    advance(twin, 0.1);
    expectSame();
    expect(drawn(game).length).not.toBe(before);
  });
});
