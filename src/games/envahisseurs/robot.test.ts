/** Measures the levels with a robot. A child: it reacts in 0.4 s, moves its finger slowly and aims within 60 cm, a third of a lane. */
import { describe, expect, it } from 'vitest';
import { playRobot } from './robot';
import type { Level, Night } from './waves';

const CHILD = { reaction: 0.4, error: 0.6, speed: 6 } as const;
const ROUNDS = 40;
const rate = (level: Level, night: Night, init: { reaction: number; error?: number; speed?: number; bouquet?: boolean } = CHILD) => {
  let won = 0;
  for (let seed = 1; seed <= ROUNDS; seed++) if (playRobot({ seed, level, night, limit: 600, ...init }).won) won++;
  return won / ROUNDS;
};

describe('levels', () => {
  it('Facile is won by a child who reacts in 0.4 s, even without the big firework', () => {
    expect(rate('facile', 'courte')).toBe(1);
    expect(rate('facile', 'fete')).toBeGreaterThanOrEqual(0.97);
    expect(rate('facile', 'fete', { ...CHILD, bouquet: false })).toBeGreaterThanOrEqual(0.95);
    expect(rate('facile', 'fete', { reaction: 0.6, error: 0.8, speed: 5 })).toBeGreaterThanOrEqual(0.95);
  });

  it('Moyen can be won, and Difficile asks for more', () => {
    const medium = rate('moyen', 'fete');
    const hard = rate('difficile', 'fete');
    expect(medium).toBeGreaterThanOrEqual(0.9);
    expect(hard).toBeGreaterThanOrEqual(0.5);
    expect(hard).toBeLessThan(medium);
  });

  it('the endless night ends', () => {
    for (let seed = 1; seed <= 4; seed++) {
      const { won, waves, seconds } = playRobot({ seed, level: 'moyen', night: 'sansfin', limit: 1500, ...CHILD });
      expect(won).toBe(false);
      expect(waves).toBeGreaterThan(6);
      expect(seconds).toBeLessThan(1500);
    }
  });
});
