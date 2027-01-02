import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'Momotarō', from: 'Conte japonais, Japanese Fairy Tale Series, nº 1, 1885',
  steps: {
    river: { name: 'La pêche', goal: 'Vise le bambou à gauche et la pêche.', done: 'Momotarō sort de la pêche !' },
    food: {
      name: 'Boulettes de millet',
      goal: ['Vise les kibi dango (millet) du chien.', 'Au milieu, vise les kibi dango (millet) du singe.', 'En haut, vise les kibi dango (millet) du faisan.'],
      done: 'Les amis vont chez les oni, les ogres de ce conte.',
    },
    island: { name: 'L’île des oni', goal: ['Monte par le couloir gauche.', 'Frappe la porte de l’île.'], done: 'Les oni cèdent le trésor.' },
    riches: { name: 'Le trésor', goal: ['Récupère le trésor dans le coffre.', 'Remonte par la rampe de droite.'] },
  },
  told: 'Momotarō rentre grâce à ses trois amis.',
};

export const en: Story = {
  title: 'Momotarō', from: 'Japanese Fairy Tale Series, No. 1, 1885',
  steps: {
    river: { name: 'The peach', goal: 'Hit the bamboo on the left and the peach.', done: 'Momotarō pops out of the peach!' },
    food: {
      name: 'Millet dumplings',
      goal: ['Aim for the dog’s bowl of kibi dango (millet).', 'Aim for the monkey’s kibi dango (millet) in the middle.', 'Aim high for the pheasant’s kibi dango (millet).'],
      done: 'The friends go to the oni, the ogres of this tale.',
    },
    island: { name: 'The island of the oni', goal: ['Shoot up the left lane.', 'Strike the island gate.'], done: 'The oni give up the treasure.' },
    riches: { name: 'The treasure', goal: ['Collect the treasure in the chest.', 'Take the right ramp home.'] },
  },
  told: 'Thanks to his three friends, Momotarō is home.',
};

export const story = spoken({ fr, en });
