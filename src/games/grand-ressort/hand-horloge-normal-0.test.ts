import { it } from 'vitest';
import { lampsOf, player } from './clumsy';
it('plays', () => {
  const play = player('horloge', 'normal'); const from = Date.now(); const lamps = lampsOf('horloge');
  let done = 0; const lines: string[] = [];
  for (let i = 0; i < 100 && Date.now() - from < 400_000; i++) { const game = play(0 * 1000 + i + 1); done++; lines.push(JSON.stringify({ w: game.won ? 1 : 0, t: Math.round(game.time), s: game.stuck, ...(!game.won && { at: game.at }), f: game.falls.map(({ lamp, name, x }) => [lamps.findIndex(({ i }) => i === lamp), name[0], x]) })); }
  console.log('HAND horloge normal', done, 'of 100 in', Date.now() - from, 'ms');
  for (const line of lines) console.log('GAME horloge normal ' + line);
}, 540_000);
