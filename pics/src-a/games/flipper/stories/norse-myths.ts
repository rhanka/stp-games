import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'Les Neuf Mondes', from: 'D’après Snorri Sturluson, vers 1220',
  steps: {
    hammer: { name: 'Le marteau de Thor', goal: 'Le troisième flipper est un marteau : les runes !', done: 'Les runes brillent. L’arc-en-ciel se lève.' },
    rainbow: { name: 'Le pont arc-en-ciel', goal: 'Traverse le pont. Suis aussi Sleipnir, à huit pattes.', done: 'La mer se soulève : quelque chose s’y retourne…' },
    serpent: { name: 'Le serpent du monde', goal: 'Repousse ses anneaux dans la mer.', done: 'Il replonge. L’hiver vient, et un loup avec lui.' },
    ash: { name: 'Le puits sous le frêne', goal: 'Sème le loup. Bois aussi au puits.' },
  },
  told: 'Qui boit au puits connaît les neuf mondes.',
};

export const en: Story = {
  title: 'The Nine Worlds', from: 'After Snorri Sturluson, about 1220',
  steps: {
    hammer: { name: 'Thor’s hammer', goal: 'The third flipper is a hammer: strike the runes!', done: 'The runes glow. The rainbow rises.' },
    rainbow: { name: 'The rainbow bridge', goal: 'Cross the bridge. Follow eight-legged Sleipnir too.', done: 'The sea heaves: something turns over in it…' },
    serpent: { name: 'The world serpent', goal: 'Push its coils back into the sea.', done: 'It dives. Winter comes, and a wolf with it.' },
    ash: { name: 'The well under the ash', goal: 'Outrun the wolf. Drink at the well too.' },
  },
  told: 'Who drinks at the well knows the nine worlds.',
};

export const story = spoken({ fr, en });
