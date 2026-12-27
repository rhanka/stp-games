import { describe, expect, it } from 'vitest';
import { createStartForm } from '../../shell/startForm';
import game from './index';

describe('a level made past the list', () => {
  it('does not follow into another chapter', () => {
    const form = createStartForm(game.meta, undefined, undefined, new Map(), { niveau: '16' });
    expect(form.options.value.niveau).toBe('16');
    form.choose('region', game.meta.options![0]!.choices[1]!.value);
    expect(form.options.value.niveau).toBe('1');
  });
});
