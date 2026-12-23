import type { Story } from '../texts';

export const FR: Story = {
  title: 'Le Livre de la jungle', from: 'D’après Rudyard Kipling, 1894',
  steps: {
    council: { name: 'Le Rocher du Conseil', goal: 'Présentez-vous aux trois loups.', done: 'La meute vous adopte. Qui rit, là-haut ?' },
    monkeys: { name: 'La cité des singes', goal: 'Les singes vous lancent : Kaa vous ramènera.', done: 'Il vous faut la fleur rouge des hommes.' },
    flower: { name: 'La fleur rouge', goal: ['Prenez une braise dans le pot.', 'Allumez la première torche.', 'Allumez la deuxième.', 'Et la troisième.'], done: 'Deux yeux brillent. C’est Shere Khan.' },
    tiger: { name: 'Shere Khan', goal: 'Il craint le feu : faites-le reculer.' },
  },
  told: 'La jungle connaît votre nom, maintenant.',
};

export const EN: Story = {
  title: 'The Jungle Book', from: 'After Rudyard Kipling, 1894',
  steps: {
    council: { name: 'The Council Rock', goal: 'Show yourself to the three wolves.', done: 'The pack takes you in. Who laughs up there?' },
    monkeys: { name: 'The city of the monkeys', goal: 'The monkeys toss you: Kaa will bring you back.', done: 'You need the red flower of men.' },
    flower: { name: 'The red flower', goal: ['Take an ember from the pot.', 'Light the first torch.', 'Light the second one.', 'And the third.'], done: 'Two eyes shine. It is Shere Khan.' },
    tiger: { name: 'Shere Khan', goal: 'He fears fire: make him step back.' },
  },
  told: 'The jungle knows your name now.',
};
