import { expect, it } from 'vitest';
import { gameHref, parseRoute } from './router';

it('reads the game route and falls back to the catalogue', () => {
  expect(parseRoute(gameHref('aligne-4'))).toEqual({ page: 'game', id: 'aligne-4' });
  for (const hash of ['', '#', '#/', '#/jeu/', '#/jeu/../x', '#/autre']) {
    expect(parseRoute(hash)).toEqual({ page: 'catalogue' });
  }
});
