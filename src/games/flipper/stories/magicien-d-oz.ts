import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'Les Souliers d’argent', from: 'D’après L. Frank Baum, 1900',
  steps: {
    storm: { name: 'Le cyclone', goal: 'Traverse le cœur des trois tourbillons.', done: 'La maison se pose au pays d’Oz.' },
    yellow: { name: 'Les briques jaunes', goal: ['Frappe les souliers d’argent à gauche.', 'Gravis la rampe jaune.'], done: 'Dorothy se met en route avec Toto.' },
    friends: { name: 'Les trois compagnons', goal: ['Vise l’épouvantail à droite.', 'Trouve le bûcheron au centre.', 'Rejoins le lion à gauche.'], done: 'Les amis arrivent à la cité d’Émeraude.' },
    kansas: { name: 'Le Kansas', goal: 'Vise le couloir droit et la maison.' },
  },
  told: 'Trois coups de talon et Dorothy rentre au Kansas !',
};

export const en: Story = {
  title: 'The Silver Shoes', from: 'After L. Frank Baum, 1900',
  steps: {
    storm: { name: 'The cyclone', goal: 'Roll through the eye of each of the three swirls.', done: 'The house lands in Oz.' },
    yellow: { name: 'Yellow bricks', goal: ['Hit the silver shoes on the left.', 'Climb the yellow ramp.'], done: 'Dorothy sets off with Toto.' },
    friends: { name: 'Three companions', goal: ['Aim for the scarecrow on the right.', 'Find the tin woodman in the middle.', 'Join the lion on the left.'], done: 'The friends reach the Emerald City.' },
    kansas: { name: 'Kansas', goal: 'Aim for the right lane and the house.' },
  },
  told: 'Three clicks of the heels take Dorothy back to Kansas!',
};

export const story = spoken({ fr, en });
