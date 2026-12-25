import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'L’Île au trésor', from: 'D’après Robert Louis Stevenson, 1883',
  steps: {
    chest: { name: 'Le coffre du marin', goal: 'Ouvre les trois serrures du vieux coffre.', done: 'Une carte ! Elle montre une île et une croix rouge.' },
    ship: { name: 'Le départ', goal: 'Monte par la passerelle : le navire attend.', done: 'Terre ! Mais l’équipage prépare un mauvais coup.' },
    fort: { name: 'Le fortin', goal: 'Couche les quatre pieux qui barrent la colline.', done: 'La voie est libre. Où est la croix ?' },
    cross: { name: 'La croix rouge', goal: ['Creuse sous la croix rouge.', 'Le trou est vide ! Cherche dans la grotte.'] },
  },
  told: 'Ben Gunn avait mis le trésor à l’abri. Il est à toi !',
};

export const en: Story = {
  title: 'Treasure Island', from: 'After Robert Louis Stevenson, 1883',
  steps: {
    chest: { name: 'The seaman’s chest', goal: 'Open the three locks of the old chest.', done: 'A map! It shows an island and a red cross.' },
    ship: { name: 'Setting sail', goal: 'Go up the gangplank: the ship is waiting.', done: 'Land! But the crew is up to no good.' },
    fort: { name: 'The stockade', goal: 'Lay down the four stakes that bar the hill.', done: 'The way is clear. Where is the cross?' },
    cross: { name: 'The red cross', goal: ['Dig under the red cross.', 'The hole is empty! Look in the cave.'] },
  },
  told: 'Ben Gunn had moved the treasure to safety. It is yours!',
};

export const story = spoken({ fr, en });
