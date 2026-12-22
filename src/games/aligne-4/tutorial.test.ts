import { describe, expect, it } from 'vitest';
import { advance, createTestContext, tap } from '../../core/testing';
import { createTutorial } from '../../core/tutorial';
import module from './index';

describe('tutorial', () => {
  /** Columns between the cursor, in the middle at the start of a scene, and the marked column. */
  const MOVES = [0, 1, 0, 0];

  it('is completed with the keyboard alone', () => {
    const tutorial = createTutorial(module)!;
    const key = (action: 'right' | 'primary') => {
      tutorial.session.input({ type: 'action', action, phase: 'down' });
      tutorial.session.input({ type: 'action', action, phase: 'up' });
    };
    for (const [step, moves] of MOVES.entries()) {
      expect(tutorial.index.value).toBe(step);
      for (let i = 0; i < moves; i++) key('right');
      key('primary');
      expect(tutorial.completed.value).toBe(false); // the piece is still falling
      for (let i = 0; i < 40; i++) tutorial.session.tick(1 / 60);
      expect(tutorial.completed.value).toBe(true);
      tutorial.next();
    }
    expect(tutorial.index.value).toBe(tutorial.steps.length);
    tutorial.stop();
  });

  it('reports what the piece achieves, never the moves of the computer', () => {
    const reported = (prepared: string, column: number, mode = 'duo') => {
      const actions: string[] = [];
      const did = (action: string) => actions.push(action);
      const game = module.create(createTestContext({ meta: module.meta, options: { mode }, prepared, did }));
      tap(game, column * 48 + 24, 200);
      advance(game, 3);
      return actions;
    };
    expect(reported('162635', 0)).toEqual(['drop', 'align']);
    expect(reported('162635', 5)).toEqual(['drop']);
    expect(reported('031353', 3)).toEqual(['drop', 'block']);
    expect(reported('', 0, 'ordinateur')).toEqual(['drop']);
  });
});
