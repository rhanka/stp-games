import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'Le Livre des contes', from: 'D’après Charles Perrault et les frères Grimm',
  steps: {
    pebbles: { name: 'Les cailloux blancs', goal: 'Suis les cinq cailloux du Petit Poucet.', done: 'Le chemin mène à une maison. On tourne la page…' },
    wolf: { name: 'Chez la grand-mère', goal: 'Tire la chevillette, puis chasse le loup du lit.', done: 'Il court encore. On tourne la page…' },
    ball: { name: 'Le bal', goal: 'Frappe la citrouille, puis monte au palais.', done: 'Minuit ! On tourne la page…' },
    band: { name: 'Les musiciens de Brême', goal: 'Réveille l’âne, le chien, le chat et le coq.' },
  },
  told: 'Ils chantèrent si fort que le livre se referma.',
};

export const en: Story = {
  title: 'The Book of Tales', from: 'After Charles Perrault and the Brothers Grimm',
  steps: {
    pebbles: { name: 'The white pebbles', goal: 'Follow the five pebbles of Little Thumb.', done: 'The path leads to a house. Turn the page…' },
    wolf: { name: 'At grandmother’s', goal: 'Lift the latch, then chase the wolf from the bed.', done: 'He is still running. Turn the page…' },
    ball: { name: 'The ball', goal: 'Strike the pumpkin, then go up to the palace.', done: 'Midnight! Turn the page…' },
    band: { name: 'The Bremen musicians', goal: 'Wake the donkey, the dog, the cat and the rooster.' },
  },
  told: 'They sang so loud that the book closed itself.',
};

export const story = spoken({ fr, en });
