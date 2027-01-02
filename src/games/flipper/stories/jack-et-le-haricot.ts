import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'Jack et le haricot magique', from: 'D’après Joseph Jacobs, English Fairy Tales, 1890',
  steps: {
    beans: { name: 'Les haricots', goal: 'Frappe la cible de gauche et roule sur les graines.', done: 'Le haricot monte jusqu’aux nuages.' },
    gold: { name: 'La bourse', goal: ['Gravis la rampe verte.', 'Fais tomber la bille dans le creux doré.'], done: 'Jack rapporte la bourse d’or.' },
    hen: { name: 'La poule', goal: ['Remonte par la tige.', 'Frappe la plaque en forme d’œuf.'], done: 'La poule pond un œuf d’or.' },
    harp: { name: 'La harpe', goal: ['Grimpe une dernière fois.', 'Traverse les cordes en montant.'] },
  },
  told: 'Jack est rentré. La tige est coupée.',
};

export const en: Story = {
  title: 'Jack and the Beanstalk', from: 'After Joseph Jacobs, English Fairy Tales, 1890',
  steps: {
    beans: { name: 'The beans', goal: 'Hit the left target and roll over the beans.', done: 'The beanstalk reaches the clouds.' },
    gold: { name: 'The purse', goal: ['Climb the green ramp.', 'Drop the ball into the golden hollow.'], done: 'Jack brings back the bag of gold.' },
    hen: { name: 'The hen', goal: ['Climb the stalk again.', 'Strike the egg-shaped plate.'], done: 'The hen lays a golden egg.' },
    harp: { name: 'The harp', goal: ['Make one last climb.', 'Shoot uphill through the strings.'] },
  },
  told: 'Jack is home. The stalk is cut.',
};

export const story = spoken({ fr, en });
