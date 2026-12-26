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
  const lastAt = new Map<number, number>();
  let now = 0;
  const heard = instrument(p,(name,after,note,force) => {
    expect(name).toBe('low');
    expect(after).toBeGreaterThanOrEqual(0);
    expect(force).toBeLessThan(1);
    const at = now + after!;
    expect(at - (lastAt.get(note!) ?? -Infinity)).toBeGreaterThanOrEqual(0.05);
    lastAt.set(note!,at);
    notes.push(note!);
  });
  const silent = instrument(quiet,undefined);
  for (let i=1;i<=LEAD+60;i++) {
    now = i/60;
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
