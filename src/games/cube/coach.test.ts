import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { carried, createCoach, lessonOf } from './coach';
import { hidden, isPast, lessonCube } from './lessons';
import { progressOf, STEPS } from './method';
import { type Cube, inverse, isSolved, movesOf, nameOf, placesOf, sameCube, scramble, SOLVED, turned, turnedBy } from './rules';

const scrambled = (seed: number) => turnedBy(SOLVED, scramble(createRandom(seed), 25));

describe('the coach', () => {
  it('leads to the end whoever plays the turns that it asks for, one by one', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const coach = createCoach();
      let cube = scrambled(seed);
      let turns = 0;
      while (coach.ask(cube)) {
        const [move] = coach.rest;
        cube = turned(cube, move);
        expect(coach.played(move)).toBe(true);
        if (++turns > 400) throw new Error(`seed ${seed} never ends`);
      }
      expect(isSolved(cube)).toBe(true);
    }
  });

  it('still leads to the end when a turn out of five is a wrong one', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const random = createRandom(seed);
      const coach = createCoach();
      let cube = scrambled(seed);
      let turns = 0;
      while (coach.ask(cube)) {
        const move = random() < 0.2 ? scramble(random, 1)[0] : coach.rest[0];
        cube = turned(cube, move);
        coach.played(move);
        if (++turns > 3000) throw new Error(`seed ${seed} never ends`);
      }
      expect(isSolved(cube)).toBe(true);
    }
  });

  it('says which mistake was made, and asks to take the turn back', () => {
    const coach = createCoach();
    const cube = lessonCube(createRandom(2), 'topCross', 2);
    let now = cube;
    // Up to the series of the cross.
    while (coach.ask(now)!.moves.length < 6) { const [move] = coach.rest; now = turned(now, move); coach.played(move); }
    const [first] = coach.rest;
    expect(nameOf(first)).toBe('F');
    const wrong = movesOf('L')[0];
    expect(coach.played(wrong)).toBe(false);
    expect(coach.mistake).toMatchObject({ kind: 'layer' });
    expect(nameOf(coach.rest[0])).toBe('L\'');
    expect(coach.played(inverse(wrong))).toBe(true);
    expect(coach.mistake).toBeNull();
    expect(coach.played(inverse(first))).toBe(false);
    expect(coach.mistake).toMatchObject({ kind: 'way' });
    expect(nameOf(coach.rest[0])).toBe('F2');
  });

  it('follows the player who turns the whole cube in the middle of a series', () => {
    for (const turn of ['x', 'y', 'z\'', 'y2'].map((name) => movesOf(name)[0])) for (const move of movesOf('R U\' F2 M D B\' E S\' L')) {
      const cube = scrambled(4);
      expect(sameCube(turned(turned(cube, move), turn), turned(turned(cube, turn), carried(move, turn)))).toBe(true);
    }
  });

  it('gives a teacher plain data, always exact, and changes nothing', () => {
    const coach = createCoach();
    let cube: Cube = scrambled(11);
    const before = lessonOf(cube, coach);
    expect(JSON.parse(JSON.stringify(before))).toEqual(before);
    expect(coach.idea).toBeNull();
    expect(before.step).toMatchObject({ number: 1, of: 6 });
    expect(before.next!.left).toEqual(before.next!.turns);
    coach.ask(cube);
    const { step } = lessonOf(cube, coach);
    const [move] = coach.rest;
    cube = turned(cube, move);
    coach.played(move);
    expect(lessonOf(cube, coach).step!.id).toBe(step!.id);
    const wrong = movesOf('B')[0];
    coach.ask(cube);
    coach.played(wrong);
    expect(lessonOf(turned(cube, wrong), coach).mistake).toMatchObject({ played: 'B', kind: 'layer' });
    expect(lessonOf(SOLVED)).toMatchObject({ solved: true, step: null, next: null });
  });
});

describe('the positions of the lessons', () => {
  it('are at their step, with ivory below, and can be finished with the method', () => {
    for (let seed = 1; seed <= 340; seed++) for (const step of STEPS) {
      const part = seed % 5;
      const cube = lessonCube(createRandom(seed), step, part);
      expect(progressOf(cube)).toMatchObject({ step, held: true });
      expect(isPast(cube, step)).toBe(false);
      const coach = createCoach();
      let now = cube;
      for (let turns = 0; !isPast(now, step) && turns < 200; turns++) {
        coach.ask(now);
        const [move] = coach.rest;
        now = turned(now, move);
        coach.played(move);
      }
      expect(isPast(now, step), `${step}, seed ${seed}`).toBe(true);
    }
  });

  it('leave few pieces to do at first, then all of them', () => {
    for (let seed = 1; seed <= 20; seed++) for (const step of ['cross', 'corners', 'middle'] as const) {
      expect(progressOf(lessonCube(createRandom(seed), step, 2)).right).toBe(3);
      expect(progressOf(lessonCube(createRandom(seed), step, 1)).right).toBeGreaterThanOrEqual(2);
    }
  });

  it('hide a piece to find: an edge, a corner, then an edge behind', () => {
    for (let seed = 1; seed <= 40; seed++) {
      expect([0, 1, 2].map((turn) => placesOf(hidden(createRandom(seed), turn).at).length)).toEqual([2, 3, 2]);
      expect(hidden(createRandom(seed), 2).at.every((v) => v < 1)).toBe(true);
    }
  });
});
