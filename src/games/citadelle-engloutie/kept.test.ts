import { expect, it } from 'vitest';
import { readRound, writeRound } from './kept';
import { type Room, type RoomId, ROOMS } from './rooms';

it('gives back the round that was left at the door of a room', () => {
  const text = writeRound('dalles', { pace: 'calme', steps: 5321, tablets: ['bassins'] });
  expect(text).toBe('1 dalles calme 5321 bassins');
  expect(readRound(text, ROOMS)).toEqual({ place: 2, pace: 'calme', steps: 5321, tablets: ['bassins'] });
  expect(readRound(writeRound('bassins', { pace: 'vif', steps: 0, tablets: [] }), ROOMS)).toEqual({ place: 1, pace: 'vif', steps: 0, tablets: [] });
});
it('goes on in a later release, with more rooms before and after it', () => {
  const more = (id: string): Room => ({ ...ROOMS[1], id: id as RoomId });
  const later = [ROOMS[0], more('nouvelle'), ROOMS[1], ROOMS[2], more('puits')];
  expect(readRound('1 dalles normal 900 bassins', later)).toEqual({ place: 3, pace: 'normal', steps: 900, tablets: ['bassins'] });
  // A tablet of a room that is not there any more does not count.
  expect(readRound('1 dalles normal 900 ancienne,bassins', later)?.tablets).toEqual(['bassins']);
});
it.each(['', 'x', '2 dalles calme 1 -', '1 cave calme 1 -', '1 dalles lent 1 -', '1 dalles calme -5 -', '1 dalles calme 99999999 -', '1 dalles calme 1', '1 dalles calme 1 bassins,'])('takes nothing from what is damaged: “%s”', (text) => {
  expect(readRound(text, ROOMS)).toBeNull();
});
