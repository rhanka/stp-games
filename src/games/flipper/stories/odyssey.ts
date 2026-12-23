import type { Story } from '../texts';

export const FR: Story = {
  title: 'L’Odyssée', from: 'D’après Homère',
  steps: {
    winds: { name: 'Le sac des vents', goal: 'Ouvrez le sac où dorment les vents.', done: 'Les vents sont lâchés ! Ils poussent la balle.' },
    cyclops: { name: 'La grotte du Cyclope', goal: 'Poussez le rocher, puis entrez et ressortez vite.', done: 'Libre ! Ne lui dites pas votre nom.' },
    strait: { name: 'Le détroit', goal: 'Prenez le radeau, puis passez entre les rochers.', done: 'Voici Ithaque. Personne ne vous reconnaît…' },
    axes: { name: 'Les douze haches', goal: 'Une flèche, à travers les douze haches.' },
  },
  told: 'Ulysse est chez lui, et son chien l’a reconnu.',
};

export const EN: Story = {
  title: 'The Odyssey', from: 'After Homer',
  steps: {
    winds: { name: 'The bag of winds', goal: 'Open the bag where the winds sleep.', done: 'The winds are loose! They push the ball.' },
    cyclops: { name: 'The Cyclops’ cave', goal: 'Push the rock away, go in, and out again fast.', done: 'Free! Do not tell him your name.' },
    strait: { name: 'The strait', goal: 'Take the raft, then pass between the rocks.', done: 'Here is Ithaca. Nobody knows you…' },
    axes: { name: 'The twelve axes', goal: 'One arrow, through the twelve axes.' },
  },
  told: 'Odysseus is home, and his dog knew him.',
};
