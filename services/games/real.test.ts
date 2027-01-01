import { expect, it } from 'vitest';

it('refuses real startup before accounts and rooms are available', async () => {
  await expect(import('./main')).rejects.toThrow('No accounts');
});
