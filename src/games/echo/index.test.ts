import { expect, it } from 'vitest';
import { advance, checkTutorial, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import game from './index';
import { layout, places, view } from './layout';
import { LEAD, MOVE, start } from './rules';
import { resume, save, tunes } from './tunes';
import { fr } from './texts';

function open(vue = '3d', prepared?: string) {
  const heard: number[] = [];
  const round = game.create(createTestContext({ meta:game.meta, options:{ vue, pace:'quick' }, prepared,
    sound(effect,after,note) {
      if (effect !== 'low' || after !== 0 || note === undefined) throw Error('sound');
      heard.push(note);
    },
  }));
  return { round,heard };
}

it('checks the lesson even when the previous step was skipped', () => {
  expect(checkTutorial(game)).toEqual([]);
});
it('uses one down per finger and ignores releases, cancelled gestures and swipes', () => {
  const { round,heard } = open('3d',save(29,start(tunes[29],'quick')));
  const row = places(layout(),5);
  const strike = (finger:0|1) => round.input({type:'pointer',phase:'down',finger,...row[2*finger]});
  advance(round,3.7);
  strike(1);
  const half = round.saves!.value;
  strike(0);
  round.input({type:'pointer',phase:'up',finger:0,...row[0]});
  round.input({type:'pointer',phase:'cancel',finger:1,...row[2]});
  round.input({type:'swipe',direction:'left'});
  expect(heard).toEqual([0,2,1,4,2,0]);
  expect(resume(round.saves!.value)!.state.count).toBe(1);
  const again = open('2d',half).round;
  advance(again,3.7);
  tap(again,row[0].x,row[0].y);
  expect(again.saves!.value).toBe(round.saves!.value);
});
it('plays under a held key without answering, then offers hint, undo and a slower replay', () => {
  const { round,heard } = open();
  round.input({ type:'action',phase:'down',action:'primary' });
  advance(round,4);
  round.input({ type:'action',phase:'up',action:'primary' });
  expect(heard).toEqual([0,0,2]);
  press(round,'primary');
  press(round,'secondary');
  press(round,'down');
  press(round,'right');
  expect(round.status.value).toContain(fr.buttons[1]);
  press(round,'primary');
  expect(heard.at(-1)).toBe(0);
  press(round,'up');
  press(round,'right');
  press(round,'primary');
  expect(heard.at(-1)).toBe(1);
  expect(round.status.value).toBe(fr.slower);
  advance(round,2);
  expect(heard.slice(-2)).toEqual([1,0]);
});
it('keeps the same game through a whole journey with either view', () => {
  const flat = open('2d'), solid = open();
  const r = createRecordingRenderer(view);
  solid.round.render(r);
  expect(r.calls.some(c => c.method === 'clear')).toBe(false);
  const both = [flat,solid];
  const wait = (ticks:number) => both.forEach(({round}) => advance(round,ticks/60));
  tunes.forEach((tune,level) => {
    const row = places(layout(),tune.stones);
    let shift = 0;
    for (let length=tune.first;length<=tune.beats.length;length++) {
      wait(LEAD + length*60 + (tune.rotate ? MOVE : 0));
      if (tune.rotate) shift++;
      const beats = tune.beats.slice(0,length);
      if (tune.reverse) beats.reverse();
      beats.forEach((beat,i) => {
        if (tune.rhythm && i) wait(60);
        for (const id of beat) {
          const {x,y} = row[(id+shift)%row.length];
          for (const {round} of both) tap(round,x,y);
          expect(flat.round.status.value).toEqual(solid.round.status.value);
          expect(flat.round.saves!.value).toEqual(solid.round.saves!.value);
        }
      });
    }
    expect(flat.round.score.value).toBe(level+1);
  });
  expect(solid.heard).toEqual(flat.heard);
  expect(flat.heard).toHaveLength(1870);
  for (const {round} of both) {
    expect(round.outcome.value).toEqual({result:'won',score:60,message:fr.end});
    expect(round.saves!.value).toBe('');
  }
});
it('keeps the partial answer and seats when Replay is pressed', () => {
  const { round } = open('2d', save(40, start(tunes[40], 'quick')));
  const row = places(layout(), 4);
  const replayButton = layout().buttons[0];
  advance(round, (LEAD + 3 * 60 + MOVE) / 60);
  const first = tunes[40].beats[0][0];
  tap(round, row[(first + 1) % 4].x, row[(first + 1) % 4].y);
  tap(round, replayButton.x + 10, replayButton.y + 10);
  advance(round, (LEAD + 3 * 60 + MOVE) / 60);
  const next = tunes[40].beats[1][0];
  tap(round, row[(next + 1) % 4].x, row[(next + 1) % 4].y);
  expect(resume(round.saves!.value)!.state.count).toBe(2);
});
it('counts a press during the last note for the answer', () => {
  const { round } = open('2d');
  const row = places(layout(), 4);
  advance(round, (LEAD + 60 + 10) / 60);
  tap(round, row[0].x, row[0].y);
  advance(round, 1);
  expect(resume(round.saves!.value)!.state.count).toBe(1);
});
it('draws larger chord pearls in the score strip', () => {
  const { round } = open('2d', save(29, start(tunes[29], 'quick')));
  const r = createRecordingRenderer(view);
  advance(round, (LEAD + 60) / 60);
  round.render(r);
  expect(r.calls.some(c => c.method === 'circle' && c.args[1] < 86 && c.args[2] === 7)).toBe(true);
});
