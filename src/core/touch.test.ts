import { describe, expect, it } from 'vitest';
import { createTouch } from './touch';

const touch = () => createTouch<'left' | 'right'>((x) => (x < 0 ? null : x < 100 ? 'left' : 'right'));

describe('touch', () => {
  it('plays what is under a tap, and shows it before', () => {
    const t = touch();
    t.down(10, 0);
    expect(t.target).toBe('left');
    expect(t.up(10, 0)).toBe('left');
    expect(t.target).toBeNull();
  });

  it('forgives a small slide over an edge, and follows a real one', () => {
    const t = touch();
    t.down(95, 0);
    t.move(104, 0);
    expect(t.target).toBe('left');
    expect(t.up(104, 0)).toBe('left');
    t.down(95, 0);
    t.move(120, 0);
    expect(t.target).toBe('right');
    t.move(96, 0); // back near the start: still a slide
    expect(t.target).toBe('left');
    expect(t.up(-5, 0)).toBeNull();
  });

  it('never plays without a contact', () => {
    const t = touch();
    t.move(10, 0);
    expect(t.target).toBeNull();
    expect(t.up(10, 0)).toBeNull();
    t.down(10, 0);
    t.cancel();
    expect(t.up(10, 0)).toBeNull();
  });
});
