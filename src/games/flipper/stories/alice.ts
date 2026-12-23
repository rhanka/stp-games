import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'Alice au pays des merveilles', from: 'D’après Lewis Carroll, 1865',
  steps: {
    burrow: { name: 'Le lapin pressé', goal: 'Suis le lapin, puis tombe dans le terrier.', done: 'En bas, une porte bien trop petite.' },
    door: { name: 'La petite porte', goal: ['Bois : tu rapetisses.', 'Passe la petite porte.', 'Mange : tu grandis.'], done: 'Te voilà dans le jardin de la Reine.' },
    croquet: { name: 'Le croquet', goal: 'Passe sous les trois arceaux. Ils bougent un peu.', done: 'La Reine crie. Les cartes arrivent !' },
    cards: { name: 'Un jeu de cartes', goal: 'Tu es immense : renverse les quatre cartes.' },
  },
  told: 'Ce n’étaient que des cartes, et un long rêve d’été.',
};

export const en: Story = {
  title: 'Alice in Wonderland', from: 'After Lewis Carroll, 1865',
  steps: {
    burrow: { name: 'The hurried rabbit', goal: 'Follow the rabbit, then fall down its hole.', done: 'Below, a door that is much too small.' },
    door: { name: 'The little door', goal: ['Drink: you shrink.', 'Go through the little door.', 'Eat: you grow.'], done: 'Here you are, in the Queen’s garden.' },
    croquet: { name: 'Croquet', goal: 'Go under the three hoops. They move a little.', done: 'The Queen shouts. The cards are coming!' },
    cards: { name: 'A pack of cards', goal: 'You are so big now: knock the four cards over.' },
  },
  told: 'They were only cards, and one long summer dream.',
};

export const story = spoken({ fr, en });
