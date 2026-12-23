import { describe, expect, it } from 'vitest';
import { exchange, judge, mateIn, material, solve } from './facts';
import { LESSON_IDS, LESSONS, type Step } from './lessons';
import { Match, moveFrom, moveTo, squareFrom, squareName } from './rules';
import { movesOf } from './school';

const text = (move: number) => squareName(moveFrom(move)) + squareName(moveTo(move));
type Exercise = Extract<Step, { goal: unknown }>;
const exercises = LESSON_IDS.flatMap((id) => LESSONS[id].flatMap((step, at) => (step.part === 'watch' ? [] : [[`${id} ${at}`, step] as const])));

/** Every legal first move, by what the rules say of it. */
function verdicts({ fen, goal }: Exercise) {
  const match = new Match(fen);
  const before = material(match.position);
  const found: Record<'done' | 'on' | 'wrong', string[]> = { done: [], on: [], wrong: [] };
  for (const move of match.legal) {
    match.play(move);
    found[judge(match, goal, movesOf(goal) - 1, before).result].push(text(move));
    match.takeBack();
  }
  return found;
}

/** The whole list of the first moves that are right, for each exercise: a change of a position or of a rule shows here. */
const ANSWERS: Record<string, string> = {
  'tour 2': 'd4g4', 'tour 3': 'c4e4', 'tour 4': 'a1e1', 'tour 5': 'a4g4',
  'parer 4': 'a3b4', 'parer 5': 'f1e2', 'parer 6': 'g1h1', 'parer 7': 'e2f3 g2f3',
  'couloir 2': 'e1e8', 'couloir 3': 'e1e8', 'couloir 4': 'd2d8', 'couloir 5': 'e1e8',
  'echelle 2': 'b5b7',
  'fourchette 2': 'd5c7', 'fourchette 3': 'd2d4', 'fourchette 4': 'd2d5', 'fourchette 5': 'e4d6',
};

describe('the positions of the school', () => {
  it.each(exercises)('%s has the answers that were checked, and no other', (name, step) => {
    const { done, on, wrong } = verdicts(step);
    if (ANSWERS[name]) expect(wrong.length).toBeGreaterThan(0);
    if (ANSWERS[name]) expect([...done, ...on].sort().join(' ')).toBe(ANSWERS[name]);
    else expect(on.length).toBeGreaterThan(5); // a long mate has many ways
    const match = new Match(step.fen);
    expect([...done, ...on]).toContain(text(solve(match, step.goal, movesOf(step.goal) - 1, material(match.position))!.move));
    expect(match.history).toEqual([]);
  });

  it('wins by the fork whatever the reply', () => {
    for (const [name, { fen, goal }] of exercises) {
      if (goal.do !== 'fork') continue;
      const match = new Match(fen);
      const before = material(match.position);
      match.play(solve(match, goal, 1, before)!.move);
      for (const reply of match.legal) {
        match.play(reply);
        const then = solve(match, goal, 0, before);
        expect(then?.verdict.fact.kind, `${name}: ${text(reply)}`).toBe('wins');
        match.takeBack();
      }
    }
  });

  it('plays the moves that are shown', () => {
    for (const id of LESSON_IDS) for (const step of LESSONS[id]) {
      expect(new Match(step.fen).position.toFen()).toBe(step.fen);
      if (step.part === 'watch' && step.move) expect(new Match(step.fen).legal.map(text)).toContain(step.move);
    }
    const ends = (id: 'couloir' | 'echelle') => {
      const step = LESSONS[id][1] as { fen: string; move: string };
      const match = new Match(step.fen);
      match.play(match.legal.find((move) => text(move) === step.move)!);
      return match.ending;
    };
    expect([ends('couloir'), ends('echelle')]).toEqual(['checkmate', 'checkmate']);
    // As it is said: three ways to answer the check, and no other.
    expect(new Match(LESSONS.parer[0].fen).legal.map(text).sort()).toEqual(['a1e1', 'd3f1', 'g1h2']);
  });
});

it('counts an exchange to its end', () => {
  const gain = (fen: string, square: string) => exchange(new Match(fen).position, squareFrom(square)).gain;
  expect(gain('4k3/8/2p5/3n4/8/8/8/3RK3 w - - 0 1', 'd5')).toBe(0); // a rook for a knight: nobody has to take
  expect(gain('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', 'd5')).toBe(3);
  expect(gain('4k3/8/2p5/3q4/8/8/8/3RK3 w - - 0 1', 'd5')).toBe(4); // the queen, then the rook
});

it('proves a mate by every reply', () => {
  const mate = (fen: string, moves: number) => mateIn(new Match(fen).position, moves);
  expect(text(mate('2rr2k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', 2))).toBe('d2d8');
  expect(mate('2rr2k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', 1)).toBe(0);
  expect(mate('7k/5Q2/8/8/8/8/8/K7 w - - 0 1', 1)).toBe(0); // no stalemate counts
});
