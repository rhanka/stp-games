import { expect, it } from 'vitest';
import { createSession } from '../../core/session';
import { followPosition } from '../../shell/followPosition';
import { createSaved, followSaved } from '../../shell/saved';
import type { GameInstance } from '../../core/contract';
import { advance, checkTutorial, createInSession, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { cellRect, stoneRect, UPRIGHT, VIEW } from '../../grids/layout';
import { middleOf } from '../../grids/testing';
import game from './index';
import { boardFor } from './layout';
import five from './parts/5';
import six from './parts/6';
import { journey, total } from './progress';
import { read, type Paths } from './rules';
import { solve } from './solve';
import { fr } from './texts';

const board = boardFor(5);
const open = (vue = '2d', prepared?: string, progress?: string) =>
  game.create({ ...createTestContext({ meta: game.meta, options: { vue }, prepared }), part: five, progress });
const saved = (round: GameInstance) => JSON.parse(round.saves!.value)[1] as Paths;
function finger(round: GameInstance, phase: 'down' | 'move' | 'up' | 'cancel', at: number) {
  const [x, y] = middleOf(round.target3d!(cellRect(board, at))!);
  round.input({ type: 'pointer', phase, x, y });
}

it('teaches a rightward stroke, undo, hint and the last join', () => {
  expect(checkTutorial(game)).toEqual([]);
  const actions: string[] = [];
  const round = game.create(createTestContext({ meta: game.meta, prepared: 'begin', did: action => actions.push(action) }));
  finger(round, 'down', 7);
  finger(round, 'up', 5);
  expect(actions).not.toContain('stretch');
  finger(round, 'down', 5);
  finger(round, 'up', 6);
  expect(actions).toContain('stretch');
});

for (const vue of ['2d', '3d']) {
  it(vue + ' keeps a fast stroke outside and back and restores a cut on undo after reopening', () => {
    const round = open(vue);
    finger(round, 'down', 5);
    round.input({ type: 'pointer', phase: 'move', x: -180, y: 24 });
    finger(round, 'up', 7);
    expect(saved(round)[2]).toEqual([5, 6, 7]);
    finger(round, 'down', 0);
    finger(round, 'move', 1);
    finger(round, 'up', 11);
    expect(saved(round)).toEqual([[0, 1, 6, 11], [], [], [], []]);
    const resumed = open(vue, round.saves!.value);
    tap(resumed, ...middleOf(UPRIGHT.buttons[0]));
    expect(saved(resumed)).toEqual([[], [], [5, 6, 7], [], []]);
    finger(resumed, 'down', 0);
    finger(resumed, 'move', 3);
    finger(resumed, 'cancel', 3);
    expect(saved(resumed)[0]).toEqual([]);
    finger(resumed, 'down', 0);
    finger(resumed, 'move', 3);
    finger(resumed, 'up', 1);
    expect(saved(resumed)[0]).toEqual([0, 1]);
  });

  it(vue + ' describes the board and can finish with only the keyboard', () => {
    const round = open(vue);
    press(round, 'down');
    expect(round.status.value).toContain(fr.names[2]);
    expect(round.status.value).toContain(fr.twin + ' ' + fr.place(2, 3));
    press(round, 'primary');
    press(round, 'right');
    expect(round.status.value).toContain(fr.totals(0, 5, 14));
    round.view!.show(vue === '3d' ? '2d' : '3d');
    press(round, 'right');
    expect(round.status.value).toContain(fr.joined);
    press(round, 'secondary');
    expect(round.saves!.value).toBe('');
    let at = 7;
    function go(to: number) {
      while (at % 5 !== to % 5) {
        const dx = at % 5 < to % 5 ? 1 : -1;
        press(round, dx > 0 ? 'right' : 'left');
        at += dx;
      }
      while (at !== to) {
        const dy = at < to ? 5 : -5;
        press(round, dy > 0 ? 'down' : 'up');
        at += dy;
      }
    }
    for (const path of solve(read(5, five[0])).answer) {
      go(path[0]);
      press(round, 'primary');
      path.slice(1).forEach(go);
    }
    expect(round.saves!.value).toBe('');
    round.view!.show('2d');
    expect(round.saves!.value).toBe('');
    advance(round, 2);
    expect(round.outcome.value?.result).toBe('won');
    expect(game.kept!(round.progress!.value)).toBe(fr.kept(1));
    expect(open(vue, undefined, round.progress!.value).chapter!.value.count).toBe('2/18');
  });
}

it('can remove a wrong ribbon, undo the hint, start again or choose a grid', () => {
  const round = open();
  finger(round, 'down', 5);
  finger(round, 'move', 6);
  finger(round, 'up', 11);
  tap(round, ...middleOf(UPRIGHT.buttons[1]));
  expect(round.status.value).toContain(fr.guide(fr.names[2], true));
  tap(round, ...middleOf(UPRIGHT.panelButtons[0]));
  expect(saved(round)[2]).toEqual([]);
  press(round, 'secondary');
  expect(saved(round)[2]).toEqual([5, 6, 11]);
  tap(round, ...middleOf(UPRIGHT.brushes(2)[1]));
  expect(saved(round)[2]).toEqual([]);
  tap(round, ...middleOf(UPRIGHT.buttons[2]));
  tap(round, ...middleOf(stoneRect(17)));
  expect(open('3d', round.saves!.value).chapter!.value.count).toBe('18/18');
});

it('ignores a broken position or history', () => {
  const bad = [[0, 6], [], [], [], []];
  for (const text of ['[', JSON.stringify([five[0], bad, []]), JSON.stringify([five[0], [[], [], [], [], []], [bad]])]) {
    expect(open('2d', text).saves!.value).toBe('');
  }
});

it('keeps the first finger in charge through every phase of a second touch', () => {
  const round = open();
  finger(round, 'down', 5);
  finger(round, 'move', 6);
  const [x, y] = middleOf(UPRIGHT.buttons[1]);
  for (const phase of ['down', 'move', 'up', 'cancel'] as const) {
    round.input({ type: 'pointer', phase, finger: 1, x, y });
  }
  finger(round, 'up', 7);
  expect(saved(round)[2]).toEqual([5, 6, 7]);
});

it('abandons a lost stroke before a new down', () => {
  const round = open();
  finger(round, 'down', 5);
  finger(round, 'move', 6);
  finger(round, 'down', 0);
  finger(round, 'up', 1);
  expect(saved(round)).toEqual([[0, 1], [], [], [], []]);
});

for (const cancelFirst of [false, true]) {
  it('only cancels the stroke on X, with session cancel ' + cancelFirst, () => {
    const round = open();
    finger(round, 'down', 0);
    finger(round, 'up', 1);
    const before = round.saves!.value;
    finger(round, 'down', 5);
    finger(round, 'move', 6);
    if (cancelFirst) finger(round, 'cancel', 6);
    press(round, 'secondary');
    finger(round, 'up', 7);
    expect(round.saves!.value).toBe(before);
  });

  it('does not pick up the restored ribbon on Enter, with session cancel ' + cancelFirst, () => {
    const round = open();
    finger(round, 'down', 5);
    finger(round, 'up', 6);
    finger(round, 'down', 0);
    finger(round, 'move', 1);
    finger(round, 'move', 6);
    if (cancelFirst) finger(round, 'cancel', 6);
    press(round, 'primary');
    press(round, 'down');
    expect(saved(round)[2]).toEqual([5, 6]);
    expect(round.status.value).not.toContain(fr.held);
  });
}

it('picks up a spool from just inside the next empty square', () => {
  const round = open();
  const [x, y] = middleOf(cellRect(board, 5));
  round.input({ type: 'pointer', phase: 'down', x: x + board.pitch * 0.6, y });
  finger(round, 'up', 6);
  expect(saved(round)[2]).toEqual([5, 6]);
});

it('leaves no ribbon or undo step after returning to the spool', () => {
  const round = open();
  finger(round, 'down', 5);
  finger(round, 'move', 6);
  finger(round, 'up', 5);
  expect(round.saves!.value).toBe('');
});

it('does not spend an undo step on an excursion that mends a cut', () => {
  const round = open();
  finger(round, 'down', 5);
  finger(round, 'up', 6);
  finger(round, 'down', 0);
  finger(round, 'up', 1);
  const before = round.saves!.value;
  finger(round, 'down', 6);
  finger(round, 'move', 1);
  finger(round, 'up', 6);
  expect(round.saves!.value).toBe(before);
});

it('shortens on a middle tap and clears on a spool tap, one undo each', () => {
  const round = open();
  finger(round, 'down', 5);
  finger(round, 'up', 7);
  for (const at of [6, 5]) {
    finger(round, 'down', at);
    finger(round, 'up', at);
    expect(saved(round)[2]).toEqual(at === 6 ? [5, 6] : []);
  }
  press(round, 'secondary');
  expect(saved(round)[2]).toEqual([5, 6]);
  press(round, 'secondary');
  expect(saved(round)[2]).toEqual([5, 6, 7]);
});

it('undo after an idle keyboard pickup really removes the lesson ribbon', () => {
  const actions: string[] = [];
  const round = game.create(createTestContext({ meta: game.meta, prepared: 'undo', did: a => actions.push(a) }));
  press(round, 'primary');
  press(round, 'secondary');
  expect(actions).toEqual(['undo']);
  expect(round.status.value).toContain(fr.totals(0, 5, 15));
  press(round, 'primary');
  press(round, 'secondary');
  expect(actions).toEqual(['undo']);
});

it('lifts the button on slide off and forgets the press on resize', () => {
  const round = open();
  const [x, y] = middleOf(UPRIGHT.buttons[1]);
  const draw = () => {
    const r = createRecordingRenderer(VIEW);
    round.render(r);
    return r.calls;
  };
  const before = draw();
  round.input({ type: 'pointer', phase: 'down', x, y });
  expect(draw()).not.toEqual(before);
  round.input({ type: 'pointer', phase: 'move', x, y: y - 110 });
  expect(draw()).toEqual(before);
  round.input({ type: 'pointer', phase: 'move', x, y });
  round.fit!({ ...VIEW, wide: false, over: { left: 0, right: 0 } });
  round.input({ type: 'pointer', phase: 'up', x, y });
  expect(round.status.value).toBe(fr.start);
});

it('removes Resume when the first stroke is undone', () => {
  const store = createSaved(() => { throw new Error('memory only'); });
  const session = createSession(game, { seed: () => 1 });
  const stop = followPosition(session, game, store);
  session.start({ vue: '2d' });
  for (const action of ['down', 'primary', 'right', 'primary'] as const) {
    session.input({ type: 'action', action, phase: 'down' });
  }
  expect(store.of(game.meta.id).round).toBeDefined();
  session.input({ type: 'action', action: 'secondary', phase: 'down' });
  expect(store.of(game.meta.id).round).toBeUndefined();
  stop();
  session.stop();
});

it('ends on release and clears the shell resume entry without a tick', () => {
  const store = createSaved(() => { throw new Error('memory only'); });
  const session = createSession(game, { seed: () => 1 });
  const stop = followSaved(session, game.meta.id, store);
  session.start({ vue: '2d' }, 'last');
  const send = (phase: 'down' | 'move' | 'up', at: number) => {
    const [x, y] = middleOf(cellRect(board, at));
    session.input({ type: 'pointer', x, y, phase });
  };
  send('down', 6);
  send('move', 7);
  expect(store.of(game.meta.id).round).toBeDefined();
  send('up', 7);
  expect(session.state.value.phase).toBe('ended');
  expect(store.of(game.meta.id).round).toBeUndefined();
  expect(game.kept!(store.of(game.meta.id).progress!)).toBe(fr.kept(1));
  stop();
  session.stop();
});

it('keeps a valid board independently of its bounded undo history and size', () => {
  const paths = [[0, 1], [], [], [], []];
  const empty = [[], [], [], [], []];
  for (const history of [null, [[[0, 6], [], [], [], []]], [null], Array(51).fill(empty)]) {
    const text = JSON.stringify([five[0], paths, history]);
    const round = open('2d', text);
    expect(saved(round)).toEqual(paths);
    expect(JSON.parse(round.saves!.value)[2]).toHaveLength(history?.length === 51 ? 50 : 0);
    const larger = game.create({ ...createTestContext({ meta: game.meta, prepared: text }), part: six });
    expect(larger.saves!.value).toBe('');
  }
});

it('keeps the same 50 undo steps before and after reopening', () => {
  const round = open();
  for (let i = 0; i < 53; i++) {
    finger(round, 'down', 5);
    finger(round, 'up', i % 2 ? 5 : 6);
  }
  const history = JSON.parse(round.saves!.value)[2];
  expect(history).toHaveLength(50);
  expect(history[0][2]).toEqual([5, 6]);
  expect(history[49][2]).toEqual([]);
  for (const game of [round, open('2d', round.saves!.value)]) {
    for (let i = 0; i < 51; i++) press(game, 'secondary');
    expect(saved(game)[2]).toEqual([5, 6]);
    expect(JSON.parse(game.saves!.value)[2]).toEqual([]);
  }
});

it('counts successive wins in the same journey even beyond the original grids', () => {
  const marks = journey(5, '1'.repeat(90));
  marks.finish(18);
  expect(marks.done(18)).toBe(true);
  const progress = marks.finish(19);
  expect(total(progress)).toBe(92);
  expect(game.kept!(progress)).toBe('Grilles terminées : 92.');
});

it('skips a stale pre-win save and keeps flags when a size grows', () => {
  const text = JSON.stringify([five[0], [[0, 1], [], [], [], []], []]);
  const next = open('2d', text, '1');
  expect(next.chapter!.value.count).toBe('2/18');
  expect(next.saves!.value).toBe('');
  const old = '1' + '0'.repeat(17) + '1' + '0'.repeat(70) + '1';
  const extended = journey(5, old).finish(18);
  expect(journey(5, extended).done(0)).toBe(true);
  expect(journey(5, extended).done(18)).toBe(true);
  expect(journey(6, extended).done(0)).toBe(true);
  expect(journey(9, extended).done(17)).toBe(true);
  expect(total(extended)).toBe(4);
  expect(extended.length).toBeLessThanOrEqual(2000);
});

it('opens the path when the whole size is finished and never saves a replay', () => {
  const round = open('2d', undefined, '1'.repeat(18));
  tap(round, ...middleOf(stoneRect(3)));
  expect(round.chapter!.value.count).toBe('4/18');
  expect(round.saves!.value).toBe('');
});

it('tells a keyboard player when every pair is joined but squares are still free', () => {
  const code = '00011011202130314044';
  const paths = [[], [5, 6], [10, 11], [15, 16], [20, 21, 22, 23, 24]];
  const prepared = JSON.stringify([code, paths, []]);
  const round = game.create({ ...createTestContext({ meta: game.meta, prepared, options: { vue: '2d' } }), part: [code] });
  press(round, 'primary');
  press(round, 'right');
  expect(round.status.value).toContain(fr.gaps);
  expect(round.outcome.value).toBeNull();
});

it('stops at the twin even when the next square is free', () => {
  const round = open();
  finger(round, 'down', 5);
  finger(round, 'move', 7);
  finger(round, 'up', 2);
  expect(saved(round)[2]).toEqual([5, 6, 7]);
});

it('keeps the last accepted tip on release outside the board', () => {
  const round = open();
  finger(round, 'down', 5);
  finger(round, 'move', 6);
  round.input({ type: 'pointer', phase: 'up', x: -40, y: 90 });
  expect(saved(round)[2]).toEqual([5, 6]);
});

it('plays the same strokes and hints in both views through the result', () => {
  const rounds = [open('2d'), open('3d')];
  const state = (r: GameInstance) => [r.status.value, r.score.value, r.outcome.value, r.saves!.value];
  const step = (play: (r: GameInstance) => void) => {
    rounds.forEach(play);
    expect(state(rounds[0])).toEqual(state(rounds[1]));
  };
  step(r => finger(r, 'down', 5));
  step(r => finger(r, 'move', 6));
  step(r => finger(r, 'up', 7));
  for (let i = 0; i < 4; i++) {
    step(r => tap(r, ...middleOf(UPRIGHT.buttons[1])));
    step(r => tap(r, ...middleOf(UPRIGHT.panelButtons[0])));
  }
  expect(rounds[0].outcome.value?.result).toBe('won');
});

it('preserves the last committed stroke through the one-hand session key sequence', () => {
  const round = createInSession(game, { options: { vue: '2d' } });
  finger(round, 'down', 0);
  finger(round, 'up', 1);
  finger(round, 'down', 5);
  finger(round, 'move', 6);
  press(round, 'secondary');
  finger(round, 'up', 7);
  expect(saved(round)).toEqual([[0, 1], [], [], [], []]);
});
