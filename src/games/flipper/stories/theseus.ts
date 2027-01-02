import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'Thésée et le Minotaure', from: 'D’après Ovide, Métamorphoses, VIII, vers l’an 8',
  steps: {
    thread: { name: 'Le fil d’Ariane', goal: 'Vise la pelote et le couloir gauche.', done: 'Ariane confie le fil à Thésée.' },
    maze: { name: 'Vers le Minotaure', goal: ['Monte par le premier trait.', 'Passe le deuxième trait en montant.', 'Vise le dernier trait vers la gauche.'], done: 'Le Minotaure s’endort. Suis le fil !' },
    exit: { name: 'La sortie', goal: ['Monte par le premier nœud.', 'Franchis le deuxième nœud en montant.', 'Monte vers la droite au dernier nœud.'], done: 'Le fil mène au port.' },
    sail: { name: 'Le navire', goal: 'Abaisse les trois rames à gauche, gravis la rampe à droite.' },
  },
  told: 'Thésée quitte la Crète avec Ariane.',
};

export const en: Story = {
  title: 'Theseus & the Minotaur', from: 'After Ovid, Metamorphoses VIII, about AD 8',
  steps: {
    thread: { name: 'Ariadne’s thread', goal: 'Hit the ball of thread and the left lane.', done: 'Ariadne gives Theseus the thread.' },
    maze: { name: 'Into the maze', goal: ['Shoot up through the first mark.', 'Cross the second mark on the way up.', 'Aim for the last mark to the left.'], done: 'The Minotaur falls asleep. Follow the thread!' },
    exit: { name: 'The way out', goal: ['Shoot up through the first knot.', 'Cross the second knot on the way up.', 'Aim up to the right for the last knot.'], done: 'The thread leads to the harbour.' },
    sail: { name: 'The ship', goal: 'Lower the oars on the left and climb the ramp on the right.' },
  },
  told: 'Theseus leaves Crete with Ariadne.',
};

export const story = spoken({ fr, en });
