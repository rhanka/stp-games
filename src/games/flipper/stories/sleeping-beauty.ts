import { spoken } from '../../../core/i18n';
import type { Story } from '../texts';

export const fr: Story = {
  title: 'La Belle au bois dormant', from: 'D’après Jacob et Wilhelm Grimm, 1857',
  steps: {
    sleep: { name: 'Le fuseau', goal: 'Vise la clé de la tour et le fuseau.', done: 'Tout le château s’endort pour cent ans.' },
    flowers: { name: 'La haie en fleurs', goal: 'Monte entre les roses de chaque passage.', done: 'Les roses se referment derrière le prince.' },
    court: { name: 'La cour endormie', goal: 'Trouve le cheval, le chien et la colombe.', done: 'Même les mouches dorment encore.' },
    wake: { name: 'La tour', goal: ['Entre par le couloir de gauche.', 'Monte la rampe droite de la tour.'] },
  },
  told: 'La Belle ouvre les yeux. Le château s’éveille !',
};

export const en: Story = {
  title: 'Sleeping Beauty', from: 'After Jacob and Wilhelm Grimm, 1857',
  steps: {
    sleep: { name: 'The spindle', goal: 'Hit the tower key and the spindle.', done: 'The whole castle sleeps for a hundred years.' },
    flowers: { name: 'A hedge in bloom', goal: 'Shoot up through both gaps in the roses.', done: 'The roses close behind the prince.' },
    court: { name: 'The sleeping court', goal: 'Find the horse, the dog and the dove.', done: 'Even the flies are still asleep.' },
    wake: { name: 'The tower', goal: ['Take the left lane.', 'Climb the tower on the right ramp.'] },
  },
  told: 'She opens her eyes. The castle wakes up!',
};

export const story = spoken({ fr, en });
