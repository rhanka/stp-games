import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'L’Odyssée', from: 'D’après Homère',
  steps: {
    winds: { name: 'Le sac des vents', goal: 'Ouvre le sac où dorment les vents.', done: 'Les vents sont lâchés ! Ils poussent la balle.' },
    cyclops: { name: 'La grotte du Cyclope', goal: 'Pousse le rocher, puis entre et ressors vite.', done: 'Libre ! Ne lui dis pas ton nom.' },
    strait: { name: 'Le détroit', goal: 'Prends le radeau, puis passe entre les rochers.', done: 'Voici Ithaque. Personne ne te reconnaît…' },
    axes: { name: 'Les douze haches', goal: 'Une flèche, à travers les douze haches.' },
  },
  told: 'Ulysse est chez lui, et son chien l’a reconnu.',
};

export const en: Story = {
  title: 'The Odyssey', from: 'After Homer',
  steps: {
    winds: { name: 'The bag of winds', goal: 'Open the bag where the winds sleep.', done: 'The winds are loose! They push the ball.' },
    cyclops: { name: 'The Cyclops’ cave', goal: 'Push the rock away, go in, and out again fast.', done: 'Free! Do not tell him your name.' },
    strait: { name: 'The strait', goal: 'Take the raft, then pass between the rocks.', done: 'Here is Ithaca. Nobody knows you…' },
    axes: { name: 'The twelve axes', goal: 'One arrow, through the twelve axes.' },
  },
  told: 'Odysseus is home, and his dog knew him.',
};

export const story = spoken({ fr, en });
