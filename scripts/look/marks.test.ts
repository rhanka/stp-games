import { expect, it } from 'vitest';
import emo from '../../src/games/echecs/parts/emo';
import salon from '../../src/games/echecs/parts/salon';
import { marks } from './marks.mjs';

it.each([['classique', undefined], ['salon', salon], ['emo', emo], ['emo without its marks', { ...emo, marks: undefined }]] as const)('%s', (decor, skin) => {
  for (const camera of ['assis', 'haut']) for (const dark of [false, true]) console.log(decor, camera, dark ? 'evening' : 'day', '\n  ' + marks(decor.split(' ')[0], skin, dark, camera).map((m: any) => `${m.sign} ${m.square} ${m.ground.toFixed(2)}/${m.itself.toFixed(2)} (${m.pixels})`).join('\n  '));
}, 120000);
