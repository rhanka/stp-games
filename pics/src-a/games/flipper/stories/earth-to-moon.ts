import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'De la Terre à la Lune', from: 'D’après Jules Verne, 1865 et 1870',
  steps: {
    club: { name: 'Les quatre fourneaux', goal: 'Coule le canon : ouvre les quatre fourneaux.', done: 'Le canon refroidit. Il est long comme une rue.' },
    gun: { name: 'Feu !', goal: ['Règle la lunette sur la Lune.', 'Entre dans le canon !'], done: 'Partis ! Tout devient léger.' },
    moon: { name: 'Autour de la Lune', goal: 'Touche les trois cratères : là-haut, tout flotte.', done: 'La Terre te rappelle.' },
    return: { name: 'Le retour', goal: 'Suis la comète, puis la grande tour.' },
  },
  told: 'Tombés dans la mer, ils jouaient aux dominos.',
};

export const en: Story = {
  title: 'From the Earth to the Moon', from: 'After Jules Verne, 1865 and 1870',
  steps: {
    club: { name: 'The four furnaces', goal: 'Cast the great gun: open the four furnaces.', done: 'The gun cools down. It is as long as a street.' },
    gun: { name: 'Fire!', goal: ['Point the telescope at the Moon.', 'Go into the gun!'], done: 'Off they go! Everything turns light.' },
    moon: { name: 'Around the Moon', goal: 'Touch the three craters: up there, all floats.', done: 'The Earth calls you back.' },
    return: { name: 'The return', goal: 'Follow the comet, then the great tower.' },
  },
  told: 'Fallen into the sea, they were playing dominoes.',
};

export const story = spoken({ fr, en });
