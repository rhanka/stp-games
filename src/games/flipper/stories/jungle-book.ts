import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'Le Livre de la jungle', from: 'D’après Rudyard Kipling, 1894',
  steps: {
    council: { name: 'Le Rocher du Conseil', goal: 'Présente-toi aux trois loups.', done: 'La meute t’adopte. Qui rit, là-haut ?' },
    monkeys: {
      name: 'La cité des singes',
      goal: ['Va dans le puits des singes : ils te lancent !', 'Monte sur Kaa, il change de côté : sors à gauche !'],
      done: 'Il te faut la fleur rouge des hommes.',
    },
    flower: { name: 'La fleur rouge', goal: ['Prends une braise dans le pot.', 'Allume la première torche.', 'Allume la deuxième.', 'Et la troisième.'], done: 'Deux yeux brillent. C’est Shere Khan.' },
    tiger: { name: 'Shere Khan', goal: 'Il craint le feu : fais-le reculer.' },
  },
  told: 'La jungle connaît ton nom, maintenant.',
};

export const en: Story = {
  title: 'The Jungle Book', from: 'After Rudyard Kipling, 1894',
  steps: {
    council: { name: 'The Council Rock', goal: 'Show yourself to the three wolves.', done: 'The pack takes you in. Who laughs up there?' },
    monkeys: {
      name: 'The city of the monkeys',
      goal: ['Go into the monkeys’ well: they toss you!', 'Climb Kaa, he switches sides each ride: exit left!'],
      done: 'You need the red flower of men.',
    },
    flower: { name: 'The red flower', goal: ['Take an ember from the pot.', 'Light the first torch.', 'Light the second one.', 'And the third.'], done: 'Two eyes shine. It is Shere Khan.' },
    tiger: { name: 'Shere Khan', goal: 'He fears fire: make him step back.' },
  },
  told: 'The jungle knows your name now.',
};

export const story = spoken({ fr, en });
