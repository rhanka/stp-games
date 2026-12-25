import { expect, it } from 'vitest';
import { instrument } from './instrument';
import { layout } from './layout';
import { LEAD, start } from './rules';
import { tunes } from './tunes';
import { activity, type Picture } from './view';

it('shows both voices with or without audio and keeps every practice strike separate', () => {
  const picture = (): Picture => ({ layout:layout(), state:start(tunes[29],'quick'), focus:-1, age:[], label:'', buttons:[] });
  const p = picture(), quiet = picture();
  const notes: number[] = [];
  const heard = instrument(p,(name,after,note,force,distinct) => {
    expect([name,after,distinct]).toEqual(['low',0,true]);
    expect(force).toBeLessThan(1);
    notes.push(note!);
  });
  const silent = instrument(quiet,undefined);
  for (let i=1;i<=LEAD+60;i++) {
    heard.step();
    silent.step();
    if (i === LEAD) for (const id of [0,0,4]) heard.strike(id);
    expect(p.state).toEqual(quiet.state);
    if (i >= LEAD && i < LEAD+24) for (const id of [0,2]) {
      expect(activity(p,id).call).toBe(true);
      expect(activity(quiet,id).call).toBe(true);
    }
  }
  expect(notes).toEqual([0,2,0,0,4,1]);
});
