import { shareOf } from '../../../../core/shares';
import { assemble, type Sections } from './layout';
import { streets } from './part';
import { prepareSheet } from './surfaces';

// Each survey section is an ordinary budgeted part in the game's existing
// module registry. Finish the selected course before putting a kart on it.
export async function course(id: `paris-${string}`, count: number) {
  const sections: unknown[] = [];
  const game = 'degringolade';
  const directory = '/src/games/' + game + '/parts/';
  let load: Record<string, () => Promise<unknown>>;
  if (import.meta.env.SSR) {
    // The catalogue and unit runner have no browser module registry.
    load = import.meta.glob('/src/games/degringolade/parts/paris-*-*.ts', { import: 'default' });
  } else {
    const { default: shares } = await import('virtual:game-code');
    load = (await shares[shareOf(game, shares.length)]()).parts;
  }
  for (let i = 0; i < count; i++) sections.push(await load[directory + id + '-' + i + '.ts']());
  await prepareSheet();
  return streets(id, assemble(sections as Sections));
}
