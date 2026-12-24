import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'Le Tour du monde en 80 jours', from: 'D’après Jules Verne, 1873',
  steps: {
    wager: { name: 'Le pari', goal: 'Trois tampons sur le passeport, et en route !', done: 'Quatre-vingts jours, pas un de plus.' },
    india: { name: 'L’Inde', goal: 'Prends le train, sonne le gong, suis l’éléphant.', done: 'La voie ferrée s’arrête là : voici la mer.' },
    ocean: { name: 'L’océan et la neige', goal: 'Embarque sur le vapeur, puis prends le traîneau.', done: 'Un jour de retard ? Recompte bien…' },
    london: { name: 'Londres', goal: 'Vite, à la gare ! On t’attend au club.' },
  },
  told: 'En allant vers l’est, ils avaient gagné un jour.',
};

export const en: Story = {
  title: 'Around the World in Eighty Days', from: 'After Jules Verne, 1873',
  steps: {
    wager: { name: 'The wager', goal: 'Three stamps on the passport, and off we go!', done: 'Eighty days, and not one more.' },
    india: { name: 'India', goal: 'Take the train, ring the gong, follow the elephant.', done: 'The railway stops here: this is the sea.' },
    ocean: { name: 'The ocean and the snow', goal: 'Board the steamer, then take the sledge.', done: 'One day late? Count again…' },
    london: { name: 'London', goal: 'Quick, to the station! They wait at the club.' },
  },
  told: 'By going east, they had gained a day.',
};

export const story = spoken({ fr, en });
